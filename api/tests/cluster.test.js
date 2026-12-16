import assert from 'node:assert/strict';
import test from 'node:test';
import { findAndMergeCluster } from '../src/services/cluster.service.js';
import { haversineMeters } from '../src/utils/geo.js';

test('haversineMeters accurately measures < 20 m vs > 20 m around Nagpur', () => {
  // ~11 m apart north-south
  const nearDist = haversineMeters(21.1458, 79.0882, 21.1459, 79.0882);
  assert.ok(nearDist > 9 && nearDist < 15, `expected ~11 m, got ${nearDist}`);

  // ~55 m apart north-south
  const farDist = haversineMeters(21.1458, 79.0882, 21.1463, 79.0882);
  assert.ok(farDist > 50 && farDist < 65, `expected ~55 m, got ${farDist}`);
});

test('findAndMergeCluster merges open hazard within 20 m of same defect family atomically', async () => {
  const calls = { aggregatePipeline: null, findOneAndUpdateArgs: null, findByIdAndUpdateArgs: null };

  const fakeDoc = {
    _id: '507f1f77bcf86cd799439011',
    reportId: 'RR-NGP-1001',
    clusterId: 'CL-NGP-1001',
    status: 'Reported',
    trafficFlow: 'Medium',
    reportCount: 2,
    createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    detection: { defectType: 'Pothole', severity: 'Medium' },
    distanceMeters: 11.42,
  };

  const MockReportModel = {
    async aggregate(pipeline) {
      calls.aggregatePipeline = pipeline;
      return [fakeDoc];
    },
    async findOneAndUpdate(filter, update, opts) {
      calls.findOneAndUpdateArgs = { filter, update, opts };
      return { ...fakeDoc, reportCount: 3 };
    },
    async findByIdAndUpdate(id, update, opts) {
      calls.findByIdAndUpdateArgs = { id, update, opts };
      return { ...fakeDoc, reportCount: 3, urgency: update.$set.urgency };
    },
  };

  const result = await findAndMergeCluster({
    lng: 79.0882,
    lat: 21.1459,
    defectType: 'Pothole',
    rainFlag: true,
    ReportModel: MockReportModel,
  });

  // Verify $geoNear query enforces 20 m maxDistance, open status, and same defect family
  const geoNearStage = calls.aggregatePipeline[0].$geoNear;
  assert.equal(geoNearStage.maxDistance, 20);
  assert.equal(geoNearStage.spherical, true);
  assert.deepEqual(geoNearStage.query, {
    status: { $ne: 'Fixed' },
    'detection.defectType': 'Pothole',
  });

  // Verify atomic $inc on reportCount
  assert.equal(calls.findOneAndUpdateArgs.update.$inc.reportCount, 1);
  assert.equal(result.merged, true);
  assert.equal(result.report.reportCount, 3);
  assert.equal(result.distanceMeters, 11.4);
  assert.match(result.mergeNotice, /Merged into existing hazard RR-NGP-1001/);
  // Medium(2)*0.6 + Medium(2)*0.4 = 67 + 10 (3 reports) + 3 (3 days) + 10 (rain) = 90
  assert.equal(result.report.urgency.score, 90);
});

test('findAndMergeCluster does not merge when no open hazard exists within 20 m', async () => {
  const MockReportModel = {
    async aggregate() {
      return [];
    },
  };

  const result = await findAndMergeCluster({
    lng: 79.09,
    lat: 21.15,
    defectType: 'Longitudinal Crack',
    ReportModel: MockReportModel,
  });

  assert.equal(result.merged, false);
  assert.equal(result.report, null);
  assert.equal(result.mergeNotice, null);
});
