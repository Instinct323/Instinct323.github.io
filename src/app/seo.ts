import { assertString } from '~/shared/validation';
import type { SiteMetadata } from '~/app/config';

export interface LayoutSeoData {
  resolvedTitle: string;
  resolvedDescription: string;
  keyword?: string;
  canonicalUrl: string;
  sitemapUrl: string;
}

export function resolveLayoutSeo(params: {
  title?: string;
  description?: string;
  siteMetadata: SiteMetadata;
  siteUrl: URL;
  pathname: string;
}): LayoutSeoData {
  const {
    siteMetadata, siteUrl, pathname,
    title = assertString(siteMetadata.defaultTitle, 'siteMetadata.defaultTitle'),
    description = assertString(siteMetadata.defaultDescription, 'siteMetadata.defaultDescription'),
  } = params;

  return {
    resolvedTitle: title,
    resolvedDescription: description,
    keyword: siteMetadata.keyword,
    canonicalUrl: new URL(pathname, siteUrl).href,
    sitemapUrl: new URL('/sitemap-index.xml', siteUrl).href,
  };
}
