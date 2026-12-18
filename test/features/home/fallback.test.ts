// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const carouselCss = readFileSync('src/features/home/carousel/styles.css', 'utf8');

afterEach(() => { document.body.innerHTML = ''; });

describe('native carousel fallback', () => {
  it('allows scrolling, full-opacity slides and no inactive controls until initialization', () => {
    document.body.innerHTML = `<style>${carouselCss}</style>
      <div class="home-carousel swiper">
        <nav class="carousel-fallback-nav"></nav>
        <div class="swiper-wrapper"><div class="swiper-slide"></div></div>
        <button class="nav-arrow">Next</button><div class="elegant-indicator">1/2</div>
      </div>`;
    const root = document.querySelector('.home-carousel')!;
    const viewport = document.querySelector('.swiper-wrapper')!;
    const slide = document.querySelector('.swiper-slide')!;
    const button = document.querySelector('.nav-arrow')!;
    const indicator = document.querySelector('.elegant-indicator')!;
    const fallbackNav = document.querySelector('.carousel-fallback-nav')!;
    expect(getComputedStyle(viewport).overflowX).toBe('auto');
    expect(getComputedStyle(viewport).overflowY).toBe('hidden');
    expect(getComputedStyle(slide).opacity).toBe('1');
    expect(getComputedStyle(button).display).toBe('none');
    expect(getComputedStyle(indicator).display).toBe('none');
    expect(getComputedStyle(fallbackNav).display).not.toBe('none');
    root.classList.add('swiper--initialized');
    expect(getComputedStyle(viewport).overflow).toBe('visible');
    expect(getComputedStyle(button).display).not.toBe('none');
    expect(getComputedStyle(indicator).display).not.toBe('none');
    expect(getComputedStyle(fallbackNav).display).toBe('none');
  });
});
