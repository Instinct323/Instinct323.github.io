// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initStarfieldFromDocument } from '~/app/background/bootstrap';
import { initStarfieldCore } from '~/app/background/runtime';

vi.mock('~/app/background/runtime', () => ({ initStarfieldCore: vi.fn() }));

describe('layout enhancement', () => {
  let scheduled: () => void;
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.clearAllMocks();
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
    vi.stubGlobal('requestIdleCallback', vi.fn((callback: () => void) => { scheduled = callback; return 1; }));
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function createCanvases() {
    document.body.innerHTML = '<canvas class="site-stars-background"></canvas><canvas class="site-stars" data-starfield=\'{"starfield":{"enabled":true},"meteor":{"enabled":true}}\'></canvas>';
    const canvases = [...document.querySelectorAll('canvas')];
    for (const canvas of canvases) vi.spyOn(canvas, 'getContext').mockReturnValue({} as CanvasRenderingContext2D);
    return canvases;
  }

  it('schedules starfield initialization with the page configuration', () => {
    const [background, stars] = createCanvases();
    initStarfieldFromDocument();
    expect(initStarfieldCore).not.toHaveBeenCalled();
    scheduled();
    expect(initStarfieldCore).toHaveBeenCalledWith(background, stars, { starfield: { enabled: true }, meteor: { enabled: true } }, expect.any(Object), expect.any(Object));
  });

  it('leaves CSS backgrounds and all storage, including record progress, untouched', () => {
    createCanvases();
    document.body.style.setProperty('--page-bg-image-mobile', "url('/current.webp')");
    const read = vi.spyOn(Storage.prototype, 'getItem');
    const write = vi.spyOn(Storage.prototype, 'setItem');
    const remove = vi.spyOn(Storage.prototype, 'removeItem');
    const clear = vi.spyOn(Storage.prototype, 'clear');
    initStarfieldFromDocument();
    scheduled();
    expect(document.body.style.getPropertyValue('--page-bg-image-mobile')).toBe("url('/current.webp')");
    for (const operation of [read, write, remove, clear]) expect(operation).not.toHaveBeenCalled();
  });

  it('hides optional canvases when starfield initialization fails', () => {
    const [background, stars] = createCanvases();
    vi.mocked(initStarfieldCore).mockImplementationOnce(() => { throw new Error('effect unavailable'); });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    initStarfieldFromDocument();
    scheduled();
    expect(background.style.display).toBe('none');
    expect(stars.style.display).toBe('none');
    expect(document.body.dataset.starfieldError).toContain('effect unavailable');
  });

  it('uses animation-frame scheduling when idle callbacks are unavailable', () => {
    createCanvases();
    Reflect.deleteProperty(window, 'requestIdleCallback');
    const frame = vi.fn();
    vi.stubGlobal('requestAnimationFrame', frame);
    initStarfieldFromDocument();
    expect(frame).toHaveBeenCalledWith(expect.any(Function));
  });

  it('does not initialize an effect when no canvas exists', () => {
    initStarfieldFromDocument();
    scheduled();
    expect(initStarfieldCore).not.toHaveBeenCalled();
  });
});
