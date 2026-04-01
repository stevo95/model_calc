"use client";

import { CalculationResult, Range, FitStatus, Confidence } from "@/types";
import { useState } from "react";

interface Props {
  result: CalculationResult | null;
}

function fmtRange(r: Range, decimals = 1, unit = ""): string {
  const l = r.low.toFixed(decimals);
  const h = r.high.toFixed(decimals);
  if (l === h) return `${l}${unit}`;
  return `${l}–${h}${unit}`;
}

function fmtRangeInt(r: Range): string {
  const l = Math.floor(r.low);
  const h = Math.floor(r.high);
  if (l === h) return `${l}`;
  return `${l}–${h}`;
}

function FitBadge({ status }: { status: FitStatus }) {
  const styles = {
    yes: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    partial:
      "bg-amber-500/15 text-amber-400 border-amber-500/30",
    no: "bg-red-500/15 text-red-400 border-red-500/30",
  };
  const labels = {
    yes: "FITS",
    partial: "PARTIAL FIT",
    no: "DOES NOT FIT",
  };
  return (
    <span
      className={`inline-block px-3 py-1 text-xs font-bold rounded border ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

function ConfidenceBadge({ level }: { level: Confidence }) {
  const styles = {
    high: "text-emerald-400",
    medium: "text-amber-400",
    low: "text-red-400",
  };
  return (
    <span className={`text-xs font-medium ${styles[level]}`}>
      {level.toUpperCase()} confidence
    </span>
  );
}

function StatRow({
  label,
  value,
  tooltip,
  highlight,
}: {
  label: string;
  value: string;
  tooltip?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between py-1.5 ${
        highlight ? "text-zinc-100" : "text-zinc-400"
      }`}
    >
      <span className="text-xs flex items-center gap-1">
        {label}
        {tooltip && (
          <span className="relative group">
            <span className="cursor-help text-zinc-600 text-[10px]">
              &#9432;
            </span>
            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 bg-zinc-800 text-zinc-300 text-[10px] rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 border border-zinc-700 max-w-xs text-left">
              {tooltip}
            </span>
          </span>
        )}
      </span>
      <span className={`text-xs font-mono ${highlight ? "font-semibold" : ""}`}>
        {value}
      </span>
    </div>
  );
}

