# ASCII Bouquet: build plan for Claude Code

Working name: `ascii-bouquet`. Keep the display name in one constant (`APP_NAME`).

## 0. How to work

Build the whole app in one run, milestone by milestone (section 11). Do not stop for approval between milestones. When something is ambiguous, choose the simplest option that satisfies the acceptance criteria and record it in `DECISIONS.md`.

- **Read `reference/` first and look at the PNGs in `reference/previews/`.** It is a working prototype of the hard part: petal geometry, shading, glyph selection, message card and unwrap. Port its math and constants. Do not redesign them from scratch.
- The previews are the minimum visual bar. The result must look at least that good.
- Look at your own output. After each visual milestone, take Playwright screenshots, open them, compare them with the previews, and fix what looks wrong.
- Commit after each milestone. Never claim a check passed without running it.
- Use current stable package versions and check their docs instead of relying on memory.
- Never use em dashes in UI copy, comments or docs. Prefer explicit loops to dense functional chains.

## 1. Product

**Sender:** picks flowers and colors, writes a message, sees a live 3D ASCII bouquet, gets a link.
**Recipient:** opens the link, sees a wrapped parcel, taps it, the paper peels open, the flowers bloom, they drag to rotate 360 degrees and find a letter on the back.

| In v1 | Not in v1 |
|---|---|
| 12 flowers, 10 colors, 3 greens, 5 papers, 6 ribbons | Accounts, payments, analytics |
| 1 to 15 stems | Editing a bouquet after sharing |
| Message up to 280 characters, optional To and From | Photos, custom flower uploads |
| Share link, copy as text, PNG download | Email or SMS sending |
| Works on phones | Public gallery |

## 2. Fixed decisions

| Topic | Decision | Why |
|---|---|---|
| Framework | Next.js App Router, TypeScript strict, Node runtime | One codebase runs on Vercel and on the T14 |
| Styling | CSS Modules with CSS variables | Small custom UI, no component library |
| State | `useReducer` in the builder | No state library needed |
| 3D | Own mesh generator, raw WebGL2, no three.js | The pipeline is four small passes |
| ASCII look | Real glyphs from a font atlas, picked by shape matching | Plain brightness ramps look muddy |
| Links | The bouquet is encoded in the link. Short links when a database exists | Works with no backend, never expires |
| Database | Optional Postgres through `DATABASE_URL` | Neon on Vercel, a container on the T14 |
| Tests | Vitest and Playwright | |

## 3. Data model and link format

```ts
type Bouquet = {
  v: 1;
  seed: number;                              // uint32, drives all randomness
  stems: { f: FlowerId; c: ColorId }[];      // 1..15, order sets position
  greens: ('eucalyptus' | 'fern' | 'babysbreath')[];
  paper: PaperId;
  ribbon: RibbonId;
  to: string;                                // max 40
  from: string;                              // max 40
  message: string;                           // max 280, max 8 newlines
};
```

- Codec: compact tuple -> JSON -> deflate-raw -> base64url. Use `fflate` so it is synchronous and identical in the browser and Node.
- IDs are **append-only integers**. Never renumber or reuse one, because old links depend on them.
- **Long link:** `/b#<payload>`. It lives in the URL fragment, so the message is never sent to the server.
- **Short link:** `/s/<id>`, a random 10 character base62 ID from `crypto`. Offered only when `DATABASE_URL` is set. Tell the sender that a short link stores the message on the server.
- If short link creation fails, fall back to the long link without blocking the user.
- `decode()` never throws. It returns `{ ok: true, bouquet } | { ok: false, reason }`. Validate everything with zod, cap encoded input at 4 KB and decompressed output at 8 KB (stop inflating when it passes the cap).
- **Determinism:** the same bouquet gives the same mesh everywhere. No `Math.random()` or `Date` in geometry code. Give each stem its own RNG stream from `hash(seed, stemIndex)`, so changing one flower does not reshuffle the others. The reference uses a single stream, so change this.

## 4. Rendering pipeline

The reference does this on the CPU. In a Linux sandbox it took about 82 ms per frame at 200x100 cells with 60k triangles, which is too slow. Port it to WebGL2 with the same math.

| Pass | Target | Work |
|---|---|---|
| 1 Geometry | cols*2 x rows*4, MRT plus depth | Color, lambert light, petal ID, head ID, linear depth |
| 2 Shade | cols*2 x rows*4 | Occlusion from 8 taps, seams from 4 taps, tone curve |
| 3 Glyph | cols x rows | Reduce each 2x4 block to an 8 value vector, choose the nearest glyph, write glyph index and color |
| 4 Composite | Screen | Sample the glyph atlas, multiply by cell color, NEAREST at integer cell sizes |

Rules, all visible in `reference/render.mjs`:

