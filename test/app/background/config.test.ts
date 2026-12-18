import { describe, expect, it } from 'vitest';
import { resolveMeteorEffectConfig, resolveStarfieldEffectConfig } from '../../../src/app/background/config';

describe('resolveStarfieldEffectConfig', () => {
  const config = {
    enabled: true,
    starDensity: 7200,
    starSize: [1, 5],
    lifetimeMs: [1750, 4800],
    fadeRatio: 0.5,
  };

  it('only forwards renderer settings to the page', () => {
    expect(resolveStarfieldEffectConfig({ ...config, mouseRadius: 200 })).toEqual(config);
  });

  it.each([1, 7200, 14400.5])('accepts %s CSS px² per star', (starDensity) => {
    expect(resolveStarfieldEffectConfig({ ...config, starDensity }).starDensity).toBe(starDensity);
  });

  it('rejects non-object settings', () => {
    expect(() => resolveStarfieldEffectConfig(null)).toThrow('effects.starfield');
  });

  it.each([
    ['enabled', 'true'],
    ['starDensity', 0],
    ['starDensity', Infinity],
    ['fadeRatio', 1.1],
    ['starSize', [0, 1]],
    ['lifetimeMs', [0, 1]],
  ] as const)('rejects %s = %j', (key, value) => {
    expect(() => resolveStarfieldEffectConfig({ ...config, [key]: value })).toThrow(`effects.starfield.${key}`);
  });

  it('accepts fixed positive size and lifetime tuples', () => {
    const fixed = { ...config, starSize: [1, 1], lifetimeMs: [1000, 1000] };
    expect(resolveStarfieldEffectConfig(fixed)).toEqual(fixed);
  });
});

describe('resolveMeteorEffectConfig', () => {
  const config = {
    enabled: true, sampleFreqHz: 1, prob: 0.05,
    music: { prob: 0.5, fftSize: 2048, frequencyHz: [40, 200], averageMs: 1000, releaseMs: 200 },
    radiant: { x: 0.5, y: 0.2 }, showerRatio: 0.85,
    distanceRatio: [0.1, 0.3],
    speed: [360, 520], decayMs: [1100, 1400],
  };

  it('only forwards meteor renderer settings', () => {
    expect(resolveMeteorEffectConfig({ ...config, starDensity: 'high' })).toEqual(config);
  });

  it('accepts disabled meteors and independent probabilities', () => {
    const meteor = { ...config, enabled: false, prob: 0, music: { ...config.music, prob: 1 } };
    expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
  });

  it.each([32, 2048, 32768])('accepts FFT size %s', (fftSize) => {
    const meteor = { ...config, music: { ...config.music, fftSize } };
    expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
  });

  it.each([
    ['prob', 1.1],
    ['fftSize', 16], ['fftSize', 65536], ['fftSize', 33], ['fftSize', 32.5],
    ['frequencyHz', [0, 200]], ['frequencyHz', [200, 200]],
    ['averageMs', 0], ['releaseMs', 0],
  ] as const)('rejects invalid music.%s = %j', (key, value) => {
    expect(() => resolveMeteorEffectConfig({ ...config, music: { ...config.music, [key]: value } }))
      .toThrow(`effects.meteor.music.${key}`);
  });

  it('requires music settings', () => {
    expect(() => resolveMeteorEffectConfig({ ...config, music: null })).toThrow('effects.meteor.music');
  });

  it('accepts off-screen radiants', () => {
    const meteor = { ...config, radiant: { x: -0.5, y: 1.5 } };
    expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
  });

  it.each([0.2, 60])('accepts sampling frequency %s Hz', (sampleFreqHz) => {
    const meteor = { ...config, sampleFreqHz };
    expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
  });

  it.each([0, Infinity])(
    'rejects invalid sampling frequency %j', (sampleFreqHz) => {
      expect(() => resolveMeteorEffectConfig({ ...config, sampleFreqHz }))
        .toThrow('effects.meteor.sampleFreqHz');
    },
  );

  it.each([
    ['enabled', 'true'],
    ['prob', 1.1],
    ['radiant', null],
    ['radiant', { x: NaN, y: 0 }], ['radiant', { x: 0, y: Infinity }],
    ['showerRatio', 1.1],
    ['distanceRatio', [0, 1]], ['speed', [0, 1]], ['decayMs', [0, 1]],
  ])('rejects invalid %s = %j', (key, value) => {
    expect(() => resolveMeteorEffectConfig({ ...config, [key]: value })).toThrow(`effects.meteor.${key}`);
  });

  it('accepts distanceRatio above one and fixed positive ranges', () => {
    const meteor = { ...config, distanceRatio: [2, 2], speed: [360, 360], decayMs: [1100, 1100] };
    expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
  });

  it('rejects non-object settings', () => {
    expect(() => resolveMeteorEffectConfig(null)).toThrow('effects.meteor');
  });
});
