import React, { useState } from 'react';
import { previewUrgencyScore } from '../lib/formatters.js';
import { severityBadgeClass } from '../lib/urgencyColors.js';
import DetectionOverlay from './DetectionOverlay.jsx';
import EngineBadge from './EngineBadge.jsx';
import UrgencyBadge from './UrgencyBadge.jsx';

export default function ResultCard({
  analysis,
  previewUrl,
  trafficFlow,
  rainFlag,
}) {
  const [imgDims, setImgDims] = useState({ width: 0, height: 0 });
  if (!analysis) return null;

  const confPct = Math.round(Number(analysis.confidence || 0) * 100);
  const livePreview = previewUrgencyScore({
    severity: analysis.severity,
    trafficFlow,
    rainFlag,
  });

  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface p-3 text-xs">
      {previewUrl && (
        <div className="relative overflow-hidden rounded-lg border border-border bg-slate-900">
          <img
            src={previewUrl}
            alt="Analyzed road damage with detections"
            onLoad={(e) =>
              setImgDims({
                width: e.currentTarget.naturalWidth,
                height: e.currentTarget.naturalHeight,
              })
            }
            className="block max-h-44 w-full object-contain"
          />
          <DetectionOverlay
            detections={analysis.detections || []}
            sourceWidth={imgDims.width}
            sourceHeight={imgDims.height}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-sm font-extrabold text-ink">{analysis.defectType}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${severityBadgeClass(
              analysis.severity
            )}`}
          >
            {analysis.severity} Severity
          </span>
          <EngineBadge engine={analysis.engine} modelVersion={analysis.modelVersion} />
        </div>
      </div>

      {/* Confidence bar */}
      <div>
        <div className="flex justify-between text-[11px] text-muted">
          <span>Confidence ({analysis.inferenceMs} ms)</span>
          <span className="font-bold text-ink">{confPct}%</span>
        </div>
        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-border">
          <div
            className="h-full rounded-full bg-blue-600 transition-all"
            style={{ width: `${confPct}%` }}
          />
        </div>
      </div>

      {/* Per-class breakdown */}
      {analysis.breakdown && (
        <div className="space-y-1 border-t border-border pt-2">
          {Object.entries(analysis.breakdown).map(([cls, prob]) => {
            const p = Math.round(Number(prob || 0) * 100);
            return (
              <div key={cls} className="space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-ink">{cls}</span>
                  <span className="font-mono font-semibold text-muted">{p}%</span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-border">
                  <div className="h-full rounded-full bg-slate-600 dark:bg-slate-400" style={{ width: `${p}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pre-submit Live Urgency Preview */}
      <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-2.5 dark:border-blue-800 dark:bg-blue-950/40">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-blue-900 dark:text-blue-200">
            Estimated Urgency Preview
          </span>
          <UrgencyBadge score={livePreview.score} />
        </div>
        <p className="mt-1 font-mono text-[10px] text-muted">{livePreview.breakdown}</p>
      </div>
    </div>
  );
}
