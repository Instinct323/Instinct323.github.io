// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { initStarfield } from '../../../src/app/background/bootstrap';
import { initStarfieldCore } from '../../../src/app/background/runtime';
import type { BackgroundEffectsConfig } from '../../../src/app/background/types';
import * as music from '../../../src/app/music/record-control';

const config: BackgroundEffectsConfig = {
  startrail: { enabled: false, durationMs: 650, angleDeg: 18 },
  starfield: {
    enabled: true,
    starDensity: 7200,
    starSize: [1, 5],
    // Keep star renewals out of meteor-specific random sampling assertions.
    lifetimeMs: [1750000, 4800000],
    fadeRatio: 0.5,
  },
  meteor: {
    enabled: true, sampleFreqHz: 1, prob: 1,
    music: { prob: 0.5, fftSize: 2048, frequencyHz: [40, 200], averageMs: 1000, releaseMs: 200 },
    radiant: { x: 0.5, y: 0.2 }, showerRatio: 1,
    distanceRatio: [1000 / Math.min(window.innerWidth, window.innerHeight), 1000 / Math.min(window.innerWidth, window.innerHeight)],
    speed: [440, 440], decayMs: [1250, 1250],
  },
};

function makeCanvas() {
  const canvas = document.createElement('canvas');
  const ctx = {
    globalAlpha: 1,
    lineWidth: 1,
    fillStyle: '',
    clearRect: vi.fn(),
    setTransform: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    lineTo: vi.fn(),
    moveTo: vi.fn(),
    createLinearGradient: vi.fn<CanvasRenderingContext2D['createLinearGradient']>(() => ({ addColorStop: vi.fn() })),
  };
  vi.spyOn(canvas, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  return { canvas, ctx };
}

let frame: FrameRequestCallback;
let cleanup: (() => void) | undefined;
let trailController: ReturnType<typeof initStarfieldCore>;
beforeEach(() => {
  const math = Object.create(Math) as Math;
  math.random = () => 0;
  vi.stubGlobal('Math', math);

  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal('requestAnimationFrame', vi.fn((cb: FrameRequestCallback) => {
    frame = cb;
    return 1;
  }));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

function startTrail(index: number) {
  trailController.rotateTo(index * Math.PI / 10, config.startrail.durationMs);
}

function initTrail(initialAngle = 0) {
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const stars = makeCanvas();
  const sky = makeCanvas();
  trailController = initStarfieldCore(sky.canvas, stars.canvas, {
    ...config,
    starfield: { ...config.starfield, starDensity: window.innerWidth * window.innerHeight },
    startrail: { ...config.startrail, enabled: true },
    meteor: { ...config.meteor, enabled: false },
  }, sky.ctx as unknown as CanvasRenderingContext2D, stars.ctx as unknown as CanvasRenderingContext2D, initialAngle);
  cleanup = trailController.destroy;
  frame(0);
  stars.ctx.arc.mockClear();
  return stars;
}

it.each([0, 800000])('sets trail width to 90% of the visible star diameter at %i ms', elapsed => {
  const stars = initTrail();
  frame(elapsed);
  startTrail(1);
  frame(elapsed + 325);
  const pointRadius = stars.ctx.arc.mock.calls.at(-1)![2];
  expect(stars.ctx.lineWidth).toBeCloseTo(2 * pointRadius * 0.9);
});

it.each([
  [1, 0, 1000, 800, 500, 800],
  [0, 1, 400, 900, 400, 450],
  [0, 1, 800, 800, 800, 400],
  [0, 3, 1000, 800, 500, 800],
] as const)('rotates from index %s to %s at %s × %s and preserves the endpoint', (from, index, width, height, centerX, centerY) => {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
  const stars = initTrail(from * Math.PI / 10);
  const originalX = window.innerWidth / 2;
  const originalY = window.innerHeight / 2;
  startTrail(index);
  frame(325);
  const arcs = stars.ctx.arc.mock.calls.filter(args => args[0] === centerX && args[1] === centerY);
  expect(arcs.length).toBeGreaterThan(0);
  expect(arcs.every(args => args[5] === (index < from))).toBe(true);
  stars.ctx.arc.mockClear();
  frame(650);
  const endpoint = stars.ctx.arc.mock.calls[0].slice(0, 2);
  const angle = (index - from) * Math.PI / 10;
  expect(endpoint[0]).toBeCloseTo(centerX + (originalX - centerX) * Math.cos(angle) - (originalY - centerY) * Math.sin(angle));
  expect(endpoint[1]).toBeCloseTo(centerY + (originalX - centerX) * Math.sin(angle) + (originalY - centerY) * Math.cos(angle));
  stars.ctx.arc.mockClear();
  frame(700);
  expect(stars.ctx.arc.mock.calls[0].slice(0, 2)).toEqual(endpoint);
});

it.each([0, 1, 3])('retargets to phase %s from the actual in-flight phase without a jump', (target) => {
  const stars = initTrail();
  startTrail(2);
  frame(200);
  const current = stars.ctx.arc.mock.calls.at(-1)!.slice(0, 2);
  startTrail(target);
  stars.ctx.arc.mockClear();
  frame(200);
  expect(stars.ctx.arc.mock.calls.at(-1)!.slice(0, 2)).toEqual(current);
  stars.ctx.arc.mockClear();
  frame(850);
  const angle = target * Math.PI / 10;
  expect(stars.ctx.arc.mock.calls.at(-1)![0])
    .toBeCloseTo(window.innerWidth / 2 + window.innerHeight / 2 * Math.sin(angle));
  expect(stars.ctx.arc.mock.calls.at(-1)![1])
    .toBeCloseTo(window.innerHeight - window.innerHeight / 2 * Math.cos(angle));
});

it('returns to the original position after a completed forward and backward visit', () => {
  const stars = initTrail();
  startTrail(2);
  frame(650);
  startTrail(0);
  stars.ctx.arc.mockClear();
  frame(1300);
  expect(stars.ctx.arc.mock.calls.at(-1)![0]).toBeCloseTo(window.innerWidth / 2);
  expect(stars.ctx.arc.mock.calls.at(-1)![1]).toBeCloseTo(window.innerHeight / 2);
});

it('starts from the supplied angle without reading navigation', () => {
  const stars = initTrail(Math.PI / 10);
  startTrail(0);
  frame(325);
  const arc = stars.ctx.arc.mock.calls.find(args => args[0] === window.innerWidth / 2)!;
  expect(arc[5]).toBe(true);
  stars.ctx.arc.mockClear();
  frame(650);
  const angle = -Math.PI / 10;
  expect(stars.ctx.arc.mock.calls.at(-1)![0])
    .toBeCloseTo(window.innerWidth / 2 + window.innerHeight / 2 * Math.sin(angle));
});

it('stops rotation at its actual in-flight phase', () => {
  const stars = initTrail();
  startTrail(2);
  frame(200);
  const current = stars.ctx.arc.mock.calls.at(-1)!.slice(0, 2);
  trailController.stopRotation();
  stars.ctx.arc.mockClear();
  frame(850);
  expect(stars.ctx.stroke).toHaveBeenCalled();
  expect(stars.ctx.arc.mock.calls.at(-1)!.slice(0, 2)).toEqual(current);
});

it('does not rotate when the requested phase is already reached', () => {
  const stars = initTrail();
  startTrail(0);
  frame(325);
  expect(stars.ctx.stroke).not.toHaveBeenCalled();
});

it('uses the caller duration instead of the rendering configuration duration', () => {
  const stars = initTrail();
  trailController.rotateTo(Math.PI / 10, 2000);
  frame(1000);
  expect(stars.ctx.arc.mock.calls.at(-1)![0])
    .toBeCloseTo(window.innerWidth / 2 + window.innerHeight / 2 * Math.sin(Math.PI / 20));
  frame(2000);
  expect(stars.ctx.arc.mock.calls.at(-1)![0])
    .toBeCloseTo(window.innerWidth / 2 + window.innerHeight / 2 * Math.sin(Math.PI / 10));
});

it('adjusts DPR on trail start, cancellation and completion, not on intermediate frames', () => {
  vi.stubGlobal('devicePixelRatio', 2);
  const stars = initTrail();
  expect(stars.canvas.width).toBe(Math.floor(window.innerWidth * 1.5));
  stars.ctx.setTransform.mockClear();
  startTrail(2);
  frame(100);
  expect(stars.canvas.width).toBe(window.innerWidth);
  expect(stars.ctx.setTransform).toHaveBeenCalledOnce();
  stars.ctx.setTransform.mockClear();
  frame(200);
  expect(stars.ctx.setTransform).not.toHaveBeenCalled();

  trailController.stopRotation();
  frame(200);
  expect(stars.canvas.width).toBe(Math.floor(window.innerWidth * 1.5));
  expect(stars.ctx.setTransform).toHaveBeenCalledOnce();
  startTrail(1);
  frame(200);
  expect(stars.canvas.width).toBe(window.innerWidth);
  stars.ctx.setTransform.mockClear();
  frame(850);
  expect(stars.canvas.width).toBe(Math.floor(window.innerWidth * 1.5));
  expect(stars.ctx.setTransform).toHaveBeenCalledOnce();
});

it('changes star sizes without moving the stars or reacting to the pointer', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.25);
  const stars = makeCanvas();
  cleanup = initStarfield(makeCanvas().canvas, stars.canvas, config).destroy;
  stars.ctx.arc.mockClear();
  frame(0);
  const first = stars.ctx.arc.mock.calls.slice();
  expect(first.length).toBeGreaterThan(0);
  stars.ctx.arc.mockClear();
  window.dispatchEvent(new MouseEvent('mousemove', { clientX: 120, clientY: 90 }));
  frame(500);
  const second = stars.ctx.arc.mock.calls;
  expect(second.map(args => args.slice(0, 2))).toEqual(first.map(args => args.slice(0, 2)));
  expect(second.map(args => args[2])).not.toEqual(first.map(args => args[2]));
});

it('shows a short meteor, clears its trail and schedules another one', () => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: { ...config.meteor, sampleFreqHz: 0.2 },
  }).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0.9999);
  frame(0);
  frame(1100);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  frame(1200);
  frame(1800);
  expect(sky.ctx.createLinearGradient).toHaveBeenCalled();
  sky.ctx.clearRect.mockClear();
  frame(2500);
  expect(sky.ctx.clearRect).toHaveBeenCalled();
  sky.ctx.createLinearGradient.mockClear();
  frame(3050);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  frame(6199);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  frame(6200);
  expect(sky.ctx.createLinearGradient).toHaveBeenCalled();
});

