import { runWhenIdle } from '~/shared/utils';

const CAROUSEL_PREWARM_TIMEOUT = 1200;

/** Prewarms on idle/intent, then initializes on proximity or interaction. */
export function initCarouselWithPrewarm(carouselRoot: HTMLElement): () => void {
  let modulePromise: Promise<typeof import('./runtime') | undefined> | undefined;
  let initializing = false;
  let disposed = false;
  let runtime: typeof import('./runtime') | undefined;
  let observer: IntersectionObserver | null = null;

  const load = () => {
    modulePromise ??= import('./runtime').catch((error) => {
      modulePromise = undefined;
      console.error('[carousel] Module load failed:', error);
      return undefined;
    });
    return modulePromise;
  };

  const prewarm = () => {
    if (!disposed) void load();
  };

  const stopWatching = () => {
    cancelPrewarm();
    observer?.disconnect();
    observer = null;
    carouselRoot.removeEventListener('pointermove', prewarm);
    carouselRoot.removeEventListener('touchstart', prewarm);
  };

  const initialize = () => {
    if (disposed || initializing) return;
    initializing = true;
    stopWatching();
    void load().then((mod) => {
      if (!mod) {
        initializing = false;
        return;
      }
      if (disposed || !carouselRoot.isConnected) return;
      runtime = mod;
      carouselRoot.removeEventListener('pointerenter', initialize);
      carouselRoot.removeEventListener('focusin', initialize);
      mod.initFeaturedMediaCarousels([carouselRoot]);
    }).catch((error) => {
      console.error('[carousel] Initialization failed:', error);
    });
  };

  const cancelPrewarm = runWhenIdle(prewarm, { timeout: CAROUSEL_PREWARM_TIMEOUT });
  carouselRoot.addEventListener('pointermove', prewarm, { once: true, passive: true });
  carouselRoot.addEventListener('touchstart', prewarm, { once: true, passive: true });
  carouselRoot.addEventListener('pointerenter', initialize, { passive: true });
  carouselRoot.addEventListener('focusin', initialize);

  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver((entries) => {
      if (!observer || !entries.some((entry) => entry.isIntersecting)) {
        return;
      }

      initialize();
    }, { rootMargin: '100px 0px' });

    observer.observe(carouselRoot);
  } else {
    initialize();
  }

  return () => {
    disposed = true;
    stopWatching();
    carouselRoot.removeEventListener('pointerenter', initialize);
    carouselRoot.removeEventListener('focusin', initialize);
    runtime?.destroyFeaturedMediaCarousel(carouselRoot);
    runtime = undefined;
  };
}
