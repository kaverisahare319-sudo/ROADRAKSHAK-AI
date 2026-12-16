import React from 'react';
import { getUrgencyMeta } from '../lib/urgencyColors.js';

export default function UrgencyBadge({ score, size = 'sm', showScore = true }) {
  const meta = getUrgencyMeta(score);
  const pad = size === 'lg' ? 'px-3 py-1 text-xs' : 'px-2 py-0.5 text-[11px]';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-bold tracking-tight ${pad} ${meta.badgeClass}`}
      aria-label={`Urgency ${score} out of 100, ${meta.band}`}
    >
      {showScore && <span>{Math.round(Number(score || 0))}</span>}
      <span>{showScore ? `· ${meta.band}` : meta.band}</span>
    </span>
  );
}
