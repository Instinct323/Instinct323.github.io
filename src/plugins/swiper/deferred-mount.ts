import { initDeferredMountGroupSafely } from '~/core/runtime/deferred-mount-init';

export function initCarouselDeferredMounts(): void {
  initDeferredMountGroupSafely(
    {
      containerSelector: '.home-carousel[data-carousel-lazy-config]',
      configDataKey: 'carouselLazyConfig',
      mountGroup: 'home-carousel-image',
    },
    'carousel',
  );
}
