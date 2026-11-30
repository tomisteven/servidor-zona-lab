import { createClient } from 'redis';

import { connectDatabase, disconnectDatabase } from './config/database.js';
import env from './config/env.js';
import { createRuntime } from './runtime.js';
import { createLogger } from './shared/logger.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const logger = createLogger({ level: env.logLevel });
let httpServer = null;
let redisClient = null;
let shuttingDown = false;

async function connectRedis() {
  if (!env.redisUrl) {
    return null;
  }

  const client = createClient({
    url: env.redisUrl,
    socket: {
      connectTimeout: 5000,
      reconnectStrategy(retries) {
        return retries >= 3 ? false : Math.min(500 * 2 ** retries, 3000);
      },
    },
  });
  let lastErrorLogAt = 0;

  client.on('error', (error) => {
    const now = Date.now();

    if (now - lastErrorLogAt > 60_000) {
      lastErrorLogAt = now;
      logger.warn({ err: error }, 'redis_error');
    }
  });
  client.on('end', () => logger.warn('redis_connection_closed'));

  try {
    await client.connect();
    logger.info('redis_connected');

    return client;
  } catch (error) {
    logger.warn({ err: error }, 'redis_connection_failed');
    await client.disconnect().catch(() => {});

    return null;
  }
}

async function start() {
  await connectDatabase(env.mongodbUri);
  redisClient = await connectRedis();

  const runtime = await createRuntime({ logger, redisClient });

  if (!runtime.adminAuth.enabled) {
    logger.warn('admin_access_disabled');
  }

  httpServer = runtime.app.listen(env.port, () => {
    logger.info({ environment: env.nodeEnv, port: env.port }, 'server_started');
  });
}

function closeHttpServer() {
  if (!httpServer) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    httpServer.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

async function shutdown(signal) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  logger.info({ signal }, 'shutdown_started');

  const timeout = setTimeout(() => {
    logger.error({ timeoutMs: SHUTDOWN_TIMEOUT_MS }, 'shutdown_timeout');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);

  timeout.unref();

  try {
    await closeHttpServer();
    await disconnectDatabase();
    if (redisClient) {
      await redisClient.quit().catch(() => {});
    }
    clearTimeout(timeout);
    logger.info('shutdown_completed');
  } catch (error) {
    clearTimeout(timeout);
    process.exitCode = 1;
    logger.error({ err: error }, 'shutdown_failed');
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    void shutdown(signal);
  });
}

start().catch(async (error) => {
  logger.fatal({ err: error }, 'server_start_failed');
  process.exitCode = 1;

  try {
    await disconnectDatabase();
  } catch (disconnectError) {
    logger.error({ err: disconnectError }, 'database_disconnect_failed');
  }
});
