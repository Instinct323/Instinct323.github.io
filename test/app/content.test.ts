import { describe, expect, it } from 'vitest';
import { profile } from '~/shared/content/profile';
import { siteConfig } from '~/app/site';
import { resolveHomePageConfig } from '~/shared/config/home';
import introductionRaw from '/content/about/introduction.md?raw';
import { renderIntroduction } from '~/shared/content/markdown';
import { loadPublications } from '~/features/about/publication/loader';
import rawProfile from '../../content/about/profile.json';

describe('content-loader', () => {
  describe('home page data', () => {
    it('reads identity and hero configuration directly', () => {
      const home = resolveHomePageConfig(siteConfig.home);
      expect(typeof profile.name).toBe('string');
      expect(typeof profile.organization).toBe('string');
      expect(typeof profile.location).toBe('string');
      expect(typeof home.hero.eyebrow).toBe('string');
      expect(profile.name).toBe(rawProfile.facts.find((fact) => fact.id.trim() === 'name')?.value.trim());
    });
  });

  describe('about page data', () => {
    it('combines the shared identity with introduction and author-ranked publications', () => {
      const introductionHtml = renderIntroduction(introductionRaw).html;
      const publications = loadPublications(profile.name);
      expect(introductionHtml.trim()).not.toBe('');
      expect(Array.isArray(publications)).toBe(true);
      expect(Array.isArray(profile.links)).toBe(true);
      expect(profile.links!.length).toBeGreaterThan(0);
      for (let index = 1; index < publications.length; index++) {
        const authorRank = (authors: string[]) => {
          const rank = authors.indexOf(profile.name);
          return rank < 0 ? Number.MAX_SAFE_INTEGER : rank;
        };
        expect(authorRank(publications[index - 1].authors)).toBeLessThanOrEqual(authorRank(publications[index].authors));
      }
    });
  });
});
