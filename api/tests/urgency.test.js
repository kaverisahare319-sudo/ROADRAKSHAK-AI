import assert from 'node:assert/strict';
import test from 'node:test';
import { urgencyConfig } from '../src/config/urgency.config.js';
import { applyLiveUrgencyToReport, computeLivingUrgency } from '../src/services/urgency.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

test('computes Living Urgency Score and explainable breakdown for uncapped case', () => {
  const now = Date.UTC(2026, 11, 15, 12, 0, 0);
  const createdAt = new Date(now - 5 * DAY_MS);

  // Low severity (1 * 0.6) + Medium traffic (2 * 0.4) = 1.4 / 3 * 100 = 46.67 -> Base 47
  // 3 reports -> +10; 5 days open -> +5; rain -> +10 => Total 72
  const res = computeLivingUrgency({
    severity: 'Low',
    trafficFlow: 'Medium',
    reportCount: 3,
    createdAt,
    rainFlag: true,
    now,
  });

  assert.equal(res.components.base, 47);
  assert.equal(res.components.cluster, 10);
  assert.equal(res.components.daysOpen, 5);
  assert.equal(res.components.rainBonus, 10);
  assert.equal(res.score, 72);
  assert.equal(
    res.breakdown,
    'Base 47 + 10 (3 reports) + 5 (5 days open) + 10 (rain) = 72'
  );
});

test('caps Living Urgency Score at 100 and formats prompt example cleanly', () => {
  const now = Date.UTC(2026, 11, 15, 12, 0, 0);
  const createdAt = new Date(now - 6 * DAY_MS);

  const res = computeLivingUrgency({
    severity: 'High',
    trafficFlow: 'High',
    reportCount: 4,
    createdAt,
    rainFlag: true,
    now,
  });

  assert.equal(res.score, 100);
  assert.equal(
    res.breakdown,
    'Base 100 + 15 (4 reports) + 6 (6 days open) + 10 (rain) = 100'
  );
});

test('respects external config weights rather than hard-coded numbers', () => {
  const now = Date.UTC(2026, 11, 15, 12, 0, 0);
  const customConfig = {
    ...urgencyConfig,
    cluster: { radiusMeters: 20, bonusPerExtraReport: 8 },
    weather: { ...urgencyConfig.weather, rainBonus: 15 },
  };

  const res = computeLivingUrgency({
    severity: 'Low',
    trafficFlow: 'Low',
    reportCount: 2,
    createdAt: new Date(now - 2 * DAY_MS),
    rainFlag: true,
    now,
    config: customConfig,
  });

  // Base 33 + 8 (2 reports) + 2 (2 days) + 15 (rain) = 58
  assert.equal(res.score, 58);
});

test('recomputes live aging on read via applyLiveUrgencyToReport', () => {
  const createdAt = new Date(Date.UTC(2026, 11, 1, 0, 0, 0));
  const readNow = createdAt.getTime() + 10 * DAY_MS;

  const doc = {
    reportId: 'RR-TEST-1',
    trafficFlow: 'Low',
    reportCount: 1,
    createdAt,
    detection: { severity: 'Medium', defectType: 'Pothole', breakdown: new Map() },
    urgency: { score: 47, rainFlag: false },
  };

  const live = applyLiveUrgencyToReport(doc, { now: readNow });
  // Medium(2)*0.6 + Low(1)*0.4 = 1.6/3*100 = 53 + 10 days = 63
  assert.equal(live.urgencyScore, 63);
  assert.equal(live.urgency.components.daysOpen, 10);
});
