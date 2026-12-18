import { assertBoolean, assertFiniteNumber, assertObject, assertPositiveScale, resolvePositiveRange, resolveRatio } from '../validation.ts';

export interface StardustEffectConfig {
  enabled: boolean;
  stars: {
    /** CSS pixels squared per star. */
    density: number;
    size: [number, number];
    /** Excludes primary stars. */
    brightProb: number;
    primaryProb: number;
  };
  motion: {
    durationMs: number;
    distancePx: [number, number];
    /** Fraction of the transition spent in the diffusion phase, within [0, 1). */
    diffuseRatio: number;
  };
  glow: {
    /** Maximum radii for bright and primary stars, respectively. */
    haloRadiusPx: [number, number];
    shadowBlur: number;
    /** One-sided cross-ray length for every primary star. */
    rayLengthPx: number;
  };
}

export function resolveStardustEffectConfig(config: unknown): StardustEffectConfig {
  const raw = assertObject<Partial<StardustEffectConfig>>(config, 'effects.stardust');
  const stars = assertObject<StardustEffectConfig['stars']>(raw.stars, 'effects.stardust.stars');
  const motion = assertObject<StardustEffectConfig['motion']>(raw.motion, 'effects.stardust.motion');
  const glow = assertObject<StardustEffectConfig['glow']>(raw.glow, 'effects.stardust.glow');
  const brightProb = resolveRatio(stars.brightProb, 'effects.stardust.stars.brightProb');
  const primaryProb = resolveRatio(stars.primaryProb, 'effects.stardust.stars.primaryProb');
  if (brightProb + primaryProb > 1) {
    throw new Error('Invalid effects.stardust.stars.brightProb + effects.stardust.stars.primaryProb (must be <= 1)');
  }

  const shadowBlur = assertFiniteNumber(glow.shadowBlur, 'effects.stardust.glow.shadowBlur');
  const rayLengthPx = assertFiniteNumber(glow.rayLengthPx, 'effects.stardust.glow.rayLengthPx');
  if (shadowBlur < 0) {
    throw new Error('Invalid effects.stardust.glow.shadowBlur (must be >= 0)');
  }
  if (rayLengthPx <= 0) {
    throw new Error('Invalid effects.stardust.glow.rayLengthPx (must be > 0)');
  }

  const diffuseRatio = resolveRatio(motion.diffuseRatio, 'effects.stardust.motion.diffuseRatio');
  if (diffuseRatio === 1) {
    throw new Error('Invalid effects.stardust.motion.diffuseRatio (must be within [0, 1))');
  }

  return {
    enabled: assertBoolean(raw.enabled, 'effects.stardust.enabled'),
    stars: {
      density: assertPositiveScale(stars.density, 'effects.stardust.stars.density'),
      size: resolvePositiveRange(stars.size, 'effects.stardust.stars.size'),
      brightProb,
      primaryProb,
    },
    motion: {
      durationMs: assertPositiveScale(motion.durationMs, 'effects.stardust.motion.durationMs'),
      distancePx: resolvePositiveRange(motion.distancePx, 'effects.stardust.motion.distancePx'),
      diffuseRatio,
    },
    glow: {
      haloRadiusPx: resolvePositiveRange(glow.haloRadiusPx, 'effects.stardust.glow.haloRadiusPx'),
      shadowBlur,
      rayLengthPx,
    },
  };
}
