import path from 'node:path';

import { createApp } from './app.js';
import { getDatabaseStatus } from './config/database.js';
import env from './config/env.js';
import { createStoragePaths } from './config/storage.js';
import { createAdminAuth } from './modules/auth/admin-auth.service.js';
import { createCloudinaryService } from './modules/uploads/cloudinary.service.js';

export async function createRuntime({ logger, redisClient = null, storageRoot } = {}) {
  if (!logger) {
    throw new TypeError('createRuntime requiere un logger.');
  }

  const resolvedStorageRoot =
    storageRoot || env.storageRoot || (process.env.VERCEL ? '/tmp/zona-lab' : undefined);
  const storagePaths = createStoragePaths(resolvedStorageRoot);
  const cloudinary = createCloudinaryService({
    enabled: env.cloudinaryEnabled,
    cloudName: env.cloudinaryCloudName,
    apiKey: env.cloudinaryApiKey,
    apiSecret: env.cloudinaryApiSecret,
    folder: env.cloudinaryFolder,
    manifestPath: path.join(storagePaths.root, 'cloudinary-media.json'),
    logger,
  });

  if (cloudinary.enabled) {
    try {
      const images = await cloudinary.ensureManifest();

      if (images > 0) {
        logger.info({ images }, 'cloudinary_manifest_synced');
      }
    } catch (error) {
      logger.warn({ err: error }, 'cloudinary_manifest_sync_failed');
    }
  }

  const adminAuth = createAdminAuth({
    enabled: env.adminEnabled,
    email: env.adminEmail,
    passwordHash: env.adminPasswordHash,
    sessionSecret: env.sessionSecret,
    secureCookies: env.isProduction,
    sameSite: env.cookieSameSite,
  });
  const app = createApp({
    logger,
    corsOrigins: env.corsOrigins,
    getDatabaseStatus,
    whatsappNumber: env.whatsappNumber,
    adminAuth,
    settingsEncryptionSecret: env.sessionSecret,
    trustProxy: env.trustProxy,
    storageRoot: storagePaths.root,
    cloudinary,
    redisClient,
  });

  return { app, adminAuth, cloudinary, storagePaths };
}
