import { describe, expect, it } from 'vitest';
import { computeContentImageOptionsFromConfig } from '~/shared/media/surface';
import { assertStrictlyIncreasingPositiveWidths, selectCandidateWidthsByPolicy } from '~/shared/media/sizing';
import type { SurfaceConfig } from '~/shared/media/types';

const validMediaConfig: SurfaceConfig = {
  grid: {
    columns: { desktop: 3, mobile: 2 },
    gap: '1rem',
  },
  image: {
    format: 'webp',
    quality: 80,
    widths: {
      medium: [320, 640, 960],
      high: [960, 1280, 1920],
    },
    dprScale: {
      low: 1,
      medium: 1.5,
      high: 2,
    },
  },
};

describe('surface width policy validation', () => {
  it('returns an independent candidate array and rejects duplicate or decreasing widths', () => {
    const widths = [320, 640, 960];
    const validated = assertStrictlyIncreasingPositiveWidths(widths, 'image.widths.medium');
    expect(validated).toEqual(widths);
    expect(validated).not.toBe(widths);
    for (const invalid of [[640, 320], [320, 320]]) {
      expect(() => assertStrictlyIncreasingPositiveWidths(invalid, 'image.widths.medium'))
        .toThrow('Invalid image.widths.medium: expected a strictly increasing list of positive numbers.');
    }
  });

  it('accepts unsorted duplicate inferred widths without changing the input', () => {
    const inferredWidths = [600, 400, 600];
    expect(selectCandidateWidthsByPolicy({
      candidateWidths: [320, 640, 960],
      inferredWidths,
      dprScale: 1,
      key: 'image.widths.medium',
    })).toEqual([640]);
    expect(inferredWidths).toEqual([600, 400, 600]);
  });

  it.each([
    { inferredWidths: [] },
    { inferredWidths: [600, 0, 400] },
    { inferredWidths: [600, 1.5, 400] },
    { inferredWidths: [600, Number.NaN, 400] },
  ])(
    'keeps inferred-width boundary validation for %j',
    ({ inferredWidths }) => {
      expect(() => selectCandidateWidthsByPolicy({
        candidateWidths: [320, 640, 960],
        inferredWidths,
        dprScale: 1,
        key: 'image.widths.medium',
      })).toThrow(/image\.widths\.medium\.inferredWidths.*positive integer/);
    },
  );
});

describe('computeContentImageOptionsFromConfig', () => {
  it('is synchronous and returns ContentImageOptions for about surface', () => {
    const result = computeContentImageOptionsFromConfig(validMediaConfig, 'about', {
      alt: 'Avatar',
    });

    expect(result.format).toBe('webp');
    expect(result.quality).toBe(80);
    expect(result.alt).toBe('Avatar');
    expect(result.sizes).toContain('767px');
    expect(Array.isArray(result.widths)).toBe(true);
    expect(result.widths!.length).toBeGreaterThan(0);
  });

  it('is synchronous and returns ContentImageOptions for photography surface', () => {
    const result = computeContentImageOptionsFromConfig(validMediaConfig, 'photography', {});

    expect(result.format).toBe('webp');
    expect(result.quality).toBe(80);
    expect(result.sizes).toContain('vw');
    expect(Array.isArray(result.widths)).toBe(true);
    expect(result.widths!.length).toBeGreaterThan(0);
  });

  it('uses homepageWidths when surface is home', () => {
    const homepageWidths = [480, 640, 768];
    const result = computeContentImageOptionsFromConfig(
      validMediaConfig,
      'home',
      { alt: 'Hero' },
      homepageWidths,
    );

    expect(result.format).toBe('webp');
    expect(result.quality).toBe(80);
    expect(result.alt).toBe('Hero');
    expect(result.widths).toEqual(homepageWidths);
    expect(result.sizes).toContain('480px');
  });

  it('applies overrides over config defaults', () => {
    const result = computeContentImageOptionsFromConfig(validMediaConfig, 'about', {
      format: 'png',
      quality: 90,
    });

    expect(result.format).toBe('png');
    expect(result.quality).toBe(90);
  });

  it('does not mutate the input MediaConfig', () => {
    const original = JSON.stringify(validMediaConfig);
    computeContentImageOptionsFromConfig(validMediaConfig, 'photography', {});
    expect(JSON.stringify(validMediaConfig)).toBe(original);
  });
});
