import { resolveMediaConfig } from '../features/site/media-config-resolver.ts';
import { readSiteConfig } from './site-config.ts';

export const siteConfig = readSiteConfig();
export const mediaConfig = resolveMediaConfig(siteConfig);
