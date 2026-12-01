import { AppError } from '../../shared/errors/app-error.js';
import { Product } from '../catalog/product.model.js';
import { SiteSettings } from '../settings/site-settings.model.js';
import { buildMediaUrl, isMediaFileName } from '../uploads/media-files.js';
import { listMediaFiles } from '../uploads/media.service.js';
import { GalleryItem } from './gallery.model.js';

function buildAltMap(products) {
  const altByUrl = new Map();

  for (const product of products) {
    const alt = product.imageAlt || `${product.name} personalizado`;
    const images = [product.imageUrl, ...(product.images ?? [])].filter(Boolean);

    for (const imageUrl of images) {
      altByUrl.set(imageUrl, alt);
    }
  }

  return altByUrl;
}

async function loadGalleryFiles({ storagePaths, cloudinary }) {
  if (cloudinary?.enabled) {
    const resources = await cloudinary.listResources();

    return resources.map((resource) => ({
      fileName: `${resource.public_id.split('/').pop()}.${resource.format}`,
      width: resource.width ?? null,
      height: resource.height ?? null,
      createdAt: resource.created_at ?? new Date().toISOString(),
    }));
  }

  const result = await listMediaFiles({
    directory: storagePaths.media,
    page: 1,
    limit: 500,
  });

  return result.items;
}

async function loadGalleryContext({ storagePaths, cloudinary }) {
  const [files, products, settings, overrides] = await Promise.all([
    loadGalleryFiles({ storagePaths, cloudinary }),
    Product.find({ deletedAt: null }).select('name imageAlt imageUrl images').lean(),
    SiteSettings.findOne({ key: 'main' }).select('logoUrl').lean(),
    GalleryItem.find({}).lean(),
  ]);
  const altByUrl = buildAltMap(products);
  const overridesByName = new Map(overrides.map((item) => [item.fileName, item]));
  const logoUrl = settings?.logoUrl ?? '';
  const items = files
    .map((file) => {
      const url = buildMediaUrl(file.fileName);
      const override = overridesByName.get(file.fileName);
      const alt = override?.alt || altByUrl.get(url) || 'Trabajo personalizado de Zona Lab';

      return {
        id: file.fileName,
        fileName: file.fileName,
        url,
        alt,
        caption: override?.caption || alt,
        width: file.width ?? null,
        height: file.height ?? null,
        createdAt: file.createdAt,
        order: override?.order ?? Number.MAX_SAFE_INTEGER,
        hidden: Boolean(override?.hidden),
      };
    })
    .filter((item) => item.url !== logoUrl);
  const sorted = items.sort((left, right) => {
    if (left.order !== right.order) {
      return left.order - right.order;
    }

    return String(right.createdAt).localeCompare(String(left.createdAt));
  });

  return sorted;
}

export async function listGalleryImages({ storagePaths, cloudinary = null, limit = 120 }) {
  const items = await loadGalleryContext({ storagePaths, cloudinary });

  return {
    items: items
      .filter((item) => !item.hidden)
      .slice(0, limit)
      .map((item) => ({
        id: item.id,
        url: item.url,
        alt: item.alt,
        caption: item.caption,
        width: item.width,
        height: item.height,
        createdAt: item.createdAt,
      })),
  };
}

export async function listAdminGalleryImages({ storagePaths, cloudinary = null }) {
  return { items: await loadGalleryContext({ storagePaths, cloudinary }) };
}

export async function saveGalleryItems({ items = [] }) {
  const invalidItem = items.find((item) => !isMediaFileName(item.fileName));

  if (invalidItem) {
    throw new AppError({
      message: 'La galería contiene un archivo inválido.',
      statusCode: 400,
      code: 'INVALID_GALLERY_FILE',
    });
  }

  if (items.length > 0) {
    await GalleryItem.bulkWrite(
      items.map((item, index) => ({
        updateOne: {
          filter: { fileName: item.fileName },
          update: {
            $set: {
              alt: String(item.alt ?? '').trim(),
              caption: String(item.caption ?? '').trim(),
              hidden: Boolean(item.hidden),
              order: index,
            },
          },
          upsert: true,
        },
      })),
    );
  }

  return { saved: items.length };
}