it('lets the previous trail finish when meteors start one second apart', () => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, config).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0);
  frame(0);
  frame(1200);
  frame(2200);
  sky.ctx.arc.mockClear();
  frame(2300);
  expect(sky.ctx.arc).toHaveBeenCalledTimes(2);
  sky.ctx.arc.mockClear();
  frame(2500);
  expect(sky.ctx.arc).toHaveBeenCalledTimes(1);
});

it('keeps stars twinkling when meteors are disabled', () => {
  const sky = makeCanvas();
  const stars = makeCanvas();
  cleanup = initStarfield(sky.canvas, stars.canvas, {
    ...config,
    meteor: { ...config.meteor, enabled: false },
  }).destroy;
  frame(0);
  const first = stars.ctx.arc.mock.calls.slice();
  stars.ctx.arc.mockClear();
  frame(1200);
  expect(stars.ctx.arc.mock.calls.map(args => args[2])).not.toEqual(first.map(args => args[2]));
  frame(10000);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  expect(requestAnimationFrame).toHaveBeenCalledTimes(4);
});

it.each([0, 0.5, 0.9999])('always generates at the configured sampling interval with probability 1 and random %s', (sample) => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: { ...config.meteor, sampleFreqHz: 0.5, decayMs: [400, 400] },
  }).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(sample);
  frame(0);
  frame(1200);
  frame(1600);
  sky.ctx.createLinearGradient.mockClear();
  const next = 1200 + 2000;
  frame(next - 1);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  frame(next);
  expect(sky.ctx.createLinearGradient).toHaveBeenCalledTimes(1);
});

