import { describe, expect, it } from 'vitest';
import {
  computeCarouselInferredWidths,
  createCarouselSizesString,
  type HomeContentWidth,
} from '~/features/home/home';

const slideWidth = { desktop: '100%', tablet: '100%', mobile: '100%' };

describe('home carousel container sizing', () => {
  it.each([
    ['compact', [721, 722, 707]],
    ['standard', [721, 963, 1088]],
    ['wide', [721, 963, 1216]],
  ] as const)('uses actual CSS padding, width caps, and breakpoints for %s', (contentWidth, widths) => {
    expect(computeCarouselInferredWidths(slideWidth, contentWidth)).toEqual(widths);
  });

  it.each(['compact', 'standard', 'wide'] as const)(
    'uses the configured %s container cap in sizes',
    (contentWidth: HomeContentWidth) => {
      const cap = { compact: 768, standard: 1152, wide: 1280 }[contentWidth];
      const size = `calc(min(100vw, ${cap}px) - clamp(32px, 6vw, 64px))`;

      expect(createCarouselSizesString(slideWidth, contentWidth)).toBe(
        `(max-width: 767px) ${size}, (max-width: 1024px) ${size}, ${size}`,
      );
    },
  );

  it('derives both outputs from the same normalized fractional percentages', () => {
    const fractional = { desktop: '33.333%', tablet: '50%', mobile: '75%' };
    const original = { ...fractional };

    expect(computeCarouselInferredWidths(fractional, 'standard'))
      .toEqual([541, 482, 363]);
    expect(createCarouselSizesString(fractional, 'standard')).toBe(
      '(max-width: 767px) calc(min(75vw, 864px) - clamp(24px, 4.5vw, 48px)), '
      + '(max-width: 1024px) calc(min(50vw, 576px) - clamp(16px, 3vw, 32px)), '
      + 'calc(min(33.333vw, 383.99616px) - clamp(10.66656px, 1.99998vw, 21.33312px))',
    );
    expect(fractional).toEqual(original);
  });
});