1. **Cells are twice as tall as wide.** Each has 2x4 subsamples, so subsamples are square.
2. **Seams:** when a 4-neighbor has a different petal ID and is closer by more than 0.012, multiply light by 0.12. This is what makes petals readable. Without it, flowers become blobs.
3. **Occlusion:** 8 wider taps. Weight 1.7x when the neighbor belongs to a different flower head, so heads separate.
4. **Glyph match:** `v[i] = (v[i]/max)^1.8 * max^1.15`, then nearest by squared distance against per-glyph 2x4 coverage vectors.
5. **Glyph set:** `` .'`,:;-~_^"/\|()<>+=*ovxczsXYO0#%&8@$MW `` plus space. Using all 95 characters looks noisy.
6. **Variety:** pick among up to 3 near-equal glyphs using a hash of the cell position. It must depend on cell position only, never on time, or the image shimmers.
7. Non-empty cells never resolve to a space.
8. Light both sides of petals: flip the normal toward the camera.
9. IDs need integer targets (`R16UI` or packed RGBA8). Never blend, filter or antialias them.

**Atlas:** self-host one open-license monospace bold font. Wait for `document.fonts.load`, draw the glyphs to a canvas at device pixel ratio, and measure the coverage vectors from that same canvas. `reference/glyphs.json` holds DejaVu Sans Mono values for tests only.

**Resolution:** choose the cell size from the viewport. About 200x100 on desktop and 72 to 90 columns on phones. If average frame time stays above 24 ms for 30 frames, step columns down by 15 percent, with a floor of 64.

**Loop:** render only when something changes (drag, inertia, idle rotation, animation). Pause on `visibilitychange`. Handle `webglcontextlost` and restore.

**Fallback:** keep a typed port of the CPU renderer in `lib/engine/cpu.ts`. Use it for unit tests, for "copy as text", and at 72x60 when WebGL2 is missing.

## 5. Flower geometry

Port `petal()` from `reference/flora.mjs`. Each petal is a grid over `u` (base to tip) and `v` (-1 to 1):

- The spine angle goes from `a0` to `a1` along `u` with exponent `ease`. Integrating it gives radius and height, which controls how far a petal opens and curls.
- `wrap` bends the petal around the flower axis (0 flat, 1 hugging). This makes roses and tulips look cupped.
- `prof` is the width curve. `ruf` ruffles the edge, `notch` splits the tip, `cup` lifts the sides.
- Petals are placed by golden angle (2.399963 rad) for spiral flowers, or evenly for whorled ones.
- `col(u, v)` returns color, so gradients, veins and freckles belong to the geometry.

Every species is one file exporting `{ id, name, headScale, defaultColor, colors, build(mesh, frame, palette, rng) }`.

| Flower | Status | Construction |
|---|---|---|
| Rose | In reference | 26 spiral petals, tight core, outer petals rolled back |
| Peony | In reference | 54 ruffled, notched petals of uneven length |
| Tulip | In reference | 6 strongly wrapped petals in 2 whorls, yellow base |
| Lily | In reference | 6 recurved pointed petals, freckles, 6 stamens |
| Sunflower | In reference | 34 ray petals, 150 seed phyllotaxis disc |
| Daisy | In reference | 22 strap petals, yellow dome |
| Ranunculus | New | 60 very thin, concentric, high-wrap petals |
| Carnation | New | 40 petals with strong high-frequency ruffle |
| Hydrangea | New | 45 four-petal florets on a sphere |
| Orchid | New | 3 sepals, 2 broad petals, 1 contrasting lip |
| Lavender | New | Spike of about 60 small buds in whorls |
| Cherry blossom | New | Short branch with 7 five-petal notched blooms |

Colors: red, blush, pink, coral, peach, yellow, white, lilac, purple, blue. Each is a deep and light pair (six are in the reference as `C`, plus white). Offer every color for every flower, with natural ones first.

**Layout:** heads on a golden-angle dome, stems meeting at a binding point and fanning out below. Use the reference formulas. The front of the bouquet is yaw 0. Improve one thing: assign large heads (peony, sunflower, hydrangea) to the outer and lower slots and tall ones (lavender, tulip) to the top. Record this as a fixed rule, since it affects old links.

**Budget:** at most 90k triangles for 15 stems. Lower `nu` and `nv` per petal when a bouquet passes it.

**Known weaknesses to fix while porting**
- Pale flowers next to each other merge. Give white and blush a darker deep color at petal bases.
- Tulips read best from the side, so tilt their heads outward less than the others.
- The closed parcel is too smooth. Add fold creases, darker overlaps between paper sections, and a proper ribbon bow with two loops and two tails.
- Leaves cover the top of the wrapper too evenly. Vary their length and angle.

## 6. The letter

