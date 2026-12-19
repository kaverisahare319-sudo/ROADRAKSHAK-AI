import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';
import handler, { app } from '../index.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { startAgingCron } from '../src/jobs/agingCron.js';
import { MediaAsset } from '../src/models/MediaAsset.js';
import { loadMediaBuffer } from '../src/services/image.service.js';

test('Vercel entry point exports a request handler function and Express app', () => {
  assert.equal(typeof handler, 'function');
  assert.equal(typeof app, 'function');
});

test('GET /api/health succeeds via Vercel serverless handler even when MongoDB is disconnected', async () => {
  const origConnect = mongoose.connect;
  mongoose.connect = async () => {
    throw new Error('MongoDB unavailable');
  };

  try {
    const res = await request(handler).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.service, 'roadrakshak-api');
    assert.equal(res.body.database.status, 'disconnected');
  } finally {
    mongoose.connect = origConnect;
    await disconnectDB();
  }
});

test('unknown non-API routes return proper 404 JSON response through serverless handler', async () => {
  const res = await request(handler).get('/unknown-route-check');
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, 'ROUTE_NOT_FOUND');
});

test('unknown /api/* routes return proper 404 JSON response when DB is connected', async () => {
  const origConnect = mongoose.connect;
  const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');

  mongoose.connect = async () => mongoose;
  Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, get: () => 1 });

  try {
    const res = await request(handler).get('/api/does-not-exist');
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'ROUTE_NOT_FOUND');
  } finally {
    mongoose.connect = origConnect;
    if (origReadyState) {
      Object.defineProperty(mongoose.connection, 'readyState', origReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
    await disconnectDB();
  }
});

test('connectDB caches and reuses the MongoDB connection across calls', async () => {
  const origConnect = mongoose.connect;
  const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
  let connectCalls = 0;
  let state = 0;

  mongoose.connect = async () => {
    connectCalls += 1;
    state = 1;
    return mongoose;
  };
  Object.defineProperty(mongoose.connection, 'readyState', {
    configurable: true,
    get: () => state,
  });

  try {
    await connectDB('mongodb://127.0.0.1:27017/test-reuse');
    await connectDB('mongodb://127.0.0.1:27017/test-reuse');
    assert.equal(connectCalls, 1);
  } finally {
    state = 0;
    mongoose.connect = origConnect;
    if (origReadyState) {
      Object.defineProperty(mongoose.connection, 'readyState', origReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
    await disconnectDB();
  }
});

test('startAgingCron skips scheduling on Vercel and avoids duplicate tasks locally', () => {
  const prevVercel = process.env.VERCEL;
  process.env.VERCEL = '1';
  try {
    assert.equal(startAgingCron(), null);
  } finally {
    if (prevVercel === undefined) {
      delete process.env.VERCEL;
    } else {
      process.env.VERCEL = prevVercel;
    }
  }

  const first = startAgingCron();
  const second = startAgingCron();
  assert.ok(first);
  assert.equal(first, second);
  first.stop();
});

test('non-health /api/* route returns 500 DATABASE_CONNECTION_ERROR when MongoDB fails in serverless handler', async () => {
  const origConnect = mongoose.connect;
  mongoose.connect = async () => {
    throw new Error('MongoDB unreachable');
  };

  try {
    const res = await request(handler).get('/api/reports');
    assert.equal(res.status, 500);
    assert.equal(res.body.error.code, 'DATABASE_CONNECTION_ERROR');
  } finally {
    mongoose.connect = origConnect;
    await disconnectDB();
  }
});

test('GET /uploads/* and loadMediaBuffer fall back to MongoDB MediaAsset when file is absent on disk', async () => {
  const origFindOne = MediaAsset.findOne;
  const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
  const fakeBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

  Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, get: () => 1 });
  MediaAsset.findOne = (query) => ({
    lean: async () =>
      query.key === 'originals/serverless-photo.jpg'
        ? { key: query.key, contentType: 'image/jpeg', data: fakeBytes }
        : null,
  });

  try {
    const loaded = await loadMediaBuffer('/uploads/originals/serverless-photo.jpg');
    assert.deepEqual(loaded, fakeBytes);

    const res = await request(app).get('/uploads/originals/serverless-photo.jpg');
    assert.equal(res.status, 200);
    assert.equal(res.headers['content-type'], 'image/jpeg');
    assert.deepEqual(res.body, fakeBytes);
  } finally {
    MediaAsset.findOne = origFindOne;
    if (origReadyState) {
      Object.defineProperty(mongoose.connection, 'readyState', origReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test('GET /api/stream returns text/event-stream headers and connected SSE event', async () => {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const result = await new Promise((resolve, reject) => {
      const req = http.get(`http://127.0.0.1:${port}/api/stream`, (res) => {
        let chunk = '';
        res.on('data', (d) => {
          chunk += d.toString();
          if (chunk.includes('event: connected')) {
            req.destroy();
            resolve({ statusCode: res.statusCode, headers: res.headers, chunk });
          }
        });
      });
      req.on('error', reject);
      setTimeout(() => {
        req.destroy();
        reject(new Error('SSE stream timed out'));
      }, 3000);
    });

    assert.equal(result.statusCode, 200);
    assert.ok(String(result.headers['content-type']).includes('text/event-stream'));
    assert.ok(result.chunk.includes('event: connected'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
