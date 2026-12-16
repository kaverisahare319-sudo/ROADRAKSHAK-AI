import { logger } from '../config/logger.js';

class SseHub {
  constructor() {
    this.clients = new Set();
  }

  addClient(res) {
    this.clients.add(res);
    logger.debug({ activeClients: this.clients.size }, 'SSE client connected');
    return () => {
      this.clients.delete(res);
      logger.debug({ activeClients: this.clients.size }, 'SSE client disconnected');
    };
  }

  emit(eventName, payload) {
    const data = JSON.stringify({
      event: eventName,
      timestamp: new Date().toISOString(),
      ...payload,
    });
    const frame = `event: ${eventName}\ndata: ${data}\n\n`;

    for (const res of this.clients) {
      try {
        res.write(frame);
      } catch {
        this.clients.delete(res);
      }
    }
  }
}

export const sseHub = new SseHub();
