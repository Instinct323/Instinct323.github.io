import type { BackgroundEffectsConfig } from './types';
import { initStarfieldCore } from './runtime';
import { activeNavigationIndex } from '../navigation';

interface StarfieldMotion {
  durationMs: number;
  moveTo(_index: number | undefined): void;
}

const controllers = new WeakMap<HTMLCanvasElement, ReturnType<typeof initStarfield> | null>();

function indexAngle(index: number, config: BackgroundEffectsConfig): number {
  return Math.max(index, 0) * config.startrail.angleDeg * Math.PI / 180;
}

export function hideCanvases(backgroundCanvas: HTMLCanvasElement, starsCanvas: HTMLCanvasElement): void {
  backgroundCanvas.style.display = 'none';
  starsCanvas.style.display = 'none';
}

/**
 * Returns motion access and teardown; shared canvases persist across route swaps.
 * Throws when disabled, reduced motion is requested, or a 2D context is unavailable.
 */
export function initStarfield(
  backgroundCanvas: HTMLCanvasElement,
  starsCanvas: HTMLCanvasElement,
  config: BackgroundEffectsConfig,
): { getMotion(): StarfieldMotion | undefined; destroy(): void } {
  if (!config.starfield.enabled) {
    throw new Error('Starfield disabled by config');
  }

  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduceMotionQuery.matches) {
    throw new Error('Starfield skipped: prefers-reduced-motion is enabled');
  }

  const ctxBg = backgroundCanvas.getContext('2d');
  const ctxSt = starsCanvas.getContext('2d');

  if (!ctxBg || !ctxSt) {
    throw new Error('Starfield skipped: failed to acquire 2D canvas context');
  }

  const core = initStarfieldCore(
    backgroundCanvas, starsCanvas, config, ctxBg, ctxSt,
    indexAngle(activeNavigationIndex(document), config),
  );
  const stopReducedMotion = (): void => {
    if (reduceMotionQuery.matches) core.stopRotation();
  };
  const available = (): boolean => config.startrail.enabled && !reduceMotionQuery.matches;
  const motion: StarfieldMotion = {
    durationMs: config.startrail.durationMs,
    moveTo(index) {
      if (index === undefined || !available()) {
        core.stopRotation();
        return;
      }
      core.rotateTo(indexAngle(index, config), motion.durationMs);
    },
  };
  reduceMotionQuery.addEventListener('change', stopReducedMotion);

  return {
    getMotion() {
      if (available()) return motion;
      core.stopRotation();
      return undefined;
    },
    destroy() {
      reduceMotionQuery.removeEventListener('change', stopReducedMotion);
      core.destroy();
      controllers.delete(starsCanvas);
    },
  };
}

/** Enhances each shared canvas once, including when a scheduled call overlaps a route swap. */
export function initStarfieldFromDocument(): () => StarfieldMotion | undefined {
  let getMotion: () => StarfieldMotion | undefined = () => undefined;
  const initialize = (): void => {
    const backgroundCanvas = document.querySelector<HTMLCanvasElement>('.site-stars-background');
    const starsCanvas = document.querySelector<HTMLCanvasElement>('.site-stars');
    if (!backgroundCanvas || !starsCanvas) return;
    if (controllers.has(starsCanvas)) {
      getMotion = controllers.get(starsCanvas)?.getMotion ?? getMotion;
      return;
    }
    controllers.set(starsCanvas, null);

    try {
      const serializedConfig = starsCanvas.dataset.starfield;
      if (!serializedConfig) throw new Error('Missing data-starfield payload');
      const controller = initStarfield(backgroundCanvas, starsCanvas, JSON.parse(serializedConfig));
      controllers.set(starsCanvas, controller);
      getMotion = controller.getMotion;
    } catch (error) {
      console.error('Failed to initialize starfield:', error);
      hideCanvases(backgroundCanvas, starsCanvas);
      document.body.dataset.starfieldError = String(error);
    }
  };
  const schedule = 'requestIdleCallback' in window ? requestIdleCallback : requestAnimationFrame;
  schedule(initialize);

  return () => getMotion();
}
