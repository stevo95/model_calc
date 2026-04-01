import {
  ModelVariant,
  HardwareConfig,
  InferenceConfig,
  QuantFormat,
  KVPrecision,
  Range,
  FitStatus,
  Bottleneck,
  Confidence,
  CalculationBreakdown,
  CalculationResult,
} from "@/types";

// ─── Quantization bytes-per-param ranges ─────────────────────────────────────

const QUANT_BYTES: Record<QuantFormat, Range> = {
  fp16: { low: 2.0, high: 2.0 },
  int8: { low: 1.0, high: 1.1 },
  q6_k: { low: 0.72, high: 0.78 },
  q5_k: { low: 0.6, high: 0.65 },
  q4_k_m: { low: 0.5, high: 0.6 },
  q4_0: { low: 0.5, high: 0.55 },
  q3_k: { low: 0.4, high: 0.45 },
  q2_k: { low: 0.3, high: 0.35 },
};

const KV_BYTES: Record<KVPrecision, number> = {
  fp16: 2.0,
  fp8: 1.0,
  int8: 1.0,
  int4: 0.5,
};

// ─── Overhead factors ────────────────────────────────────────────────────────

const OVERHEAD_LOW = 0.15;
const OVERHEAD_HIGH = 0.25;

// Efficiency factor for bandwidth → tok/s conversion
const EFFICIENCY_LOW = 0.5;
const EFFICIENCY_HIGH = 0.8;

// ─── Public calculation functions ────────────────────────────────────────────

export function getQuantBytesPerParam(quant: QuantFormat): Range {
  return QUANT_BYTES[quant];
}

/**
 * Estimate the memory required for model weights.
 * For MoE models, ALL expert parameters must fit in memory.
 */
export function estimateModelMemory(
  model: ModelVariant,
  quant: QuantFormat
): Range {
  const bpp = QUANT_BYTES[quant];
  const params = model.paramsBillions;
  return {
    low: (params * bpp.low * 1e9) / 1e9, // GB
    high: (params * bpp.high * 1e9) / 1e9,
  };
}

/**
 * Estimate overhead (activation buffers, runtime state, graph overhead).
 * Returns GB.
 */
export function estimateOverhead(weightMemoryGB: Range): Range {
  return {
    low: weightMemoryGB.low * OVERHEAD_LOW,
    high: weightMemoryGB.high * OVERHEAD_HIGH,
  };
}

/**
 * Estimate KV cache memory per user per context token.
 * Formula: 2 × layers × kv_heads × head_dim × context × bytes_per_kv
 *
 * For models with missing architecture details, uses fallback estimation.
 */
export function estimateKVCache(
  model: ModelVariant,
  contextLength: number,
  kvPrecision: KVPrecision
): { perUserGB: Range; fallbackUsed: boolean; fallbackNote: string } {
  const bytesPerKV = KV_BYTES[kvPrecision];

  const layers = model.numLayers;
  const kvHeads = model.numKvHeads;
  const headDim = model.headDim;

  if (layers === null || kvHeads === null || headDim === null) {
    // Fallback: rough estimate based on parameter count
    // Empirically, KV cache ~= 0.05-0.1 GB per billion params per 1K context for fp16
    const factor = bytesPerKV / 2.0; // scale relative to fp16
    const perUserGB: Range = {
      low:
        model.paramsBillions *
        0.04 *
        (contextLength / 1024) *
        factor,
      high:
        model.paramsBillions *
        0.08 *
        (contextLength / 1024) *
        factor,
    };
    return {
      perUserGB,
      fallbackUsed: true,
      fallbackNote: `Architecture details missing (layers/kvHeads/headDim). Using rough estimate: 0.04–0.08 GB per B params per 1K context.`,
    };
  }

  // Special handling for MLA (Multi-head Latent Attention): compressed KV cache
  // Used by DeepSeek V3/R1 and Kimi K2/K2.5 (both use kv_lora_rank=512)
  const MLA_FAMILIES = ["deepseek", "kimi"];
  const usesMLA = MLA_FAMILIES.includes(model.family) && model.denseOrMoe === "moe";

  if (usesMLA) {
    // MLA compresses KV to kv_lora_rank=512 per layer
    const kvLoraRank = 512;
    const kvPerUser =
      2 * layers * kvLoraRank * contextLength * bytesPerKV;
    const kvPerUserGB = kvPerUser / 1e9;
    return {
      perUserGB: { low: kvPerUserGB * 0.9, high: kvPerUserGB * 1.1 },
      fallbackUsed: false,
      fallbackNote:
        "MLA: KV compressed via kv_lora_rank=512 instead of standard KV heads.",
    };
  }

  // For hybrid models (e.g. Mamba+Attention), only attention layers have KV cache
  const kvLayers = model.numAttentionLayers ?? layers;

  // Standard KV cache calculation
  const kvPerUser =
    2 * kvLayers * kvHeads * headDim * contextLength * bytesPerKV;
  const kvPerUserGB = kvPerUser / 1e9;

  return {
    perUserGB: { low: kvPerUserGB, high: kvPerUserGB },
    fallbackUsed: false,
    fallbackNote: "",
  };
}

