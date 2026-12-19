import type { BackgroundEffectsConfig, MeteorEffectConfig, StarfieldEffectConfig } from './types';
import { readBassIntensity } from '../music/record-control';
import { DPR_CAP, randomRange } from './utils';
import { drawStarPoint, starPointRadius, starPulse, starRadius } from '../../shared/utils';

const TRAIL_WIDTH_RATIO = 0.9;
const METEOR_RADIUS = 2.6;
const METEOR_TRAIL_HALF_WIDTH = METEOR_RADIUS * TRAIL_WIDTH_RATIO;
const GLOW_COLOR = '#94ccff';
const GLOW_BLUR = 7;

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
  trailOffsetX: number;
  trailOffsetY: number;
  endX: number;
  endY: number;
  travelMs: number;
  decayMs: number;
}

interface StarfieldState {
  stars: Star[];
  meteors: Meteor[];
  nextMeteorSample: number;
  elapsed: number;
  starElapsed: number;
  previousTime: number | null;
  rafId: number;
  width: number;
  height: number;
  dpr: number;
  phase: number;
  trail: { start: number; durationMs: number; centerX: number; centerY: number; from: number; target: number; angle: number } | null;
}

export interface StarfieldContext {
  backgroundCanvas: HTMLCanvasElement;
  starsCanvas: HTMLCanvasElement;
  config: BackgroundEffectsConfig;
  ctxBg: CanvasRenderingContext2D;
  ctxSt: CanvasRenderingContext2D;
}

function createStar(state: StarfieldState, config: StarfieldEffectConfig, initial: boolean): Star {
  const minRadius = starRadius(config.starSize[0]);
  const maxRadius = starRadius(config.starSize[1]);
  const x = Math.random() * state.width;
  const y = Math.random() * state.height;
  const radius = randomRange(minRadius, maxRadius);
  const phase = initial ? Math.random() : 0;
  const lifetimeMs = randomRange(...config.lifetimeMs);

  return { x, y, radius, start: state.starElapsed - phase * lifetimeMs, lifetimeMs };
}

function drawStars(
  state: StarfieldState,
  ctxSt: CanvasRenderingContext2D,
  config: StarfieldEffectConfig,
  trailOpacity: number,
): void {
  ctxSt.clearRect(0, 0, state.width, state.height);
  ctxSt.fillStyle = '#ffffff';
  ctxSt.shadowColor = GLOW_COLOR;
  ctxSt.shadowBlur = GLOW_BLUR;

  const { trail } = state;
  for (let index = 0; index < state.stars.length; index++) {
    let star = state.stars[index];
    if (!trail && state.starElapsed - star.start >= star.lifetimeMs) {
      // Start fresh at this frame, without replaying missed lifetimes.
      star = state.stars[index] = createStar(state, config, false);
    }
    const phase = (state.starElapsed - star.start) / star.lifetimeMs;
    const pulse = starPulse(phase, config.fadeRatio);
    if (trail && trailOpacity > 0 && pulse >= 0.001) {
      const { centerX, centerY, angle } = trail;
      const dx = star.x - centerX;
      const dy = star.y - centerY;
      const radius = Math.hypot(dx, dy);
      if (radius > 0) {
        // Trace the full path from the starting position; fade only its brightness.
        const head = Math.atan2(dy, dx);
        const tail = head - angle;
        const gradient = ctxSt.createLinearGradient(
          centerX + radius * Math.cos(tail), centerY + radius * Math.sin(tail),
          star.x, star.y,
        );
        gradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
        gradient.addColorStop(1, '#ffffff');
        ctxSt.globalAlpha = pulse * trailOpacity;
        ctxSt.lineWidth = 2 * starPointRadius(star.radius, pulse) * TRAIL_WIDTH_RATIO;
        ctxSt.strokeStyle = gradient;
        ctxSt.beginPath();
        ctxSt.arc(centerX, centerY, radius, tail, head, angle < 0);
        // Blurring the bounds of a long arc is expensive. Keep the glow on the point only.
        ctxSt.shadowBlur = 0;
        ctxSt.stroke();
        ctxSt.shadowBlur = GLOW_BLUR;
      }
    }
    drawStarPoint(ctxSt, star.x, star.y, star.radius, pulse);
  }

  ctxSt.globalAlpha = 1;
}

