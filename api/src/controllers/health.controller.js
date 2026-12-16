import mongoose from 'mongoose';
import { getAiHealth } from '../services/aiClient.js';
import { sseHub } from '../services/sse.service.js';

export async function getHealth(_req, res) {
  const dbReadyState = mongoose.connection.readyState;
  const dbStatus = dbReadyState === 1 ? 'connected' : 'disconnected';
  const ai = await getAiHealth();

  return res.json({
    status: 'ok',
    service: 'roadrakshak-api',
    timestamp: new Date().toISOString(),
    database: {
      status: dbStatus,
      readyState: dbReadyState,
    },
    aiService: ai,
    sseClients: sseHub.clients.size,
  });
}
