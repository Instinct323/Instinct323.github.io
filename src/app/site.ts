import { readSiteConfig } from './config.ts';
import { buildMusicConfig } from './music/music.ts';
import { buildPrimaryNavModel } from './navigation.ts';

export const siteConfig = readSiteConfig();
export const primaryNavigation = buildPrimaryNavModel(siteConfig.navigation);
export const musicConfig = buildMusicConfig(siteConfig.music);
export const siteUrl = new URL(siteConfig.metadata.siteUrl);
