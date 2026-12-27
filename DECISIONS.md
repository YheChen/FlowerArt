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
- **A soft shoulder on the tone curve.** `rollOff` in `look.ts` compresses the brightest tones. Without it a white petal in full light is one flat block of `@W$`.
- **The brightest color channel limits a cell.** Clipping each channel on its own turned bright blush, peach and yellow cells white.
- **One file of look constants for both renderers.** The CPU renderer reads `look.ts` and the shaders are generated from it, so they cannot drift apart.

## Flowers and layout

These rules shape every shared bouquet. Changing one changes how old links look.

- **Slot rule.** Stems fill the dome from the top down in the order they were added. A tall flower (tulip, lavender, cherry blossom) in the lower two thirds trades places with the first other flower in the top third. A large one (peony, sunflower, hydrangea) in the upper half trades with the last other flower in the lower half. Trading instead of sorting keeps most stems where they are when one flower changes. See `assignSlots` in `lib/engine/layout.ts`.
- **Heads near the top lean toward the front.** With the plain outward direction of the prototype, the top flowers only show their rim.
- **A few stems make a slim bouquet.** Below 11 stems the dome and wrapper get narrower and the heads up to 30 percent larger, so a single rose does not sit in a half empty cone.
- **Greens grow in the gaps.** Each sprig goes to the direction farthest from every head and from the sprigs before it, instead of the floating dots of the prototype.
- **Everything inside the parcel is squeezed into it.** Finished points are moved inside the closed paper, so no flower can poke through, however tall it is.
- **Detail drops in fixed steps.** `detailFor` counts the triangles of the chosen flowers and picks the first of six levels that stays below 90,000. The count never depends on the seed.
- **The catalog takes flower names and colors from the species files,** so adding a flower means one new file, one new id and one line in the registry.

## Letter

- **The text has its own grid.** The plan puts the message into the same cells as the flowers. On a phone those are 4.4 CSS pixels wide, far too small to read. Letters now have whole-pixel cells of at least 8.4 CSS pixels, drawn once into a bitmap that pass 4 lays over the card. Characters are still never glyph-matched, turned or squeezed.
- **One bitmap instead of a second atlas.** Drawing whole lines lets the browser join Arabic and Indic letters, and color emoji work without extra code. Everything else is drawn character by character in one or two columns.
- **Widths come from Unicode properties, not from a font,** so the card has the same size on every device.
- **The text shows once all of it fits on the turned card,** from 0.8 or later. Until then rows of `~` stand in, and they follow the slant of the card.
- **The camera moves closer** until a column has its smallest size, on any screen where that is needed. The text size also shrinks to fit low windows.
- **The card has two sides.** The written one is a flat sheet, the other an ordinary glyph surface, because a flat patch between the flowers looked like a mistake from the front.
- **No card when To, From and message are all empty.**

## Unwrap

- **The parcel is a cone of paper,** the way florists wrap flowers for the way home: tied at the ribbon, wider toward the top, pressed flat there and folded over. The first version closed around the flowers like a ball and looked like an onion.
- **The paper opens in one piece.** The fold comes loose, the flat top springs open to a round mouth, and then the edge folds back, first in front and last at the back. Sections that peel one after another, as in the plan, are what made it look like the skins of an onion. How far the paper has folded back only depends on the angle around the bouquet, see `paperOpen` in `lib/engine/wrapper.ts`.
- **The lining comes up to the edge of the paper only when the mouth is open.** Between two keyframes, every point moves in a nearly straight line. A lining that moved while the fold came loose cut right through the paper on its way.
- **One openness value drives the whole parcel.** `openAt` in `lib/engine/unwrap.ts` maps seconds to openness along the table in the plan.
- **The picture zooms along with the paper.** The closed parcel is taller than most bouquets, and the paper swings out further than it ends up. `fitAt` keeps all of it in the picture at every moment.
- **The flowers are held back a little longer than the paper,** so they bloom into an open wrapper instead of pushing through it.
- **Loose petals skip glyph matching.** They are written straight into the grid of cells after pass 3, with a depth check, so each one really is a single glyph. They come off the flowers of this bouquet, in their colors.
- **The letter grows out from behind the ribbon** near the end. It has its own view matrix, so the closed parcel can be turned without giving it away.
- **After the reveal the bouquet swings about 24 degrees to both sides** and comes to rest after 45 seconds. A full turn would show the letter by itself, and finding it is part of the gift.
- **Skip, Replay and reduced motion share one cross-fade:** a copy of the last picture fades out on top of the canvas.
- **The closed parcel can be turned by dragging.** Only a tap opens it: less than 8 pixels and half a second.

## Builder