function advanceStarTrail(state: StarfieldState, config: StarfieldEffectConfig): number {
  const trail = state.trail;
  if (!trail) return 0;
  const progress = Math.min((state.elapsed - trail.start) / trail.durationMs, 1);
  const angle = (trail.target - trail.from)
    * (1 - Math.cos(Math.PI * progress)) / 2;
  const delta = angle - trail.angle;
  const cos = Math.cos(delta);
  const sin = Math.sin(delta);
  for (const star of state.stars) {
    const x = star.x - trail.centerX;
    const y = star.y - trail.centerY;
    star.x = trail.centerX + x * cos - y * sin;
    star.y = trail.centerY + x * sin + y * cos;
  }
  trail.angle = angle;
  state.phase = progress === 1 ? trail.target : trail.from + angle;
  if (progress < 1) return Math.sin(Math.PI * progress);

  state.trail = null;
  // Only replace offscreen stars after the motion; live arcs never jump to a new star.
  state.stars = state.stars.map(star =>
    star.x < 0 || star.x > state.width || star.y < 0 || star.y > state.height
      ? createStar(state, config, true)
      : star);
  return 0;
}

function createMeteor(state: StarfieldState, config: MeteorEffectConfig): Meteor {
  const x = randomRange(0, state.width);
  const y = randomRange(0, state.height);
  // At the radiant itself the outward direction is undefined; point down.
  let directionX = 0;
  let directionY = 1;
  if (Math.random() < config.showerRatio) {
    const dx = x - config.radiant.x * state.width;
    const dy = y - config.radiant.y * state.height;
    const length = Math.hypot(dx, dy);
    if (length !== 0) {
      directionX = dx / length;
      directionY = dy / length;
    }
  } else {
    const angle = randomRange(0, Math.PI * 2);
    directionX = Math.cos(angle);
    directionY = Math.sin(angle);
  }

  const speed = randomRange(...config.speed);
  const decayMs = randomRange(...config.decayMs);
  const distance = randomRange(...config.distanceRatio) * Math.min(state.width, state.height);
  return {
    start: state.elapsed,
    x,
    y,
    trailOffsetX: directionY * METEOR_TRAIL_HALF_WIDTH,
    trailOffsetY: -directionX * METEOR_TRAIL_HALF_WIDTH,
    endX: x + directionX * distance,
    endY: y + directionY * distance,
    travelMs: distance / speed * 1000,
    decayMs,
  };
}

