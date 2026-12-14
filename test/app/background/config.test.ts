import { describe, expect, it } from 'vitest';
import { resolveMeteorEffectConfig, resolveStarfieldEffectConfig } from '../../../src/app/background/config';

describe('resolveStarfieldEffectConfig', () => {
  const config = {
    enabled: true,
    starDensity: 7200,
    starSize: { min: 1, max: 5 },
    lifetimeMs: { min: 1750, max: 4800 },
    fadeRatio: 0.5,
  };

  it('only forwards renderer settings to the page', () => {
    expect(resolveStarfieldEffectConfig({ ...config, mouseRadius: 200 })).toEqual(config);
  });

  it.each([1, 7200, 14400.5])('accepts %s CSS px² per star', (starDensity) => {
    expect(resolveStarfieldEffectConfig({ ...config, starDensity }).starDensity).toBe(starDensity);
  });

  it.each([null, undefined, [], 'invalid'])('rejects non-object settings: %j', (value) => {
    expect(() => resolveStarfieldEffectConfig(value)).toThrow('effects.starfield');
  });

  it.each([
    ['enabled', 'true'],
    ['starDensity', undefined],
    ['starDensity', 'invalid'],
    ['starSize', { min: 0, max: 1 }],
    ['starSize', { min: 2, max: 1 }],
    ['starSize', { min: 1, max: Infinity }],
    ['starDensity', 'high'],
    ['starDensity', 0],
    ['starDensity', -1],
    ['starDensity', Infinity],
    ['starDensity', NaN],
    ['fadeRatio', undefined],
    ['fadeRatio', -0.1],
    ['fadeRatio', 1.1],
    ['fadeRatio', Infinity],
    ['fadeRatio', NaN],
  ] as const)('rejects %s = %j', (key, value) => {
    expect(() => resolveStarfieldEffectConfig({ ...config, [key]: value })).toThrow(`effects.starfield.${key}`);
  });

  it.each([0, 1])('accepts fadeRatio boundary %s and fixed lifetime', (fadeRatio) => {
    const fixed = { ...config, fadeRatio, lifetimeMs: { min: 1000, max: 1000 } };
    expect(resolveStarfieldEffectConfig(fixed)).toEqual(fixed);
  });

  it.each([
    undefined, null, 1000, {}, { min: 0, max: 1 }, { min: -1, max: 1 },
    { min: 2, max: 1 }, { min: NaN, max: 1 }, { min: 1, max: Infinity },
    { min: Infinity, max: Infinity }, { min: 1, max: NaN },
    { min: '1', max: 2 }, { min: 1 }, { max: 1 },
  ])('rejects invalid lifetimeMs %j without speedFactor fallback', (lifetimeMs) => {
    expect(() => resolveStarfieldEffectConfig({ ...config, lifetimeMs, speedFactor: 0.5 }))
      .toThrow('effects.starfield.lifetimeMs');
  });
});

