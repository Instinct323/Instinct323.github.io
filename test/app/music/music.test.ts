import { describe, expect, it } from 'vitest';
import { validateMusicFileName } from '~/app/music/music';

describe('validateMusicFileName', () => {
  it('accepts a bare OGG filename', () => {
    expect(validateMusicFileName('record.ogg')).toBe('record.ogg');
  });

  it('rejects invalid filenames', () => {
    expect(() => validateMusicFileName('')).toThrow('Invalid music: expected a non-empty filename');
    expect(() => validateMusicFileName(' track.ogg')).toThrow('Invalid music: filename must not have leading or trailing whitespace');
    expect(() => validateMusicFileName('music/track.ogg')).toThrow('Invalid music: filename must not contain path separators');
    expect(() => validateMusicFileName('track..ogg')).toThrow('Invalid music: filename must not contain traversal segments');
    expect(() => validateMusicFileName('track.mp3')).toThrow('Invalid music: filename must use the .ogg extension');
  });
});
