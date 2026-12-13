/** Register once from a page module. Each matching visit owns its cleanup. */
export function onPageMount(
  selector: string,
  mount: (_root: HTMLElement) => void | (() => void),
): void {
  document.addEventListener('astro:page-load', () => {
    const root = document.querySelector<HTMLElement>(selector);
    if (!root) return;
    const cleanup = mount(root);
    if (cleanup) document.addEventListener('astro:before-swap', cleanup, { once: true });
  });
}
