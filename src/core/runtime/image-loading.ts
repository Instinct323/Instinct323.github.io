/**
 * Runs inline before the page's image markup. It is independent of module loading,
 * so a failed carousel bundle still leaves native scrolling and image reveals usable.
 * Without this opt-in (including blocked scripts), all real images remain visible.
 */
export const imageViewportBootstrap = `(() => {
  if (!('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.setAttribute('data-image-visible', '');
      observer.unobserve(entry.target);
    }
  });
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-image-frame]').forEach((frame) => observer.observe(frame));
  }, { once: true });
  document.documentElement.setAttribute('data-image-viewport', '');
})();`;

/** Enhances placeholders only; viewport gating is a separate, inline opt-in. */
export function initImageLoading(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('[data-image-frame]').forEach((frame) => {
    const image = frame.querySelector('img');
    const placeholder = frame.querySelector<HTMLElement>('[data-image-placeholder]');
    if (!image || !placeholder || frame.dataset.imageState) return;

    const settle = (state: 'loaded' | 'error'): void => {
      frame.dataset.imageState = state;
      placeholder.hidden = true;
      image.removeEventListener('load', loaded);
      image.removeEventListener('error', failed);
    };
    const loaded = (): void => settle('loaded');
    const failed = (): void => settle('error');
    image.addEventListener('load', loaded);
    image.addEventListener('error', failed);

    if (image.complete) {
      settle(image.naturalWidth > 0 ? 'loaded' : 'error');
    } else {
      frame.dataset.imageState = 'loading';
      placeholder.hidden = false;
    }
  });
}
