// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountCarousel } from '../../../src/features/home/carousel/client';
import { destroyFeaturedMediaCarousel, initFeaturedMediaCarousels } from '../../../src/features/home/carousel/runtime';

vi.mock('../../../src/features/home/carousel/runtime', () => ({
  initFeaturedMediaCarousels: vi.fn(),
  destroyFeaturedMediaCarousel: vi.fn(),
}));

function leavePage() {
  document.dispatchEvent(new Event('astro:before-swap'));
  document.body.innerHTML = '';
}

afterEach(() => {
  leavePage();
  vi.clearAllMocks();
});

describe('carousel lifecycle', () => {
  it('mounts immediately and releases only the outgoing carousel on each visit', () => {
    for (const visit of [1, 2]) {
      document.body.innerHTML = '<div class="home-carousel"></div>';
      const root = document.body.firstElementChild;
      mountCarousel();
      expect(initFeaturedMediaCarousels).toHaveBeenNthCalledWith(visit, [root]);
      leavePage();
      expect(destroyFeaturedMediaCarousel).toHaveBeenNthCalledWith(visit, root);
      expect(destroyFeaturedMediaCarousel).toHaveBeenCalledTimes(visit);
    }
  });

  it('skips outlets without a carousel', () => {
    mountCarousel();
    leavePage();
    expect(initFeaturedMediaCarousels).not.toHaveBeenCalled();
    expect(destroyFeaturedMediaCarousel).not.toHaveBeenCalled();
  });
});
