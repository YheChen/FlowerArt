# Decisions

Choices made where the plan was open, newest section last. Each one says what was picked and why.

## Tooling

- **TypeScript 6.0.3, not 7.** TypeScript 7 is current, but `typescript-eslint` (used by `eslint-config-next`) supports versions below 6.1 only. Move to 7 once the linter does.
- **Cache Components stay off.** The app is static pages plus two small dynamic routes, so there is nothing to cache per component. Turning them on would also keep hidden pages mounted, which means hidden WebGL canvases.
- **Static pages with a first-party CSP.** `script-src` allows inline scripts because Next.js puts its page data in them. The stricter nonce option forces every page to render on the server for each visit. Messages are only ever rendered as text, so static pages win: they load fast and keep working with no backend.
- **`reference/` is excluded from lint, type checks and the build.** Tests read `reference/glyphs.json` for fixed coverage values.

## Look

- **IBM Plex Mono Bold for the glyphs, IBM Plex Mono for the interface.** Compared with DejaVu, JetBrains, Geist and Commit Mono on the same flowers. Plex has the widest spread of densities among the allowed glyphs, so mid tones become `x z $ X W` instead of long runs of `|`. It is under the SIL Open Font License and lives in `app/fonts`.
- **Glyph matching rounds each sample to 8 levels before measuring distance.** The prototype cached by rounded value but measured with whichever exact value came first, so results depended on drawing order. Rounding first makes the CPU and WebGL renderers agree.
- **One stem frame for all directions.** The prototype switched axes for nearly vertical flowers. Unwrap keyframes are blended, so the frame must turn smoothly.