it('never generates at probability 0, even when the random sample is 0', () => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: { ...config.meteor, prob: 0 },
  }).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0);
  frame(0);
  frame(1200);
  frame(2200);
  frame(10000);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
});

it.each([
  [null, 0.05],
  [0.5, 0.125],
  [1, 0.5],
])('maps bass intensity %s to meteor probability %s only at sample time', (intensity, threshold) => {
  const sky = makeCanvas();
  const readEnergy = vi.spyOn(music, 'readBassIntensity').mockReturnValue(intensity);
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: { ...config.meteor, prob: 0.05 },
  }).destroy;
  const random = vi.spyOn(Math, 'random').mockReturnValue(threshold);
  frame(0);
  frame(1200);
  frame(2199);
  expect(readEnergy).toHaveBeenCalledTimes(1);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  random.mockReturnValue(threshold - 0.001);
  frame(2200);
  expect(readEnergy).toHaveBeenCalledTimes(2);
  expect(sky.ctx.createLinearGradient).toHaveBeenCalledTimes(1);
});

it('switches from silent playback to base probability on the first sample after pause', () => {
  const sky = makeCanvas();
  const readEnergy = vi.spyOn(music, 'readBassIntensity').mockReturnValue(0);
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: { ...config.meteor, prob: 0.05 },
  }).destroy;
  const random = vi.spyOn(Math, 'random').mockReturnValue(0);
  frame(0);
  frame(1200);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();

  readEnergy.mockReturnValue(null);
  random.mockReturnValue(0.049);
  frame(2200);
  expect(sky.ctx.createLinearGradient).toHaveBeenCalledTimes(1);
});

it('continues sampling after misses and uses a strict probability threshold', () => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: { ...config.meteor, prob: 0.33 },
  }).destroy;
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.33);
  frame(0);
  frame(1200);
  frame(2199);
  expect(random).toHaveBeenCalledTimes(1);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  frame(2200);
  expect(random).toHaveBeenCalledTimes(2);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  random.mockReturnValue(0.32);
  frame(3200);
  expect(sky.ctx.createLinearGradient).toHaveBeenCalledTimes(1);
});

it.each([
  [0.5, 2000], [2, 500], [50, 20],
])('samples at %s Hz every %s ms without catching up delayed frames', (sampleFreqHz, intervalMs) => {
  const sky = makeCanvas();
  const readEnergy = vi.spyOn(music, 'readBassIntensity').mockReturnValue(null);
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: { ...config.meteor, sampleFreqHz, prob: 0 },
  }).destroy;
  frame(0);
  frame(1199);
  expect(readEnergy).not.toHaveBeenCalled();
  frame(1200);
  expect(readEnergy).toHaveBeenCalledTimes(1);
  frame(1200 + intervalMs - 1);
  expect(readEnergy).toHaveBeenCalledTimes(1);
  frame(1200 + intervalMs);
  expect(readEnergy).toHaveBeenCalledTimes(2);
  frame(100000);
  expect(readEnergy).toHaveBeenCalledTimes(3);
  frame(100000 + intervalMs - 1);
  expect(readEnergy).toHaveBeenCalledTimes(3);
  frame(100000 + intervalMs);
  expect(readEnergy).toHaveBeenCalledTimes(4);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
});

it.each([
  [100, 0], [1000, 0.5], [100000, 1],
])('keeps meteor sampling and travel independent of star lifetime %s and fade ratio %s', (lifetimeMs, fadeRatio) => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    starfield: { ...config.starfield, lifetimeMs: [lifetimeMs, lifetimeMs], fadeRatio },
  }).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  frame(0);
  frame(1199);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  frame(1200);
  expect(sky.ctx.createLinearGradient).toHaveBeenCalledTimes(1);
  const [startX, startY] = sky.ctx.createLinearGradient.mock.calls[0];
  frame(1700);
  const [headX, headY] = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  expect(Math.hypot(headX - startX, headY - startY)).toBeCloseTo(220);
  frame(2199);
  sky.ctx.createLinearGradient.mockClear();
  frame(2200);
  expect(sky.ctx.createLinearGradient).toHaveBeenCalledTimes(2);
  sky.ctx.createLinearGradient.mockClear();
  frame(2450);
  expect(sky.ctx.createLinearGradient).toHaveBeenCalledTimes(1);
});

it('excludes hidden time from the sampling clock', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, config).destroy;
  frame(0);
  frame(1000);
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  frame(100000);
  frame(100199);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  frame(100200);
  expect(sky.ctx.createLinearGradient).toHaveBeenCalledTimes(1);
});

