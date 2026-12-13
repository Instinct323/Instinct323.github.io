import { describe, expect, it } from 'vitest';
import {
  assertStrictlyIncreasingPositiveWidths,
  selectCandidateWidthsByPolicy,
} from '~/shared/media/sizing';

describe('assertStrictlyIncreasingPositiveWidths', () => {
  it('accepts a valid strictly increasing array of positive numbers', () => {
    const widths = [100, 200, 400];
    const result = assertStrictlyIncreasingPositiveWidths(widths, 'test.key');
    expect(result).toEqual([100, 200, 400]);
    expect(result).not.toBe(widths);
  });

  it('throws for empty array', () => {
    expect(() => assertStrictlyIncreasingPositiveWidths([], 'test.key')).toThrow(
      /non-empty array/,
    );
  });

  it('throws for non-array input', () => {
    expect(() => assertStrictlyIncreasingPositiveWidths(null, 'test.key')).toThrow(
      /non-empty array/,
    );
  });

  it('throws for non-strictly-increasing values', () => {
    expect(() => assertStrictlyIncreasingPositiveWidths([100, 100, 200], 'test.key')).toThrow(
      /strictly increasing/,
    );
  });

  it('throws for decreasing values', () => {
    expect(() => assertStrictlyIncreasingPositiveWidths([400, 200, 100], 'test.key')).toThrow(
      /strictly increasing/,
    );
  });

  it('throws for zero or negative values', () => {
    expect(() => assertStrictlyIncreasingPositiveWidths([0, 100, 200], 'test.key')).toThrow(
      /positive integer/,
    );
    expect(() => assertStrictlyIncreasingPositiveWidths([-100, 100, 200], 'test.key')).toThrow(
      /positive integer/,
    );
  });

  it('throws for non-finite values (NaN, Infinity)', () => {
    expect(() => assertStrictlyIncreasingPositiveWidths([100, NaN, 200], 'test.key')).toThrow(
      /positive integer/,
    );
    expect(() =>
      assertStrictlyIncreasingPositiveWidths([100, Infinity, 200], 'test.key'),
    ).toThrow(/positive integer/);
  });

  it('includes the key in error messages', () => {
    expect(() => assertStrictlyIncreasingPositiveWidths([], 'my.custom.key')).toThrow(
      'my.custom.key',
    );
  });
});

describe('selectCandidateWidthsByPolicy', () => {
  it('accepts duplicate unsorted inferred widths without mutating the input', () => {
    const inferredWidths = [600, 400, 600];
    const result = selectCandidateWidthsByPolicy({
      candidateWidths: [320, 640, 960],
      inferredWidths,
      dprScale: 1,
      key: 'image.widths.medium',
    });

    expect(result).toEqual([640]);
    expect(inferredWidths).toEqual([600, 400, 600]);
  });

  it.each([
    { inferredWidths: [] },
    { inferredWidths: [600, 0, 400] },
    { inferredWidths: [600, 1.5, 400] },
    { inferredWidths: [600, Number.NaN, 400] },
  ])(
    'rejects invalid inferred widths %j',
    ({ inferredWidths }) => {
      expect(() => selectCandidateWidthsByPolicy({
        candidateWidths: [320, 640, 960],
        inferredWidths,
        dprScale: 1,
        key: 'image.widths.medium',
      })).toThrow(/image\.widths\.medium\.inferredWidths.*positive integer/);
    },
  );

  it('selects standard breakpoint width that covers scaled target', () => {
    const result = selectCandidateWidthsByPolicy({
      candidateWidths: [320, 640, 960, 1280],
      inferredWidths: [400, 600],
      dprScale: 1,
      key: 'test',
    });
    expect(result).toHaveLength(1);
    expect(result[0]).toBeGreaterThanOrEqual(600);
  });

  it('applies dprScale to compute target width', () => {
    const result = selectCandidateWidthsByPolicy({
      candidateWidths: [320, 640, 960, 1280],
      inferredWidths: [400],
      dprScale: 2,
      key: 'test',
    });
    expect(result).toHaveLength(1);
    expect(result[0]).toBeGreaterThanOrEqual(800);
  });

  it('returns the largest candidate when no candidate exceeds target', () => {
    const result = selectCandidateWidthsByPolicy({
      candidateWidths: [320, 480],
      inferredWidths: [600],
      dprScale: 2,
      key: 'test',
    });
    expect(result).toEqual([480]);
  });

  it('enforces maxSelectableWidth when target exceeds all candidates', () => {
    const result = selectCandidateWidthsByPolicy({
      candidateWidths: [320, 640, 960],
      inferredWidths: [2000],
      dprScale: 1,
      key: 'test',
      maxSelectableWidth: 640,
    });
    expect(result).toEqual([640]);
  });

  it('throws for non-positive dprScale', () => {
    expect(() =>
      selectCandidateWidthsByPolicy({
        candidateWidths: [320, 640],
        inferredWidths: [400],
        dprScale: 0,
        key: 'test',
      }),
    ).toThrow(/positive number/);
  });

  it('throws when maxSelectableWidth filters out all candidates', () => {
    expect(() =>
      selectCandidateWidthsByPolicy({
        candidateWidths: [960, 1280],
        inferredWidths: [400],
        dprScale: 1,
        key: 'test',
        maxSelectableWidth: 320,
      }),
    ).toThrow(/no candidate width/);
  });

  it('selects correct width for mobile-first with medium DPR', () => {
    const result = selectCandidateWidthsByPolicy({
      candidateWidths: [320, 640, 960, 1280],
      inferredWidths: [375],
      dprScale: 2,
      key: 'test',
    });
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(960);
  });
});

describe('Responsive image width calculation scenarios', () => {
  it('calculates widths for full-width hero image', () => {
    const result = selectCandidateWidthsByPolicy({
      candidateWidths: [640, 960, 1280, 1920, 2560],
      inferredWidths: [1920],
      dprScale: 1,
      key: 'hero.fullwidth',
    });
    expect(result).toEqual([1920]);
  });

  it('handles very small inferred width with min constraint', () => {
    const result = selectCandidateWidthsByPolicy({
      candidateWidths: [320, 640, 960],
      inferredWidths: [50],
      dprScale: 1,
      key: 'test',
      maxSelectableWidth: 320,
    });
    expect(result).toEqual([320]);
  });
});
