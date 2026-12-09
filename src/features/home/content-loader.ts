import { loadHomepageConfig } from '~/features/site/config-loader';
import { loadSiteConfig } from '~/features/site/config-cache';
import { loadProfile } from '~/features/about/profile/loader';
import { extractRequiredProfile } from '~/core/profile';
import type { HomePageData } from '~/features/home/types';

export async function loadHomePage(): Promise<HomePageData> {
  const profileData = loadProfile();
  const homepageConfig = loadHomepageConfig();
  const site = loadSiteConfig();

  return {
    profile: extractRequiredProfile(profileData),
    site: {
      metadata: site.metadata,
      navigation: site.navigation,
      image: site.image,
      home: homepageConfig,
    },
    home: homepageConfig.hero,
  };
}
