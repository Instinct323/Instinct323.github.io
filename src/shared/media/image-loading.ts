/** Self-contained so the inline bootstrap can reveal images without any module. */
export function initImageLoading(root: ParentNode): () => void {
  const cleanups: (() => void)[] = [];
  root.querySelectorAll<HTMLElement>('[data-image-frame]').forEach((frame) => {
    const image = frame.querySelector('img');
    const placeholder = frame.querySelector<HTMLElement>('[data-image-placeholder]');
    if (!image || !placeholder || frame.dataset.imageState) return;

    let decoding: { source: string } | undefined;
    let disposed = false;
    const settle = (state: 'loaded' | 'error'): void => {
      if (disposed || frame.dataset.imageState !== 'loading') return;
      frame.dataset.imageState = state;
      placeholder.hidden = true;
      decoding = undefined;
      // A responsive request can reject decode before currentSrc changes.
      if (state === 'loaded') {
        image.removeEventListener('load', loaded);
        image.removeEventListener('error', failed);
      }
    };
    const loaded = (): void => {
      const source = image.currentSrc || image.src;
      if (disposed || decoding?.source === source || frame.dataset.imageState === 'loaded') return;
      const request = { source };
      decoding = request;
      frame.dataset.imageState = 'loading';
      placeholder.hidden = false;
      const decoded = (state: 'loaded' | 'error'): void => {
        if (decoding !== request || (image.currentSrc || image.src) !== source) return;
        settle(state);
      };
      void image.decode().then(() => decoded('loaded'), () => decoded('error'));
    };
    const failed = (): void => settle('error');
    frame.dataset.imageState = 'loading';
    placeholder.hidden = false;
    image.addEventListener('load', loaded);
    image.addEventListener('error', failed);
    cleanups.push(() => {
      disposed = true;
      image.removeEventListener('load', loaded);
      image.removeEventListener('error', failed);
      if (frame.dataset.imageState === 'loading') delete frame.dataset.imageState;
    });

    if (image.complete) {
      if (image.naturalWidth > 0) loaded();
      else failed();
    }
  });
  return () => cleanups.forEach((cleanup) => cleanup());
}

/**
 * Runs before image markup; starts decode listeners and viewport gating without
 * waiting for module downloads. Blocked scripts leave native images visible.
 */
export const imageViewportBootstrap = `(() => {
  const initialize = ${initImageLoading.toString()};
  let cleanupImages;
  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute('data-image-visible', '');
        observer.unobserve(entry.target);
      }
    }, { rootMargin: '80px 0px' })
    : null;
  const start = () => {
    cleanupImages = initialize(document);
    if (observer) {
      document.querySelectorAll('[data-image-frame]').forEach((frame) => {
        if (frame.querySelector('img[loading="lazy"]')) observer.observe(frame);
      });
    }
  };
  document.addEventListener('astro:before-swap', () => {
    cleanupImages?.();
    cleanupImages = undefined;
    observer?.disconnect();
    document.documentElement.removeAttribute('data-image-viewport');
  }, { once: true });
  if (observer) document.documentElement.setAttribute('data-image-viewport', '');
  if (document.readyState === 'loading') {
    document.addEventListener('readystatechange', start, { once: true });
  } else {
    start();
  }
})();`;
