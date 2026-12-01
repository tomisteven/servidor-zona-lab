import express from 'express';
import mongoose from 'mongoose';

import { connectDatabase } from './src/config/database.js';
import env from './src/config/env.js';
import { createRuntime } from './src/runtime.js';
import { createLogger } from './src/shared/logger.js';

const logger = createLogger({ level: env.logLevel });
let runtimePromise = null;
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

async function getRuntime() {
  if (!runtimePromise) {
    runtimePromise = createRuntime({
      logger,
      storageRoot: env.storageRoot || '/tmp/zona-lab',
    }).catch((error) => {
      runtimePromise = null;
      throw error;
    });
  }

  return runtimePromise;
}

const app = express();

app.use((request, response, next) => {
  ensureDatabase()
    .then(() => getRuntime())
    .then((runtime) => runtime.app(request, response, next))
    .catch((error) => {
      logger.error({ err: error }, 'vercel_invocation_failed');

      if (!response.headersSent) {
        response.status(500).json({
          error: {
            code: 'SERVER_ERROR',
            message: 'Error interno del servidor.',
          },
        });
      }
    });
});

export default app;