export default function ResultsPanel({ result }: Props) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  if (!result) {
    return (
      <div className="flex items-center justify-center h-full text-zinc-600 text-sm">
        <div className="text-center space-y-2">
          <div className="text-2xl">&#x2699;</div>
          <p>Select a model and configure hardware to see estimates</p>
        </div>
      </div>
    );
  }

  const b = result.breakdown;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-200 tracking-wide uppercase">
          Estimation Results
        </h2>
        <div className="flex items-center gap-3">
          <ConfidenceBadge level={result.confidence} />
          <FitBadge status={result.fits} />
        </div>
      </div>

      {/* Disclaimer */}
      <div className="text-[10px] text-zinc-600 bg-zinc-900/50 border border-zinc-800 rounded px-2.5 py-1.5">
        These are rough estimates based on theoretical calculations. Actual
        performance depends on many factors including runtime optimizations,
        batching strategy, model architecture details, and system configuration.
        All ranges represent uncertainty, not guaranteed bounds.
      </div>

      {/* Summary stats */}
      <div className="space-y-0 divide-y divide-zinc-800/50">
        <StatRow
          label="Weight Memory"
          value={fmtRange(b.weightMemoryGB, 1, " GB")}
          tooltip={`${b.modelParamsB}B params × ${fmtRange(b.quantBytesPerParam, 2)} bytes/param`}
        />
        <StatRow
          label="+ Overhead (15–25%)"
          value={fmtRange(b.overheadGB, 1, " GB")}
          tooltip="Activation buffers, runtime state, compute graph overhead"
        />
        <StatRow
          label="Total Model Memory"
          value={fmtRange(b.totalModelMemoryGB, 1, " GB")}
          highlight
        />
        <StatRow
          label="Total Usable Memory"
          value={`${b.totalUsableVramGB.toFixed(1)} GB`}
          highlight
        />
        <StatRow
          label="KV Cache Budget"
          value={fmtRange(b.kvBudgetGB, 1, " GB")}
          tooltip="Usable memory minus model memory"
        />
        <StatRow
          label="KV per User"
          value={fmtRange(b.kvPerUserGB, 3, " GB")}
          tooltip="2 × layers × kv_heads × head_dim × context × bytes_per_kv"
        />
      </div>

      <div className="h-px bg-zinc-800" />

      <div className="space-y-0 divide-y divide-zinc-800/50">
        <StatRow
          label="Memory-limited Users"
          value={fmtRangeInt(b.memoryLimitedUsers)}
          tooltip="KV budget ÷ KV per user"
        />
        <StatRow
          label="tok/s per User"
          value={fmtRange(b.tokPerSecPerUser, 1, " tok/s")}
          tooltip="efficiency × bandwidth ÷ model_size. Range from [0.5, 0.8] efficiency factor."
          highlight
        />
        <StatRow
          label="Total Throughput"
          value={fmtRange(b.totalThroughputTokS, 1, " tok/s")}
          tooltip="Single-user speed × sqrt(batch_size) throughput multiplier"
        />
        <StatRow
          label="Throughput-limited Users"
          value={fmtRangeInt(b.throughputLimitedUsers)}
          tooltip="Total throughput ÷ target tok/s per user"
        />
      </div>

      <div className="h-px bg-zinc-800" />

      {/* Final answer */}
      <div className="bg-zinc-900/80 border border-zinc-700 rounded-lg p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">
            Max Concurrent Users
          </span>
          <span className="text-lg font-bold text-zinc-100 font-mono">
            {result.fits === "no"
              ? "0"
              : fmtRangeInt(b.finalMaxUsers)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">Bottleneck</span>
          <span
            className={`text-xs font-semibold ${
              result.bottleneck === "memory"
                ? "text-amber-400"
                : result.bottleneck === "bandwidth"
                  ? "text-blue-400"
                  : "text-purple-400"
            }`}
          >
            {result.bottleneck.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Warnings */}
      {result.warnings.length > 0 && (
        <div className="space-y-1.5">
          {result.warnings.map((w, i) => (
            <div
              key={i}
              className="text-[11px] text-amber-400/80 bg-amber-500/5 border border-amber-500/10 rounded px-2.5 py-1.5"
            >
              &#9888; {w}
            </div>
          ))}
        </div>
      )}

      {/* Detailed breakdown toggle */}
      <button
        onClick={() => setShowBreakdown(!showBreakdown)}
        className="w-full text-xs text-zinc-500 hover:text-zinc-300 transition-colors py-2 border border-zinc-800 rounded hover:border-zinc-700"
      >
        {showBreakdown ? "Hide" : "Show"} Full Breakdown
      </button>

      {showBreakdown && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-4 font-mono text-[11px] text-zinc-400 space-y-1 overflow-x-auto">
          <div className="text-zinc-500 mb-2">
            ── Step-by-step calculation ──
          </div>
          <div>
            Model: {b.modelParamsB}B params
          </div>
          <div>
            Quant: {fmtRange(b.quantBytesPerParam, 2)} bytes/param
          </div>
          <div>
            Weight memory: {b.modelParamsB}B × {fmtRange(b.quantBytesPerParam, 2)}{" "}
            = {fmtRange(b.weightMemoryGB, 2)} GB
          </div>
          <div>
            Overhead (15–25%): {fmtRange(b.overheadGB, 2)} GB
          </div>
          <div className="text-zinc-300">
            Total model memory: {fmtRange(b.totalModelMemoryGB, 2)} GB
          </div>
          <div className="mt-2">
            Usable memory: {b.totalUsableVramGB.toFixed(2)} GB
          </div>
          <div className="text-zinc-300">
            KV budget: {b.totalUsableVramGB.toFixed(2)} −{" "}
            {fmtRange(b.totalModelMemoryGB, 2)} ={" "}
            {fmtRange(b.kvBudgetGB, 2)} GB
          </div>
          <div className="mt-2">
            KV per user: {fmtRange(b.kvPerUserGB, 4)} GB
          </div>
          <div>
            Memory-limited users: {fmtRange(b.kvBudgetGB, 2)} ÷{" "}
            {fmtRange(b.kvPerUserGB, 4)} = {fmtRangeInt(b.memoryLimitedUsers)}
          </div>
          <div className="mt-2">
            tok/s per user: {fmtRange(b.tokPerSecPerUser, 1)}
          </div>
          <div>
            Total throughput: {fmtRange(b.totalThroughputTokS, 1)} tok/s
          </div>
          <div>
            Throughput-limited users:{" "}
            {fmtRangeInt(b.throughputLimitedUsers)}
          </div>
          <div className="mt-2 text-zinc-300">
            Final users: min(memory, throughput) ={" "}
            {fmtRangeInt(b.finalMaxUsers)}
          </div>
          <div className="mt-2 text-zinc-500 italic">
            Efficiency factor: [0.5, 0.8] — real-world range for bandwidth
            utilization
          </div>
        </div>
      )}
    </div>
  );
}
