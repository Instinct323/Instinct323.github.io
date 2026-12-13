import { describe, expect, it, vi } from 'vitest';
import { computeHomeImageOptions, loadFeaturedSlides } from '~/features/home/home';
import type { HomePageFeaturedMediaConfig } from '~/shared/config/home';
import type { ImagePolicy } from '~/shared/media/types';
import { mediumImageOptions } from '~/shared/media/sizing';

vi.mock('~/shared/media/sources', () => ({
  CONTENT_IMAGE_MODULES: {
    '/content/photography/first.jpg': {
      default: { src: '/first.jpg', width: 1600, height: 1200, format: 'jpg' },
    },
    '/content/photography/second.jpg': {
      default: { src: '/second.jpg', width: 1600, height: 1200, format: 'jpg' },
    },
  },
}));

const image: ImagePolicy = {
  format: 'webp',
  quality: 80,
  widths: { medium: [320, 640, 960], high: [960, 1280, 1920] },
  dprScale: { low: 1, medium: 1.5, high: 2 },
};
const featuredMedia: HomePageFeaturedMediaConfig = {
  items: ['first.jpg', 'second.jpg'],
  carousel: {
    ariaLabel: 'Featured photos',
    prevButtonAriaLabel: 'Previous',
    nextButtonAriaLabel: 'Next',
    emptyText: 'No photos',
    showNavigationArrows: true,
    showIndicator: true,
    counterPadLength: 2,
    visual: {
      spaceBetween: 24,
      inactiveOpacity: 0.5,
      slideWidth: { desktop: '50%', tablet: '60%', mobile: '90%' },
    },
  },
};
const slideWidth = featuredMedia.carousel.visual.slideWidth;

describe('homepage media consumption', () => {
  it('loads only featured photography paths synchronously in configuration order', () => {
    const original = structuredClone({ image, featuredMedia });
    const slides = loadFeaturedSlides(image, featuredMedia, 'standard');

    expect(slides.map(record => record.path)).toEqual(['photography/first.jpg', 'photography/second.jpg']);
    expect(slides.map(record => record.source.src)).toEqual(['/first.jpg', '/second.jpg']);
    expect(slides[0].responsive).toMatchObject({
      format: 'webp',
      quality: 80,
      widths: [320, 640, 960],
      sizes: '(max-width: 767px) calc(min(90vw, 1036.8px) - clamp(28.8px, 5.4vw, 57.6px)), '
        + '(max-width: 1024px) calc(min(60vw, 691.2px) - clamp(19.2px, 3.6vw, 38.4px)), '
        + 'calc(min(50vw, 576px) - clamp(16px, 3vw, 32px))',
    });
    expect({ image, featuredMedia }).toEqual(original);
  });

  it('changes candidate selection with slide widths while preserving quality', () => {
    const options = computeHomeImageOptions(image, { desktop: '20%', tablet: '20%', mobile: '20%' }, 'standard');

    expect(options.widths).toEqual([320, 640]);
    expect(options.quality).toBe(80);
    expect(options.sizes).toContain('min(20vw, 230.4px)');
  });

  it('retains smaller home candidates rather than only the medium bucket', () => {
    const policy = { ...image, widths: { ...image.widths, medium: [480, 720] } };

    expect(computeHomeImageOptions(policy, slideWidth, 'standard').widths).toEqual([480, 720]);
    expect(mediumImageOptions(policy, [500], '500px').widths).toEqual([720]);
  });

  it.each([
    ['compact', 1200],
    ['standard', 2000],
    ['wide', 2000],
  ] as const)('covers the largest %s container at the configured DPR', (contentWidth, expectedWidth) => {
    const policy = {
      ...image,
      widths: { ...image.widths, medium: [320, 640, 960, 1200, 1600, 2000] },
    };
    const options = computeHomeImageOptions(policy, { desktop: '100%', tablet: '100%', mobile: '100%' }, contentWidth);

    expect(options.widths).toEqual(policy.widths.medium.filter(width => width <= expectedWidth));
    expect(options.widths?.at(-1)).toBe(expectedWidth);
  });

  it('preserves missing-asset failures at the homepage entry', () => {
    expect(() => loadFeaturedSlides(image, { ...featuredMedia, items: ['missing.jpg'] }, 'standard'))
      .toThrow('no image metadata matched path: photography/missing.jpg');
  });

  it('accepts an empty featured list', () => {
    expect(loadFeaturedSlides(image, { ...featuredMedia, items: [] }, 'standard')).toEqual([]);
  });
});
