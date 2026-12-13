import { initCarouselWithPrewarm } from './prewarm';

let cleanup: (() => void) | undefined;

export function initFeaturedMediaCarousel(): void {
  cleanup?.();
  cleanup = undefined;
  const carouselRoot = document.querySelector('.home-carousel');
  if (carouselRoot instanceof HTMLElement) {
    cleanup = initCarouselWithPrewarm(carouselRoot);
  }
}

export function destroyFeaturedMediaCarousel(): void {
  cleanup?.();
  cleanup = undefined;
}
