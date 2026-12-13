// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initCarouselWithPrewarm } from '../../../src/features/home/carousel/client';

const idle = vi.hoisted(() => vi.fn());
vi.mock('../../../src/shared/utils', () => ({ runWhenIdle: idle }));

describe('carousel async lifecycle', () => {
  let root: HTMLElement;
  let resolveImport: () => void;
  let idleCallback: () => void;
  let intersect: IntersectionObserverCallback;
  let dispose: () => void;
  let init: ReturnType<typeof vi.fn>;
  let destroy: ReturnType<typeof vi.fn>;
  let disconnect: ReturnType<typeof vi.fn>;
  let loadModule: ReturnType<typeof vi.fn>;
  let cancelIdle: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    document.body.innerHTML = '';
    root = document.createElement('div');
    document.body.append(root);
    init = vi.fn();
    destroy = vi.fn();
    disconnect = vi.fn();
    cancelIdle = vi.fn();
    const pendingImport = new Promise<void>((resolve) => { resolveImport = resolve; });
    const factory = vi.fn(async () => {
      await pendingImport;
      return { initFeaturedMediaCarousels: init, destroyFeaturedMediaCarousel: destroy };
    });
    loadModule = factory;
    vi.doMock('../../../src/features/home/carousel/runtime', factory);
    idle.mockImplementation((callback: () => void) => {
      idleCallback = callback;
      return cancelIdle;
    });
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) { intersect = callback; }
      observe = vi.fn();
      disconnect = disconnect;
    });
    dispose = initCarouselWithPrewarm(root);
  });

  afterEach(async () => {
    dispose();
    resolveImport();
    await vi.dynamicImportSettled();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.doUnmock('../../../src/features/home/carousel/runtime');
  });

  it('shares prewarm and initialization work across idle, intent and viewport triggers', async () => {
    idleCallback();
    root.dispatchEvent(new Event('pointermove'));
    root.dispatchEvent(new Event('touchstart'));
    root.dispatchEvent(new Event('pointerenter'));
    root.dispatchEvent(new Event('focusin'));
    intersect([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
    resolveImport();
    await vi.dynamicImportSettled();

    expect(loadModule).toHaveBeenCalledTimes(1);
    expect(init).toHaveBeenCalledExactlyOnceWith([root]);
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(cancelIdle).toHaveBeenCalledTimes(1);
    dispose();
    dispose();
    expect(destroy).toHaveBeenCalledExactlyOnceWith(root);
  });

  it('does not initialize when unmounted during the module import', async () => {
    root.dispatchEvent(new Event('focusin'));
    dispose();
    resolveImport();
    await vi.dynamicImportSettled();

    expect(init).not.toHaveBeenCalled();
    expect(destroy).not.toHaveBeenCalled();
  });

  it('does not initialize a disconnected root when the import completes', async () => {
    intersect([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
    root.remove();
    resolveImport();
    await vi.dynamicImportSettled();
    expect(init).not.toHaveBeenCalled();
  });

  it('leaves idle, intent and queued observer callbacks inert after cleanup', async () => {
    dispose();
    idleCallback();
    root.dispatchEvent(new Event('pointermove'));
    root.dispatchEvent(new Event('touchstart'));
    root.dispatchEvent(new Event('pointerenter'));
    root.dispatchEvent(new Event('focusin'));
    intersect([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
    resolveImport();
    await vi.dynamicImportSettled();

    expect(loadModule).not.toHaveBeenCalled();
    expect(init).not.toHaveBeenCalled();
    expect(cancelIdle).toHaveBeenCalled();
  });

  it('prewarms without initializing until interaction', async () => {
    idleCallback();
    resolveImport();
    await vi.dynamicImportSettled();
    expect(init).not.toHaveBeenCalled();
    root.dispatchEvent(new Event('focusin'));
    await vi.dynamicImportSettled();
    expect(init).toHaveBeenCalledExactlyOnceWith([root]);
  });

  it('retries a failed prewarm on later intent without automatic retries', async () => {
    const error = new Error('module unavailable');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    root.innerHTML = '<img src="/fallback.jpg" alt="Static carousel">';
    loadModule.mockRejectedValueOnce(error);
    idleCallback();
    await vi.dynamicImportSettled();

    expect(loadModule).toHaveBeenCalledTimes(1);
    expect(init).not.toHaveBeenCalled();
    expect(root.innerHTML).toBe('<img src="/fallback.jpg" alt="Static carousel">');
    expect(log).toHaveBeenCalledWith('[carousel] Module load failed:', expect.any(Error));

    root.dispatchEvent(new Event('pointerenter'));
    root.dispatchEvent(new Event('focusin'));
    resolveImport();
    await vi.dynamicImportSettled();

    expect(loadModule).toHaveBeenCalledTimes(2);
    expect(init).toHaveBeenCalledExactlyOnceWith([root]);
  });

  it('keeps intent available after initialization load failure but ignores queued viewport callbacks', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    loadModule
      .mockRejectedValueOnce(new Error('module unavailable'))
      .mockRejectedValueOnce(new Error('module still unavailable'));
    intersect([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
    await vi.dynamicImportSettled();

    expect(init).not.toHaveBeenCalled();
    expect(cancelIdle).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
    intersect([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
    await vi.dynamicImportSettled();
    expect(loadModule).toHaveBeenCalledTimes(1);

    root.dispatchEvent(new Event('focusin'));
    await vi.dynamicImportSettled();
    expect(loadModule).toHaveBeenCalledTimes(2);
    expect(init).not.toHaveBeenCalled();

    root.dispatchEvent(new Event('pointerenter'));
    root.dispatchEvent(new Event('focusin'));
    resolveImport();
    await vi.dynamicImportSettled();

    expect(loadModule).toHaveBeenCalledTimes(3);
    expect(init).toHaveBeenCalledExactlyOnceWith([root]);
  });

  it('removes retry intent when disposed after a failed import', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    loadModule.mockRejectedValueOnce(new Error('module unavailable'));
    root.dispatchEvent(new Event('pointerenter'));
    await vi.dynamicImportSettled();

    dispose();
    root.dispatchEvent(new Event('focusin'));
    root.dispatchEvent(new Event('pointerenter'));
    await vi.dynamicImportSettled();

    expect(loadModule).toHaveBeenCalledTimes(1);
    expect(init).not.toHaveBeenCalled();
    expect(destroy).not.toHaveBeenCalled();
  });
});
