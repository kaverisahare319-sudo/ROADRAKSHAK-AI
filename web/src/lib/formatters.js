export function formatTimestamp(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function computeDaysOpen(createdAt, now = Date.now()) {
  if (!createdAt) return 0;
  return Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 86400000));
}

export function formatCoords(lat, lng) {
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return '—';
  return `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
}

const WEIGHT = { Low: 1, Medium: 2, High: 3 };

/**
 * Mirrors api/src/config/urgency.config.js for instant pre-submit preview.
 */
export function previewUrgencyScore({ severity, trafficFlow, rainFlag = false }) {
  const sevW = WEIGHT[severity] || 1;
  const trafW = WEIGHT[trafficFlow] || 1;
  const base = Math.round(((sevW * 0.6 + trafW * 0.4) / 3) * 100);
  const rainBonus = rainFlag ? 10 : 0;
  const score = Math.min(100, base + rainBonus);
  return {
    score,
    base,
    rainBonus,
    breakdown: `Base ${base} + 0 (1 report) + 0 (0 days open) + ${
      rainFlag ? '10 (rain)' : '0 (no rain)'
    } = ${score}`,
  };
}

/**
 * Parses "Base 100 + 15 (4 reports) + 6 (6 days open) + 10 (rain) = 100"
 * into individual display terms for the Detail Modal.
 */
export function parseBreakdownTerms(breakdownStr = '', components = null) {
  if (components) {
    return [
      { label: 'Base (60% severity + 40% traffic)', value: components.base, prefix: '' },
      { label: 'Cluster boost (20 m merges)', value: components.cluster, prefix: '+' },
      { label: 'Hazard aging (days open)', value: components.daysOpen, prefix: '+' },
      { label: 'Rain escalation', value: components.rainBonus, prefix: '+' },
    ];
  }
  const parts = String(breakdownStr).split('=')[0].split('+').map((s) => s.trim()).filter(Boolean);
  return parts.map((text, idx) => ({
    label: text,
    value: Number((text.match(/\d+/) || [0])[0]),
    prefix: idx === 0 ? '' : '+',
  }));
}