- A flat card behind the bouquet, facing yaw PI, tied to the ribbon by a short string.
- **Message text is never glyph-matched.** Project only the center of the card, then write whole characters into consecutive cells on consecutive rows. It stays readable at every size.
- Only write into cells whose ID is the card, so flowers can still overlap it.
- Card normal facing the camera: above 0.8 show the text, 0.35 to 0.8 show `~~~~` lines, below 0.35 show nothing.
- Implement as a cols x rows character texture that pass 4 reads instead of the matched glyph.
- Word-wrap to at most 34 columns, then **size the card to the wrapped text** plus 3 cells of padding. The reference card is a fixed size and wastes space.
- When a phone is too narrow to fit the text, ease the camera closer as the card turns to face the viewer.
- Support any Unicode, including Chinese and emoji. Add the message's own characters to a second dynamic atlas, segment with `Intl.Segmenter`, and give wide characters two cells.
- Also offer a "Read the letter" button that shows the message as normal HTML text. Screen readers and anyone who does not find the back need it.

## 7. Unwrap sequence

`bouquet(items, message, open)` in the reference already works for `open` from 0 to 1 (see `previews/unwrap.png`).

| Time | What happens |
|---|---|
| Before tap | Closed parcel sways slightly. Text: "For {to}" and "Tap to unwrap" |
| 0.0 to 0.6 s | Parcel shakes, ribbon bow loosens and its tails fall away |
| 0.6 to 2.4 s | 12 paper sections peel open one after another, not in sequence order |
| 1.6 to 3.4 s | Heads spread outward and petals bloom from closed to open |
| 2.6 to 4.0 s | 40 loose petals drift down as single glyphs |
| 3.4 to 5.0 s | Camera makes one slow quarter turn and returns, hinting that it rotates |
| After | Hint: "Drag to turn it around. There is something on the back." Hide it once the back has been seen |

- Rebuilding the mesh took about 65 ms, so do not do it per frame. Precompute 9 keyframes of vertex positions while the parcel is idle, with identical topology, and blend neighboring keyframes in the vertex shader.
- Wrapper sections must fully cover the flowers at `open = 0` from every yaw. Test this.
- Provide "Skip" and "Replay". With `prefers-reduced-motion`, cross-fade from parcel to bouquet, with no idle rotation or falling petals.
- The unwrap starts only on user action, never on load.

**Rotation:** pointer events with capture, 1:1 horizontal drag, inertia, full 360 degrees with no limits, pitch clamped to about -15 to +35 degrees. Left and right arrow keys rotate by 15 degrees. Use `touch-action: none` on the canvas only.

## 8. Screens

| Route | Content |
|---|---|
| `/` | A live rotating sample bouquet and one button: "Make a bouquet" |
| `/make` | Builder |
| `/b` | Recipient view, reads the URL fragment on the client |
| `/s/[id]` | Recipient view for short links |

**Builder.** Desktop: live preview on the left at about 60 percent, controls on the right. Phone: preview pinned to the top 45 percent, controls scroll below.

1. **Flowers:** a grid of the 12 species, each with a small rendered ASCII thumbnail. Tap to add a stem. The bouquet strip shows every stem, and selecting one lets the user recolor, swap, move or remove it.
2. **Wrap:** paper, ribbon, greens.
3. **Letter:** to, from, message, character counter. Focusing the message turns the preview to the back.
4. **Share:** link with copy button, native share sheet where supported, "Preview as recipient", copy as text, download PNG.

Also include "Surprise me" (random but tasteful presets, at least 8 hand-chosen palettes), undo, and autosave of the draft to `localStorage` inside try/catch.

**Visual direction.** Near-black warm background `#0e0c10`, cream text, one accent taken from the current ribbon color. The same monospace family throughout. Thin rules and generous space, with no glass panels, gradients or glow. The flowers should be the only colorful thing on screen. Keep copy short and plain.

**Accessibility.** Everything works by keyboard. The canvas has `role="img"` with a generated description such as "A bouquet of 3 red roses and 2 white lilies". Text contrast is at least 4.5:1 and touch targets are at least 44 px.

## 9. Server

| Endpoint | Behavior |
|---|---|
| `POST /api/bouquets` | Validate, store, return `{ id }`. Returns 503 when no database is set |
| `GET /api/health` | `{ ok: true, shortLinks: boolean }` |

```sql
create table if not exists bouquets (
  id text primary key,
  payload text not null check (length(payload) <= 4096),
  created_at timestamptz not null default now()
);
create table if not exists rate_limits (
  key text not null,
  window_start timestamptz not null,
  count int not null,
  primary key (key, window_start)
);
```