- **It starts with an empty wrapper.** Picking flowers is the point. "Surprise me" is one tap away for everybody else.
- **A second rose gets the color of the last rose.** Three white roses are one tap, one color and two more taps.
- **Swapping a flower keeps a color that was picked by hand,** but a color that came with the flower goes with it. A white daisy turns into a yellow sunflower.
- **Undo covers every change.** Typing in one field counts as a single step. Inside a text field, the shortcut stays with the browser.
- **The preview turns back to the front** when the focus moves from the letter to another control, or when the flowers change.
- **"Surprise me", "Turn around" and "Undo" sit below the preview.** On a small phone, buttons on top of the picture covered the letter.
- **The two columns start at 1000 px.** Below that, four flowers do not fit next to each other in the right column.
- **Thumbnails are drawn by the CPU renderer** in idle time, at the exact size of their button, and kept in memory.
- **"Copy as text" adds the letter below the flowers** and is 64 characters wide, so mail programs do not wrap it.
- **The PNG shows the front only,** about 1560 by 1872 pixels, whatever the size of the window is. It has the resolution of the bouquet.

## Colors

- **Every list of colors ends with "custom",** which opens the color picker of the browser or the phone. Everybody knows their own, it works with a keyboard and a screen reader, and it adds no library.
- **One picked color becomes two tones.** Everything here is drawn with a light tone and a deeper one for the shadows. The picked color is the light one, so a rose looks like the color in the picker. The deep one is worked out the way the pairs in the catalog relate: blues get much deeper, yellows turn toward orange. A second picker would ask for something nobody has an opinion about.
- **Very dark colors look as if in more light.** On the nearly black page, a black rose would be invisible, so it is dark gray. Navy keeps its hue and saturation and gets lighter.
- **Black, navy or gray ribbons get lighter buttons.** The buttons have the color of the ribbon, but their contrast never drops below 4.5:1. Gray goes even lighter, because a gray button looks switched off.
- **The picker keeps its color.** It stays on offer after going back to the list, and one click gives it to the next flower as well.
- **One visit to the picker is one step for undo,** however many shades it passes.
- **A picked color is a number like any id,** 0x1000000 plus its red, green and blue. Ids will never get that high, so the format of the link did not change, and links from before stay the same to the last character.
- **Descriptions use everyday names.** "1 turquoise daisy" says more than "1 #1fb5a8 daisy", so a picked color gets the name of the closest of some 45 samples, where hue counts more than lightness. Two shades of green count as "2 green roses".
- **"Surprise me" keeps to the lists.** Those colors were chosen to go together.

## Resolution

- **The resolution is part of the gift.** Whoever makes the bouquet picks it, and the link carries it. The person who gets it can still change it, but only on their own screen.
- **It counts steps, not columns.** A phone and a large screen have very different grids, so "150 columns" would be coarse on one and fine on the other. Each device starts from the grid that suits it, goes up to two steps coarser or three steps finer, and gets 1.4 times as many columns with every step.
- **A character never gets smaller than 3 by 6 pixels.** Below that, nobody can tell the characters apart. Where three full steps do not fit above that limit, they are shorter. In a low window with large pixels, two neighboring stops can look the same, because there is no whole pixel between them.
- **Normal is not written into the link.** Every link from before stays the same to the last character, and a link without a resolution means normal.
- **It is a slider,** because the picture answers at once and nobody has to know the names of six levels. Screen readers hear the names.
- **One move of the slider is one step for undo,** however many stops it passes.
- **On the gift page, the slider takes the place of the hint about the back** once the back was seen. Until then, finding the letter comes first.
- **The letter does not follow it.** The text has its own grid and stays easy to read. Loose petals do follow: each of them is one character, so they are tiny at the finest setting.
- **The frame governor starts over after every change.** What it learned about one grid says nothing about the next.
- **Without WebGL2 the picture gets one step finer at most.** The processor draws every point by itself then, and more of them would make turning the bouquet jerky.

## Gift

- **Nothing gives the surprise away while the parcel is closed.** The page title, the preview image and the description for screen readers only mention a parcel.
- **The text below the bouquet keeps the same height in every phase,** so the bouquet never jumps when a button changes.
- **"Read the letter" shows as soon as the parcel is open,** as the plan asks. The hint about the back goes away once the back was turned to the front.

## Server

