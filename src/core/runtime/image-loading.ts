/** Self-contained so the inline bootstrap can reveal images without any module. */
export function initImageLoading(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('[data-image-frame]').forEach((frame) => {
    const image = frame.querySelector('img');
    const placeholder = frame.querySelector<HTMLElement>('[data-image-placeholder]');
    if (!image || !placeholder || frame.dataset.imageState) return;

    let decoding = false;
    const settle = (state: 'loaded' | 'error'): void => {
      if (frame.dataset.imageState !== 'loading') return;
      frame.dataset.imageState = state;
      placeholder.hidden = true;
      image.removeEventListener('load', loaded);
      image.removeEventListener('error', failed);
    };
    const loaded = (): void => {
      if (decoding || frame.dataset.imageState !== 'loading') return;
      decoding = true;
      void image.decode().then(() => settle('loaded'), () => settle('error'));
    };
    const failed = (): void => settle('error');
    frame.dataset.imageState = 'loading';
    placeholder.hidden = false;
    image.addEventListener('load', loaded);
    image.addEventListener('error', failed);

    if (image.complete) {
      if (image.naturalWidth > 0) loaded();
      else failed();
    }
  });
}

/**
 * Runs before image markup; starts decode listeners and viewport gating without
 * waiting for module downloads. Blocked scripts leave native images visible.
 */
export const imageViewportBootstrap = `(() => {
  const initialize = ${initImageLoading.toString()};
  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute('data-image-visible', '');
        observer.unobserve(entry.target);
      }
    })
    : null;
  const start = () => {
    initialize(document);
    if (observer) {
      document.querySelectorAll('[data-image-frame]').forEach((frame) => observer.observe(frame));
    }
  };
  if (observer) document.documentElement.setAttribute('data-image-viewport', '');
  if (document.readyState === 'loading') {
    document.addEventListener('readystatechange', start, { once: true });
  } else {
    start();
  }
})();`;
