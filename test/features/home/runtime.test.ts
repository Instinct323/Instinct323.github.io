// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  initFeaturedMediaCarousels,
  destroyFeaturedMediaCarousel,
  resetCarouselState,
} from '../../../src/features/home/carousel/runtime';

interface MockSwiperInstance {
  el: HTMLElement;
  params: Record<string, unknown>;
  activeIndex: number;
  realIndex: number;
  slides: Element[];
  destroy: ReturnType<typeof vi.fn>;
}

const createdInstances: MockSwiperInstance[] = [];

vi.mock('swiper', () => {
  return {
    default: class MockSwiper {
      el: HTMLElement;
      params: Record<string, unknown>;
      activeIndex = 0;
      realIndex = 0;
      slides: Element[] = [];
      destroy = vi.fn(() => {
        this.el.removeAttribute('style');
        this.slides.forEach(slide => slide.removeAttribute('style'));
      });

      constructor(el: HTMLElement, params: Record<string, unknown>) {
        this.el = el;
        this.params = params;
        this.slides = Array.from(el.querySelectorAll('.swiper-slide'));
        this.activeIndex = this.realIndex = (params.initialSlide as number | undefined) ?? 0;
        const pagination = el.querySelector('.swiper-pagination');
        if (pagination) {
          pagination.innerHTML = this.slides.map(() => '<button class="swiper-pagination-bullet"></button>').join('');
        }
        createdInstances.push(this);
        if (typeof params.on === 'object' && params.on !== null && 'init' in params.on) {
          const on = params.on as Record<string, (_swiper: MockSwiperInstance) => void>;
          on.init(this);
        }
      }
    },
  };
});

vi.mock('swiper/modules', () => ({
  EffectCoverflow: 'EffectCoverflow',
  Keyboard: 'Keyboard',
  Navigation: 'Navigation',
  Pagination: 'Pagination',
}));

function createCarouselRoot(options: {
  slideCount?: number;
  spaceBetween?: string;
  counterPadLength?: string;
  hasSlides?: boolean;
  alreadyInitialized?: boolean;
  hasNavArrows?: boolean;
  hasPagination?: boolean;
} = {}): HTMLElement {
  const root = document.createElement('div');
  root.className = 'home-carousel';

  if (options.alreadyInitialized) {
    root.dataset.swiperInitialized = 'true';
  }

  if (options.spaceBetween !== undefined) {
    root.setAttribute('data-space-between', options.spaceBetween);
  }

  if (options.counterPadLength !== undefined) {
    root.setAttribute('data-counter-pad-length', options.counterPadLength);
  }

  if (options.hasSlides !== false) {
    const slideCount = options.slideCount ?? 3;
    for (let i = 0; i < slideCount; i++) {
      const slide = document.createElement('div');
      slide.className = 'swiper-slide';
      root.appendChild(slide);
    }
  }

  if (options.hasNavArrows !== false) {
    const prevEl = document.createElement('button');
    prevEl.className = 'nav-arrow--prev';
    root.appendChild(prevEl);

    const nextEl = document.createElement('button');
    nextEl.className = 'nav-arrow--next';
    root.appendChild(nextEl);
  }

  if (options.hasPagination !== false) {
    const paginationEl = document.createElement('div');
    paginationEl.className = 'swiper-pagination';
    root.appendChild(paginationEl);
  }

  document.body.appendChild(root);
  return root;
}