- Use the `postgres` package with parameterized queries, and one migration script: `npm run db:migrate`.
- Rate limit creation to 20 per hour per IP. Store a salted hash of the IP, never the IP. Trust only the header for the current host: `x-forwarded-for` on Vercel, `cf-connecting-ip` behind Cloudflare Tunnel, chosen by `TRUST_PROXY=vercel|cloudflare|none`. Delete old windows on write.
- Render messages as text only. Never use `dangerouslySetInnerHTML`.
- Headers: a CSP without third-party origins, `Referrer-Policy: no-referrer`, and `X-Robots-Tag: noindex` on `/b` and `/s/*`.
- Link previews: one static image of the closed parcel titled "Someone sent you flowers". Never put the message, names or flowers in preview metadata, so the surprise survives.

## 10. Structure

```
app/            page.tsx, make/, b/, s/[id]/, api/
components/     BouquetCanvas, Builder/, Recipient/, LetterDialog
lib/bouquet/    types, schema, codec, catalog, describe
lib/engine/     mesh, petal, layout, wrapper, card, atlas, gl/, cpu, camera, unwrap
lib/engine/species/   one file per flower
lib/server/     db, rateLimit, ids
scripts/        migrate, snapshot
tests/          unit/, e2e/
reference/      prototype, read only, excluded from lint and build
```

`lib/engine` must not import React or Next. `BouquetCanvas` is a thin wrapper that owns the engine lifecycle and disposes GL resources on unmount. It must survive React Strict Mode double mounting.

## 11. Milestones

Each ends with its checks passing and a commit.

1. **Scaffold.** Next.js, strict TypeScript, lint, Vitest, Playwright, folders. *Check:* build and an empty test pass.
2. **Data.** Types, schema, catalog, codec. *Check:* 1,000 random bouquets survive a round trip, and corrupted, truncated and oversized payloads fail cleanly.
3. **Engine on CPU.** Port reference to TypeScript with the 6 existing flowers. *Check:* `npm run snapshot` writes PNGs that match the previews in quality.
4. **Engine on WebGL2.** Four passes, atlas, resizing, rotation. *Check:* Playwright screenshots at yaw 0, 90, 180 and 270 look equivalent to the CPU output.
5. **All flowers.** The 6 new species, greens, papers, ribbons, fixes from section 5. *Check:* a contact sheet of all 12, where each flower can be identified without its label. Iterate until true.
6. **Letter.** *Check:* a 280 character message is fully readable at yaw 180 at 1440x900 and at 390x844. A Chinese message renders too.
7. **Unwrap.** *Check:* screenshots at open 0, 0.25, 0.5, 0.75 and 1. No flower is visible at 0 from 8 yaw angles.
8. **Builder and share.** *Check:* e2e test builds a bouquet, copies the link, opens it in a new context, unwraps it, and finds the same flowers and message.
9. **Server and short links.** *Check:* works with and without `DATABASE_URL`. The rate limit returns 429.
10. **Polish.** Phones, keyboard, reduced motion, error states, previews, thumbnails. *Check:* no console errors, no horizontal scroll at 360 px.
11. **Deployment files.** Section 12, plus a README. *Check:* the Docker image builds and `/api/health` answers, if Docker is available.

## 12. Deployment

The same code supports both. `output: 'standalone'` is enabled only when `BUILD_STANDALONE=1`.

| Variable | Needed | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Yes | Absolute links and preview image |
| `DATABASE_URL` | No | Enables short links |
| `RATE_LIMIT_SALT` | With database | Hashes IPs |
| `TRUST_PROXY` | With database | `vercel`, `cloudflare` or `none` |

**A. Vercel (default).** Import the repo, set the site URL, deploy. It works with no database. Add Neon from the Marketplace later to turn on short links.

**B. ThinkPad T14.** Provide:
- A multi-stage `Dockerfile` on a current Node LTS slim image, running as a non-root user.
- `compose.yml` with `app`, `postgres` (named volume, no published port) and `cloudflared`, all with `restart: unless-stopped` and health checks. The app binds to `127.0.0.1` only.
- Cloudflare Tunnel for the public domain, so no router ports are opened.
- `scripts/backup.sh` for a nightly `pg_dump`, keeping 14 days.
- README notes: disable sleep on lid close, start Docker on boot, and that links stop working while the laptop is off.

Do not deploy, buy a domain or create cloud resources. Leave those steps in the README.

## 13. Done means

- [ ] `npm run lint`, `typecheck`, `test`, `test:e2e` and `build` all pass
- [ ] 12 flowers, each recognizable in the contact sheet
- [ ] A shared link shows the same bouquet in a clean browser with no database configured
- [ ] The parcel hides everything, unwraps smoothly, and can be skipped and replayed
- [ ] Full 360 degree rotation by mouse, touch and keyboard, with the letter readable on the back
- [ ] Average frame time is measured during rotation and reported in the README with the machine used. Target 60 fps on a recent laptop and 30 fps on a phone
- [ ] Broken links show a friendly page with a "Make a bouquet" button
- [ ] The README covers local setup, both deployments, and how to add a flower

Finish by listing what was built, the checks actually run with their results, and anything incomplete.
