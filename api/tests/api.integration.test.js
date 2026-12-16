import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { signAuthToken } from '../src/middleware/auth.js';
import { CameraSession } from '../src/models/CameraSession.js';
import { Notification } from '../src/models/Notification.js';
import { Report } from '../src/models/Report.js';
import { StatusHistory } from '../src/models/StatusHistory.js';
import { analyzeImage, mapDefectType, mergeBreakdownToFourClasses } from '../src/services/aiClient.js';

const app = createApp();

test('maps 5 AI classes into 4 API defect types and merges breakdown', () => {
  assert.equal(mapDefectType('Alligator Crack'), 'Alligator/Transverse Crack');
  assert.equal(mapDefectType('Transverse Crack'), 'Alligator/Transverse Crack');
  assert.equal(mapDefectType('Pothole'), 'Pothole');

  const merged = mergeBreakdownToFourClasses({
    Pothole: 0.4,
    'Longitudinal Crack': 0.1,
    'Alligator Crack': 0.25,
    'Transverse Crack': 0.15,
    'Surface Deterioration': 0.1,
  });
  assert.equal(merged['Alligator/Transverse Crack'], 0.4);
});

test('returns consistent Zod error envelope on invalid login input', async () => {
  const res = await request(app).post('/api/auth/login').send({
    email: 'not-an-email',
    password: '',
  });

  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  assert.ok(Array.isArray(res.body.error.details));
});

test('enforces JWT role authorization on PATCH /api/reports/:id/status', async () => {
  const noAuthRes = await request(app)
    .patch('/api/reports/RR-NGP-1001/status')
    .send({ status: 'Verified' });
  assert.equal(noAuthRes.status, 401);
  assert.equal(noAuthRes.body.error.code, 'UNAUTHORIZED');

  const citizenToken = signAuthToken({
    id: '507f1f77bcf86cd799439099',
    email: 'citizen@roadrakshak.in',
    role: 'citizen',
    name: 'Citizen',
  });

  const citizenRes = await request(app)
    .patch('/api/reports/RR-NGP-1001/status')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({ status: 'Verified' });
  assert.equal(citizenRes.status, 403);
  assert.equal(citizenRes.body.error.code, 'FORBIDDEN');
});

test('weather endpoint validates lat/lng and supports demo rain override toggle', async () => {
  const badRes = await request(app).get('/api/weather?lat=999&lng=79');
  assert.equal(badRes.status, 400);
  assert.equal(badRes.body.error.code, 'VALIDATION_ERROR');

  const toggleRes = await request(app).post('/api/weather/override').send({ enabled: true });
  assert.equal(toggleRes.status, 200);
  assert.equal(toggleRes.body.rainOverride, true);

  const weatherRes = await request(app).get('/api/weather?lat=21.1458&lng=79.0882');
  assert.equal(weatherRes.status, 200);
  assert.equal(weatherRes.body.rainForecast, true);
  assert.equal(weatherRes.body.manualOverride, true);

  await request(app).post('/api/weather/override').send({ enabled: false });
});

