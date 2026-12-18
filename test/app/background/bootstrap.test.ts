// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initStarfieldFromDocument } from '~/app/background/bootstrap';
import { initStarfieldCore } from '~/app/background/runtime';

vi.mock('~/app/background/runtime', () => ({ initStarfieldCore: vi.fn() }));

describe('layout enhancement', () => {
  let scheduled: () => void;
  const core = { rotateTo: vi.fn(), stopRotation: vi.fn(), destroy: vi.fn() };
  const config = { starfield: { enabled: true }, meteor: { enabled: true }, startrail: { enabled: true, angleDeg: 18, durationMs: 650 } };
  let motion: { matches: boolean; addEventListener: ReturnType<typeof vi.fn>; removeEventListener: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.clearAllMocks();
    motion = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    vi.stubGlobal('matchMedia', vi.fn(() => motion));
    vi.mocked(initStarfieldCore).mockReturnValue(core);
    vi.stubGlobal('requestIdleCallback', vi.fn((callback: () => void) => { scheduled = callback; return 1; }));
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function createCanvases() {
    document.body.innerHTML = '<canvas class="site-stars-background"></canvas><canvas class="site-stars"></canvas>';
    const canvases = [...document.querySelectorAll('canvas')];
    canvases[1].dataset.starfield = JSON.stringify(config);
    for (const canvas of canvases) vi.spyOn(canvas, 'getContext').mockReturnValue({} as CanvasRenderingContext2D);
    return canvases;
  }

  it('schedules starfield initialization with the page configuration', () => {
    const [background, stars] = createCanvases();
    const getRotation = initStarfieldFromDocument();
    expect(getRotation()).toBeUndefined();
    expect(initStarfieldCore).not.toHaveBeenCalled();
    scheduled();
    expect(initStarfieldCore).toHaveBeenCalledWith(background, stars, config, expect.any(Object), expect.any(Object), 0);
    expect(getRotation()?.durationMs).toBe(650);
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

  it('reads the active index at actual initialization and converts requested indices to angles', () => {
    createCanvases();
    const getRotation = initStarfieldFromDocument();
    document.body.insertAdjacentHTML('beforeend', '<nav data-primary-nav data-active-index="2"></nav>');
    scheduled();
    expect(vi.mocked(initStarfieldCore).mock.calls[0][5]).toBeCloseTo(Math.PI / 5);
    getRotation()!.moveTo(1);
    expect(core.rotateTo).toHaveBeenCalledWith(Math.PI / 10, 650);
    getRotation()!.moveTo(undefined);
    expect(core.stopRotation).toHaveBeenCalledOnce();
  });

  it('initializes shared canvases only once across overlapping deferred calls', () => {
    createCanvases();
    const first = initStarfieldFromDocument();
    const initializeFirst = scheduled;
    const second = initStarfieldFromDocument();
    initializeFirst();
    scheduled();
    expect(initStarfieldCore).toHaveBeenCalledOnce();
    expect(first()).toBeDefined();
    expect(second()).toBeDefined();
  });

  it('reuses motion and its media query without looking up DOM during navigation', () => {
    createCanvases();
    const getRotation = initStarfieldFromDocument();
    scheduled();
    const rotation = getRotation()!;
    const query = vi.spyOn(document, 'querySelector');
    vi.mocked(matchMedia).mockClear();
    expect(getRotation()).toBe(rotation);
    rotation.moveTo(2);
    rotation.moveTo(undefined);
    expect(getRotation()).toBe(rotation);
    expect(query).not.toHaveBeenCalled();
    expect(matchMedia).not.toHaveBeenCalled();
  });

  it('does not expose disabled star trails', () => {
    const [, stars] = createCanvases();
    stars.dataset.starfield = JSON.stringify({ ...config, startrail: { ...config.startrail, enabled: false } });
    const getRotation = initStarfieldFromDocument();
    scheduled();
    expect(getRotation()).toBeUndefined();
    expect(core.stopRotation).toHaveBeenCalledOnce();
  });

  it('does not expose a controller when reduced motion prevents initialization', () => {
    const [background, stars] = createCanvases();
    motion.matches = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const getRotation = initStarfieldFromDocument();
    scheduled();
    expect(getRotation()).toBeUndefined();
    expect(initStarfieldCore).not.toHaveBeenCalled();
    expect(background.style.display).toBe('none');
    expect(stars.style.display).toBe('none');
  });

  it('stops existing rotation when reduced motion is enabled, including stale handles', () => {
    createCanvases();
    const getRotation = initStarfieldFromDocument();
    scheduled();
    const rotation = getRotation()!;
    rotation.moveTo(2);
    motion.matches = true;
    motion.addEventListener.mock.calls[0][1]();
    expect(core.stopRotation).toHaveBeenCalledOnce();
    expect(getRotation()).toBeUndefined();
    rotation.moveTo(1);
    expect(core.rotateTo).toHaveBeenCalledTimes(1);
    expect(core.stopRotation).toHaveBeenCalledTimes(3);
  });

  it('returns undefined after failed initialization and does not retry the shared canvas', () => {
    createCanvases();
    vi.mocked(initStarfieldCore).mockImplementationOnce(() => { throw new Error('effect unavailable'); });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const getRotation = initStarfieldFromDocument();
    scheduled();
    expect(getRotation()).toBeUndefined();
    initStarfieldFromDocument();
    scheduled();
    expect(initStarfieldCore).toHaveBeenCalledOnce();
  });
});