it('uses the configured lifetime for meteor motion and trail cleanup', () => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: { ...config.meteor, sampleFreqHz: 0.2, decayMs: [2000, 2000] },
  }).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0.5).mockReturnValueOnce(0.5).mockReturnValueOnce(0.3);
  frame(0);
  frame(1200);
  const [startX, startY] = sky.ctx.createLinearGradient.mock.calls[0];
  frame(2200);
  const [headX, headY] = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  expect(headX).toBeCloseTo(startX);
  expect(headY - startY).toBeCloseTo(440);
  sky.ctx.createLinearGradient.mockClear();
  frame(3199);
  expect(sky.ctx.createLinearGradient).toHaveBeenCalledTimes(1);
  sky.ctx.createLinearGradient.mockClear();
  sky.ctx.clearRect.mockClear();
  frame(3200);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  expect(sky.ctx.clearRect).toHaveBeenCalledTimes(1);
});

it.each([
  [0, 0], [1, 0], [0, 0.9999], [1, 0.9999],
])('fixes the sampled endpoint and stops head and trail with showerRatio %s and distance sample %s', (showerRatio, sample) => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: {
      ...config.meteor, showerRatio, sampleFreqHz: 0.2,
      distanceRatio: [10 / Math.min(window.innerWidth, window.innerHeight), 100 / Math.min(window.innerWidth, window.innerHeight)],
      speed: [200, 200], decayMs: [2000, 2000],
    },
  }).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(sample)
    .mockReturnValueOnce(0.7).mockReturnValueOnce(0.6);
  frame(0);
  frame(1200);
  const [startX, startY, tailX, tailY] = sky.ctx.createLinearGradient.mock.calls[0];
  expect(tailX).toBe(startX);
  expect(tailY).toBe(startY);
  const offsetX = startX - config.meteor.radiant.x * window.innerWidth;
  const offsetY = startY - config.meteor.radiant.y * window.innerHeight;
  const radiantDistance = Math.hypot(offsetX, offsetY);
  const directionX = showerRatio ? offsetX / radiantDistance : Math.cos(sample * Math.PI * 2);
  const directionY = showerRatio ? offsetY / radiantDistance : Math.sin(sample * Math.PI * 2);
  expect(sky.ctx.createLinearGradient.mock.calls[0].every(Number.isFinite)).toBe(true);
  const { min, max } = {
    min: 10 / Math.min(window.innerWidth, window.innerHeight),
    max: 100 / Math.min(window.innerWidth, window.innerHeight),
  };
  const distance = (min + (max - min) * sample) * Math.min(window.innerWidth, window.innerHeight);
  frame(1200 + distance / 200 * 500);
  const [middleX, middleY, middleTailX, middleTailY] = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  expect(middleX - startX).toBeCloseTo(distance / 2 * directionX);
  expect(middleY - startY).toBeCloseTo(distance / 2 * directionY);
  expect(middleTailX).toBeCloseTo(startX);
  expect(middleTailY).toBeCloseTo(startY);

  vi.stubGlobal('innerWidth', 600);
  vi.stubGlobal('innerHeight', 900);
  window.dispatchEvent(new Event('resize'));
  frame(1700);
  const endpoint = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  expect(endpoint[0] - startX).toBeCloseTo(distance * directionX);
  expect(endpoint[1] - startY).toBeCloseTo(distance * directionY);
  expect(endpoint[2]).toBeCloseTo(startX);
  expect(endpoint[3]).toBeCloseTo(startY);
  const endpointGradient = sky.ctx.createLinearGradient.mock.results.at(-1)!.value;
  expect(endpointGradient.addColorStop.mock.calls).toEqual([
    [0, `rgba(255, 255, 255, ${1 - (500 - distance / 200 * 1000) / 2000})`],
    [1, 'rgba(129, 186, 255, 0.75)'],
  ]);
  expect(sky.ctx.globalAlpha).toBeCloseTo(Math.sin(Math.PI / 4));
  frame(2200);
  expect(sky.ctx.createLinearGradient.mock.calls.at(-1)).toEqual(endpoint);
  const stoppedGradient = sky.ctx.createLinearGradient.mock.results.at(-1)!.value;
  expect(stoppedGradient.addColorStop.mock.calls).toEqual([
    [0, `rgba(255, 255, 255, ${1 - (1000 - distance / 200 * 1000) / 2000})`],
    [1, 'rgba(129, 186, 255, 0.5)'],
  ]);
  expect(sky.ctx.arc.mock.calls.at(-1)!.slice(0, 2)).toEqual(endpoint.slice(0, 2));
  expect(sky.ctx.globalAlpha).toBeCloseTo(1);
  frame(2950);
  expect(sky.ctx.createLinearGradient.mock.calls.at(-1)).toEqual(endpoint);
  expect(sky.ctx.globalAlpha).toBeCloseTo(Math.sin(Math.PI * 0.875));

  sky.ctx.createLinearGradient.mockClear();
  sky.ctx.clearRect.mockClear();
  frame(3200);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  expect(sky.ctx.clearRect).toHaveBeenCalledTimes(1);
});

it.each([
  [1440, 900, 0.1, 0.3, 0],
  [1440, 900, 0.1, 0.3, 0.5],
  [1440, 900, 0.1, 0.3, 0.9999],
  [390, 844, 0.1, 0.3, 0.5],
  [844, 390, 0.1, 0.3, 0.5],
  [600, 600, 0.1, 0.1, 0.5],
  [600, 600, 0.1, 1.5, 0.5],
])('scales travel to the shorter side of %s × %s within [%s, %s] at sample %s', (width, height, min, max, sample) => {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
  vi.stubGlobal('devicePixelRatio', 2);
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: {
      ...config.meteor, sampleFreqHz: 0.2, distanceRatio: [min, max],
      speed: [10000, 10000], decayMs: [2000, 2000],
    },
  }).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(sample);
  frame(0);
  frame(1200);
  frame(1700);
  const [headX, headY, startX, startY] = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  expect(Math.hypot(headX - startX, headY - startY))
    .toBeCloseTo(Math.min(width, height) * (min + (max - min) * sample));
});