describe('carousel runtime', () => {
  let matchMediaMatches: boolean;
  let mockMql: {
    matches: boolean;
    addEventListener: ReturnType<typeof vi.fn>;
    removeEventListener: ReturnType<typeof vi.fn>;
  };
  let mockMatchMedia: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetCarouselState();
    document.body.innerHTML = '';
    createdInstances.length = 0;
    matchMediaMatches = false;

    mockMql = {
      get matches() {
        return matchMediaMatches;
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    mockMatchMedia = vi.fn(() => mockMql);
    (window as unknown as Record<string, unknown>).matchMedia = mockMatchMedia;

    vi.clearAllMocks();
  });

  describe('initFeaturedMediaCarousels', () => {
    it('moves focused native navigation to the named viewport before hiding fallback controls', () => {
      const root = createCarouselRoot();
      const viewport = document.createElement('div');
      viewport.className = 'swiper-wrapper';
      viewport.tabIndex = -1;
      viewport.setAttribute('role', 'region');
      viewport.setAttribute('aria-label', 'Featured images');
      const navigation = document.createElement('nav');
      navigation.className = 'carousel-fallback-nav';
      const link = document.createElement('a');
      link.href = '#featured-carousel-slide-1';
      link.textContent = 'Image 1';
      navigation.appendChild(link);
      root.append(navigation, viewport);
      link.focus();
      expect(document.activeElement).toBe(link);
      initFeaturedMediaCarousels();
      expect(document.activeElement).toBe(viewport);
      expect(root.classList.contains('swiper--initialized')).toBe(true);
    });

    it('initializes Swiper when slides exist', () => {
      createCarouselRoot({ slideCount: 5 });

      initFeaturedMediaCarousels();

      expect(createdInstances.length).toBe(1);
      const instance = createdInstances[0];
      expect(instance.slides.length).toBe(5);
      expect(instance.el.dataset.swiperInitialized).toBe('true');
      expect(instance.el.classList.contains('swiper--initialized')).toBe(true);
    });

    it('skips initialization when no slides are present', () => {
      createCarouselRoot({ hasSlides: false, slideCount: 0 });

      initFeaturedMediaCarousels();

      expect(createdInstances.length).toBe(0);
    });

    it('skips already-initialized carousels', () => {
      createCarouselRoot({ alreadyInitialized: true });

      initFeaturedMediaCarousels();

      expect(createdInstances.length).toBe(0);
    });

    it('initializes multiple carousels independently', () => {
      createCarouselRoot({ slideCount: 3 });
      createCarouselRoot({ slideCount: 5 });

      initFeaturedMediaCarousels();

      expect(createdInstances.length).toBe(2);
      expect(createdInstances[0].slides.length).toBe(3);
      expect(createdInstances[1].slides.length).toBe(5);
    });

    it('continues past skipped roots and does not initialize valid roots twice', () => {
      createCarouselRoot({ alreadyInitialized: true });
      createCarouselRoot({ hasSlides: false });
      const root = createCarouselRoot();

      initFeaturedMediaCarousels();
      initFeaturedMediaCarousels();

      expect(createdInstances).toHaveLength(1);
      expect(createdInstances[0].el).toBe(root);
      expect(root).toHaveProperty('swiperApi');
    });

    it('passes correct spaceBetween from data attribute', () => {
      createCarouselRoot({ spaceBetween: '32' });

      initFeaturedMediaCarousels();

      expect(createdInstances[0].params.spaceBetween).toBe(32);
    });

    it('falls back to 0 for invalid spaceBetween attribute', () => {
      createCarouselRoot({ spaceBetween: 'invalid' });

      initFeaturedMediaCarousels();

      expect(createdInstances[0].params.spaceBetween).toBe(0);
    });

    it('falls back to 0 for negative spaceBetween attribute', () => {
      createCarouselRoot({ spaceBetween: '-10' });

      initFeaturedMediaCarousels();

      expect(createdInstances[0].params.spaceBetween).toBe(0);
    });

    it('passes correct counterPadLength from data attribute', () => {
      const root = createCarouselRoot({ counterPadLength: '3' });
      const currentEl = document.createElement('span');
      currentEl.className = 'count-current';
      root.appendChild(currentEl);

      initFeaturedMediaCarousels();

      expect(currentEl.textContent).toBe('001');
    });

    it('falls back to pad length of 2 for invalid counterPadLength attribute', () => {
      const root = createCarouselRoot({ counterPadLength: 'invalid' });
      const currentEl = document.createElement('span');
      currentEl.className = 'count-current';
      root.appendChild(currentEl);

      initFeaturedMediaCarousels();

      expect(currentEl.textContent).toBe('01');
    });

    it('falls back to pad length of 2 when counterPadLength attribute is missing', () => {
      const root = createCarouselRoot();
      const currentEl = document.createElement('span');
      currentEl.className = 'count-current';
      root.appendChild(currentEl);

      initFeaturedMediaCarousels();

      expect(currentEl.textContent).toBe('01');
    });

    it('updates the counter and indicator fill on slide change', () => {
      const root = createCarouselRoot({ slideCount: 4 });
      const currentEl = document.createElement('span');
      currentEl.className = 'count-current';
      root.appendChild(currentEl);
      const progressFill = document.createElement('div');
      progressFill.className = 'indicator-progress-fill';
      root.appendChild(progressFill);

      initFeaturedMediaCarousels();

      const instance = createdInstances[0];
      const on = instance.params.on as Record<string, (_swiper: MockSwiperInstance) => void>;
      expect(currentEl.textContent).toBe('01');
      expect(progressFill.style.width).toBe('25%');

      instance.realIndex = 2;
      on.slideChange(instance);

      expect(currentEl.textContent).toBe('03');
      expect(progressFill.style.width).toBe('75%');
    });
  });

  describe('motion listener lifecycle', () => {
    it('adds a change listener when initializing the first carousel', () => {
      createCarouselRoot();
      initFeaturedMediaCarousels();

      expect(mockMatchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
      expect(mockMql.addEventListener).toHaveBeenCalledWith('change', expect.any(Function));
    });

    it('only binds the listener once', () => {
      createCarouselRoot();
      createCarouselRoot();
      initFeaturedMediaCarousels();
      initFeaturedMediaCarousels();

      expect(mockMql.addEventListener).toHaveBeenCalledTimes(1);
    });

    it('rebuilds effects without losing the index, pagination focus or interaction state', () => {
      matchMediaMatches = false;
      const root = createCarouselRoot();
      initFeaturedMediaCarousels();

      const instance = createdInstances[0];
      expect(instance.params.speed).toBe(600);
      expect(instance.params.effect).toBe('coverflow');

      instance.realIndex = 2;
      root.classList.add('swiper--interacted');
      const focusedBullet = root.querySelectorAll<HTMLElement>('.swiper-pagination-bullet')[2];
      focusedBullet.focus();
      const shadow = document.createElement('div');
      shadow.className = 'swiper-slide-shadow-left';
      root.querySelector('.swiper-slide')!.append(shadow);
      const changeHandler = mockMql.addEventListener.mock.calls.find(
        (call) => call[0] === 'change'
      )?.[1] as () => void;

      matchMediaMatches = true;
      changeHandler();

      expect(instance.destroy).toHaveBeenCalledWith(true, true);
      expect(shadow.isConnected).toBe(false);
      expect(createdInstances[1].params.speed).toBe(0);
      expect(createdInstances[1].params.effect).toBe('slide');
      expect(createdInstances[1].params.initialSlide).toBe(2);
      expect(document.activeElement).toBe(root.querySelectorAll('.swiper-pagination-bullet')[2]);
      expect(document.activeElement).not.toBe(focusedBullet);
      expect(root.classList.contains('swiper--interacted')).toBe(true);

      matchMediaMatches = false;
      changeHandler();

      expect(createdInstances[2].params.speed).toBe(600);
      expect(createdInstances[2].params.effect).toBe('coverflow');
      expect(createdInstances[2].params.initialSlide).toBe(2);
      expect(document.activeElement).toBe(root.querySelectorAll('.swiper-pagination-bullet')[2]);
    });

    it('keeps focus on surviving controls while rebuilding', () => {
      const root = createCarouselRoot();
      initFeaturedMediaCarousels();
      const next = root.querySelector<HTMLElement>('.nav-arrow--next')!;
      next.focus();
      matchMediaMatches = true;
      mockMql.addEventListener.mock.calls[0][1]();
      expect(document.activeElement).toBe(next);
    });

    it('preserves author CSS tokens without restoring Swiper transforms during rebuild and teardown', () => {
      const root = createCarouselRoot();
      const slide = root.querySelector<HTMLElement>('.swiper-slide')!;
      root.style.setProperty('--carousel-slide-width-desktop', '80%');
      slide.style.setProperty('--carousel-preview', 'url("preview.webp")');
      initFeaturedMediaCarousels();
      root.style.transform = 'translateX(10px)';
      slide.style.transform = 'translateZ(-250px)';
      matchMediaMatches = true;
      mockMql.addEventListener.mock.calls[0][1]();

      expect(root.style.getPropertyValue('--carousel-slide-width-desktop')).toBe('80%');
      expect(slide.style.getPropertyValue('--carousel-preview')).toBe('url("preview.webp")');
      expect(root.style.transform).toBe('');
      expect(slide.style.transform).toBe('');

      destroyFeaturedMediaCarousel(root);
      expect(root.style.getPropertyValue('--carousel-slide-width-desktop')).toBe('80%');
      expect(slide.style.getPropertyValue('--carousel-preview')).toBe('url("preview.webp")');
    });

    it('unbinds only after the last carousel is destroyed and rebinds on remount', () => {
      const first = createCarouselRoot();
      const second = createCarouselRoot();
      initFeaturedMediaCarousels();
      const listener = mockMql.addEventListener.mock.calls[0][1];

      destroyFeaturedMediaCarousel(first);
      expect(mockMql.removeEventListener).not.toHaveBeenCalled();
      expect(first).not.toHaveProperty('swiperApi');
      expect(first.dataset.swiperInitialized).toBeUndefined();
      expect(first.classList.contains('swiper--initialized')).toBe(false);

      destroyFeaturedMediaCarousel(second);
      expect(mockMql.removeEventListener).toHaveBeenCalledWith('change', listener);
      expect(createdInstances.every(instance => instance.destroy.mock.calls.length === 1)).toBe(true);

      initFeaturedMediaCarousels([first]);
      expect(mockMql.addEventListener).toHaveBeenCalledTimes(2);
    });
  });

  describe('reduced motion settings', () => {
    it('applies reduced motion when prefers-reduced-motion is true', () => {
      matchMediaMatches = true;
      createCarouselRoot();

      initFeaturedMediaCarousels();

      const instance = createdInstances[0];
      expect(instance.params.speed).toBe(0);
      expect(instance.params.effect).toBe('slide');
    });

    it('applies normal motion when prefers-reduced-motion is false', () => {
      matchMediaMatches = false;
      createCarouselRoot();

      initFeaturedMediaCarousels();

      const instance = createdInstances[0];
      expect(instance.params.speed).toBe(600);
      expect(instance.params.effect).toBe('coverflow');
    });
  });
});
