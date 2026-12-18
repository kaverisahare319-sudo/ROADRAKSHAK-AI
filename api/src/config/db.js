import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

const globalCache = globalThis.__roadrakshakMongoose || {
  conn: null,
  promise: null,
  uri: null,
};
globalThis.__roadrakshakMongoose = globalCache;

export async function connectDB(uri = env.mongoUri) {
  if (!uri) {
    throw new Error('MONGO_URI environment variable is required in production');
  }

  if (globalCache.conn && mongoose.connection.readyState === 1 && globalCache.uri === uri) {
    return globalCache.conn;
  }

  if (!globalCache.promise || globalCache.uri !== uri) {
    mongoose.set('strictQuery', true);
    globalCache.uri = uri;
    globalCache.promise = mongoose
      .connect(uri, { maxPoolSize: 10 })
      .then((m) => {
        logger.info(
          { mongoUri: uri.replace(/\/\/([^:]+):([^@]+)@/, '//***:***@') },
          'Connected to MongoDB'
        );
        globalCache.conn = m.connection;
        return m.connection;
      })
      .catch((err) => {
        globalCache.promise = null;
        globalCache.conn = null;
        throw err;
      });
  }

  return globalCache.promise;
}

export async function disconnectDB() {
  globalCache.promise = null;
  globalCache.conn = null;
  globalCache.uri = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('Disconnected from MongoDB');
  }
}