it('samples distance independently for each meteor without changing existing endpoints', () => {
  vi.stubGlobal('innerWidth', 1000);
  vi.stubGlobal('innerHeight', 800);
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: {
      ...config.meteor, distanceRatio: [0.1, 0.3],
      speed: [10000, 10000], decayMs: [3000, 3000],
    },
  }).destroy;
  const random = vi.spyOn(Math, 'random').mockReturnValue(0);
  frame(0);
  frame(1200);
  frame(1500);
  const originalEndpoint = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  expect(Math.hypot(originalEndpoint[0] - originalEndpoint[2], originalEndpoint[1] - originalEndpoint[3]))
    .toBeCloseTo(80);

  random.mockReturnValue(0.75);
  frame(2200);
  sky.ctx.createLinearGradient.mockClear();
  frame(2500);
  const [existing, created] = sky.ctx.createLinearGradient.mock.calls;
  expect(existing).toEqual(originalEndpoint);
  expect(Math.hypot(created[0] - created[2], created[1] - created[3])).toBeCloseTo(200);
  expect(sky.ctx.createLinearGradient).toHaveBeenCalledTimes(2);
});

it('uses resized dimensions for new meteors without changing existing endpoints', () => {
  vi.stubGlobal('innerWidth', 1000);
  vi.stubGlobal('innerHeight', 800);
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: {
      ...config.meteor, distanceRatio: [0.1, 0.3],
      speed: [10000, 10000], decayMs: [3000, 3000],
    },
  }).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  frame(0);
  frame(1200);
  frame(1500);
  const originalEndpoint = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  expect(Math.hypot(originalEndpoint[0] - originalEndpoint[2], originalEndpoint[1] - originalEndpoint[3]))
    .toBeCloseTo(160);

  vi.stubGlobal('innerWidth', 400);
  vi.stubGlobal('innerHeight', 900);
  window.dispatchEvent(new Event('resize'));
  expect(sky.ctx.createLinearGradient.mock.calls.at(-1)).toEqual(originalEndpoint);
  frame(2200);
  sky.ctx.createLinearGradient.mockClear();
  frame(2300);
  const [existing, created] = sky.ctx.createLinearGradient.mock.calls;
  expect(existing).toEqual(originalEndpoint);
  expect(Math.hypot(created[0] - created[2], created[1] - created[3])).toBeCloseTo(80);
  expect(sky.ctx.createLinearGradient).toHaveBeenCalledTimes(2);
});

it('allows a meteor to decay before reaching its fixed endpoint', () => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: {
      ...config.meteor, sampleFreqHz: 0.2,
      distanceRatio: [500 / Math.min(window.innerWidth, window.innerHeight), 500 / Math.min(window.innerWidth, window.innerHeight)],
      speed: [200, 200], decayMs: [1000, 1000],
    },
  }).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  frame(0);
  frame(1200);
  const [startX, startY] = sky.ctx.createLinearGradient.mock.calls[0];
  frame(2199);
  const [headX, headY] = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  expect(Math.hypot(headX - startX, headY - startY)).toBeCloseTo(199.8);
  sky.ctx.createLinearGradient.mockClear();
  sky.ctx.clearRect.mockClear();
  frame(2200);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  expect(sky.ctx.clearRect).toHaveBeenCalledTimes(1);
});

it.each([
  [200, 1000], [600, 1000], [200, 2000], [600, 2000],
])('moves at %s px/s and fades both head and trail over %s ms', (speed, decayMs) => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: {
      ...config.meteor, sampleFreqHz: 0.2,
      distanceRatio: [1500 / Math.min(window.innerWidth, window.innerHeight), 1500 / Math.min(window.innerWidth, window.innerHeight)],
      speed: [speed, speed], decayMs: [decayMs, decayMs],
    },
  }).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  frame(0);
  frame(1200);
  const [startX, startY] = sky.ctx.createLinearGradient.mock.calls[0];
  const [leftX, leftY] = sky.ctx.moveTo.mock.calls[0];
  const [rightX, rightY] = sky.ctx.lineTo.mock.calls[1];
  const headRadius = sky.ctx.arc.mock.calls[0][2];
  expect(Math.hypot(leftX - rightX, leftY - rightY)).toBeCloseTo(2 * headRadius * 0.9);
  expect(sky.ctx.globalAlpha).toBe(0);
  for (const progress of [0.25, 0.5, 0.75, 0.999]) {
    frame(1200 + decayMs * progress);
    const [headX, headY, tailX, tailY] = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
    const traveled = speed * decayMs * progress / 1000;
    expect(Math.hypot(headX - startX, headY - startY)).toBeCloseTo(traveled);
    expect(tailX).toBe(startX);
    expect(tailY).toBe(startY);
    const gradient = sky.ctx.createLinearGradient.mock.results.at(-1)!.value;
    expect(gradient.addColorStop.mock.calls).toEqual([
      [0, 'rgba(255, 255, 255, 1)'],
      [1, `rgba(129, 186, 255, ${1 - progress})`],
    ]);
    expect(sky.ctx.globalAlpha).toBeCloseTo(Math.sin(progress * Math.PI));
  }
  sky.ctx.createLinearGradient.mockClear();
  sky.ctx.clearRect.mockClear();
  frame(1200 + decayMs);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  expect(sky.ctx.clearRect).toHaveBeenCalledTimes(1);
});

