import { assertFileName } from '../../shared/validation.ts';

export const MUSIC_VORBIS_MIME_TYPE = 'audio/ogg; codecs="vorbis"';

export function validateMusicFileName(value: unknown): string {
  const fileName = assertFileName(value, 'music');
  if (!fileName.endsWith('.ogg')) {
    throw new Error('Invalid music: filename must use the .ogg extension');
  }

  return fileName;
}

export interface MusicConfig {
  fileName: string;
  publicPath: string;
  mimeType: string;
}

export function resolveMusicConfig(value: unknown): MusicConfig {
  return buildMusicConfig(validateMusicFileName(value));
}

/** Builds playback metadata from a filename already validated by the site config parser. */
export function buildMusicConfig(fileName: string): MusicConfig {
  return {
    fileName,
    publicPath: `/music/${encodeURIComponent(fileName)}`,
    mimeType: MUSIC_VORBIS_MIME_TYPE,
  };
}
