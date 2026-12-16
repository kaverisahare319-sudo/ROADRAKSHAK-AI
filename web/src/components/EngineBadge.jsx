import React, { useState } from 'react';
import { Cpu, Info } from 'lucide-react';

export default function EngineBadge({ engine = 'simulated', modelVersion = '' }) {
  const [open, setOpen] = useState(false);
  const isYolo = engine === 'yolo';
  const label = isYolo ? 'Real AI Model (YOLO)' : 'Simulated Demo Engine';
  const tooltipText = isYolo
    ? `Live Ultralytics YOLO inference${modelVersion ? ` (${modelVersion})` : ''} trained on RDD2022 road damage weights.`
    : 'Simulated Demo Mode (not a trained AI model detection): deterministic SHA-256 simulation with OpenCV box contrast/darkness grading.';

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        aria-label={`${label}. Click for engine details.`}
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          isYolo
            ? 'border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
            : 'border-indigo-300 bg-indigo-100 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200'
        }`}
      >
        <Cpu className="h-3 w-3" />
        <span>{label}</span>
        <Info className="h-3 w-3 opacity-75" />
      </button>

      {open && (
        <div
          role="tooltip"
          className="absolute bottom-full left-0 z-50 mb-1.5 w-64 rounded-lg border border-border bg-panel p-2.5 text-[11px] font-normal leading-relaxed text-ink shadow-xl"
        >
          {tooltipText}
        </div>
      )}
    </div>
  );
}