it('samples speed and decay independently once for each meteor and expires out of order', () => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config,
    meteor: {
      ...config.meteor, sampleFreqHz: 2,
      speed: [200, 600], decayMs: [400, 2000],
    },
  }).destroy;
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.5)
    .mockReturnValueOnce(0.5).mockReturnValueOnce(0.4).mockReturnValueOnce(0.5)
    .mockReturnValueOnce(0).mockReturnValueOnce(0.75).mockReturnValueOnce(0.5);
  frame(0);
  frame(1200); // speed 200; decay 1600
  random.mockReturnValueOnce(0.5).mockReturnValueOnce(0.4).mockReturnValueOnce(0.5)
    .mockReturnValueOnce(0.75).mockReturnValueOnce(0).mockReturnValueOnce(0.5); // speed 500; decay 400
  frame(1700);
  const startY = window.innerHeight * 0.4;
  sky.ctx.arc.mockClear();
  frame(1900);
  expect(sky.ctx.arc.mock.calls.map(args => args[1] - startY)).toEqual([
    expect.closeTo(140), expect.closeTo(100),
  ]);
  expect(random).toHaveBeenCalledTimes(12);
  sky.ctx.arc.mockClear();
  frame(2100);
  expect(sky.ctx.arc).toHaveBeenCalledTimes(1);
  expect(sky.ctx.arc.mock.calls[0][1] - startY).toBeCloseTo(180);
  expect(random).toHaveBeenCalledTimes(12);
});

it.each([
  [0, 0],
  [0.9999, 0],
  [0, 0.9999],
  [0.9999, 0.9999],
  [0.5, 0.5],
])('starts meteors across the whole viewport at (%s, %s)', (x, y) => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, config).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0.5).mockReturnValueOnce(x).mockReturnValueOnce(y);
  frame(0);
  frame(1200);
  const [headX, headY] = sky.ctx.createLinearGradient.mock.calls[0];
  expect(headX).toBeCloseTo(window.innerWidth * x);
  expect(headY).toBeCloseTo(window.innerHeight * y);
});

it.each([0, 0.25, 0.5, 0.75])('gives sporadic meteors independent full-circle angle sample %s', (angle) => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config, meteor: { ...config.meteor, showerRatio: 0 },
  }).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
    .mockReturnValueOnce(0.5).mockReturnValueOnce(0.3)
    .mockReturnValueOnce(0).mockReturnValueOnce(angle);
  frame(0);
  frame(1200);
  const [startX, startY] = sky.ctx.createLinearGradient.mock.calls[0];
  frame(1825);
  const [headX, headY, tailX, tailY] = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  const directionX = Math.cos(angle * Math.PI * 2);
  const directionY = Math.sin(angle * Math.PI * 2);
  expect(headX - startX).toBeCloseTo(275 * directionX);
  expect(headY - startY).toBeCloseTo(275 * directionY);
  expect((headX - tailX) * directionX + (headY - tailY) * directionY).toBeGreaterThan(0);
});

it.each([
  [0, 0], [0.9999, 0], [0, 0.9999], [0.9999, 0.9999],
  [0.5, 0.9999], [0, 0.5], [0.9999, 0.5],
])('moves radially outward at configured speed, including viewport edges (%s, %s)', (x, y) => {
  vi.stubGlobal('innerWidth', 390);
  vi.stubGlobal('innerHeight', 844);
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, config).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
    .mockReturnValueOnce(x).mockReturnValueOnce(y);
  frame(0);
  frame(1200);
  const [startX, startY] = sky.ctx.createLinearGradient.mock.calls[0];
  frame(1825);
  const [headX, headY, tailX, tailY] = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  expect(Math.hypot(headX - startX, headY - startY)).toBeCloseTo(440 * 0.625);
  const dx = startX - config.meteor.radiant.x * 390;
  const dy = startY - config.meteor.radiant.y * 844;
  const distance = Math.hypot(dx, dy);
  expect(headX - startX).toBeCloseTo(275 * dx / distance);
  expect(headY - startY).toBeCloseTo(275 * dy / distance);
  expect((headX - tailX) * dx + (headY - tailY) * dy).toBeGreaterThan(0);
  if (y === 0.9999) expect(headY).toBeGreaterThan(844);
  if (x === 0) expect(headX).toBeLessThan(0);
  if (x === 0.9999) expect(headX).toBeGreaterThan(390);
});

it.each([0.8499, 0.85])('uses a strict showerRatio threshold with sample %s', (sample) => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config, meteor: { ...config.meteor, showerRatio: 0.85 },
  }).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
    .mockReturnValueOnce(0.5).mockReturnValueOnce(0.5).mockReturnValueOnce(sample)
    .mockReturnValueOnce(0);
  frame(0);
  frame(1200);
  const [startX, startY] = sky.ctx.createLinearGradient.mock.calls[0];
  frame(1700);
  const [headX, headY] = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  expect(headX - startX).toBeCloseTo(sample < 0.85 ? 0 : 220);
  expect(headY - startY).toBeCloseTo(sample < 0.85 ? 220 : 0);
});

it.each([0, 0.01, 0.1, 0.7])('anchors shower trails at their origin near the radiant at offset %s without slowing motion', (offset) => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, config).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
    .mockReturnValueOnce(0.5).mockReturnValueOnce(0.2 + offset);
  frame(0);
  frame(1200);
  const [startX, startY, initialTailX, initialTailY] = sky.ctx.createLinearGradient.mock.calls[0];
  expect(initialTailX).toBe(startX);
  expect(initialTailY).toBe(startY);
  frame(1700);
  const [headX, headY, tailX, tailY] = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  expect(tailX).toBe(startX);
  expect(tailY).toBe(startY);
  expect([headX, headY, tailX, tailY].every(Number.isFinite)).toBe(true);
  expect(Math.hypot(headX - startX, headY - startY)).toBeCloseTo(220);
});

