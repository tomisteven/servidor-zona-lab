import { Router } from 'express';
import { z } from 'zod';

import { validate } from '../../shared/http/validation.js';
import { listAdminGalleryImages, listGalleryImages, saveGalleryItems } from './gallery.service.js';

const galleryQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(120),
});

const galleryItemsSchema = z.object({
  items: z
    .array(
      z.object({
        fileName: z.string().trim().min(1).max(255),
        alt: z.string().trim().max(200).default(''),
        caption: z.string().trim().max(200).default(''),
        hidden: z.boolean().default(false),
      }),
    )
    .max(500),
});

export function createGalleryRouter({ storagePaths, cloudinary = null }) {
  const router = Router();

  router.get('/', async (request, response) => {
    const query = validate(galleryQuerySchema, request.query);
    const result = await listGalleryImages({ storagePaths, cloudinary, ...query });

    response.set('Cache-Control', 'public, max-age=60');
    response.status(200).json(result);
  });

  return router;
}

export function createGalleryAdminRouter({ storagePaths, cloudinary = null }) {
  const router = Router();

  router.get('/', async (_request, response) => {
    const result = await listAdminGalleryImages({ storagePaths, cloudinary });

    response.status(200).json(result);
  });

  router.put('/', async (request, response) => {
    const input = validate(galleryItemsSchema, request.body);
    const result = await saveGalleryItems(input);

    response.status(200).json(result);
  });

  return router;
}
