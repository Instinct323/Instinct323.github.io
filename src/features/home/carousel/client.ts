import { destroyFeaturedMediaCarousel, initFeaturedMediaCarousels } from './runtime';

/** Mount the current outlet immediately, without waiting for window.load. */
export function mountCarousel(): void {
  const root = document.querySelector<HTMLElement>('.home-carousel');
  if (!root) return;

  initFeaturedMediaCarousels([root]);
  document.addEventListener('astro:before-swap', () => destroyFeaturedMediaCarousel(root), { once: true });
}