it.each([
  [390, 844, 1], [1200, 500, 3],
])('resolves off-screen radiants in CSS viewport space %s × %s at DPR %s', (width, height, dpr) => {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
  vi.stubGlobal('devicePixelRatio', dpr);
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, {
    ...config, meteor: { ...config.meteor, radiant: { x: -0.5, y: 1.5 } },
  }).destroy;
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  frame(0);
  frame(1200);
  frame(1700);
  const [headX, headY] = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  const distance = Math.hypot(width, height);
  expect(headX).toBeCloseTo(width / 2 + 220 * width / distance);
  expect(headY).toBeCloseTo(height / 2 - 220 * height / distance);
});

it('uses the resized viewport for newly spawned shower members', () => {
  const sky = makeCanvas();
  cleanup = initStarfield(sky.canvas, makeCanvas().canvas, config).destroy;
  vi.stubGlobal('innerWidth', 600);
  vi.stubGlobal('innerHeight', 900);
  window.dispatchEvent(new Event('resize'));
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
    .mockReturnValueOnce(0.8).mockReturnValueOnce(0.4);
  frame(0);
  frame(1200);
  const [startX, startY] = sky.ctx.createLinearGradient.mock.calls[0];
  frame(1700);
  const [headX, headY] = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  expect(startX).toBeCloseTo(480);
  expect(startY).toBeCloseTo(360);
  expect(headX - startX).toBeCloseTo(220 / Math.sqrt(2));
  expect(headY - startY).toBeCloseTo(220 / Math.sqrt(2));
});

it('resizes both canvas layers and continues scheduling frames', () => {
  const sky = makeCanvas();
  const stars = makeCanvas();
  cleanup = initStarfield(sky.canvas, stars.canvas, config).destroy;
  vi.stubGlobal('innerWidth', 390);
  vi.stubGlobal('devicePixelRatio', 3);
  window.dispatchEvent(new Event('resize'));
  expect(sky.canvas.width).toBe(585);
  expect(stars.canvas.width).toBe(585);
  expect(stars.ctx.arc).toHaveBeenCalled();
  const pending = vi.mocked(requestAnimationFrame).mock.calls.at(-1)?.[0];
  vi.mocked(requestAnimationFrame).mockClear();
  pending?.(0);
  expect(requestAnimationFrame).toHaveBeenCalledTimes(1);
});

it.each([3600, 7200, 14400])('uses CSS area per star %s independently of DPR', (starDensity) => {
  vi.stubGlobal('innerWidth', 720);
  vi.stubGlobal('innerHeight', 400);
  vi.stubGlobal('devicePixelRatio', 3);
  const stars = makeCanvas();
  cleanup = initStarfield(makeCanvas().canvas, stars.canvas, {
    ...config, starfield: { ...config.starfield, starDensity },
  }).destroy;
  expect(stars.ctx.arc).toHaveBeenCalledTimes(Math.ceil(720 * 400 / starDensity));
});

it.each([
  [0, 0, 0], [0, 500, 0.125], [0, 999, ((1 - Math.cos(Math.PI * 0.999)) / 2) ** 3],
  [0.25, 0, 0], [0.25, 375, 0.125], [0.25, 750, 1], [0.25, 875, 0.125],
  [1, 0, 1], [1, 500, 0.125], [1, 999, ((1 - Math.cos(Math.PI * 0.001)) / 2) ** 3],
])('uses fadeRatio %s at %s ms with pulse %s across lifetimes', (fadeRatio, time, pulse) => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const stars = makeCanvas();
  const alphas: number[] = [];
  stars.ctx.fill.mockImplementation(() => { alphas.push(stars.ctx.globalAlpha); });
  cleanup = initStarfield(makeCanvas().canvas, stars.canvas, {
    ...config,
    starfield: {
      ...config.starfield, starDensity: window.innerWidth * window.innerHeight,
      lifetimeMs: [1000, 1000], fadeRatio,
    },
    meteor: { ...config.meteor, enabled: false },
  }).destroy;
  frame(0);
  frame(time);
  expect(alphas.at(-1)).toBeCloseTo(pulse);
  expect(stars.ctx.fillStyle).toBe('#ffffff');
  expect(stars.ctx.arc.mock.calls.at(-1)![2]).toBeCloseTo(0.65 * (0.65 + pulse * 0.55));
  frame(1000);
  frame(1000 + time);
  expect(alphas.at(-1)).toBeCloseTo(pulse);
});

it('renews only expired stars with fresh positions, sizes and lifetimes', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0)
    .mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(0)
    .mockReturnValueOnce(0).mockReturnValueOnce(0)
    .mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(0)
    .mockReturnValueOnce(0.25).mockReturnValueOnce(0.5);
  const stars = makeCanvas();
  const alphas: number[] = [];
  stars.ctx.fill.mockImplementation(() => { alphas.push(stars.ctx.globalAlpha); });
  cleanup = initStarfield(makeCanvas().canvas, stars.canvas, {
    ...config,
    starfield: {
      ...config.starfield, starDensity: window.innerWidth * window.innerHeight / 2,
      lifetimeMs: [1000, 3000],
    },
    meteor: { ...config.meteor, enabled: false },
  }).destroy;
  expect(alphas.slice(-2)).toEqual([expect.closeTo(0), expect.closeTo(0.125)]);
  frame(0);
  frame(500);
  expect(alphas.slice(-2)).toEqual([expect.closeTo(1), expect.closeTo(1)]);
  expect(random).toHaveBeenCalledTimes(10);
  random.mockReturnValue(0.5);
  stars.ctx.arc.mockClear();
  frame(1000);
  expect(alphas.slice(-2)).toEqual([expect.closeTo(0), expect.closeTo(0.125)]);
  expect(stars.ctx.arc.mock.calls[0].slice(0, 3)).toEqual([
    window.innerWidth / 2, window.innerHeight / 2, expect.closeTo(1.375 * 0.65),
  ]);
  expect(stars.ctx.arc.mock.calls[1].slice(0, 2)).toEqual([0, 0]);
  expect(random).toHaveBeenCalledTimes(14);
  frame(1500);
  expect(alphas.slice(-2)).toEqual([expect.closeTo(0.125), expect.closeTo(0)]);
  expect(random).toHaveBeenCalledTimes(18);
  frame(2999);
  expect(random).toHaveBeenCalledTimes(18);
  frame(3000);
  expect(random).toHaveBeenCalledTimes(22);
});

