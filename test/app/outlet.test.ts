// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { initOutletSwap } from '~/app/outlet';

const progress = document.createElement('div');
const moveTo = vi.fn();
let motion: { durationMs: number; moveTo: typeof moveTo } | undefined;
beforeAll(() => {
  progress.dataset.navigationProgress = '';
  progress.style.visibility = 'hidden';
  progress.getAnimations = () => [];
  document.body.append(progress);
  initOutletSwap(() => motion);
});

beforeEach(() => {
  document.body.innerHTML = '<div data-page-outlet></div>';
  document.body.prepend(progress);
  delete document.documentElement.dataset.outletTransition;
  delete document.documentElement.dataset.shell;
  document.documentElement.removeAttribute('style');
  motion = { durationMs: 1600, moveTo };
  moveTo.mockClear();
});

afterEach(() => vi.unstubAllGlobals());

function prepareVisit(localTransition?: string) {
  const next = document.implementation.createHTMLDocument();
  if (localTransition) next.body.dataset.localTransition = localTransition;
  const controller = new AbortController();
  const event = Object.assign(new Event('astro:before-preparation'), {
    from: new URL('https://example.org/first'),
    to: new URL('https://example.org/second'),
    newDocument: next,
    signal: controller.signal,
    loader: async () => {},
  });
  document.dispatchEvent(event);
  return { controller, load: () => event.loader() };
}

function mockAnimation(outlet: HTMLElement, progress = 0) {
  let finish!: () => void;
  let reject!: (_reason: Error) => void;
  const finished = new Promise<void>((resolve, rejectPromise) => {
    finish = resolve;
    reject = rejectPromise;
  });
  const animation = {
    finished,
    effect: { getComputedTiming: () => ({ progress }) },
    cancel: vi.fn(() => reject(new DOMException('Canceled', 'AbortError'))),
  };
  outlet.animate = vi.fn(() => animation as unknown as Animation);
  return { animation, finish };
}

it('swaps only the outlet, synchronizes shell state and restores focus across visits', () => {
  document.body.innerHTML = `
    <main class="site-shell">
      <nav data-primary-nav data-active-index="0"><a href="/" aria-current="page" class="is-active">Home</a></nav>
      <div data-page-outlet><button>Open</button></div>
    </main>
    <audio></audio><div class="astro-route-announcer"></div>`;
  const { body } = document;
  const link = body.querySelector('a')!;
  const audio = body.querySelector('audio');
  body.querySelector('button')!.focus();

  function visit(shell: string) {
    const next = document.implementation.createHTMLDocument(shell);
    next.documentElement.dataset.shell = shell;
    next.documentElement.style.setProperty('--shell-width', shell === 'about' ? '60rem' : '70rem');
    next.body.innerHTML = `
      <main class="site-shell">
        <nav data-primary-nav data-active-index="-1"><a href="/" data-active="false">Home</a></nav>
        <div data-page-outlet tabindex="-1">${shell}</div>
      </main>`;
    const event = Object.assign(new Event('astro:before-swap'), {
      newDocument: next,
      signal: new AbortController().signal,
      swap: () => {},
    });
    document.dispatchEvent(event);
    event.swap();
  }

  visit('about');
  expect(document.body).toBe(body);
  expect(body.querySelector('audio')).toBe(audio);
  expect(document.documentElement.dataset.shell).toBe('about');
  expect(document.documentElement.style.getPropertyValue('--shell-width')).toBe('60rem');
  expect(body.hasAttribute('data-shell')).toBe(false);
  expect(body.querySelector('main')?.hasAttribute('data-shell')).toBe(false);
  expect(body.querySelector('.astro-route-announcer')).toBeNull();
  expect(link.classList.contains('is-active')).toBe(false);
  expect(link.hasAttribute('aria-current')).toBe(false);
  expect(link.dataset.active).toBe('false');
  expect(body.querySelector('nav')?.dataset.activeIndex).toBe('-1');
  expect(document.activeElement).toBe(body.querySelector('[data-page-outlet]'));

  link.focus();
  visit('blog');
  expect(document.documentElement.dataset.shell).toBe('blog');
  expect(document.documentElement.style.getPropertyValue('--shell-width')).toBe('70rem');
  expect(document.activeElement).toBe(link);
  expect(body.querySelector('[data-page-outlet]')?.textContent).toBe('blog');
});