function drawMeteor(elapsed: number, ctxBg: CanvasRenderingContext2D, meteor: Meteor): void {
  const age = elapsed - meteor.start;
  const progress = age / meteor.decayMs;
  const { trailOffsetX, trailOffsetY } = meteor;
  const travelAge = Math.min(age, meteor.travelMs);
  const travelProgress = meteor.travelMs === 0 ? 1 : travelAge / meteor.travelMs;
  const x = meteor.x + (meteor.endX - meteor.x) * travelProgress;
  const y = meteor.y + (meteor.endY - meteor.y) * travelProgress;
  // Constant speed makes passage time linear along the trail; two stops suffice.
  // Only live meteors reach this function, so both alphas remain in [0, 1].
  const headAlpha = 1 - (age - travelAge) / meteor.decayMs;
  const tailAlpha = 1 - progress;

  ctxBg.save();
  ctxBg.shadowColor = GLOW_COLOR;
  ctxBg.shadowBlur = GLOW_BLUR;
  ctxBg.globalAlpha = Math.sin(progress * Math.PI);
  const tail = ctxBg.createLinearGradient(x, y, meteor.x, meteor.y);
  tail.addColorStop(0, `rgba(255, 255, 255, ${headAlpha})`);
  tail.addColorStop(1, `rgba(129, 186, 255, ${tailAlpha})`);
  ctxBg.fillStyle = tail;
  ctxBg.beginPath();
  ctxBg.moveTo(x + trailOffsetX, y + trailOffsetY);
  ctxBg.lineTo(meteor.x, meteor.y);
  ctxBg.lineTo(x - trailOffsetX, y - trailOffsetY);
  ctxBg.fill();
  ctxBg.fillStyle = '#ffffff';
  ctxBg.beginPath();
  ctxBg.arc(x, y, METEOR_RADIUS, 0, Math.PI * 2);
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
 * The controller accepts angles in radians and owns drawing lifecycle only.
 */
export function initStarfieldCore(
  backgroundCanvas: HTMLCanvasElement,
  starsCanvas: HTMLCanvasElement,
  config: BackgroundEffectsConfig,
  ctxBg: CanvasRenderingContext2D,
  ctxSt: CanvasRenderingContext2D,
  initialAngle: number,
): { rotateTo(_angle: number, _durationMs: number): void; stopRotation(): void; destroy(): void } {
  const state: StarfieldState = {
    stars: [],
    meteors: [],
    nextMeteorSample: 1200,
    elapsed: 0,
    starElapsed: 0,
    previousTime: null,
    rafId: 0,
    width: 0,
    height: 0,
    dpr: 0,
    trail: null,
    phase: initialAngle,
  };
  let trailResizePending = false;
  const resizeCanvas = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, state.trail ? 1 : DPR_CAP);
    if (state.dpr === dpr && state.width === window.innerWidth && state.height === window.innerHeight) return;

    state.dpr = dpr;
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
  };

  const animateFrame = (now: number): void => {
    state.rafId = 0;
    if (document.hidden) return;

    // The first RAF is time zero; hidden time never advances the animation clock.
    const delta = state.previousTime === null ? 0 : now - state.previousTime;
    state.elapsed += delta;
    // Freeze the shared star clock during rotation instead of adjusting every star.
    if (!state.trail) state.starElapsed += delta;
    state.previousTime = now;
    const previousAngle = state.trail?.angle;
    const trailOpacity = advanceStarTrail(state, config.starfield);
    // Resize on the drawing frame so the cleared buffers never appear blank.
    if (trailResizePending || previousAngle === 0 || (previousAngle !== undefined && !state.trail)) {
      resizeCanvas();
      trailResizePending = false;
    }
    drawStars(state, ctxSt, config.starfield, trailOpacity);

    const { meteor } = config;
    if (meteor.enabled && state.elapsed >= state.nextMeteorSample) {
      const intensity = readBassIntensity(meteor.music);
      const probability = intensity === null ? meteor.prob : meteor.music.prob * intensity ** 2;
      if (probability === 1 || Math.random() < probability) {
        state.meteors.push(createMeteor(state, meteor));
      }
      // Skip missed samples instead of catching up in a burst after a delayed frame.
      state.nextMeteorSample = state.elapsed + 1000 / meteor.sampleFreqHz;
    }
    drawMeteors(state, ctxBg);

    state.rafId = requestAnimationFrame(animateFrame);
  };
  const handleResize = (): void => {
    state.trail = null;
    resizeCanvas();
    const count = Math.ceil(state.width * state.height / config.starfield.starDensity);
    state.stars = Array.from({ length: count }, () => createStar(state, config.starfield, true));
    drawStars(state, ctxSt, config.starfield, 0);
    drawMeteors(state, ctxBg);
  };
  const stopRotation = (): void => {
    trailResizePending ||= state.trail !== null;
    state.trail = null;
  };
  const rotateTo = (target: number, durationMs: number): void => {
    stopRotation();
    if (target === state.phase) return;
    const landscape = state.width > state.height;
    state.trail = {
      start: state.elapsed,
      durationMs,
      centerX: landscape ? state.width / 2 : state.width,
      centerY: landscape ? state.height : state.height / 2,
      from: state.phase,
      target,
      angle: 0,
    };
  };
  const handleVisibilityChange = (): void => {
    state.previousTime = null;
    if (document.hidden && state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    } else if (!document.hidden && !state.rafId) {
      state.rafId = requestAnimationFrame(animateFrame);
    }
  };

  handleResize();
  if (!document.hidden) {
    state.rafId = requestAnimationFrame(animateFrame);
  }
  window.addEventListener('resize', handleResize);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return {
    rotateTo,
    stopRotation,
    destroy() {
      if (state.rafId) cancelAnimationFrame(state.rafId);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    },
  };
}
