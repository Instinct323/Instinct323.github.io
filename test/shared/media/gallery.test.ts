import { describe, expect, it, vi } from 'vitest';
import { loadMediaTree, loadMediaTreeFromGallery } from '~/features/photography/gallery/gallery';
import { loadContentImageResolved } from '~/shared/media/image';
import type { ContentImageOptions } from '~/shared/media/types';

vi.mock('~/shared/media/sources', () => ({
  CONTENT_IMAGE_MODULES: {
    ...Object.fromEntries([
      'photography/2-travel/10-Zoo/1.jpg',
      'about/avatar.jpg',
      'photography/0-collection/10.jpg',
      'photography/2-travel/2-City/2.jpg',
      'photography/0-collection/2.jpg',
      'photography/2-travel/2-City/1.jpg',
    ].map((path) => [`/content/${path}`, {
      default: { src: `/${path}`, width: 1000, height: 750, format: 'jpg' },
    }])),
    '/content/photography/0-collection/null.jpg': null,
    '/content/photography/0-collection/primitive.jpg': 'not an image module',
    '/content/photography/0-collection/missing-export.jpg': {},
  },
}));

describe('gallery grouping', () => {
  it('applies the image policy and grid sizes at the photography entry', () => {
    const image = {
      format: 'webp',
      quality: 80,
      widths: { medium: [320, 640, 960], high: [960, 1280, 1920] },
      dprScale: { low: 1, medium: 1.5, high: 2 },
    };
    const grid = { columns: { desktop: 3, mobile: 2 }, gap: '1rem' };
    const original = structuredClone({ image, grid });
    const categories = loadMediaTree(image, grid);

    expect(categories[0].images[0].responsive).toMatchObject({
      format: 'webp',
      quality: 80,
      widths: [960],
      sizes: '(max-width: 767px) 50.00vw, 33.33vw',
    });
    expect({ image, grid }).toEqual(original);
  });

  it('preserves natural category, album and image order and excludes other content and malformed modules', () => {
    const options = { format: 'webp', quality: 95, sizes: '33.33vw', widths: [480] };
    const loadImage = vi.fn(loadContentImageResolved);
    const categories = loadMediaTreeFromGallery(options, loadImage);
    expect(categories.map((category) => category.id)).toEqual(['collection', 'travel']);
    const [collection, travel] = categories;
    expect(collection.images.map((image) => image.path)).toEqual([
      'photography/0-collection/2.jpg',
      'photography/0-collection/10.jpg',
    ]);
    expect(collection).toHaveProperty('albums', undefined);
    expect(travel.albums?.map((album) => album.title)).toEqual(['City', 'Zoo']);
    expect(travel.albums?.[0].images.map((image) => image.path)).toEqual([
      'photography/2-travel/2-City/1.jpg',
      'photography/2-travel/2-City/2.jpg',
    ]);
    expect(travel.albums?.[0].images[0]).toMatchObject({ alt: 'City - 1', album: 'City', width: 1000, height: 750 });
    expect(loadImage.mock.calls.map(([path]) => path)).not.toContain('about/avatar.jpg');
    expect(loadImage).toHaveBeenCalledTimes(5);
  });

  it('preserves loader options and custom alt text while assigning the album', () => {
    const options = { format: 'webp', quality: 95, sizes: '33.33vw', widths: [480] };
    const loadImage = vi.fn((path: string, receivedOptions: ContentImageOptions) => {
      if (path !== 'photography/2-travel/2-City/1.jpg') return null;
      return { ...loadContentImageResolved(path, receivedOptions), alt: 'Custom description' };
    });

    const categories = loadMediaTreeFromGallery(options, loadImage);
    expect(categories).toHaveLength(1);
    expect(categories[0].images).toEqual([]);
    expect(categories[0].albums?.[0].images[0]).toMatchObject({
      alt: 'Custom description',
      album: 'City',
    });
    for (const [, receivedOptions] of loadImage.mock.calls) {
      expect(receivedOptions).toBe(options);
    }
  });

  it('returns no categories when the loader skips every image', () => {
    const options = { format: 'webp', quality: 95, sizes: '33.33vw', widths: [480] };
    const categories = loadMediaTreeFromGallery(options, () => null);

    expect(categories).toEqual([]);
  });
});