it('leaves transitions between matching local scopes to the page', async () => {
  const outlet = document.querySelector<HTMLElement>('[data-page-outlet]')!;
  outlet.dataset.localTransition = 'article';
  outlet.animate = vi.fn();
  await prepareVisit('article').load();
  expect(outlet.animate).not.toHaveBeenCalled();
});

it.each([
  ['article', 'article', 'push', '', true, true],
  ['article', 'article', 'replace', '', true, true],
  ['article', 'article', 'traverse', '', true, false],
  ['article', 'article', 'push', '#heading', true, false],
  ['article', '', 'push', '', false, false],
  ['', 'article', 'push', '', true, false],
  ['', '', 'push', '', false, false],
  ['album', 'album', 'push', '', true, true],
  ['article', 'album', 'push', '', true, false],
  ['article', 'article', 'push', '', false, false],
] as const)('preserves scroll only for opted-in local navigation (%s → %s, %s, %s, opt-in %s)',
  (from, to, navigationType, hash, optIn, preserve) => {
    const markup = (scope: string, enabled: boolean) => `<main class="site-shell">
      <nav data-primary-nav data-active-index="-1"></nav>
      <div data-page-outlet ${scope ? `data-local-transition="${scope}"` : ''}
        ${enabled ? 'data-preserve-scroll' : ''}></div>
    </main>`;
    document.body.innerHTML = markup(from, true);
    const next = document.implementation.createHTMLDocument();
    next.body.innerHTML = markup(to, optIn);
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    vi.stubGlobal('scrollX', 12);
    vi.stubGlobal('scrollY', 480);
    // Scroll preservation must not depend on the visual effect being enabled.
    motion = undefined;
    const event = Object.assign(new Event('astro:before-swap'), {
      newDocument: next, navigationType, to: new URL(`https://example.org/blog/next/${hash}`),
      signal: new AbortController().signal, swap: () => {},
    });
    document.dispatchEvent(event);
    event.swap();
    expect(scrollTo).not.toHaveBeenCalled();
    // Emulate Astro resetting/restoring scroll between swap and after-swap.
    vi.stubGlobal('scrollY', navigationType === 'traverse' ? 240 : 0);
    document.dispatchEvent(new Event('astro:after-swap'));
    if (preserve) {
      expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 12, top: 480, behavior: 'instant' });
    } else {
      expect(scrollTo).not.toHaveBeenCalled();
    }
    scrollTo.mockClear();
    document.dispatchEvent(new Event('astro:after-swap'));
    expect(scrollTo).not.toHaveBeenCalled();
  });

it.each([
  [0, 2, '', 2],
  [2, 0, '', 0],
  [1, 1, '', undefined],
  [-1, 2, '', undefined],
  [0, -1, '', undefined],
  [0, 2, 'article', undefined],
  [-1, -1, '', undefined],
] as const)('moves only after swap and stops previous motion without a target (%s → %s, local %s)',
  (from, to, local, target) => {
    const markup = (active: number) => `<main class="site-shell">
      <nav data-primary-nav data-active-index="${active}"></nav>
      <div data-page-outlet ${local ? `data-local-transition="${local}"` : ''}></div>
    </main>`;
    document.body.innerHTML = markup(from);
    const next = document.implementation.createHTMLDocument();
    next.body.innerHTML = markup(to);
    const event = Object.assign(new Event('astro:before-swap'), {
      newDocument: next, signal: new AbortController().signal, swap: () => {},
      navigationType: 'push', to: new URL('https://example.org/blog/next/'),
    });
    document.dispatchEvent(event);
    event.swap();
    expect(moveTo).not.toHaveBeenCalled();
    document.dispatchEvent(new Event('astro:after-swap'));
    expect(moveTo).toHaveBeenCalledExactlyOnceWith(target);
    moveTo.mockClear();
    document.dispatchEvent(new Event('astro:after-swap'));
    expect(moveTo).toHaveBeenCalledExactlyOnceWith(undefined);
  });

it('does not replay a target when motion is unavailable at swap completion', () => {
  document.body.innerHTML = '<nav data-primary-nav data-active-index="0"></nav><div data-page-outlet></div>';
  const next = document.implementation.createHTMLDocument();
  next.body.innerHTML = '<nav data-primary-nav data-active-index="2"></nav><div data-page-outlet></div>';
  const event = Object.assign(new Event('astro:before-swap'), {
    newDocument: next, signal: new AbortController().signal, swap: () => {},
  });
  document.dispatchEvent(event);
  event.swap();
  motion = undefined;
  document.dispatchEvent(new Event('astro:after-swap'));
  expect(moveTo).not.toHaveBeenCalled();
  motion = { durationMs: 1600, moveTo };
  document.dispatchEvent(new Event('astro:after-swap'));
  expect(moveTo).toHaveBeenCalledExactlyOnceWith(undefined);
});

