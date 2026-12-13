import { describe, expect, it, vi } from 'vitest';
import { loadContentImageResolved } from '~/core/media/image';
import { loadFeaturedSlidesForHomepage } from '~/features/home/featured-slides';

vi.mock('~/core/content/astro-adapter/images', () => ({
  CONTENT_IMAGE_MODULES: {
    '../../../../content/about/avatar.jpg': {
      default: { src: '/avatar.jpg', width: 1000, height: 750, format: 'jpg' },
    },
  },
}));

describe('responsive content image records', () => {
  const options = { format: 'webp', quality: 95, sizes: '220px', widths: [640, 320, 640, 1200] };

  it('deduplicates, sorts and bounds candidate widths without changing source dimensions or input options', () => {
    const image = loadContentImageResolved('about/avatar.jpg', options);
    expect(image.responsive.widths).toEqual([320, 640]);
    expect(image.responsive).toMatchObject({ format: 'webp', quality: 95, sizes: '220px' });
    expect(image).toMatchObject({ width: 1000, height: 750 });
    expect(options.widths).toEqual([640, 320, 640, 1200]);
  });

  it('uses the source width when every requested candidate exceeds it', () => {
    const image = loadContentImageResolved('about/avatar.jpg', { ...options, widths: [1200, 1440] });
    expect(image.responsive.widths).toEqual([1000]);
  });

  it('resolves only selected featured paths and preserves their order and records', async () => {
    const image = loadContentImageResolved('about/avatar.jpg', options);
    const loadImage = vi.fn().mockResolvedValue(image);
    const selected = ['photography/first.jpg', 'photography/second.jpg'];
    const slides = await loadFeaturedSlidesForHomepage(selected, options, loadImage);
    expect(loadImage.mock.calls).toEqual(selected.map((path) => [path, options]));
    expect(slides).toEqual([image, image]);
    expect(slides[0]).toBe(image);
  });

  it('fails when a configured featured image cannot be loaded', async () => {
    await expect(loadFeaturedSlidesForHomepage(['missing.jpg'], options, () => null)).rejects.toThrow('failed to load validated image "missing.jpg"');
  });
});
