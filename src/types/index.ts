// ─── Model Data Types ────────────────────────────────────────────────────────

export type DenseOrMoe = "dense" | "moe";

export type QuantFormat =
  | "fp16"
  | "int8"
  | "q6_k"
  | "q5_k"
  | "q4_k_m"
  | "q4_0"
  | "q3_k"
  | "q2_k";

export interface MoeConfig {
  totalParams: number; // total params across all experts
  activeParams: number; // params active per forward pass
  numExperts: number;
  numExpertsPerToken: number;
  sharedExperts?: number;
  moeIntermediateSize?: number;
}

export interface ModelVariant {
  id: string;
  family: string;
  displayName: string;
  paramsBillions: number;
  denseOrMoe: DenseOrMoe;
  moeConfig?: MoeConfig;
  numLayers: number | null;
  numAttentionLayers?: number; // For hybrid models (e.g. Mamba+Attention) where only some layers have KV cache
  hiddenSize: number | null;
  numAttentionHeads: number | null;
  numKvHeads: number | null;
  headDim: number | null;
  contextWindow: number;
  recommendedQuantizations: QuantFormat[];
  verifiedFields: Record<string, boolean>;
  sources: string[];
  assumptionNotes: string[];
}

export interface ModelFamily {
  id: string;
  name: string;
  license: string;
  openType: "open" | "open-weight";
  description: string;
  variants: ModelVariant[];
}

// ─── Hardware Input Types ────────────────────────────────────────────────────

export type RuntimeEngine =
  | "llama.cpp"
  | "vllm"
  | "ollama"
  | "transformers";

export type KVPrecision = "fp16" | "fp8" | "int8" | "int4";

export type OffloadMode = "none" | "partial" | "full";

export interface HardwareConfig {
  gpuCount: number;
  vramPerGpuGB: number;
  usableVramPercent: number;
  ramGB: number;
  gpuModel: string;
  memoryBandwidthGBs: number;
  runtime: RuntimeEngine;
  kvPrecision: KVPrecision;
  offloadMode: OffloadMode;
}

export interface InferenceConfig {
  quantization: QuantFormat;
  contextLength: number;
  batchSize: number;
  avgPromptTokens: number;
  avgGenerationTokens: number;
  targetTokPerSecPerUser: number;
}

// ─── Calculation Result Types ────────────────────────────────────────────────

export interface Range {
  low: number;
  high: number;
}

export type FitStatus = "yes" | "partial" | "no";
export type Bottleneck = "memory" | "bandwidth" | "compute";
export type Confidence = "low" | "medium" | "high";

export interface CalculationBreakdown {
  modelParamsB: number;
  quantBytesPerParam: Range;
  weightMemoryGB: Range;
  overheadGB: Range;
  totalModelMemoryGB: Range;
  totalUsableVramGB: number;
  kvBudgetGB: Range;
  kvPerUserGB: Range;
  memoryLimitedUsers: Range;
  tokPerSecPerUser: Range;
  totalThroughputTokS: Range;
  throughputLimitedUsers: Range;
  finalMaxUsers: Range;
}

export interface CalculationResult {
  fits: FitStatus;
  breakdown: CalculationBreakdown;
  bottleneck: Bottleneck;
  confidence: Confidence;
  warnings: string[];
}

// ─── Hardware Preset Types ──────────────────────────────────────────────────

export interface HardwarePreset {
  id: string;
  name: string;
  config: HardwareConfig;
}
