/** Clamps a number to the inclusive `[min, max]` range. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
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
