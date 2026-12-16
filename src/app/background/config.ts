import { assertBoolean, assertFiniteNumber, assertObject } from '../../shared/validation.ts';
import type { MeteorEffectConfig, StarfieldEffectConfig } from './types';

function resolvePositiveRange(config: unknown, path: string): [number, number] {
  if (!Array.isArray(config) || config.length !== 2) {
    throw new Error(`Invalid ${path} (must be a [min, max] tuple)`);
  }
  const min = assertFiniteNumber(config[0], `${path}.0`);
  const max = assertFiniteNumber(config[1], `${path}.1`);
  if (min <= 0 || min > max) {
    throw new Error(`Invalid ${path} range (0 < min <= max required)`);
  }
  return [min, max];
}

function resolveRatio(config: unknown, path: string): number {
  const ratio = assertFiniteNumber(config, path);
  if (ratio < 0 || ratio > 1) {
    throw new Error(`Invalid ${path} (must be within [0, 1])`);
  }
  return ratio;
}

export function resolveStarfieldEffectConfig(config: unknown): StarfieldEffectConfig {
  const raw = assertObject<Partial<StarfieldEffectConfig>>(config, 'effects.starfield');
  const starDensity = assertFiniteNumber(raw.starDensity, 'effects.starfield.starDensity');
  if (starDensity <= 0) {
    throw new Error('Invalid effects.starfield.starDensity (must be > 0 CSS px² per star)');
  }

  const starSize = resolvePositiveRange(raw.starSize, 'effects.starfield.starSize');
  const lifetimeMs = resolvePositiveRange(raw.lifetimeMs, 'effects.starfield.lifetimeMs');
  const fadeRatio = resolveRatio(raw.fadeRatio, 'effects.starfield.fadeRatio');

  return {
    enabled: assertBoolean(raw.enabled, 'effects.starfield.enabled'),
    starDensity,
    starSize,
    lifetimeMs,
    fadeRatio,
  };
}

export function resolveMeteorEffectConfig(config: unknown): MeteorEffectConfig {
  const meteor = assertObject<Partial<MeteorEffectConfig>>(config, 'effects.meteor');
  const sampleFreqHz = assertFiniteNumber(meteor.sampleFreqHz, 'effects.meteor.sampleFreqHz');
  if (sampleFreqHz <= 0) {
    throw new Error('Invalid effects.meteor.sampleFreqHz (must be > 0)');
  }
  const prob = resolveRatio(meteor.prob, 'effects.meteor.prob');
  const music = assertObject<MeteorEffectConfig['music']>(meteor.music, 'effects.meteor.music');
  const musicProb = resolveRatio(music.prob, 'effects.meteor.music.prob');
  const fftSize = assertFiniteNumber(music.fftSize, 'effects.meteor.music.fftSize');
  if (!Number.isInteger(fftSize) || fftSize < 32 || fftSize > 32768 || (fftSize & (fftSize - 1)) !== 0) {
    throw new Error('Invalid effects.meteor.music.fftSize (must be a power of 2 within [32, 32768])');
  }
  const frequencyHz = resolvePositiveRange(music.frequencyHz, 'effects.meteor.music.frequencyHz');
  if (frequencyHz[0] === frequencyHz[1]) {
    throw new Error('Invalid effects.meteor.music.frequencyHz range (0 < min < max required)');
  }
  const averageMs = assertFiniteNumber(music.averageMs, 'effects.meteor.music.averageMs');
  const releaseMs = assertFiniteNumber(music.releaseMs, 'effects.meteor.music.releaseMs');
  if (averageMs <= 0) {
    throw new Error('Invalid effects.meteor.music.averageMs (must be > 0)');
  }
  if (releaseMs <= 0) {
    throw new Error('Invalid effects.meteor.music.releaseMs (must be > 0)');
  }
  const radiant = assertObject<MeteorEffectConfig['radiant']>(meteor.radiant, 'effects.meteor.radiant');
  const x = assertFiniteNumber(radiant.x, 'effects.meteor.radiant.x');
  const y = assertFiniteNumber(radiant.y, 'effects.meteor.radiant.y');
  const showerRatio = resolveRatio(meteor.showerRatio, 'effects.meteor.showerRatio');
  const distanceRatio = resolvePositiveRange(meteor.distanceRatio, 'effects.meteor.distanceRatio');
  const speed = resolvePositiveRange(meteor.speed, 'effects.meteor.speed');
  const decayMs = resolvePositiveRange(meteor.decayMs, 'effects.meteor.decayMs');

  return {
    enabled: assertBoolean(meteor.enabled, 'effects.meteor.enabled'),
    sampleFreqHz,
    prob,
    music: { prob: musicProb, fftSize, frequencyHz, averageMs, releaseMs },
    radiant: { x, y },
    showerRatio,
    distanceRatio,
    speed,
    decayMs,
  };
}
