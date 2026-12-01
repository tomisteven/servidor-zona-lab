import { Product } from '../catalog/product.model.js';
import { SiteSettings } from '../settings/site-settings.model.js';
import { buildMediaUrl } from '../uploads/media-files.js';
import { listMediaFiles } from '../uploads/media.service.js';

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

function toGalleryItem({ fileName, width, height, createdAt }, altByUrl) {
  const url = buildMediaUrl(fileName);

  return {
    id: fileName,
    url,
    alt: altByUrl.get(url) ?? 'Trabajo personalizado de Zona Lab',
    width: width ?? null,
    height: height ?? null,
    createdAt,
  };
}

export async function listGalleryImages({ storagePaths, cloudinary = null, limit = 120 }) {
  const [products, settings] = await Promise.all([
    Product.find({ deletedAt: null }).select('name imageAlt imageUrl images').lean(),
    SiteSettings.findOne({ key: 'main' }).select('logoUrl').lean(),
  ]);
  const altByUrl = buildAltMap(products);
  const logoUrl = settings?.logoUrl ?? '';
  let files;

  if (cloudinary?.enabled) {
    const resources = await cloudinary.listResources();

    files = resources.map((resource) => {
      const fileName = `${resource.public_id.split('/').pop()}.${resource.format}`;

      return {
        fileName,
        width: resource.width ?? null,
        height: resource.height ?? null,
        createdAt: resource.created_at ?? new Date().toISOString(),
      };
    });
  } else {
    const result = await listMediaFiles({
      directory: storagePaths.media,
      page: 1,
      limit,
    });

    files = result.items;
  }

  const items = files
    .map((file) => toGalleryItem(file, altByUrl))
    .filter((item) => item.url !== logoUrl)
    .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)))
    .slice(0, limit);

  return { items };
}