test('aiClient retries once and fails gracefully with 503 when AI service is down', async () => {
  const originalFetch = globalThis.fetch;
  let attempts = 0;
  globalThis.fetch = async () => {
    attempts += 1;
    throw new Error('ECONNREFUSED');
  };

  try {
    await assert.rejects(
      () => analyzeImage(Buffer.from([1, 2, 3]), 'test.jpg', 'image/jpeg'),
      (err) => err.statusCode === 503 && err.code === 'AI_SERVICE_UNAVAILABLE'
    );
    assert.equal(attempts, 2, 'should try once and retry once');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('POST /api/detect/frame drops stale frames using CameraSession without saving reports', async () => {
  const origFindOne = CameraSession.findOne;
  const origUpdateOne = CameraSession.updateOne;
  let droppedIncremented = false;

  CameraSession.findOne = async () => ({
    _id: 'sess-obj-1',
    sessionId: 'sess-live-1',
    cameraId: 'dashcam-01',
    lastFrameTimestamp: 5000,
  });
  CameraSession.updateOne = async (_q, upd) => {
    if (upd.$inc?.framesDropped === 1) droppedIncremented = true;
    return { modifiedCount: 1 };
  };

  try {
    // Minimal valid 1x1 JPEG header/bytes won't reach AI because frameTimestamp <= 5000 drops early
    const res = await request(app)
      .post('/api/detect/frame')
      .field('sessionId', 'sess-live-1')
      .field('cameraId', 'dashcam-01')
      .field('frameTimestamp', '4000')
      .attach('file', Buffer.from([0xff, 0xd8, 0xff, 0xd9]), {
        filename: 'frame.jpg',
        contentType: 'image/jpeg',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.dropped, true);
    assert.equal(res.body.reason, 'stale_frame');
    assert.equal(droppedIncremented, true);
  } finally {
    CameraSession.findOne = origFindOne;
    CameraSession.updateOne = origUpdateOne;
  }
});

test('GET /api/queue, /api/stats, and /api/hotspots compute live urgency, stats, and 200 m hotspots', async () => {
  const origFind = Report.find;
  const now = Date.now();
  const sampleDocs = [
    {
      reportId: 'RR-Q1',
      clusterId: 'CL-Q1',
      area: 'Sitabuldi',
      status: 'Reported',
      trafficFlow: 'High',
      reportCount: 3,
      location: { type: 'Point', coordinates: [79.0882, 21.1458] },
      detection: { defectType: 'Pothole', severity: 'High', confidence: 0.91 },
      urgency: { score: 90, rainFlag: false },
      imageUrl: '/uploads/originals/q1.jpg',
      thumbnailUrl: '/uploads/thumbnails/q1.jpg',
      createdAt: new Date(now - 5 * 86400000),
    },
    {
      reportId: 'RR-Q2',
      clusterId: 'CL-Q2',
      area: 'Sitabuldi',
      status: 'Verified',
      trafficFlow: 'Low',
      reportCount: 1,
      location: { type: 'Point', coordinates: [79.0885, 21.146] },
      detection: { defectType: 'Longitudinal Crack', severity: 'Low', confidence: 0.78 },
      urgency: { score: 35, rainFlag: false },
      imageUrl: '/uploads/originals/q2.jpg',
      thumbnailUrl: '/uploads/thumbnails/q2.jpg',
      createdAt: new Date(now - 2 * 86400000),
    },
    {
      reportId: 'RR-Q3',
      clusterId: 'CL-Q3',
      area: 'MIHAN',
      status: 'Fixed',
      trafficFlow: 'Medium',
      reportCount: 2,
      location: { type: 'Point', coordinates: [79.0518, 21.0642] },
      detection: { defectType: 'Pothole', severity: 'Medium', confidence: 0.85 },
      urgency: { score: 70, rainFlag: false },
      imageUrl: '/uploads/originals/q3.jpg',
      thumbnailUrl: '/uploads/thumbnails/q3.jpg',
      createdAt: new Date(now - 8 * 86400000),
    },
  ];

  Report.find = (filter = {}) => ({
    lean: async () => {
      if (filter.status?.$ne === 'Fixed') {
        return sampleDocs.filter((d) => d.status !== 'Fixed');
      }
      return sampleDocs;
    },
  });

  try {
    const queueRes = await request(app).get('/api/queue?limit=5');
    assert.equal(queueRes.status, 200);
    assert.equal(queueRes.body.count, 2);
    assert.equal(queueRes.body.items[0].reportId, 'RR-Q1');
    assert.equal(queueRes.body.items[0].rank, 1);

    const statsRes = await request(app).get('/api/stats');
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.body.totalReports, 3);
    assert.equal(statsRes.body.openReports, 2);
    assert.equal(statsRes.body.fixedReports, 1);
    assert.equal(statsRes.body.highPriorityCount, 1);
    assert.equal(statsRes.body.damageDistribution.Pothole, 2);

    const hotspotsRes = await request(app).get('/api/hotspots?minReports=2');
    assert.equal(hotspotsRes.status, 200);
    assert.equal(hotspotsRes.body.gridSizeMeters, 200);
    assert.ok(hotspotsRes.body.count >= 2);
  } finally {
    Report.find = origFind;
  }
});

test('POST /api/reports/:id/verify-repair enforces authority role and records SSIM verification', async () => {
  const citizenToken = signAuthToken({
    id: '507f1f77bcf86cd799439099',
    email: 'citizen@roadrakshak.in',
    role: 'citizen',
    name: 'Citizen',
  });
  const authorityToken = signAuthToken({
    id: '507f1f77bcf86cd799439088',
    email: 'authority@roadrakshak.in',
    role: 'authority',
    name: 'Authority',
  });

  const denied = await request(app)
    .post('/api/reports/RR-NGP-1001/verify-repair')
    .set('Authorization', `Bearer ${citizenToken}`);
  assert.equal(denied.status, 403);

  const origFindOne = Report.findOne;
  const origReadFile = fs.readFile;
  const origFetch = globalThis.fetch;
  const origHistoryCreate = StatusHistory.create;
  const origNotifCreate = Notification.create;

  let savedDoc = null;
  const mockReport = {
    reportId: 'RR-T2-1',
    clusterId: 'CL-T2-1',
    area: 'Sitabuldi',
    status: 'Scheduled',
    trafficFlow: 'High',
    reportCount: 2,
    userId: '507f1f77bcf86cd799439099',
    imageUrl: '/uploads/originals/before-test.jpg',
    thumbnailUrl: '/uploads/thumbnails/before-test.jpg',
    location: { type: 'Point', coordinates: [79.0882, 21.1458] },
    detection: { defectType: 'Pothole', severity: 'High', confidence: 0.9 },
    urgency: { score: 95, rainFlag: false },
    createdAt: new Date(Date.now() - 86400000),
    async save() {
      savedDoc = this;
      return this;
    },
  };

  Report.findOne = async () => mockReport;
  fs.readFile = async () => Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  StatusHistory.create = async (entry) => entry;
  Notification.create = async (n) => n;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      ssimScore: 0.312,
      surfaceChanged: true,
      repaired: true,
      afterDefectType: 'Surface Deterioration',
      afterSeverity: 'Low',
      afterConfidence: 0.35,
      afterBreakdown: {},
      engine: 'simulated',
      modelVersion: 'roadrakshak-yolov8s-rdd2022-v1-simulated',
      inferenceMs: 12.4,
    }),
  });

  try {
    const res = await request(app)
      .post('/api/reports/RR-T2-1/verify-repair')
      .set('Authorization', `Bearer ${authorityToken}`)
      .field('markFixed', 'true')
      .field('notes', 'Cold-mix patch verified')
      .attach('file', Buffer.from([0xff, 0xd8, 0xff, 0xd9]), {
        filename: 'after.jpg',
        contentType: 'image/jpeg',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.verification.ssimScore, 0.312);
    assert.equal(res.body.verification.repaired, true);
    assert.equal(savedDoc.status, 'Fixed');
    assert.equal(savedDoc.repairVerification.ssimScore, 0.312);
  } finally {
    Report.findOne = origFindOne;
    fs.readFile = origReadFile;
    globalThis.fetch = origFetch;
    StatusHistory.create = origHistoryCreate;
    Notification.create = origNotifCreate;
  }
});
