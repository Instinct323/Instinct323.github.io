import type { BackgroundEffectsConfig, MeteorEffectConfig, StarfieldEffectConfig } from './types';
import { readBassIntensity } from '../music/record-control';
import { DPR_CAP, randomRange } from './utils';

interface Star {
  x: number;
  y: number;
  radius: number;
  start: number;
  lifetimeMs: number;
}

interface Meteor {
  start: number;
  x: number;
  y: number;
  directionX: number;
  directionY: number;
  endX: number;
  endY: number;
  travelMs: number;
  decayMs: number;
  length: number;
}

interface StarfieldState {
  stars: Star[];
  meteors: Meteor[];
  nextMeteorSample: number;
  elapsed: number;
  previousTime: number | null;
  rafId: number;
  width: number;
  height: number;
  isVisible: boolean;
}

export interface StarfieldContext {
  backgroundCanvas: HTMLCanvasElement;
  starsCanvas: HTMLCanvasElement;
  config: BackgroundEffectsConfig;
  ctxBg: CanvasRenderingContext2D;
  ctxSt: CanvasRenderingContext2D;
}

function resizeCanvas(state: StarfieldState, context: StarfieldContext): void {
  const { backgroundCanvas, starsCanvas, ctxBg, ctxSt } = context;
  const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
  state.width = window.innerWidth;
  state.height = window.innerHeight;

  for (const canvas of [backgroundCanvas, starsCanvas]) {
    canvas.width = Math.floor(state.width * dpr);
    canvas.height = Math.floor(state.height * dpr);
    canvas.style.width = `${state.width}px`;
    canvas.style.height = `${state.height}px`;
  }

  ctxBg.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctxSt.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function createStar(state: StarfieldState, config: StarfieldEffectConfig, initial: boolean): Star {
  const minRadius = 0.65 + (config.starSize.min - 1) * 1.45 / 4;
  const maxRadius = 0.65 + (config.starSize.max - 1) * 1.45 / 4;
  const x = Math.random() * state.width;
  const y = Math.random() * state.height;
  const radius = randomRange(minRadius, maxRadius);
  const phase = initial ? Math.random() : 0;
  const lifetimeMs = randomRange(config.lifetimeMs.min, config.lifetimeMs.max);

  return { x, y, radius, start: state.elapsed - phase * lifetimeMs, lifetimeMs };
}

function createStars(state: StarfieldState, config: StarfieldEffectConfig): void {
  const count = Math.ceil(state.width * state.height / config.starDensity);
  state.stars = Array.from({ length: count }, () => createStar(state, config, true));
}

function drawStars(state: StarfieldState, context: StarfieldContext): void {
  const { ctxSt, config: { starfield: config } } = context;
  const riseRatio = 1 - config.fadeRatio;
  ctxSt.clearRect(0, 0, state.width, state.height);
  ctxSt.fillStyle = '#ffffff';
  ctxSt.shadowColor = '#94ccff';
  ctxSt.shadowBlur = 7;

  for (let index = 0; index < state.stars.length; index++) {
    let star = state.stars[index];
    if (state.elapsed - star.start >= star.lifetimeMs) {
      // Start fresh at this frame, without replaying missed lifetimes.
      star = state.stars[index] = createStar(state, config, false);
    }
    const phase = (state.elapsed - star.start) / star.lifetimeMs;
    // At 0 only fade in; at 1 only fade out. The missing stage is instantaneous.
    const progress = phase < riseRatio
      ? phase / riseRatio
      : (1 - phase) / config.fadeRatio;
    const pulse = ((1 - Math.cos(Math.PI * progress)) / 2) ** 3;
    ctxSt.globalAlpha = pulse;
    ctxSt.beginPath();
    ctxSt.arc(star.x, star.y, star.radius * (0.65 + pulse * 0.55), 0, Math.PI * 2);
    ctxSt.fill();
  }

  ctxSt.globalAlpha = 1;
}

function createMeteor(state: StarfieldState, config: MeteorEffectConfig): Meteor {
  const x = randomRange(0, state.width);
  const y = randomRange(0, state.height);
  const isShower = Math.random() < config.showerRatio;
  const offsetX = x - config.radiant.x * state.width;
  const offsetY = y - config.radiant.y * state.height;
  const radiantDistance = Math.hypot(offsetX, offsetY);
  // At the radiant itself the outward direction is undefined; choose a finite axis.
  const angle = isShower ? 0 : randomRange(0, Math.PI * 2);
  const directionX = isShower ? (radiantDistance === 0 ? 0 : offsetX / radiantDistance) : Math.cos(angle);
  const directionY = isShower ? (radiantDistance === 0 ? 1 : offsetY / radiantDistance) : Math.sin(angle);
  const speed = randomRange(config.speed.min, config.speed.max);
  const decayMs = randomRange(config.decayMs.min, config.decayMs.max);
  // Foreshorten shower trails near the radiant without changing speed or lifetime.
  const length = Math.min(
    245,
    Math.min(state.width * 0.66, state.height * 0.8) * 0.38,
    isShower ? radiantDistance : Infinity,
  );
  return {
    start: state.elapsed,
    x,
    y,
    directionX,
    directionY,
    endX: x + directionX * config.maxDistance,
    endY: y + directionY * config.maxDistance,
    travelMs: config.maxDistance / speed * 1000,
    decayMs,
    length,
  };
}

function drawMeteor(elapsed: number, ctxBg: CanvasRenderingContext2D, meteor: Meteor): void {
  const age = elapsed - meteor.start;
  const progress = age / meteor.decayMs;
  const { directionX, directionY, length } = meteor;
  const travelProgress = Math.min(1, age / meteor.travelMs);
  const x = meteor.x + (meteor.endX - meteor.x) * travelProgress;
  const y = meteor.y + (meteor.endY - meteor.y) * travelProgress;
  const tailX = x - length * directionX;
  const tailY = y - length * directionY;

  ctxBg.save();
  ctxBg.shadowColor = '#94ccff';
  ctxBg.shadowBlur = 7;
  ctxBg.globalAlpha = Math.sin(progress * Math.PI);
  const tail = ctxBg.createLinearGradient(x, y, tailX, tailY);
  tail.addColorStop(0, '#ffffff');
  tail.addColorStop(0.22, '#b4ddffcc');
  tail.addColorStop(1, '#81baff00');
  ctxBg.fillStyle = tail;
  ctxBg.beginPath();
  ctxBg.moveTo(x + directionY * 1.7, y - directionX * 1.7);
  ctxBg.lineTo(tailX, tailY);
  ctxBg.lineTo(x - directionY * 1.7, y + directionX * 1.7);
  ctxBg.fill();
  ctxBg.fillStyle = '#ffffff';
  ctxBg.beginPath();
  ctxBg.arc(x, y, 2.6, 0, Math.PI * 2);
  ctxBg.fill();
  ctxBg.restore();
}

function drawMeteors(state: StarfieldState, ctx: CanvasRenderingContext2D): void {
  if (!state.meteors.length) return;
  ctx.clearRect(0, 0, state.width, state.height);
  state.meteors = state.meteors.filter(meteor => state.elapsed - meteor.start < meteor.decayMs);
  for (const meteor of state.meteors) drawMeteor(state.elapsed, ctx, meteor);
}

/**
 * Renders independently renewing, twinkling stars and occasional meteors.
 * The returned teardown cancels animation and removes lifecycle listeners.
 */
export function initStarfieldCore(
  backgroundCanvas: HTMLCanvasElement,
  starsCanvas: HTMLCanvasElement,
  config: BackgroundEffectsConfig,
  ctxBg: CanvasRenderingContext2D,
  ctxSt: CanvasRenderingContext2D,
): () => void {
  const state: StarfieldState = {
    stars: [],
    meteors: [],
    nextMeteorSample: 1200,
    elapsed: 0,
    previousTime: null,
    rafId: 0,
    width: 0,
    height: 0,
    isVisible: !document.hidden,
  };
  const context: StarfieldContext = { backgroundCanvas, starsCanvas, config, ctxBg, ctxSt };

  const animateFrame = (now: number): void => {
    state.rafId = 0;
    if (!state.isVisible) return;

    // The first RAF is time zero; hidden time never advances the animation clock.
    if (state.previousTime !== null) {
      state.elapsed += now - state.previousTime;
    }
    state.previousTime = now;
    drawStars(state, context);

    const { meteor } = config;
    if (meteor.enabled && state.elapsed >= state.nextMeteorSample) {
      const intensity = readBassIntensity(meteor.music);
      const probability = intensity === null ? meteor.prob : meteor.music.prob * intensity ** 2;
      if (probability === 1 || Math.random() < probability) {
        state.meteors.push(createMeteor(state, meteor));
      }
      // Skip missed samples instead of catching up in a burst after a delayed frame.
      state.nextMeteorSample = state.elapsed + meteor.sampleIntervalMs;
    }
    drawMeteors(state, ctxBg);

    state.rafId = requestAnimationFrame(animateFrame);
  };
  const handleResize = (): void => {
    resizeCanvas(state, context);
    createStars(state, config.starfield);
    drawStars(state, context);
    drawMeteors(state, ctxBg);
  };
  const handleVisibilityChange = (): void => {
    state.isVisible = !document.hidden;
    state.previousTime = null;
    if (!state.isVisible && state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    } else if (state.isVisible && !state.rafId) {
      state.rafId = requestAnimationFrame(animateFrame);
    }
  };

  handleResize();
  if (state.isVisible) {
    state.rafId = requestAnimationFrame(animateFrame);
  }
  window.addEventListener('resize', handleResize);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return () => {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    window.removeEventListener('resize', handleResize);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  };
}
