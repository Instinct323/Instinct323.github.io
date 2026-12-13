import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { imageViewportBootstrap, initImageLoading } from '~/core/runtime/image-loading';

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function createImage(complete: boolean, naturalWidth: number) {
  document.body.innerHTML = '<div data-image-frame><div data-image-placeholder hidden></div><img src="/photo.webp" width="480" height="320" loading="lazy"></div>';
  const image = document.querySelector('img')!;
  Object.defineProperties(image, {
    complete: { configurable: true, value: complete },
    naturalWidth: { configurable: true, value: naturalWidth },
  });
  return {
    image,
    frame: document.querySelector<HTMLElement>('[data-image-frame]')!,
    placeholder: document.querySelector<HTMLElement>('[data-image-placeholder]')!,
  };
}

describe('inline image viewport bootstrap', () => {
  let viewportAttribute: string | null;

  beforeEach(() => {
    viewportAttribute = document.documentElement.getAttribute('data-image-viewport');
    document.documentElement.removeAttribute('data-image-viewport');
  });

  afterEach(() => {
    if (viewportAttribute === null) document.documentElement.removeAttribute('data-image-viewport');
    else document.documentElement.setAttribute('data-image-viewport', viewportAttribute);
    vi.unstubAllGlobals();
  });

  it('does not opt into hiding images without IntersectionObserver', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    Reflect.deleteProperty(window, 'IntersectionObserver');
    const { frame, image } = createImage(false, 0);

    new Function(imageViewportBootstrap)();
    document.dispatchEvent(new Event('DOMContentLoaded'));

    expect(document.documentElement.hasAttribute('data-image-viewport')).toBe(false);
    expect(frame.hasAttribute('data-image-visible')).toBe(false);
    expect(image.isConnected).toBe(true);
    expect(image.getAttribute('src')).toBe('/photo.webp');
  });

  it('observes after DOM readiness and reveals only intersecting frames, then stops observing', () => {
    type Notify = (_entries: Pick<IntersectionObserverEntry, 'target' | 'isIntersecting'>[]) => void;
    let notify: Notify;
    const observe = vi.fn();
    const unobserve = vi.fn();
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: Notify) { notify = callback; }
      observe = observe;
      unobserve = unobserve;
    });

    new Function(imageViewportBootstrap)();
    const { frame } = createImage(false, 0);
    expect(document.documentElement.hasAttribute('data-image-viewport')).toBe(true);
    expect(observe).not.toHaveBeenCalled();

    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(observe).toHaveBeenCalledExactlyOnceWith(frame);
    expect(frame.hasAttribute('data-image-visible')).toBe(false);

    notify!([{ target: frame, isIntersecting: false }]);
    expect(frame.hasAttribute('data-image-visible')).toBe(false);
    expect(unobserve).not.toHaveBeenCalled();

    notify!([{ target: frame, isIntersecting: true }]);
    expect(frame.hasAttribute('data-image-visible')).toBe(true);
    expect(unobserve).toHaveBeenCalledExactlyOnceWith(frame);

    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(observe).toHaveBeenCalledTimes(1);
  });
});

describe('native image placeholder enhancement', () => {
  it.each(['load', 'error'])('settles a pending image on %s without replacing its URL or DOM', (event) => {
    const { image, frame, placeholder } = createImage(false, 0);
    initImageLoading(document);
    expect(placeholder.hidden).toBe(false);
    expect(frame.dataset.imageState).toBe('loading');
    image.dispatchEvent(new Event(event));
    expect(placeholder.hidden).toBe(true);
    expect(frame.dataset.imageState).toBe(event === 'load' ? 'loaded' : 'error');
    expect(image.getAttribute('src')).toBe('/photo.webp');
    expect(frame.querySelector('img')).toBe(image);
    image.dispatchEvent(new Event(event === 'load' ? 'error' : 'load'));
    expect(frame.dataset.imageState).toBe(event === 'load' ? 'loaded' : 'error');
  });

  it.each([[400, 'loaded'], [0, 'error']] as const)('settles already complete images with naturalWidth=%s', (width, state) => {
    const { frame, placeholder } = createImage(true, width);
    initImageLoading(document);
    expect(frame.dataset.imageState).toBe(state);
    expect(placeholder.hidden).toBe(true);
    initImageLoading(document);
    expect(frame.dataset.imageState).toBe(state);
  });

  it('registers both completion listeners before checking the cached image state', () => {
    const { image } = createImage(true, 400);
    const listen = vi.spyOn(image, 'addEventListener');
    Object.defineProperty(image, 'complete', {
      get: () => {
        expect(listen).toHaveBeenCalledWith('load', expect.any(Function));
        expect(listen).toHaveBeenCalledWith('error', expect.any(Function));
        return true;
      },
    });
    initImageLoading(document);
  });
});
