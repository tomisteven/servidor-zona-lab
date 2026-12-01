import { Router } from 'express';
import { z } from 'zod';

import { validate } from '../../shared/http/validation.js';
import { listGalleryImages } from './gallery.service.js';

const galleryQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(120),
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
