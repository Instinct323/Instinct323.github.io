// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { onPageMount } from '~/shared/lifecycle';

it('mounts only on matching visits and releases each visit before the outlet changes', () => {
  const cleanup = vi.fn();
  const mount = vi.fn(() => cleanup);
  onPageMount('.interactive', mount);

  for (let visit = 1; visit <= 2; visit++) {
    document.body.innerHTML = '<section class="interactive"></section>';
    document.dispatchEvent(new Event('astro:page-load'));
    expect(mount).toHaveBeenLastCalledWith(document.body.firstElementChild);
    expect(cleanup).toHaveBeenCalledTimes(visit - 1);

    document.dispatchEvent(new Event('astro:before-swap'));
    expect(cleanup).toHaveBeenCalledTimes(visit);
    document.body.replaceChildren();
    document.dispatchEvent(new Event('astro:page-load'));
    document.dispatchEvent(new Event('astro:before-swap'));
    expect(mount).toHaveBeenCalledTimes(visit);
    expect(cleanup).toHaveBeenCalledTimes(visit);
  }
});
