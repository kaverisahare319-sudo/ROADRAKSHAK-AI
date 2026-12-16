import { urgencyConfig } from '../config/urgency.config.js';

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/**
 * Computes the Living Urgency Score and explainable term-by-term breakdown.
 * All weights and bonuses are sourced from config/urgency.config.js.
 */
export function computeLivingUrgency({
  severity,
  trafficFlow,
  reportCount = 1,
  createdAt = new Date(),
  rainFlag = false,
  now = Date.now(),
  config = urgencyConfig,
}) {
  const severityWeight = config.severityWeights[severity];
  const trafficWeight = config.trafficWeights[trafficFlow];
  if (!severityWeight || !trafficWeight) {
    throw new Error(`Invalid severity (${severity}) or trafficFlow (${trafficFlow})`);
  }

  const { severity: wSev, traffic: wTraf, maxScale, percentScale } = config.formulaWeights;
  const baseRaw = ((severityWeight * wSev + trafficWeight * wTraf) / maxScale) * percentScale;
  const base = Math.round(baseRaw);

  const safeCount = Math.max(1, Number(reportCount) || 1);
  const cluster = (safeCount - 1) * config.cluster.bonusPerExtraReport;

  const createdMs = new Date(createdAt).getTime();
  const elapsedDays = Math.max(0, Math.floor((now - createdMs) / config.aging.msPerDay));
  const daysOpen = elapsedDays * config.aging.pointsPerDay;

  const rainBonus = rainFlag ? config.weather.rainBonus : 0;

  const rawTotal = base + cluster + daysOpen + rainBonus;
  const score = Math.min(config.scoreBounds.max, Math.max(config.scoreBounds.min, rawTotal));

  const rainPart = rainFlag ? `${rainBonus} (rain)` : '0 (no rain)';
  const breakdown = `Base ${base} + ${cluster} (${plural(safeCount, 'report')}) + ${daysOpen} (${plural(
    elapsedDays,
    'day'
  )} open) + ${rainPart} = ${score}`;

  return {
    score,
    breakdown,
    components: {
      base,
      cluster,
      daysOpen,
      rainBonus,
    },
    rainFlag: Boolean(rainFlag),
    lastComputedAt: new Date(now),
  };
}

/**
 * Recomputes a report's live urgency in memory (without mutating persisted state).
 */
export function applyLiveUrgencyToReport(reportDoc, { rainFlag, now = Date.now() } = {}) {
  const obj = typeof reportDoc.toObject === 'function' ? reportDoc.toObject() : { ...reportDoc };
  if (obj.detection?.breakdown instanceof Map) {
    obj.detection.breakdown = Object.fromEntries(obj.detection.breakdown);
  }
  const effectiveRain =
    typeof rainFlag === 'boolean' ? rainFlag : Boolean(obj.urgency?.rainFlag);

  const liveUrgency = computeLivingUrgency({
    severity: obj.detection.severity,
    trafficFlow: obj.trafficFlow,
    reportCount: obj.reportCount,
    createdAt: obj.createdAt,
    rainFlag: effectiveRain,
    now,
  });

  obj.urgency = liveUrgency;
  obj.urgencyScore = liveUrgency.score;
  obj.urgencyBreakdown = liveUrgency.breakdown;
  return obj;
}
