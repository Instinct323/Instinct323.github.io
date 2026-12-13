// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { imageViewportBootstrap, initImageLoading } from '~/shared/media/image-loading';

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function createImage(complete: boolean, naturalWidth: number, decoded = Promise.resolve()) {
  document.body.innerHTML = '<div data-image-frame><div class="image-preview"></div><div data-image-placeholder hidden></div><img src="/photo.webp" width="480" height="320" loading="lazy"></div>';
  const image = document.querySelector('img')!;
  const frame = document.querySelector<HTMLElement>('[data-image-frame]')!;
  const placeholder = document.querySelector<HTMLElement>('[data-image-placeholder]')!;
  const decode = vi.fn(() => decoded);
  Object.defineProperties(image, {
    complete: { configurable: true, value: complete },
    naturalWidth: { configurable: true, value: naturalWidth },
    decode: { configurable: true, value: decode },
  });
  return {
    image,
    decode,
    frame,
    placeholder,
    dispatch: (type: 'load' | 'error') => image.dispatchEvent(new Event(type)),
    expectState(state: 'loading' | 'loaded' | 'error') {
      expect(frame.dataset.imageState).toBe(state);
      expect(placeholder.hidden).toBe(state !== 'loading');
      expect(frame.querySelector('.image-preview')).not.toBeNull();
      expect(frame.querySelector('img')).toBe(image);
      expect(image.getAttribute('src')).toBe('/photo.webp');
    },
  };
}

function setReadyState(state: DocumentReadyState) {
  vi.spyOn(document, 'readyState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('readystatechange'));
}

describe('inline image viewport bootstrap', () => {
  let viewportAttribute: string | null;

  beforeEach(() => {
    viewportAttribute = document.documentElement.getAttribute('data-image-viewport');
    document.documentElement.removeAttribute('data-image-viewport');
    vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');
  });

  afterEach(() => {
    if (viewportAttribute === null) document.documentElement.removeAttribute('data-image-viewport');
    else document.documentElement.setAttribute('data-image-viewport', viewportAttribute);
    vi.unstubAllGlobals();
  });

  it('keeps native markup visible and indicators hidden when scripts do not run', () => {
    const { frame, image, placeholder, decode } = createImage(false, 0);
    expect(document.documentElement.hasAttribute('data-image-viewport')).toBe(false);
    expect(frame.dataset.imageState).toBeUndefined();
    expect(placeholder.hidden).toBe(true);
    expect(image.getAttribute('src')).toBe('/photo.webp');
    expect(decode).not.toHaveBeenCalled();
  });

  it('does not opt into viewport hiding without IntersectionObserver, but still decodes', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const { frame, decode, expectState } = createImage(true, 480);

    new Function(imageViewportBootstrap)();
    setReadyState('interactive');

    expect(document.documentElement.hasAttribute('data-image-viewport')).toBe(false);
    expect(frame.hasAttribute('data-image-visible')).toBe(false);
    expectState('loading');
    expect(decode).toHaveBeenCalledExactlyOnceWith();
    await Promise.resolve();
    expectState('loaded');
  });

  it('initializes at interactive before slow modules or DOMContentLoaded, then observes visible frames', async () => {
    type Notify = (_entries: Pick<IntersectionObserverEntry, 'target' | 'isIntersecting'>[]) => void;
    let notify: Notify;
    const observe = vi.fn((target: HTMLElement) => {
      expect(target.dataset.imageState).toBe('loading');
    });
    const unobserve = vi.fn();
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: Notify, options: IntersectionObserverInit) {
        notify = callback;
        expect(options).toEqual({ rootMargin: '80px 0px' });
      }
      observe = observe;
      unobserve = unobserve;
    });

    new Function(imageViewportBootstrap)();
    const { frame, decode, dispatch, expectState } = createImage(false, 0);
    expect(document.documentElement.hasAttribute('data-image-viewport')).toBe(true);
    expect(observe).not.toHaveBeenCalled();

    setReadyState('interactive');
    expect(observe).toHaveBeenCalledExactlyOnceWith(frame);
    expectState('loading');
    expect(decode).not.toHaveBeenCalled();
    expect(frame.hasAttribute('data-image-visible')).toBe(false);

    notify!([{ target: frame, isIntersecting: false }]);
    expect(frame.hasAttribute('data-image-visible')).toBe(false);
    expect(unobserve).not.toHaveBeenCalled();

    notify!([{ target: frame, isIntersecting: true }]);
    expect(frame.hasAttribute('data-image-visible')).toBe(true);
    expect(unobserve).toHaveBeenCalledExactlyOnceWith(frame);
    dispatch('load');
    expectState('loading');
    await Promise.resolve();
    expectState('loaded');

    setReadyState('complete');
    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(observe).toHaveBeenCalledTimes(1);
  });

  it.each(['interactive', 'complete'] as const)('initializes immediately when readiness is already %s', async (readyState) => {
    setReadyState(readyState);
    vi.stubGlobal('IntersectionObserver', undefined);
    const { decode, expectState } = createImage(true, 480);
    new Function(imageViewportBootstrap)();
    expect(decode).toHaveBeenCalledOnce();
    await Promise.resolve();
    expectState('loaded');
  });

  it('leaves eager requests native while decoding them without observing their frames', async () => {
    const observe = vi.fn();
    vi.stubGlobal('IntersectionObserver', class {
      observe = observe;
    });
    const { frame, image, decode, dispatch, expectState } = createImage(false, 0);
    image.setAttribute('loading', 'eager');
    image.setAttribute('fetchpriority', 'high');
    document.body.insertAdjacentHTML('beforeend', '<div data-image-frame><img src="/next.webp" loading="lazy"></div>');
    const lazyFrame = document.querySelectorAll('[data-image-frame]')[1];

    new Function(imageViewportBootstrap)();
    setReadyState('interactive');

    expect(observe).toHaveBeenCalledExactlyOnceWith(lazyFrame);
    expect(frame.hasAttribute('data-image-visible')).toBe(false);
    expect(image.getAttribute('loading')).toBe('eager');
    expect(image.getAttribute('fetchpriority')).toBe('high');
    expectState('loading');
    dispatch('load');
    expect(decode).toHaveBeenCalledOnce();
    await Promise.resolve();
    expectState('loaded');
  });
});

