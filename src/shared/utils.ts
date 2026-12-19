export const starRadius = (size: number) => 0.65 + (size - 1) * 1.45 / 4;

export function starPulse(phase: number, fadeRatio: number): number {
  const riseRatio = 1 - fadeRatio;
  const progress = phase < riseRatio ? phase / riseRatio : (1 - phase) / fadeRatio;
  return ((1 - Math.cos(Math.PI * progress)) / 2) ** 3;
}

export const starPointRadius = (radius: number, pulse: number) => radius * (0.65 + pulse * 0.55);

export function drawStarPoint(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, pulse: number) {
  ctx.globalAlpha = pulse;
  ctx.beginPath();
  ctx.arc(x, y, starPointRadius(radius, pulse), 0, Math.PI * 2);
  ctx.fill();
}

/** Clamps a number to the inclusive `[min, max]` range. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function isUnmodifiedClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export function parseNumericAttr(
  value: string | null,
  fallback: number,
  options?: { float?: boolean }
): number {
  if (value === null) return fallback;
  const parsed = options?.float
    ? Number.parseFloat(value)
    : Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export interface IdleScheduleOptions {
  timeout: number;
}

/** Schedules idle work and returns its cancellation function. */
export function runWhenIdle(
  callback: () => void,
  options: Partial<IdleScheduleOptions> = {},
): () => void {
  const timeout = options.timeout ?? 1000;
  const scheduleTimeout = window.setTimeout.bind(window);

  if ('requestIdleCallback' in window) {
    const id = window.requestIdleCallback(callback, { timeout });
    return () => window.cancelIdleCallback(id);
  }

  const id = scheduleTimeout(callback, timeout);
  return () => window.clearTimeout(id);
}
