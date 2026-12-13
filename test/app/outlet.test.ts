// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { initOutletSwap } from '~/app/outlet';

it('swaps only the outlet, synchronizes shell state and restores focus across visits', () => {
  initOutletSwap();
  document.body.innerHTML = `
    <main class="site-shell">
      <nav data-primary-nav><a href="/" aria-current="page" class="is-active">Home</a></nav>
      <div data-page-outlet><button>Open</button></div>
    </main>
    <audio></audio><div class="astro-route-announcer"></div>`;
  const { body } = document;
  const link = body.querySelector('a')!;
  const audio = body.querySelector('audio');
  body.querySelector('button')!.focus();

  function visit(shell: string) {
    const next = document.implementation.createHTMLDocument(shell);
    next.body.dataset.shell = shell;
    next.body.innerHTML = `
      <main class="site-shell" data-shell="${shell}">
        <nav data-primary-nav><a href="/" data-active="false">Home</a></nav>
        <div data-page-outlet tabindex="-1">${shell}</div>
      </main>`;
    const event = Object.assign(new Event('astro:before-swap'), { newDocument: next, swap: () => {} });
    document.dispatchEvent(event);
    event.swap();
  }

  visit('about');
  expect(document.body).toBe(body);
  expect(body.querySelector('audio')).toBe(audio);
  expect(body.dataset.shell).toBe('about');
  expect(body.querySelector('main')?.dataset.shell).toBe('about');
  expect(body.querySelector('.astro-route-announcer')).toBeNull();
  expect(link.classList.contains('is-active')).toBe(false);
  expect(link.hasAttribute('aria-current')).toBe(false);
  expect(link.dataset.active).toBe('false');
  expect(document.activeElement).toBe(body.querySelector('[data-page-outlet]'));

  link.focus();
  visit('blog');
  expect(document.activeElement).toBe(link);
  expect(body.querySelector('[data-page-outlet]')?.textContent).toBe('blog');
});
