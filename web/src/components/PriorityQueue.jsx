import React from 'react';
import { Clock, Flame, Layers, RefreshCw } from 'lucide-react';
import { computeDaysOpen } from '../lib/formatters.js';
import { DEFECT_TYPES, statusBadgeClass } from '../lib/urgencyColors.js';
import UrgencyBadge from './UrgencyBadge.jsx';

export default function PriorityQueue({
  items,
  loading,
  error,
  areaFilter,
  defectFilter,
  onAreaFilterChange,
  onDefectFilterChange,
  onSelectItem,
  onRetry,
}) {
  return (
    <section
      aria-label="Fix these first today priority queue"
      className="flex flex-col rounded-xl border border-border bg-panel shadow-sm"
    >
      <div className="border-b border-border p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
              <Flame className="h-4 w-4 text-red-600" />
              Fix these first today
            </h2>
            <p className="text-[11px] text-muted">Live ranked repair queue (open hazards)</p>
          </div>
          <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-bold text-ink">
            {items.length} Open
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <input
            aria-label="Filter queue by area"
            type="text"
            value={areaFilter}
            onChange={(e) => onAreaFilterChange(e.target.value)}
            placeholder="Filter area..."
            className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
          />
          <select
            aria-label="Filter queue by defect type"
            value={defectFilter}
            onChange={(e) => onDefectFilterChange(e.target.value)}
            className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs text-ink"
          >
            <option value="">All Defects</option>
            {DEFECT_TYPES.map((dt) => (
              <option key={dt} value={dt}>
                {dt}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="max-h-[420px] flex-1 overflow-y-auto p-2.5 lg:max-h-[calc(100vh-225px)]">
        {loading && (
          <div className="space-y-2 p-1">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-surface" />
            ))}
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/70 dark:text-red-100"
          >
            <p>{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 font-bold text-white"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <p className="py-10 text-center text-xs text-muted">
            No open hazards match these queue filters.
          </p>
        )}

        {!loading && !error && items.length > 0 && (
          <ul className="space-y-2">
            {items.map((item) => {
              const daysOpen = computeDaysOpen(item.createdAt);
              return (
                <li key={item.reportId}>
                  <button
                    type="button"
                    onClick={() => onSelectItem?.(item)}
                    className="flex w-full items-start gap-2.5 rounded-xl border border-border bg-surface p-2.5 text-left transition hover:border-blue-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    <div className="flex flex-col items-start gap-1">
                      <span className="text-[11px] font-extrabold text-muted">#{item.rank}</span>
                      <UrgencyBadge score={item.urgencyScore} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-extrabold text-ink">
                          {item.defectType}
                        </span>
                        <span
                          className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${statusBadgeClass(
                            item.status
                          )}`}
                        >
                          {item.status}
                        </span>
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
                        <span className="font-medium text-ink">{item.area}</span>
                        <span>· {item.severity}</span>
                        <span className="inline-flex items-center gap-0.5">
                          <Layers className="h-3 w-3" /> {item.reportCount}{' '}
                          {item.reportCount === 1 ? 'report' : 'reports'}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <Clock className="h-3 w-3" /> {daysOpen}d
                        </span>
                      </div>

                      <p className="mt-1 truncate font-mono text-[10px] text-muted">
                        {item.urgencyBreakdown}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
