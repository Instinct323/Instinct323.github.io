import { swapFunctions } from 'astro:transitions/client';

const syncAttributes = (current: Element, next: Element, attributes: string[]) => {
  for (const attribute of attributes) {
    const value = next.getAttribute(attribute);
    if (value === null) current.removeAttribute(attribute);
    else current.setAttribute(attribute, value);
  }
};

export function initOutletSwap(): void {
  document.addEventListener('astro:before-swap', (event) => {
    event.swap = () => {
      const nextDocument = event.newDocument;
      const outlet = document.querySelector<HTMLElement>('[data-page-outlet]')!;
      const nextOutlet = nextDocument.querySelector<HTMLElement>('[data-page-outlet]')!;
      const activeElement = document.activeElement;
      const focusWasInOutlet = activeElement !== null && outlet.contains(activeElement);
      const restoreFocus = swapFunctions.saveFocus();

      // Keep Astro's script deduplication, head lifecycle and outlet persistence.
      // ClientRouter still runs incoming scripts and announces the new page.
      swapFunctions.deselectScripts(nextDocument);
      swapFunctions.swapRootAttributes(nextDocument);
      swapFunctions.swapHeadElements(nextDocument);

      syncAttributes(document.body, nextDocument.body, ['style', 'data-shell']);
      syncAttributes(
        document.querySelector('main.site-shell')!,
        nextDocument.querySelector('main.site-shell')!,
        ['data-shell'],
      );

      const nextLinks = nextDocument.querySelectorAll<HTMLAnchorElement>('[data-primary-nav] a');
      document.querySelectorAll<HTMLAnchorElement>('[data-primary-nav] a').forEach((link, index) => {
        const nextLink = nextLinks[index];
        link.classList.toggle('is-active', nextLink.classList.contains('is-active'));
        syncAttributes(link, nextLink, ['data-active', 'aria-current']);
      });

      // A body swap normally removes the previous route's live region.
      document.querySelectorAll('.astro-route-announcer').forEach((announcer) => announcer.remove());
      swapFunctions.swapBodyElement(nextOutlet, outlet);
      if (focusWasInOutlet && !activeElement.isConnected) {
        nextOutlet.focus({ preventScroll: true });
      } else {
        restoreFocus();
      }
    };
  });
}