it('fades through transparency on renewal and skips missed lifetimes after a delayed frame', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0);
  const stars = makeCanvas();
  const alphas: number[] = [];
  stars.ctx.fill.mockImplementation(() => { alphas.push(stars.ctx.globalAlpha); });
  cleanup = initStarfield(makeCanvas().canvas, stars.canvas, {
    ...config,
    starfield: {
      ...config.starfield, starDensity: window.innerWidth * window.innerHeight,
      lifetimeMs: [1000, 1000],
    },
    meteor: { ...config.meteor, enabled: false },
  }).destroy;
  frame(0);
  frame(999);
  expect(alphas.at(-1)).toBeLessThan(0.000001);
  random.mockReturnValue(0.75);
  frame(1000);
  expect(alphas.at(-1)).toBe(0);
  expect(stars.ctx.arc.mock.calls.at(-1)!.slice(0, 2)).toEqual([
    window.innerWidth * 0.75, window.innerHeight * 0.75,
  ]);
  frame(1001);
  expect(alphas.at(-1)).toBeGreaterThan(0);
  expect(alphas.at(-1)).toBeLessThan(0.000001);
  expect(random).toHaveBeenCalledTimes(9);
  frame(1000000);
  expect(alphas.at(-1)).toBe(0);
  expect(random).toHaveBeenCalledTimes(13);
  frame(1000500);
  expect(alphas.at(-1)).toBeCloseTo(1);
  expect(random).toHaveBeenCalledTimes(13);
});

it('excludes hidden time from star renewal and starts resized stars at the current clock', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const random = vi.spyOn(Math, 'random').mockReturnValue(0);
  const stars = makeCanvas();
  cleanup = initStarfield(makeCanvas().canvas, stars.canvas, {
    ...config,
    starfield: {
      ...config.starfield, starDensity: window.innerWidth * window.innerHeight,
      lifetimeMs: [1000, 1000],
    },
    meteor: { ...config.meteor, enabled: false },
  }).destroy;
  frame(0);
  frame(999);
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  frame(100000);
  expect(random).toHaveBeenCalledTimes(5);
  frame(100001);
  expect(random).toHaveBeenCalledTimes(9);

  vi.stubGlobal('innerWidth', 400);
  vi.stubGlobal('innerHeight', 300);
  random.mockReturnValue(0.5);
  stars.ctx.arc.mockClear();
  window.dispatchEvent(new Event('resize'));
  expect(stars.ctx.arc).toHaveBeenCalledTimes(1);
  expect(stars.ctx.arc.mock.calls[0].slice(0, 2)).toEqual([200, 150]);
  expect(random).toHaveBeenCalledTimes(14);
  frame(100500);
  expect(random).toHaveBeenCalledTimes(14);
  frame(100501);
  expect(random).toHaveBeenCalledTimes(18);
});

it('pauses active meteor motion, lifetime and star phase while hidden', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const sky = makeCanvas();
  const stars = makeCanvas();
  cleanup = initStarfield(sky.canvas, stars.canvas, {
    ...config, meteor: { ...config.meteor, sampleFreqHz: 0.2 },
  }).destroy;
  frame(0);
  frame(1200);
  frame(1500);
  const meteor = sky.ctx.createLinearGradient.mock.calls.at(-1)!;
  const radius = stars.ctx.arc.mock.calls.at(-1)![2];
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  sky.ctx.createLinearGradient.mockClear();
  frame(50000);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  frame(100000);
  expect(sky.ctx.createLinearGradient.mock.calls.at(-1)).toEqual(meteor);
  expect(stars.ctx.arc.mock.calls.at(-1)![2]).toBe(radius);
  sky.ctx.createLinearGradient.mockClear();
  frame(100950);
  expect(sky.ctx.createLinearGradient).not.toHaveBeenCalled();
});

it('pauses while hidden, resumes once and releases animation listeners', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const stop = initStarfield(makeCanvas().canvas, makeCanvas().canvas, config).destroy;
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(cancelAnimationFrame).toHaveBeenCalled();
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(requestAnimationFrame).toHaveBeenCalledTimes(2);
  stop();
  document.dispatchEvent(new Event('visibilitychange'));
  expect(requestAnimationFrame).toHaveBeenCalledTimes(2);
});

it('skips animation when disabled or reduced motion is requested', () => {
  const sky = makeCanvas().canvas;
  const stars = makeCanvas().canvas;
  expect(() => initStarfield(sky, stars, { ...config, starfield: { ...config.starfield, enabled: false } })).toThrow('disabled');
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  expect(() => initStarfield(sky, stars, config)).toThrow('prefers-reduced-motion');
  expect(requestAnimationFrame).not.toHaveBeenCalled();
});

it('reports unavailable 2D contexts', () => {
  const sky = makeCanvas().canvas;
  vi.mocked(sky.getContext).mockReturnValue(null);
  expect(() => initStarfield(sky, makeCanvas().canvas, config)).toThrow('2D canvas context');
});
