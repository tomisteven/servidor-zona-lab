import { randomUUID } from 'node:crypto';

import { constants as fileConstants } from 'node:fs';
import { access } from 'node:fs/promises';

import { del, get, put } from '@vercel/blob';

import { AppError } from '../../shared/errors/app-error.js';
import {
  removeStoredFile,
  resolveStoredFilePath,
  sanitizeOriginalName,
  saveUploadedFile,
  validateUploadedFile,
} from './file-validation.js';

const BLOB_FOLDER = 'zona-lab/quotes';

export function isVercelBlobEnabled() {
  return Boolean(
    process.env.BLOB_READ_WRITE_TOKEN ||
    (process.env.VERCEL && (process.env.BLOB_STORE_ID || process.env.VERCEL_OIDC_TOKEN)),
  );
}

export async function saveQuoteFile({ file, allowedMimeTypes, directory }) {
  if (!isVercelBlobEnabled()) {
    if (process.env.VERCEL) {
      throw new AppError({
        message:
          'El almacenamiento de archivos no está configurado. Conectá un Blob store privado en Vercel.',
        statusCode: 503,
        code: 'QUOTE_STORAGE_NOT_CONFIGURED',
      });
    }

    return saveUploadedFile({ file, directory, allowedMimeTypes });
  }

  const detected = validateUploadedFile({ file, allowedMimeTypes });
  const storageKey = `${BLOB_FOLDER}/${randomUUID()}.${detected.extension}`;
  const blob = await put(storageKey, new Blob([file.buffer], { type: detected.mimeType }), {
    access: 'private',
    addRandomSuffix: false,
    contentType: detected.mimeType,
  });

  return {
    storageKey: blob.pathname,
    provider: 'vercel-blob',
    originalName: sanitizeOriginalName(file.originalname),
    mimeType: detected.mimeType,
    sizeBytes: file.buffer.length,
  };
}

export async function deleteQuoteFile({ file, directory }) {
  if (!file) {
    return;
  }

  if (file.provider === 'vercel-blob') {
    await del(file.storageKey).catch(() => {});
    return;
  }

  await removeStoredFile(directory, file.storageKey).catch(() => {});
}

export async function openQuoteFile({ file, directory }) {
  if (file.provider !== 'vercel-blob') {
    const filePath = resolveStoredFilePath(directory, file.storageKey);

    try {
      await access(filePath, fileConstants.R_OK);
    } catch {
      throw new AppError({
        message: 'El archivo ya no está disponible.',
        statusCode: 404,
        code: 'FILE_NOT_FOUND',
      });
    }

    return { filePath };
  }

  const result = await get(file.storageKey, { access: 'private' });

  if (!result || result.statusCode !== 200 || !result.stream) {
    throw new AppError({
      message: 'El archivo ya no está disponible.',
      statusCode: 404,
      code: 'FILE_NOT_FOUND',
    });
  }

  return { stream: result.stream };
}