describe('resolveMeteorEffectConfig', () => {
  const config = {
    enabled: true, sampleIntervalMs: 1000, prob: 0.05,
    music: { prob: 0.5, fftSize: 2048, frequencyHz: { min: 40, max: 200 }, averageMs: 1000, releaseMs: 200 },
    radiant: { x: 0.5, y: 0.2 }, showerRatio: 0.85,
    maxDistance: 600,
    speed: { min: 360, max: 520 }, decayMs: { min: 1100, max: 1400 },
  };

  it('only forwards meteor renderer settings', () => {
    expect(resolveMeteorEffectConfig({ ...config, starDensity: 'high' })).toEqual(config);
  });

  it.each([
    [0, 0], [1, 1], [0, 1], [1, 0], [0.6, 0.5], [0.33, 0.33],
  ])('accepts disabled meteors and independent probabilities %s / %s', (prob, musicProb) => {
    const meteor = { ...config, enabled: false, sampleIntervalMs: 500, prob, music: { ...config.music, prob: musicProb } };
    expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
  });

  it.each([
    undefined, null, [], {}, '0.33', -0.1, 1.1, NaN, -Infinity, Infinity,
    { base: 0.05, peak: 0.5 }, { base: 0.05 }, { min: 0.05, max: 0.5 },
  ])('rejects invalid prob or obsolete object structure %j', (prob) => {
    expect(() => resolveMeteorEffectConfig({ ...config, prob }))
      .toThrow('effects.meteor.prob');
  });

  it.each([32, 2048, 32768])('accepts FFT size %s', (fftSize) => {
    const meteor = { ...config, music: { ...config.music, fftSize } };
    expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
  });

  it.each([
    ['prob', undefined], ['prob', -0.1], ['prob', 1.1], ['prob', NaN], ['prob', Infinity], ['prob', '0.5'],
    ['fftSize', undefined], ['fftSize', 16], ['fftSize', 65536], ['fftSize', 33],
    ['fftSize', 32.5], ['fftSize', NaN], ['fftSize', Infinity], ['fftSize', '2048'],
    ['frequencyHz', undefined], ['frequencyHz', {}], ['frequencyHz', { min: 0, max: 200 }],
    ['frequencyHz', { min: -1, max: 200 }], ['frequencyHz', { min: 200, max: 200 }],
    ['frequencyHz', { min: 201, max: 200 }], ['frequencyHz', { min: 40, max: Infinity }],
    ['frequencyHz', { min: NaN, max: 200 }], ['frequencyHz', { min: '40', max: 200 }],
    ['frequencyHz', { min: 40 }], ['frequencyHz', { max: 200 }],
    ...(['averageMs', 'releaseMs'] as const).flatMap((key) =>
      [undefined, 0, -1, NaN, Infinity, '200'].map((value) => [key, value] as const)),
  ] as const)('rejects invalid music.%s = %j', (key, value) => {
    expect(() => resolveMeteorEffectConfig({ ...config, music: { ...config.music, [key]: value } }))
      .toThrow(`effects.meteor.music.${key}`);
  });

  it.each([undefined, null, [], 'invalid'])('requires music settings %j', (music) => {
    expect(() => resolveMeteorEffectConfig({ ...config, music })).toThrow('effects.meteor.music');
  });

  it.each([0.33, { min: 0.05, max: 0.5 }])('rejects obsolete probability field %j', (probability) => {
    expect(() => resolveMeteorEffectConfig({ ...config, prob: undefined, probability }))
      .toThrow('effects.meteor.prob');
  });

  it.each([0, 1])('accepts showerRatio %s and off-screen radiants', (showerRatio) => {
    const meteor = { ...config, radiant: { x: -0.5, y: 1.5 }, showerRatio };
    expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
  });

  it.each([
    ['radiant', undefined], ['radiant', null], ['radiant', {}],
    ['radiant', { x: NaN, y: 0 }], ['radiant', { x: 0, y: Infinity }],
    ['radiant', { x: '0.5', y: 0 }], ['radiant', { x: 0 }],
    ['showerRatio', undefined], ['showerRatio', -0.1], ['showerRatio', 1.1],
    ['showerRatio', NaN], ['showerRatio', Infinity], ['showerRatio', '0.85'],
    ['maxDistance', undefined], ['maxDistance', null], ['maxDistance', 0],
    ['maxDistance', -1], ['maxDistance', NaN], ['maxDistance', Infinity],
    ['maxDistance', '600'],
  ])('rejects invalid %s = %j', (key, value) => {
    expect(() => resolveMeteorEffectConfig({ ...config, [key]: value })).toThrow(`effects.meteor.${key}`);
  });

  it.each([
    undefined,
    null,
    { ...config, enabled: undefined },
    { ...config, enabled: 'true' },
    { enabled: true, intervalMs: { min: 1000, max: 5000 }, durationMs: 1250 },
    { enabled: true, sampleIntervalMs: 1000, probability: 0.33, durationMs: 1250 },
    { ...config, sampleIntervalMs: undefined },
    { ...config, sampleIntervalMs: 0 },
    { ...config, sampleIntervalMs: -1 },
    { ...config, sampleIntervalMs: Infinity },
    { ...config, sampleIntervalMs: NaN },
  ])('rejects missing or invalid meteor settings: %j', (meteor) => {
    expect(() => resolveMeteorEffectConfig(meteor)).toThrow('effects.meteor');
  });

  for (const key of ['speed', 'decayMs'] as const) {
    it.each([
      undefined, null, 1250, {},
      { min: 0, max: 1 }, { min: -1, max: 1 }, { min: 2, max: 1 },
      { min: NaN, max: 1 }, { min: 1, max: Infinity },
      { min: Infinity, max: Infinity }, { min: 1, max: NaN },
      { min: '1', max: 2 }, { min: 1 }, { max: 1 },
    ])(`rejects invalid ${key} range: %j`, (range) => {
      expect(() => resolveMeteorEffectConfig({
        ...config, [key]: range,
      })).toThrow(`effects.meteor.${key}`);
    });

    it(`accepts a fixed positive ${key} range`, () => {
      const meteor = { ...config, [key]: { min: 1, max: 1 } };
      expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
    });
  }

  it.each([null, undefined, [], 'invalid'])('rejects non-object settings: %j', (value) => {
    expect(() => resolveMeteorEffectConfig(value)).toThrow('effects.meteor');
  });
});
