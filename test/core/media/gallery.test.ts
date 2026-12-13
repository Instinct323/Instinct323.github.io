import { describe, expect, it, vi } from 'vitest';
import { loadMediaTreeFromGallery } from '~/data/gallery';
import { loadContentImageResolved } from '~/core/media/image';
import type { ContentImageOptions } from '~/core/media/types';

vi.mock('~/core/content/astro-adapter/images', () => ({
  CONTENT_IMAGE_MODULES: Object.fromEntries([
    'photography/2-travel/10-Zoo/1.jpg',
    'about/avatar.jpg',
    'photography/0-collection/10.jpg',
    'photography/2-travel/2-City/2.jpg',
    'photography/0-collection/2.jpg',
    'photography/2-travel/2-City/1.jpg',
  ].map((path) => [`../../../../content/${path}`, {
    default: { src: `/${path}`, width: 1000, height: 750, format: 'jpg' },
  }])),
}));

describe('gallery grouping', () => {
  it('preserves natural category, album and image order and excludes other content', async () => {
    const grid = { columns: { desktop: 3, mobile: 2 }, gap: '1rem' };
    const options = { format: 'webp', quality: 95, sizes: '33.33vw', widths: [480] };
    const loadImage = vi.fn(loadContentImageResolved);
    const tree = await loadMediaTreeFromGallery(grid, options, loadImage);
    expect(tree.grid).toEqual(grid);
    expect(tree.categories.map((category) => category.id)).toEqual(['collection', 'travel']);
    const [collection, travel] = tree.categories;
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

  it('preserves loader options and custom alt text while assigning the album', async () => {
    const grid = { columns: { desktop: 3, mobile: 2 }, gap: '1rem' };
    const options = { format: 'webp', quality: 95, sizes: '33.33vw', widths: [480] };
    const loadImage = vi.fn((path: string, receivedOptions: ContentImageOptions) => {
      if (path !== 'photography/2-travel/2-City/1.jpg') return null;
      return { ...loadContentImageResolved(path, receivedOptions), alt: 'Custom description' };
    });

    const tree = await loadMediaTreeFromGallery(grid, options, loadImage);
    expect(tree.categories).toHaveLength(1);
    expect(tree.categories[0].images).toEqual([]);
    expect(tree.categories[0].albums?.[0].images[0]).toMatchObject({
      alt: 'Custom description',
      album: 'City',
    });
    expect(tree.grid.columns).toBe(grid.columns);
    for (const [, receivedOptions] of loadImage.mock.calls) {
      expect(receivedOptions).toBe(options);
    }
  });

  it('returns an empty tree when the loader skips every image', async () => {
    const grid = { columns: { desktop: 3, mobile: 2 }, gap: '1rem' };
    const options = { format: 'webp', quality: 95, sizes: '33.33vw', widths: [480] };
    const tree = await loadMediaTreeFromGallery(grid, options, () => null);

    expect(tree).toEqual({ categories: [], grid });
  });
});