- **`/s/<id>` hands the encoded bouquet to the browser,** which decodes it there. The source of the page never spells out the letter or the flowers, not even for a preview robot that reads the text of a page.
- **The server decodes every bouquet and stores it encoded again.** Only what our own codec wrote ends up in the file.
- **Short links need `RATE_LIMIT_SALT` as well as a store.** Without a salt, a hash of an address could be reversed by trying all addresses. The server says so in its log and works on without short links.
- **`TRUST_PROXY=none`, or a missing or misspelled value, puts everybody into one budget.** No header can be believed then, and Next.js does not hand out the address of the connection.
- **An IPv6 visitor is counted by the first 64 bits.** Every home gets that many addresses for itself.
- **The hour is an hour of the clock.** That is what the table in the plan can hold, and one statement counts and checks at once, so requests at the same time cannot slip through.
- **`/api/health` asks the store, but `ok` does not depend on it.** The builder only offers what works right now, and Docker does not restart the app because the store is off.
- **A short link belongs to the bouquet it was made for.** After any change, the long link is back in the field.

## Store

- **Short links are in a SQLite file on the T14, and not in Neon as the plan says.** The owner prefers to host them at home. Postgres is gone from the app, because nothing would use it.
- **A small program stands in front of the file.** The app runs on Vercel and cannot open a file at home. The program knows three requests. A database server on the internet would allow far more than the app needs.
- **The program needs no packages.** Node.js brings SQLite and runs TypeScript as it is, so there is nothing to install, to build or to keep up to date except Node.js.
- **The way in is Tailscale Funnel.** Tailscale already runs on the T14, and nothing has to be changed in the router. A Cloudflare Tunnel needs a domain on Cloudflare.
- **Every request needs the secret, even the one for the health.** Whoever finds the address learns nothing.
- **The store counts the links per hour, but only knows visitors by a hash.** The salt stays with the app, so the file alone never gives away an address.
- **The file cannot grow beyond 256 MB.** That is enough for hundreds of thousands of letters, and nobody can fill the disk of a laptop that has other work to do.
- **The store copies its own file once a day.** A timetable would be one more thing to set up on the laptop. Old copies only go once a new one is there, so a month without power deletes nothing.
- **The app opens a new connection for every request.** Vercel freezes the app between two visitors, and a connection kept from before could be dead without anybody noticing.
- **A store that is off has a page of its own.** The recipient reads that the link is fine and should be tried again later. "Something went wrong" would sound like a lost gift.

## Vercel

- **`NEXT_PUBLIC_SITE_URL` stays empty there.** Next.js then takes the address of the project for the preview image, and a new address only needs a new deployment.
- **`.vercelignore` lists what stays on this computer.** The Vercel CLI uploads the whole folder and does not read `.gitignore`, and `store/data/` holds everybody's letters.

## Running it at home

- **The app starts without waiting for the store.** After a power cut, Docker starts everything at once and in any order, and the flowers do not need short links.
- **The tunnel's health check asks the tunnel itself** with `cloudflared tunnel ready`. Its image has no shell and no curl.

## Phones, keyboard and errors

- **A phone held sideways shows the bouquet on the left and the text next to it.** With the text above and below, the flowers were only as tall as a thumb.
- **All pages share one preview image, the closed parcel.** It lies in `public/parcel.png` and is drawn by `npm run snapshot site`, like the icons. Nothing is drawn per bouquet, so a preview cannot give anything away.
- **The icon is an "@",** which has stood for a rose in text messages for decades.
- **The parcel fills the time until the scripts arrive with one quiet line of text,** and only after a second. On a fast connection nobody sees it.
- **The unwrap button appears together with the parcel.** The parcel needs its font, which arrives later than the page. A tap in between would get lost.
- **Checks use `zod/mini`.** It has the same checks as zod without its translations, which were a third of the page. It also never compiles code at run time, which the content security policy forbids.
- **The on-screen keyboard shrinks the page** where the browser allows it, so the letter in the preview stays visible while somebody types.
- **`npm run measure` turns the largest possible bouquet,** 15 stems with every kind of green, a long letter and paper. The numbers in the README are for that one.

## Links

- **Links carry a checksum.** Deflate has none, so a damaged link could otherwise open as a slightly wrong bouquet. The last element of the tuple is a 32 bit hash of the rest.
- **Lengths are counted in code points.** An emoji counts as one character. UTF-16 units would count two, and grapheme clusters have no upper size, which would break the 4 KB cap.

## Rendering

- **Depth travels as 16 bits in the integer target.** Color plus light is RGBA8, and petal id, head id and depth are RGBA16UI. Two targets, no float extensions, so it runs on every WebGL2 device.
- **Unwrap keyframes are blended with Catmull-Rom weights.** Straight blending makes the paper jerk at each of the 9 keyframes.
- **The engine creates its own canvas element.** A canvas can never get a second context after the first one is lost, so React Strict Mode mounting twice needs two elements. Freeing the context at unmount also keeps the page below the browser limit.
- **The governor takes its last step back when it does not help.** A phone in low power mode is capped at 30 fps whatever the picture costs, and fewer columns would only make it uglier.