/**
 * Estimate token generation speed range.
 * Based on: tok/s ≈ efficiency × bandwidth / model_size_bytes
 *
 * For MoE models, speed is determined by active params, not total.
 */
export function estimateSpeedRange(
  model: ModelVariant,
  quant: QuantFormat,
  hw: HardwareConfig
): Range {
  const bpp = QUANT_BYTES[quant];

  // For speed estimation, use active params for MoE models
  const effectiveParams =
    model.denseOrMoe === "moe" && model.moeConfig
      ? model.moeConfig.activeParams
      : model.paramsBillions;

  // Model size in GB for the active portion (for bandwidth calculation)
  const activeSizeLow = effectiveParams * bpp.low;
  const activeSizeHigh = effectiveParams * bpp.high;

  const bandwidth = hw.memoryBandwidthGBs;

  if (bandwidth <= 0 || activeSizeLow <= 0) {
    return { low: 0, high: 0 };
  }

  // Apply offload penalty
  let bandwidthMultiplier = 1.0;
  if (hw.offloadMode === "partial") {
    bandwidthMultiplier = 0.3; // heavy penalty
  } else if (hw.offloadMode === "full") {
    bandwidthMultiplier = 0.1; // severe penalty (CPU memory bandwidth)
  }

  const effectiveBandwidth = bandwidth * bandwidthMultiplier;

  // tok/s = efficiency * bandwidth / model_size
  const low =
    (EFFICIENCY_LOW * effectiveBandwidth) / activeSizeHigh;
  const high =
    (EFFICIENCY_HIGH * effectiveBandwidth) / activeSizeLow;

  return {
    low: Math.max(0, Math.round(low * 10) / 10),
    high: Math.max(0, Math.round(high * 10) / 10),
  };
}

/**
 * Estimate maximum concurrent users.
 */
export function estimateConcurrency(
  kvBudgetGB: Range,
  kvPerUserGB: Range,
  tokPerSecRange: Range,
  targetTokPerSecPerUser: number
): {
  memoryLimited: Range;
  throughputLimited: Range;
  finalUsers: Range;
} {
  const memoryLimited: Range = {
    low: kvPerUserGB.high > 0 ? Math.floor(kvBudgetGB.low / kvPerUserGB.high) : 0,
    high: kvPerUserGB.low > 0 ? Math.floor(kvBudgetGB.high / kvPerUserGB.low) : 0,
  };

  const throughputLimited: Range = {
    low:
      targetTokPerSecPerUser > 0
        ? Math.floor(tokPerSecRange.low / targetTokPerSecPerUser)
        : 0,
    high:
      targetTokPerSecPerUser > 0
        ? Math.floor(tokPerSecRange.high / targetTokPerSecPerUser)
        : 0,
  };

  return {
    memoryLimited,
    throughputLimited,
    finalUsers: {
      low: Math.max(0, Math.min(memoryLimited.low, throughputLimited.low)),
      high: Math.max(0, Math.min(memoryLimited.high, throughputLimited.high)),
    },
  };
}

/**
 * Determine confidence level based on data quality.
 */
export function computeConfidence(
  model: ModelVariant,
  hw: HardwareConfig
): Confidence {
  const allVerified = Object.values(model.verifiedFields).every(Boolean);
  const hasArchDetails =
    model.numLayers !== null &&
    model.numKvHeads !== null &&
    model.headDim !== null;

  if (!hasArchDetails) return "low";
  if (!allVerified) return "medium";
  if (hw.gpuCount > 1) return "medium"; // multi-GPU adds uncertainty
  if (hw.offloadMode !== "none") return "medium";
  return "high";
}

/**
 * Main estimation function. Combines all sub-calculations.
 */
