import { initCarouselWithPrewarm } from './prewarm';

export function initFeaturedMediaCarousel(): void {
  const carouselRoot = document.querySelector('.home-carousel');
  if (carouselRoot instanceof HTMLElement) {
    initCarouselWithPrewarm(carouselRoot);
  }
}
