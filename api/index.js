import mongoose from 'mongoose';

import { connectDatabase } from '../src/config/database.js';
import env from '../src/config/env.js';
import { createRuntime } from '../src/runtime.js';
import { createLogger } from '../src/shared/logger.js';

const logger = createLogger({ level: env.logLevel });
let appPromise = null;
let databasePromise = null;

async function ensureDatabase() {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (!databasePromise) {
    databasePromise = connectDatabase(env.mongodbUri).finally(() => {
      databasePromise = null;
    });
  }

  await databasePromise;
}

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const runtime = await createRuntime({
        logger,
        storageRoot: env.storageRoot || '/tmp/zona-lab',
      });

      return runtime.app;
    })().catch((error) => {
      appPromise = null;
      throw error;
    });
  }

  return appPromise;
}

export default async function handler(request, response) {
  // Vercel reescribe /uploads/* a /api/files/*; Express espera la ruta original.
  if (typeof request.url === 'string' && request.url.startsWith('/api/files/')) {
    request.url = request.url.replace(/^\/api\/files/, '/uploads');
  }

  try {
    await ensureDatabase();

    const app = await getApp();

    app(request, response);
  } catch (error) {
    logger.error({ err: error }, 'vercel_invocation_failed');

    if (!response.headersSent) {
      response.status(500).json({
        error: {
          code: 'SERVER_ERROR',
          message: 'Error interno del servidor.',
        },
      });
    }
  }
}
