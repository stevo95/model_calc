"use client";

import {
  HardwareConfig,
  RuntimeEngine,
  KVPrecision,
  OffloadMode,
} from "@/types";
import { HARDWARE_PRESETS } from "@/data/presets";

interface Props {
  config: HardwareConfig;
  onChange: (config: HardwareConfig) => void;
}

const RUNTIMES: { value: RuntimeEngine; label: string }[] = [
  { value: "llama.cpp", label: "llama.cpp" },
  { value: "vllm", label: "vLLM" },
  { value: "ollama", label: "Ollama" },
  { value: "transformers", label: "Transformers" },
];

const KV_PRECISIONS: { value: KVPrecision; label: string }[] = [
  { value: "fp16", label: "FP16 (2 bytes)" },
  { value: "fp8", label: "FP8 (1 byte)" },
  { value: "int8", label: "INT8 (1 byte)" },
  { value: "int4", label: "INT4 (0.5 bytes)" },
];

const OFFLOAD_MODES: { value: OffloadMode; label: string }[] = [
  { value: "none", label: "None (GPU only)" },
  { value: "partial", label: "Partial (GPU + CPU)" },
  { value: "full", label: "Full (CPU only)" },
];

function NumberInput({
  label,
  value,
  onChange,
  min,
  max,
  step,
  tooltip,
  unit,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  tooltip?: string;
  unit?: string;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-zinc-400 flex items-center gap-1">
        {label}
        {tooltip && (
          <span className="relative group">
            <span className="cursor-help text-zinc-500">&#9432;</span>
            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 bg-zinc-800 text-zinc-300 text-[10px] rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 border border-zinc-700">
              {tooltip}
            </span>
          </span>
        )}
      </span>
      <div className="relative mt-1">
        <input
          type="number"
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          min={min}
          max={max}
          step={step ?? 1}
          className="w-full bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
        />
        {unit && (
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500">
            {unit}
          </span>
        )}
      </div>
    </label>
  );
}

function SelectInput<T extends string>({
  label,
  value,
  options,
  onChange,
  tooltip,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  tooltip?: string;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-zinc-400 flex items-center gap-1">
        {label}
        {tooltip && (
          <span className="relative group">
            <span className="cursor-help text-zinc-500">&#9432;</span>
            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 bg-zinc-800 text-zinc-300 text-[10px] rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 border border-zinc-700">
              {tooltip}
            </span>
          </span>
        )}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="w-full mt-1 bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function HardwareInput({ config, onChange }: Props) {
  const update = (partial: Partial<HardwareConfig>) => {
    onChange({ ...config, ...partial });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-200 tracking-wide uppercase">
          Hardware
        </h2>
      </div>

      {/* Presets */}
      <div>
        <span className="text-xs font-medium text-zinc-400 block mb-1.5">
          Presets
        </span>
        <div className="flex flex-wrap gap-1.5">
          {HARDWARE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              onClick={() => onChange(preset.config)}
              className="px-2.5 py-1 text-xs rounded border border-zinc-700 text-zinc-300 hover:border-blue-500 hover:text-blue-400 transition-colors bg-zinc-900/50"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* GPU section */}
      <div className="grid grid-cols-2 gap-3">
        <NumberInput
          label="GPU Count"
          value={config.gpuCount}
          onChange={(v) => update({ gpuCount: v })}
          min={0}
          max={8}
          tooltip="Number of GPUs. Set to 0 for CPU-only."
        />
        <NumberInput
          label="VRAM per GPU"
          value={config.vramPerGpuGB}
          onChange={(v) => update({ vramPerGpuGB: v })}
          min={0}
          max={192}
          unit="GB"
          tooltip="VRAM per individual GPU in gigabytes."
        />
        <NumberInput
          label="Usable VRAM"
          value={config.usableVramPercent}
          onChange={(v) => update({ usableVramPercent: v })}
          min={50}
          max={100}
          unit="%"
          tooltip="Percentage of VRAM actually usable (OS/driver overhead)."
        />
        <NumberInput
          label="System RAM"
          value={config.ramGB}
          onChange={(v) => update({ ramGB: v })}
          min={4}
          max={1024}
          unit="GB"
          tooltip="Total system RAM. Used for CPU offload calculations."
        />
      </div>

      <div>
        <label className="block">
          <span className="text-xs font-medium text-zinc-400">GPU Model</span>
          <input
            type="text"
            value={config.gpuModel}
            onChange={(e) => update({ gpuModel: e.target.value })}
            className="w-full mt-1 bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-sm text-zinc-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30"
            placeholder="e.g. NVIDIA RTX 4090"
          />
        </label>
      </div>

      <NumberInput
        label="Memory Bandwidth"
        value={config.memoryBandwidthGBs}
        onChange={(v) => update({ memoryBandwidthGBs: v })}
        min={1}
        max={10000}
        unit="GB/s"
        tooltip="GPU memory bandwidth. Key factor for token generation speed."
      />

      <div className="grid grid-cols-2 gap-3">
        <SelectInput
          label="Runtime"
          value={config.runtime}
          options={RUNTIMES}
          onChange={(v) => update({ runtime: v })}
          tooltip="Inference runtime engine."
        />
        <SelectInput
          label="KV Precision"
          value={config.kvPrecision}
          options={KV_PRECISIONS}
          onChange={(v) => update({ kvPrecision: v })}
          tooltip="Precision for KV cache storage. Lower = more users, potentially less quality."
        />
      </div>

      <SelectInput
        label="Offload Mode"
        value={config.offloadMode}
        options={OFFLOAD_MODES}
        onChange={(v) => update({ offloadMode: v })}
        tooltip="CPU offload strategy. Partial/full trades speed for memory."
      />
    </div>
  );
}