it('does not animate when the injected capability is unavailable', async () => {
  motion = undefined;
  const outlet = document.querySelector<HTMLElement>('[data-page-outlet]')!;
  outlet.animate = vi.fn();
  await prepareVisit().load();
  document.dispatchEvent(new Event('astro:after-swap'));
  expect(outlet.animate).not.toHaveBeenCalled();
  expect(moveTo).not.toHaveBeenCalled();
});

it('ends fast-load progress before fading out and fades in the replacement outlet', async () => {
  motion = { durationMs: 2400, moveTo };
  const outgoing = document.querySelector<HTMLElement>('[data-page-outlet]')!;
  const exit = mockAnimation(outgoing);
  const visit = prepareVisit();
  const loading = visit.load();
  expect(progress.dataset.state).toBe('loading');
  await vi.waitUntil(() => progress.dataset.state === undefined);

  expect(outgoing.animate).toHaveBeenCalledWith(
    [{ opacity: 1 }, { opacity: 0 }], { duration: 750, easing: 'ease-in', fill: 'forwards' },
  );
  expect(document.documentElement.dataset.outletTransition).toBe('');
  exit.finish();
  await loading;

  const incoming = document.createElement('div');
  incoming.dataset.pageOutlet = '';
  outgoing.replaceWith(incoming);
  const entry = mockAnimation(incoming);
  document.dispatchEvent(new Event('astro:after-swap'));
  expect(incoming.animate).toHaveBeenCalledWith(
    [{ opacity: 0 }, { opacity: 1 }], { delay: 2100, duration: 750, easing: 'ease-out', fill: 'both' },
  );

  entry.finish();
  await entry.animation.finished;
  expect(document.documentElement.hasAttribute('data-outlet-transition')).toBe(false);
});

it('cancels an aborted outgoing fade without blocking preparation or starting an incoming fade', async () => {
  const outlet = document.querySelector<HTMLElement>('[data-page-outlet]')!;
  const exit = mockAnimation(outlet);
  const visit = prepareVisit();
  const loading = visit.load();
  await vi.waitUntil(() => document.documentElement.hasAttribute('data-outlet-transition'));

  visit.controller.abort();
  await loading;
  expect(exit.animation.cancel).toHaveBeenCalledOnce();
  expect(document.documentElement.hasAttribute('data-outlet-transition')).toBe(false);
  document.dispatchEvent(new Event('astro:after-swap'));
  expect(outlet.animate).toHaveBeenCalledOnce();
});

it('keeps an incoming fade on abort and starts the next navigation from its current opacity', async () => {
  const outgoing = document.querySelector<HTMLElement>('[data-page-outlet]')!;
  const exit = mockAnimation(outgoing);
  const first = prepareVisit();
  const loading = first.load();
  await vi.waitUntil(() => document.documentElement.hasAttribute('data-outlet-transition'));
  exit.finish();
  await loading;

  const incoming = document.createElement('div');
  incoming.dataset.pageOutlet = '';
  outgoing.replaceWith(incoming);
  const entry = mockAnimation(incoming, 0.4);
  document.dispatchEvent(new Event('astro:after-swap'));
  first.controller.abort();
  expect(entry.animation.cancel).not.toHaveBeenCalled();

  const nextExit = mockAnimation(incoming);
  const second = prepareVisit();
  const nextLoading = second.load();
  await vi.waitUntil(() => entry.animation.cancel.mock.calls.length > 0);
  expect(entry.animation.cancel).toHaveBeenCalledOnce();
  expect(incoming.animate).toHaveBeenCalledWith(
    [{ opacity: 0.4 }, { opacity: 0 }], expect.any(Object),
  );

  await Promise.resolve();
  expect(nextExit.animation.cancel).not.toHaveBeenCalled();
  expect(document.documentElement.dataset.outletTransition).toBe('');
  second.controller.abort();
  await nextLoading;
  expect(document.documentElement.hasAttribute('data-outlet-transition')).toBe(false);
});
