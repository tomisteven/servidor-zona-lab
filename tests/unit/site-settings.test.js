import assert from 'node:assert/strict';
import test from 'node:test';

import { upgradeCloudinaryVideoQuality } from '../../src/modules/settings/site-settings.service.js';

test('actualiza la calidad de videos de Cloudinary guardados con q_auto', () => {
  assert.equal(
    upgradeCloudinaryVideoQuality(
      'https://res.cloudinary.com/demo/video/upload/q_auto,f_mp4/zona-lab/media/hero.mp4',
    ),
    'https://res.cloudinary.com/demo/video/upload/q_auto:best,f_mp4/zona-lab/media/hero.mp4',
  );
  assert.equal(
    upgradeCloudinaryVideoQuality(
      'https://res.cloudinary.com/demo/video/upload/f_mp4,q_auto/v123/zona-lab/media/hero.mp4',
    ),
    'https://res.cloudinary.com/demo/video/upload/f_mp4,q_auto:best/v123/zona-lab/media/hero.mp4',
  );
});

test('mantiene URLs que ya usan calidad máxima o no son de Cloudinary', () => {
  assert.equal(
    upgradeCloudinaryVideoQuality(
      'https://res.cloudinary.com/demo/video/upload/q_auto:best,f_mp4/zona-lab/media/hero.mp4',
    ),
    'https://res.cloudinary.com/demo/video/upload/q_auto:best,f_mp4/zona-lab/media/hero.mp4',
  );
  assert.equal(upgradeCloudinaryVideoQuality(''), '');
  assert.equal(upgradeCloudinaryVideoQuality(null), '');
  assert.equal(
    upgradeCloudinaryVideoQuality('https://example.com/video.mp4'),
    'https://example.com/video.mp4',
  );
});
