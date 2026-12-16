import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { startAgingCron } from './jobs/agingCron.js';

async function bootstrap() {
  await connectDB();
  const app = createApp();
  const cronTask = startAgingCron();

  const server = app.listen(env.port, () => {
    logger.info(
      { port: env.port, env: env.nodeEnv, aiServiceUrl: env.aiServiceUrl },
      'RoadRakshak API listening'
    );
  });

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Shutting down RoadRakshak API');
    cronTask?.stop();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.fatal({ err }, 'Failed to start RoadRakshak API');
  process.exit(1);
});
