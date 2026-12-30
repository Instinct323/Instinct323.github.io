# Instinct323.github.io

Personal site built with Astro and hosted on [Cloudflare Pages](https://instinct323-github-io.pages.dev/).

## Quick Start

Use Bun 1.3.14 from the repository root:

```bash
bun install --frozen-lockfile
bun dev
```
## Slow-Network Testing

Run `bun run build` and `bun run preview`, then use Chrome DevTools with cache disabled and 3G throttling (or 400/200 Kbps, 500 ms). Hard-refresh and scroll Home/Photography to verify previews, the SVG loader and blurred backgrounds; navigations over 150 ms show the loading bar. Restore settings afterwards and never add temporary delays. Music must keep playing across page visits while the shell, carousel and publication toggles keep working.

## Project Layout

```text
├── content/       # about, background, blog/{slug}, music, photography, pub-root
│   └── config.jsonc
├── src/
│   ├── app/       # Persistent shell, navigation, site configuration, background and music
│   ├── features/  # About, Blog, Home (including Swiper) and Photography
│   ├── pages/     # Astro routes and static asset endpoints
│   ├── shared/    # Content, media, configuration contracts, styles and page lifecycle
│   └── types/     # External module declarations
├── test/          # App, feature and shared tests plus production-output checks
└── package.json
```

Routes compose the shell and page features. Features stay independent of each other and of `app/`; both may use `shared/`, which must not import either. ESLint enforces these boundaries, including literal dynamic imports and re-exports. Keep filesystem access and asset generation out of browser entry points.

## Test

Release validation, in order: `bun run check`, `bun run test`, then `bun run test:site` (which checks output from `check`).

`bun run test` uses the `node` on `PATH`. Local `node` may be a Bun symlink; CI uses real Node, where `import.meta.env` is undefined, so `vitest.config.ts` inlines `astro` and `@astrojs/runtime`. Keep both entries.

## Deployment

Cloudflare Pages builds with `bun run build` and publishes `dist`. GitHub Pages must use GitHub Actions as its publishing source; its workflow validates and publishes the site.

## References

- Carousel: https://swiperjs.com/demos
- Visual effects: https://codepen.io/trending
