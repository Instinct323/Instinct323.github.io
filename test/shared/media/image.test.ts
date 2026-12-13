import { describe, expect, it, vi } from 'vitest';
import { loadContentImageResolved } from '~/shared/media/image';

vi.mock('~/shared/media/sources', () => ({
  CONTENT_IMAGE_MODULES: {
    '/content/about/avatar.jpg': {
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

  it('fails when an image has no matching source metadata', () => {
    expect(() => loadContentImageResolved('photography/missing.jpg', options))
      .toThrow('no image metadata matched path: photography/missing.jpg');
  });
});
