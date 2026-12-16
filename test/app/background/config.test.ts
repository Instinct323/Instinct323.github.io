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

  it.each([null, undefined, [], 'invalid'])('rejects non-object settings: %j', (value) => {
    expect(() => resolveStarfieldEffectConfig(value)).toThrow('effects.starfield');
  });

  it.each([
    ['enabled', 'true'],
    ['starDensity', undefined],
    ['starDensity', 'invalid'],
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

  it.each([0, 1])('accepts fadeRatio boundary %s', (fadeRatio) => {
    const fixed = { ...config, fadeRatio };
    expect(resolveStarfieldEffectConfig(fixed)).toEqual(fixed);
  });

  for (const key of ['starSize', 'lifetimeMs'] as const) {
    it.each([
      undefined, null, 1000, {}, { min: 1, max: 2 },
      [], [1], [1, 2, 3], [0, 1], [-1, 1], [2, 1],
      [NaN, 1], [1, Infinity], [Infinity, Infinity], [1, NaN],
      [-Infinity, 1], [1, -Infinity], ['1', 2], [1, '2'],
    ].map((value) => [value]))(`rejects invalid ${key} tuple: %j`, (range) => {
      expect(() => resolveStarfieldEffectConfig({ ...config, [key]: range }))
        .toThrow(`effects.starfield.${key}`);
    });

    it(`accepts a fixed positive ${key} tuple`, () => {
      const fixed = { ...config, [key]: [1, 1] };
      expect(resolveStarfieldEffectConfig(fixed)).toEqual(fixed);
    });
  }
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

  it.each([
    [0, 0], [1, 1], [0, 1], [1, 0], [0.6, 0.5], [0.33, 0.33],
  ])('accepts disabled meteors and independent probabilities %s / %s', (prob, musicProb) => {
    const meteor = { ...config, enabled: false, sampleFreqHz: 2, prob, music: { ...config.music, prob: musicProb } };
    expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
  });

  it.each([
    undefined, null, [], {}, '0.33', -0.1, 1.1, NaN, -Infinity, Infinity,
  ])('rejects invalid prob %j', (prob) => {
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
    ...[
      undefined, null, {}, { min: 40, max: 200 }, [], [40], [40, 200, 300],
      [0, 200], [-1, 200], [200, 200], [201, 200], [40, Infinity],
      [NaN, 200], [40, NaN], [-Infinity, 200], [40, -Infinity],
      ['40', 200], [40, '200'],
    ].map((value) => ['frequencyHz', value] as const),
    ...(['averageMs', 'releaseMs'] as const).flatMap((key) =>
      [undefined, 0, -1, NaN, Infinity, '200'].map((value) => [key, value] as const)),
  ] as const)('rejects invalid music.%s = %j', (key, value) => {
    expect(() => resolveMeteorEffectConfig({ ...config, music: { ...config.music, [key]: value } }))
      .toThrow(`effects.meteor.music.${key}`);
  });

  it.each([undefined, null, [], 'invalid'])('requires music settings %j', (music) => {
    expect(() => resolveMeteorEffectConfig({ ...config, music })).toThrow('effects.meteor.music');
  });

  it.each([0, 1])('accepts showerRatio %s and off-screen radiants', (showerRatio) => {
    const meteor = { ...config, radiant: { x: -0.5, y: 1.5 }, showerRatio };
    expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
  });

  it.each([0.2, 0.5, 1, 2, 60])('accepts sampling frequency %s Hz', (sampleFreqHz) => {
    const meteor = { ...config, sampleFreqHz };
    expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
  });

  it.each([undefined, null, 0, -1, NaN, Infinity, -Infinity, '2', true, {}, []])(
    'rejects invalid sampling frequency %j', (sampleFreqHz) => {
      expect(() => resolveMeteorEffectConfig({ ...config, sampleFreqHz }))
        .toThrow('effects.meteor.sampleFreqHz');
    },
  );

  it.each([
    ['radiant', undefined], ['radiant', null], ['radiant', {}],
    ['radiant', { x: NaN, y: 0 }], ['radiant', { x: 0, y: Infinity }],
    ['radiant', { x: '0.5', y: 0 }], ['radiant', { x: 0 }],
    ['showerRatio', undefined], ['showerRatio', -0.1], ['showerRatio', 1.1],
    ['showerRatio', NaN], ['showerRatio', Infinity], ['showerRatio', '0.85'],
  ])('rejects invalid %s = %j', (key, value) => {
    expect(() => resolveMeteorEffectConfig({ ...config, [key]: value })).toThrow(`effects.meteor.${key}`);
  });

  it.each([0.1, 0.3, 1, 2])('accepts positive distanceRatio max %s', (max) => {
    const meteor = { ...config, distanceRatio: [0.1, max] };
    expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
  });

  it.each([
    { ...config, enabled: undefined },
    { ...config, enabled: 'true' },
  ])('rejects missing or invalid meteor settings: %j', (meteor) => {
    expect(() => resolveMeteorEffectConfig(meteor)).toThrow('effects.meteor');
  });

  for (const key of ['distanceRatio', 'speed', 'decayMs'] as const) {
    it.each([
      undefined, null, 1250, {},
      { min: 1, max: 2 }, [], [1], [1, 2, 3],
      [0, 1], [-1, 1], [2, 1], [NaN, 1], [1, Infinity],
      [Infinity, Infinity], [1, NaN], [-Infinity, 1], [1, -Infinity],
      ['1', 2], [1, '2'],
    ].map((value) => [value]))(`rejects invalid ${key} range: %j`, (range) => {
      expect(() => resolveMeteorEffectConfig({
        ...config, [key]: range,
      })).toThrow(`effects.meteor.${key}`);
    });

    it(`accepts a fixed positive ${key} range`, () => {
      const meteor = { ...config, [key]: [1, 1] };
      expect(resolveMeteorEffectConfig(meteor)).toEqual(meteor);
    });
  }

  it.each([null, undefined, [], 'invalid'])('rejects non-object settings: %j', (value) => {
    expect(() => resolveMeteorEffectConfig(value)).toThrow('effects.meteor');
  });
});
