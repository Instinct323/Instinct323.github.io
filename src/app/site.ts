import { readSiteConfig, resolveMediaConfig } from './config';

export const siteConfig = readSiteConfig();
export const mediaConfig = resolveMediaConfig(siteConfig);
