import type { BackgroundEffectsConfig } from './types';
import { initStarfieldCore } from './runtime';

const initializedCanvases = new WeakSet<HTMLCanvasElement>();

export function hideCanvases(backgroundCanvas: HTMLCanvasElement, starsCanvas: HTMLCanvasElement): void {
  backgroundCanvas.style.display = 'none';
  starsCanvas.style.display = 'none';
}

/**
 * Returns a teardown handle; shared layout canvases persist across route swaps.
 * Throws when disabled, reduced motion is requested, or a 2D context is unavailable.
 */
export function initStarfield(
  backgroundCanvas: HTMLCanvasElement,
  starsCanvas: HTMLCanvasElement,
  config: BackgroundEffectsConfig,
): () => void {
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

  return initStarfieldCore(backgroundCanvas, starsCanvas, config, ctxBg, ctxSt);
}

/** Enhances each shared canvas once, including when a scheduled call overlaps a route swap. */
export function initStarfieldFromDocument(): void {
  const initialize = (): void => {
    const backgroundCanvas = document.querySelector<HTMLCanvasElement>('.site-stars-background');
    const starsCanvas = document.querySelector<HTMLCanvasElement>('.site-stars');
    if (!backgroundCanvas || !starsCanvas) return;
    if (initializedCanvases.has(starsCanvas)) return;
    initializedCanvases.add(starsCanvas);

    try {
      const serializedConfig = starsCanvas.dataset.starfield;
      if (!serializedConfig) throw new Error('Missing data-starfield payload');
      initStarfield(backgroundCanvas, starsCanvas, JSON.parse(serializedConfig));
    } catch (error) {
      console.error('Failed to initialize starfield:', error);
      hideCanvases(backgroundCanvas, starsCanvas);
      document.body.dataset.starfieldError = String(error);
    }
  };
  const schedule = 'requestIdleCallback' in window ? requestIdleCallback : requestAnimationFrame;
  schedule(initialize);
}
