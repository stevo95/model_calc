"use client";

import { useState, useMemo } from "react";
import { HardwareConfig, InferenceConfig, ModelVariant } from "@/types";
import { MODEL_FAMILIES } from "@/data/models";
import { HARDWARE_PRESETS } from "@/data/presets";
import { computeEstimation } from "@/lib/calculations";
import HardwareInput from "@/components/HardwareInput";
import ModelSelector from "@/components/ModelSelector";
import ResultsPanel from "@/components/ResultsPanel";

const DEFAULT_HW: HardwareConfig = HARDWARE_PRESETS[2].config; // RTX 4090

const DEFAULT_INFERENCE: InferenceConfig = {
  quantization: "q4_k_m",
  contextLength: 4096,
  batchSize: 1,
  avgPromptTokens: 512,
  avgGenerationTokens: 256,
  targetTokPerSecPerUser: 15,
};

export default function Home() {
  const [hw, setHw] = useState<HardwareConfig>(DEFAULT_HW);
  const [inference, setInference] = useState<InferenceConfig>(DEFAULT_INFERENCE);
  const [selectedModel, setSelectedModel] = useState<ModelVariant | null>(
    () => MODEL_FAMILIES[0].variants[3] // Qwen 2.5 7B as default
  );

  const result = useMemo(() => {
    if (!selectedModel) return null;
    return computeEstimation(selectedModel, hw, inference);
  }, [selectedModel, hw, inference]);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="border-b border-zinc-800 bg-zinc-950/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div>
            <h1 className="text-sm font-semibold text-zinc-100 tracking-tight">
              Local AI Model Hardware Estimator
            </h1>
            <p className="text-[10px] text-zinc-500 mt-0.5">
              Rough estimates only — not a benchmark. All ranges represent uncertainty.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[10px] text-zinc-600 hidden sm:inline">
              {MODEL_FAMILIES.reduce((acc, f) => acc + f.variants.length, 0)} models
              across {MODEL_FAMILIES.length} families
            </span>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 max-w-[1600px] mx-auto w-full px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left column: Hardware + Model inputs */}
          <div className="lg:col-span-4 xl:col-span-3 space-y-6">
            <div className="bg-zinc-900/40 border border-zinc-800 rounded-lg p-4">
              <HardwareInput config={hw} onChange={setHw} />
            </div>
            <div className="bg-zinc-900/40 border border-zinc-800 rounded-lg p-4">
              <ModelSelector
                selectedModel={selectedModel}
                inferenceConfig={inference}
                onModelChange={setSelectedModel}
                onInferenceChange={setInference}
              />
            </div>
          </div>

          {/* Right column: Results */}
          <div className="lg:col-span-8 xl:col-span-9">
            <div className="bg-zinc-900/40 border border-zinc-800 rounded-lg p-4 lg:p-6 lg:sticky lg:top-16">
              <ResultsPanel result={result} />
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-800 py-3">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6">
          <p className="text-[10px] text-zinc-600 text-center">
            This is a rough estimation tool. Model architecture data is sourced from
            HuggingFace config.json files. Performance estimates use simplified
            bandwidth-bound models with efficiency factors of 0.5–0.8. Actual
            results will vary based on runtime, batching, hardware thermals, driver
            versions, and many other factors.
          </p>
        </div>
      </footer>
    </div>
  );
}