describe('native image decode enhancement', () => {
  it('waits for decoding before revealing an image or hiding its SVG', async () => {
    const decoded = Promise.withResolvers<void>();
    const { decode, dispatch, expectState } = createImage(false, 0, decoded.promise);

    initImageLoading(document);
    expectState('loading');
    dispatch('load');
    expect(decode).toHaveBeenCalledOnce();
    expectState('loading');

    decoded.resolve();
    await Promise.resolve();
    expectState('loaded');
    dispatch('error');
    expectState('loaded');
  });

  it('decodes cached images and does not register listeners twice', async () => {
    const { image, decode, expectState } = createImage(true, 480);
    const listen = vi.spyOn(image, 'addEventListener');
    initImageLoading(document);
    initImageLoading(document);
    expect(decode).toHaveBeenCalledOnce();
    expect(listen).toHaveBeenCalledTimes(2);
    expectState('loading');
    await Promise.resolve();
    expectState('loaded');
    initImageLoading(document);
    expect(decode).toHaveBeenCalledOnce();
  });

  it.each([false, true])('settles failed images, including cached failures (complete=%s)', (complete) => {
    const { decode, dispatch, expectState } = createImage(complete, 0);
    initImageLoading(document);
    if (!complete) dispatch('error');
    expectState('error');
    expect(decode).not.toHaveBeenCalled();
  });

  it('settles decode rejection without an unhandled promise or stuck SVG', async () => {
    const { expectState } = createImage(true, 480, Promise.reject(new Error('Invalid image data')));
    initImageLoading(document);
    await Promise.resolve();
    expectState('error');
  });

  it.each([
    ['reject', 'before'],
    ['reject', 'after'],
    ['resolve', 'before'],
    ['resolve', 'after'],
  ] as const)('ignores an old decode %s %s the replacement load', async (outcome, timing) => {
    const oldDecode = Promise.withResolvers<void>();
    const newDecode = Promise.withResolvers<void>();
    const { image, decode, dispatch, expectState } = createImage(false, 0, oldDecode.promise);
    let currentSrc = '/photo.webp';
    Object.defineProperty(image, 'currentSrc', { get: () => currentSrc });
    decode.mockReturnValueOnce(oldDecode.promise).mockReturnValueOnce(newDecode.promise);
    initImageLoading(document);
    dispatch('load');

    currentSrc = '/replacement.webp';
    if (timing === 'after') dispatch('load');
    if (outcome === 'reject') oldDecode.reject(new Error('Source changed'));
    else oldDecode.resolve();
    await Promise.resolve();
    expectState('loading');

    if (timing === 'before') dispatch('load');
    expect(decode).toHaveBeenCalledTimes(2);
    newDecode.resolve();
    await Promise.resolve();
    expectState('loaded');
  });

  it.each(['/replacement.webp', '/photo.webp'])('recovers from rejection before currentSrc updates, including returning to %s', async (source) => {
    const oldDecode = Promise.withResolvers<void>();
    const newDecode = Promise.withResolvers<void>();
    const { image, decode, dispatch, expectState } = createImage(false, 0, oldDecode.promise);
    let currentSrc = '/photo.webp';
    Object.defineProperty(image, 'currentSrc', { get: () => currentSrc });
    decode.mockReturnValueOnce(oldDecode.promise).mockReturnValueOnce(newDecode.promise);
    initImageLoading(document);
    dispatch('load');
    oldDecode.reject(new Error('Responsive request changed'));
    await Promise.resolve();
    expectState('error');

    currentSrc = '/replacement.webp';
    currentSrc = source;
    dispatch('load');
    expectState('loading');
    expect(decode).toHaveBeenCalledTimes(2);
    newDecode.resolve();
    await Promise.resolve();
    expectState('loaded');
  });

  it.each(['resolve', 'reject'] as const)('ignores an old decode %s after a same-source retry begins', async (outcome) => {
    const oldDecode = Promise.withResolvers<void>();
    const newDecode = Promise.withResolvers<void>();
    const { decode, dispatch, expectState } = createImage(false, 0, oldDecode.promise);
    decode.mockReturnValueOnce(oldDecode.promise).mockReturnValueOnce(newDecode.promise);
    initImageLoading(document);
    dispatch('load');
    dispatch('error');
    expectState('error');
    dispatch('load');
    expectState('loading');
    expect(decode).toHaveBeenCalledTimes(2);

    if (outcome === 'reject') oldDecode.reject(new Error('Old request failed'));
    else oldDecode.resolve();
    await Promise.resolve();
    expectState('loading');
    newDecode.resolve();
    await Promise.resolve();
    expectState('loaded');
  });

  it('removes recovery listeners when an errored image is cleaned up', async () => {
    const { image, decode, dispatch, expectState } = createImage(true, 480, Promise.reject(new Error('Decode failed')));
    const remove = vi.spyOn(image, 'removeEventListener');
    const cleanup = initImageLoading(document);
    await Promise.resolve();
    expectState('error');
    cleanup();

    expect(remove).toHaveBeenCalledWith('load', expect.any(Function));
    expect(remove).toHaveBeenCalledWith('error', expect.any(Function));
    dispatch('load');
    dispatch('error');
    expect(decode).toHaveBeenCalledOnce();
    expectState('error');
  });

  it.each(['resolve', 'reject'] as const)('ignores pending decode %s after cleanup and reinitialization', async (outcome) => {
    const decoded = Promise.withResolvers<void>();
    const newDecode = Promise.withResolvers<void>();
    const { decode, dispatch, frame, placeholder, expectState } = createImage(false, 0, decoded.promise);
    decode.mockReturnValueOnce(decoded.promise).mockReturnValueOnce(newDecode.promise);
    const cleanup = initImageLoading(document);
    dispatch('load');
    cleanup();

    expect(frame.dataset.imageState).toBeUndefined();
    expect(placeholder.hidden).toBe(false);
    dispatch('load');
    expect(decode).toHaveBeenCalledOnce();
    initImageLoading(document);
    dispatch('load');
    expect(decode).toHaveBeenCalledTimes(2);
    if (outcome === 'reject') decoded.reject(new Error('Disposed request failed'));
    else decoded.resolve();
    await Promise.resolve();
    expectState('loading');
    newDecode.resolve();
    await Promise.resolve();
    expectState('loaded');
  });

  it('ignores duplicate load events and a late decode after a network error', async () => {
    const decoded = Promise.withResolvers<void>();
    const { decode, dispatch, expectState } = createImage(false, 0, decoded.promise);
    initImageLoading(document);
    dispatch('load');
    dispatch('load');
    expect(decode).toHaveBeenCalledOnce();
    dispatch('error');
    decoded.resolve();
    await Promise.resolve();
    expectState('error');
  });

  it('registers both completion listeners before checking cached state', () => {
    const { image } = createImage(true, 0);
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