export function computeEstimation(
  model: ModelVariant,
  hw: HardwareConfig,
  inference: InferenceConfig
): CalculationResult {
  const warnings: string[] = [];

  // 1. Model memory
  const weightMemoryGB = estimateModelMemory(model, inference.quantization);
  const overheadGB = estimateOverhead(weightMemoryGB);
  const totalModelMemoryGB: Range = {
    low: weightMemoryGB.low + overheadGB.low,
    high: weightMemoryGB.high + overheadGB.high,
  };

  // 2. Available VRAM
  const totalVramGB =
    hw.gpuCount > 0
      ? hw.gpuCount * hw.vramPerGpuGB * (hw.usableVramPercent / 100)
      : 0;

  // For CPU offload, add RAM
  let totalUsableMemoryGB = totalVramGB;
  if (hw.offloadMode === "full") {
    totalUsableMemoryGB = hw.ramGB * 0.7; // Reserve 30% for OS
    warnings.push(
      "Full CPU offload: using system RAM. Expect severe speed penalty (10-20x slower)."
    );
  } else if (hw.offloadMode === "partial") {
    totalUsableMemoryGB = totalVramGB + hw.ramGB * 0.4;
    warnings.push(
      "Partial offload: layers split between GPU and CPU. Speed will be significantly reduced."
    );
  }

  // 3. Fit check
  let fits: FitStatus;
  if (totalModelMemoryGB.high > totalUsableMemoryGB) {
    if (totalModelMemoryGB.low > totalUsableMemoryGB) {
      fits = "no";
    } else {
      fits = "partial";
    }
  } else {
    fits = "yes";
  }

  // 4. KV budget
  const kvBudgetGB: Range = {
    low: Math.max(0, totalUsableMemoryGB - totalModelMemoryGB.high),
    high: Math.max(0, totalUsableMemoryGB - totalModelMemoryGB.low),
  };

  // 5. KV per user
  const contextLength = Math.min(inference.contextLength, model.contextWindow);
  if (inference.contextLength > model.contextWindow) {
    warnings.push(
      `Requested context (${inference.contextLength.toLocaleString()}) exceeds model max (${model.contextWindow.toLocaleString()}). Clamped to ${model.contextWindow.toLocaleString()}.`
    );
  }

  const kvResult = estimateKVCache(model, contextLength, hw.kvPrecision);
  if (kvResult.fallbackUsed) {
    warnings.push(kvResult.fallbackNote);
  }
  if (kvResult.fallbackNote && !kvResult.fallbackUsed) {
    warnings.push(kvResult.fallbackNote);
  }

  // 6. Speed
  const tokPerSecPerUser = estimateSpeedRange(
    model,
    inference.quantization,
    hw
  );

  // Total throughput = single user speed × batch_size factor
  // Batching improves throughput but individual user speed stays similar
  const batchEfficiency = Math.min(inference.batchSize, 8);
  const totalThroughputTokS: Range = {
    low: tokPerSecPerUser.low * Math.sqrt(batchEfficiency),
    high: tokPerSecPerUser.high * Math.sqrt(batchEfficiency),
  };

  // 7. Concurrency
  const concurrency = estimateConcurrency(
    kvBudgetGB,
    kvResult.perUserGB,
    totalThroughputTokS,
    inference.targetTokPerSecPerUser
  );

  // 8. Bottleneck
  let bottleneck: Bottleneck;
  const avgMemUsers =
    (concurrency.memoryLimited.low + concurrency.memoryLimited.high) / 2;
  const avgThroughputUsers =
    (concurrency.throughputLimited.low + concurrency.throughputLimited.high) /
    2;

  if (fits === "no") {
    bottleneck = "memory";
  } else if (avgMemUsers <= avgThroughputUsers) {
    bottleneck = "memory";
  } else {
    bottleneck = "bandwidth";
  }

  // 9. Speed warnings
  if (fits !== "no" && tokPerSecPerUser.high < 5) {
    warnings.push(
      "Model fits but expected speed is very low (<5 tok/s). May be unusable for interactive use."
    );
  }

  if (hw.gpuCount > 1) {
    warnings.push(
      "Multi-GPU adds communication overhead. Actual performance depends heavily on interconnect (NVLink vs PCIe)."
    );
  }

  if (
    contextLength > 32768 &&
    model.contextWindow >= 131072
  ) {
    warnings.push(
      "Large context windows significantly increase KV cache memory. Consider reducing context if concurrency is important."
    );
  }

  // 10. Confidence
  const confidence = computeConfidence(model, hw);

  const breakdown: CalculationBreakdown = {
    modelParamsB: model.paramsBillions,
    quantBytesPerParam: getQuantBytesPerParam(inference.quantization),
    weightMemoryGB,
    overheadGB,
    totalModelMemoryGB,
    totalUsableVramGB: totalUsableMemoryGB,
    kvBudgetGB,
    kvPerUserGB: kvResult.perUserGB,
    memoryLimitedUsers: concurrency.memoryLimited,
    tokPerSecPerUser,
    totalThroughputTokS,
    throughputLimitedUsers: concurrency.throughputLimited,
    finalMaxUsers: concurrency.finalUsers,
  };

  return {
    fits,
    breakdown,
    bottleneck,
    confidence,
    warnings,
  };
}
