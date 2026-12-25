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
- **Brighter tone curve than the prototype.** Port the constants, then compare side by side: the prototype left most petals in the dark half of the glyph range. `lib/engine/look.ts` holds the new values. Tone follows the brightest color channel instead of luma, so red and purple flowers are as luminous as white ones.
- **One file of look constants for both renderers.** The CPU renderer reads `look.ts` and the shaders are generated from it, so they cannot drift apart.

## Links

- **Links carry a checksum.** Deflate has none, so a damaged link could otherwise open as a slightly wrong bouquet. The last element of the tuple is a 32 bit hash of the rest.
- **Lengths are counted in code points.** An emoji counts as one character. UTF-16 units would count two, and grapheme clusters have no upper size, which would break the 4 KB cap.

## Rendering

- **Depth travels as 16 bits in the integer target.** Color plus light is RGBA8, and petal id, head id and depth are RGBA16UI. Two targets, no float extensions, so it runs on every WebGL2 device.
- **Unwrap keyframes are blended with Catmull-Rom weights.** Straight blending makes the paper jerk at each of the 9 keyframes.
- **The engine creates its own canvas element.** A canvas can never get a second context after the first one is lost, so React Strict Mode mounting twice needs two elements. Freeing the context at unmount also keeps the page below the browser limit.
- **The governor takes its last step back when it does not help.** A phone in low power mode is capped at 30 fps whatever the picture costs, and fewer columns would only make it uglier.
