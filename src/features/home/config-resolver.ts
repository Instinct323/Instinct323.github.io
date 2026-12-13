import { resolveFeaturedCarouselVisual } from '../../plugins/swiper/config-resolver.ts';
import { assertBoolean, assertObject, assertPositiveInteger, assertString } from '../../core/validation/assert.ts';
import type { HomePageConfig, HomePageFeaturedMediaConfig } from './home-config';

export function resolveFeaturedMediaConfig(
  featuredMedia: HomePageFeaturedMediaConfig,
): HomePageFeaturedMediaConfig {
  const source = assertObject<HomePageFeaturedMediaConfig>(featuredMedia, 'home.featuredMedia');
  if (!Array.isArray(source.items)) {
    throw new Error('Invalid home.featuredMedia.items: expected an array');
  }
  const items = source.items.map((item, index) => assertString(item, `home.featuredMedia.items[${index}]`));
  const carousel = assertObject<HomePageFeaturedMediaConfig['carousel']>(source.carousel, 'home.featuredMedia.carousel');
  let visual;
  try {
    visual = resolveFeaturedCarouselVisual(carousel.visual);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(message.replaceAll('carousel visual', 'home.featuredMedia.carousel.visual'));
  }

  return {
    items,
    carousel: {
      ariaLabel: assertString(carousel.ariaLabel, 'home.featuredMedia.carousel.ariaLabel'),
      prevButtonAriaLabel: assertString(carousel.prevButtonAriaLabel, 'home.featuredMedia.carousel.prevButtonAriaLabel'),
      nextButtonAriaLabel: assertString(carousel.nextButtonAriaLabel, 'home.featuredMedia.carousel.nextButtonAriaLabel'),
      emptyText: assertString(carousel.emptyText, 'home.featuredMedia.carousel.emptyText'),
      showNavigationArrows: assertBoolean(carousel.showNavigationArrows, 'home.featuredMedia.carousel.showNavigationArrows'),
      showIndicator: assertBoolean(carousel.showIndicator, 'home.featuredMedia.carousel.showIndicator'),
      counterPadLength: assertPositiveInteger(carousel.counterPadLength, 'home.featuredMedia.carousel.counterPadLength'),
      visual,
    },
  };
}

export function resolveHomePageConfig(home: HomePageConfig): HomePageConfig {
  const source = assertObject<HomePageConfig>(home, 'home');
  const hero = assertObject<HomePageConfig['hero']>(source.hero, 'home.hero');
  const layout = assertObject<HomePageConfig['layout']>(source.layout, 'home.layout');
  const editorialHero = assertObject<HomePageConfig['editorialHero']>(source.editorialHero, 'home.editorialHero');
  if (!['compact', 'standard', 'wide'].includes(layout.contentWidth)) {
    throw new Error('Invalid home.layout.contentWidth: expected compact, standard or wide');
  }
  if (!['tight', 'roomy'].includes(layout.editorialGapVariant)) {
    throw new Error('Invalid home.layout.editorialGapVariant: expected tight or roomy');
  }
  if (!Array.isArray(layout.sectionOrder) || !layout.sectionOrder.every((key) => ['hero', 'carousel'].includes(key))) {
    throw new Error('Invalid home.layout.sectionOrder: expected an array of hero or carousel');
  }
  if (layout.sectionOrder.length === 0 || new Set(layout.sectionOrder).size !== layout.sectionOrder.length) {
    throw new Error('Invalid home.layout.sectionOrder: expected a non-empty array without duplicates');
  }
  if (!Array.isArray(editorialHero.deckFields) || !editorialHero.deckFields.every((key) => ['location', 'organization'].includes(key))) {
    throw new Error('Invalid home.editorialHero.deckFields: expected an array of location or organization');
  }
  if (new Set(editorialHero.deckFields).size !== editorialHero.deckFields.length) {
    throw new Error('Invalid home.editorialHero.deckFields: expected an array without duplicates');
  }

  return {
    hero: { eyebrow: assertString(hero.eyebrow, 'home.hero.eyebrow') },
    layout,
    editorialHero: {
      deckFields: editorialHero.deckFields,
      showDeckDivider: assertBoolean(editorialHero.showDeckDivider, 'home.editorialHero.showDeckDivider'),
    },
    featuredMedia: resolveFeaturedMediaConfig(source.featuredMedia),
  };
}
