"use client";

import { ModelVariant, ModelFamily, InferenceConfig, QuantFormat } from "@/types";
import { MODEL_FAMILIES } from "@/data/models";

interface Props {
  selectedModel: ModelVariant | null;
  inferenceConfig: InferenceConfig;
  onModelChange: (model: ModelVariant) => void;
  onInferenceChange: (config: InferenceConfig) => void;
}

const CONTEXT_OPTIONS = [
  512, 1024, 2048, 4096, 8192, 16384, 32768, 65536, 131072,
];

export default function ModelSelector({
  selectedModel,
  inferenceConfig,
  onModelChange,
  onInferenceChange,
}: Props) {
  const selectedFamily = selectedModel
    ? MODEL_FAMILIES.find((f) => f.id === selectedModel.family)
    : null;

  const handleFamilyChange = (familyId: string) => {
    const family = MODEL_FAMILIES.find((f) => f.id === familyId);
    if (family && family.variants.length > 0) {
      const variant = family.variants[0];
      onModelChange(variant);
      // Auto-adjust context if needed
      if (inferenceConfig.contextLength > variant.contextWindow) {
        onInferenceChange({
          ...inferenceConfig,
          contextLength: variant.contextWindow,
        });
      }
    }
  };

  const handleVariantChange = (variantId: string) => {
    const family = MODEL_FAMILIES.find((f) =>
      f.variants.some((v) => v.id === variantId)
    );
    if (family) {
      const variant = family.variants.find((v) => v.id === variantId)!;
      onModelChange(variant);
      if (inferenceConfig.contextLength > variant.contextWindow) {
        onInferenceChange({
          ...inferenceConfig,
          contextLength: variant.contextWindow,
        });
      }
    }
  };

  const updateInference = (partial: Partial<InferenceConfig>) => {
    onInferenceChange({ ...inferenceConfig, ...partial });
  };

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold text-zinc-200 tracking-wide uppercase">
        Model
      </h2>

      {/* Family selector */}
      <label className="block">
        <span className="text-xs font-medium text-zinc-400">Family</span>
        <select
          value={selectedFamily?.id ?? ""}
          onChange={(e) => handleFamilyChange(e.target.value)}
          className="w-full mt-1 bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30"
        >
          <option value="" disabled>
            Select a model family...
          </option>
          {MODEL_FAMILIES.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} — {f.openType} ({f.license})
            </option>
          ))}
        </select>
      </label>

      {/* Family description */}
      {selectedFamily && (
        <p className="text-xs text-zinc-500 -mt-2">
          {selectedFamily.description}
        </p>
      )}

      {/* Variant selector */}
      {selectedFamily && (
        <label className="block">
          <span className="text-xs font-medium text-zinc-400">Variant</span>
          <select
            value={selectedModel?.id ?? ""}
            onChange={(e) => handleVariantChange(e.target.value)}
            className="w-full mt-1 bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30"
          >
            {selectedFamily.variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.displayName} — {v.paramsBillions}B{" "}
                {v.denseOrMoe === "moe" ? "(MoE)" : "(Dense)"}
              </option>
            ))}
          </select>
        </label>
      )}

      {/* Model info badges */}
      {selectedModel && (
        <div className="flex flex-wrap gap-1.5">
          <Badge label={`${selectedModel.paramsBillions}B params`} />
          <Badge
            label={
              selectedModel.denseOrMoe === "moe"
                ? `MoE (${selectedModel.moeConfig?.activeParams}B active)`
                : "Dense"
            }
          />
          <Badge
            label={`${(selectedModel.contextWindow / 1024).toFixed(0)}K context`}
          />
          {selectedModel.numLayers && (
            <Badge label={`${selectedModel.numLayers} layers`} />
          )}
          {selectedModel.numKvHeads && (
            <Badge label={`${selectedModel.numKvHeads} KV heads`} />
          )}
        </div>
      )}

      {/* Quantization */}
      {selectedModel && (
        <label className="block">
          <span className="text-xs font-medium text-zinc-400 flex items-center gap-1">
            Quantization
            <span className="relative group">
              <span className="cursor-help text-zinc-500">&#9432;</span>
              <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 bg-zinc-800 text-zinc-300 text-[10px] rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 border border-zinc-700">
                Lower quantization = smaller model = less VRAM but potentially lower quality
              </span>
            </span>
          </span>
          <select
            value={inferenceConfig.quantization}
            onChange={(e) =>
              updateInference({ quantization: e.target.value as QuantFormat })
            }
            className="w-full mt-1 bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30"
          >
            {selectedModel.recommendedQuantizations.map((q) => (
              <option key={q} value={q}>
                {formatQuant(q)}
              </option>
            ))}
          </select>
        </label>
      )}

      {/* Context Length */}
      <label className="block">
        <span className="text-xs font-medium text-zinc-400 flex items-center gap-1">
          Context Length
          <span className="relative group">
            <span className="cursor-help text-zinc-500">&#9432;</span>
            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 bg-zinc-800 text-zinc-300 text-[10px] rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 border border-zinc-700">
              Max tokens per conversation. Directly affects KV cache size per user.
            </span>
          </span>
        </span>
        <select
          value={inferenceConfig.contextLength}
          onChange={(e) =>
            updateInference({ contextLength: Number(e.target.value) })
          }
          className="w-full mt-1 bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30"
        >
          {CONTEXT_OPTIONS.filter(
            (c) => !selectedModel || c <= selectedModel.contextWindow
          ).map((c) => (
            <option key={c} value={c}>
              {c.toLocaleString()} tokens ({(c / 1024).toFixed(0)}K)
            </option>
          ))}
        </select>
      </label>

      {/* Batch size and token config */}
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-xs font-medium text-zinc-400">Batch Size</span>
          <input
            type="number"
            value={inferenceConfig.batchSize}
            onChange={(e) =>
              updateInference({ batchSize: Number(e.target.value) })
            }
            min={1}
            max={128}
            className="w-full mt-1 bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-zinc-400 flex items-center gap-1">
            Target tok/s
            <span className="relative group">
              <span className="cursor-help text-zinc-500">&#9432;</span>
              <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 bg-zinc-800 text-zinc-300 text-[10px] rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 border border-zinc-700">
                Minimum acceptable tokens/second per user for interactive use
              </span>
            </span>
          </span>
          <input
            type="number"
            value={inferenceConfig.targetTokPerSecPerUser}
            onChange={(e) =>
              updateInference({
                targetTokPerSecPerUser: Number(e.target.value),
              })
            }
            min={1}
            max={200}
            className="w-full mt-1 bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-xs font-medium text-zinc-400">
            Avg Prompt Tokens
          </span>
          <input
            type="number"
            value={inferenceConfig.avgPromptTokens}
            onChange={(e) =>
              updateInference({ avgPromptTokens: Number(e.target.value) })
            }
            min={1}
            max={131072}
            className="w-full mt-1 bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-zinc-400">
            Avg Gen Tokens
          </span>
          <input
            type="number"
            value={inferenceConfig.avgGenerationTokens}
            onChange={(e) =>
              updateInference({ avgGenerationTokens: Number(e.target.value) })
            }
            min={1}
            max={131072}
            className="w-full mt-1 bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
        </label>
      </div>

      {/* Source info */}
      {selectedModel && selectedModel.sources.length > 0 && (
        <details className="text-xs text-zinc-500">
          <summary className="cursor-pointer hover:text-zinc-400 transition-colors">
            Data sources & notes
          </summary>
          <div className="mt-2 space-y-1 pl-3 border-l border-zinc-800">
            {selectedModel.sources.map((s, i) => (
              <div key={i} className="truncate">
                <a
                  href={s}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-400 transition-colors underline underline-offset-2"
                >
                  {s}
                </a>
              </div>
            ))}
            {selectedModel.assumptionNotes.map((note, i) => (
              <div key={`note-${i}`} className="text-amber-500/80">
                &#9888; {note}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function Badge({ label }: { label: string }) {
  return (
    <span className="px-2 py-0.5 text-[10px] font-medium rounded bg-zinc-800 text-zinc-400 border border-zinc-700/50">
      {label}
    </span>
  );
}

function formatQuant(q: QuantFormat): string {
  const map: Record<QuantFormat, string> = {
    fp16: "FP16 (2.0 bytes/param)",
    int8: "INT8 (1.0–1.1 bytes/param)",
    q6_k: "Q6_K (0.72–0.78 bytes/param)",
    q5_k: "Q5_K (0.60–0.65 bytes/param)",
    q4_k_m: "Q4_K_M (0.50–0.60 bytes/param)",
    q4_0: "Q4_0 (0.50–0.55 bytes/param)",
    q3_k: "Q3_K (0.40–0.45 bytes/param)",
    q2_k: "Q2_K (0.30–0.35 bytes/param)",
  };
  return map[q];
}
