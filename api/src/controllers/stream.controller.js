import { sseHub } from '../services/sse.service.js';

export function streamEvents(req, res) {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(
    `event: connected\ndata: ${JSON.stringify({
      message: 'Connected to RoadRakshak AI live authority stream',
      timestamp: new Date().toISOString(),
    })}\n\n`
  );

  const removeClient = sseHub.addClient(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(':heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
      removeClient();
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    removeClient();
    res.end();
  });
}
