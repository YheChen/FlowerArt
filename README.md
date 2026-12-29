# ascii-bouquet

Make a bouquet out of text characters, write a letter and send both as a link. Whoever opens the link unwraps a parcel, turns the bouquet around and finds the letter on the back.

![The closed parcel, the open bouquet and the letter on its back](docs/overview.png)

The flowers are real 3D shapes, drawn as characters in the browser. There are 12 kinds of flowers, 3 kinds of greenery, 5 papers and 7 ribbons. If you like none of the colors, a color picker has all the others. A slider sets the resolution, from a few large characters to many tiny ones. The bouquet and the letter are written into the link itself, so sharing needs no account and no database.

- [Run it on your computer](#run-it-on-your-computer)
- [Settings](#settings)
- [Put it online with Vercel](#put-it-online-with-vercel)
- [Short links](#short-links)
- [Run everything at home](#run-everything-at-home)
- [Add a flower](#add-a-flower)
- [How it works](#how-it-works)
- [Frame times](#frame-times)

## Run it on your computer

You need Node.js 22.18 or newer. Version 26, the current LTS release, is the best choice.

```bash
npm install
npm run dev
```

Open http://localhost:3000. There is nothing to set up.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app and reloads it on every change |
| `npm run build`, then `npm start` | Builds the finished app and starts it |
| `npm run lint` and `npm run typecheck` | Check the code |
| `npm test` | Runs the unit tests |
| `npm run test:e2e` | Runs the browser tests. They need `npx playwright install chromium` once |
| `npm run snapshot` | Draws every flower, parcel and letter into `snapshots/` |
| `npm run measure` | Measures the [frame times](#frame-times) of the finished app |
| `npm run store` | Starts the store for [short links](#short-links) |

To try it on a phone in the same Wi-Fi, run `npm run build` and `npm start`, then open `http://` followed by the address of your computer and `:3000`. `npm run dev` only answers this computer.

## Settings

| Variable | Needed | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Online, except on Vercel | The public address, for example `https://flowers.example.com`. Messengers use it to load the preview image. It becomes part of the pages, so build the app again after changing it |
| `STORE_URL` | No | The address of the store. It turns on [short links](#short-links) |
| `STORE_SECRET` | With a store | The password between the app and the store, for example from `openssl rand -hex 32` |
| `RATE_LIMIT_SALT` | With a store | Another long random text. The store only gets the address of a visitor as a hash with this salt |
| `TRUST_PROXY` | With a store | Which proxy tells the address of a visitor: `vercel`, `cloudflare` or `none` |

## Put it online with Vercel

Run this in the project folder. The first time, it asks you to log in and creates the project:

```bash
npx vercel --prod
```

That is all. The build settings are right as they are, no variables are needed, and everything except short links works now. Run the same command again after every change. `.vercelignore` keeps the letters and other private files out of the upload.

Or push this repository to GitHub and import it at https://vercel.com/new. Then Vercel deploys every push by itself.

## Short links

Long links need nothing. Their letter is in the part after the `#`, which browsers never send to a server. A short link ends in `/s/` and ten characters. It stores the bouquet and the letter in a SQLite file, and the builder says so. One visitor can make 20 short links per hour.

The file belongs to the store, a small program in `store/` that needs nothing but Node.js. The app asks it over HTTP and brings a secret, so the file can be on another computer than the app.

To try it on your own computer, copy `.env.example` to `.env.local`, fill in the last four lines and run `npm run store` next to `npm run dev`.

### Keep them on a laptop at home

This is for an app on Vercel and a laptop with [Docker](https://docs.docker.com/engine/install/) and [Tailscale](https://tailscale.com) that you reach with `ssh t14`. Vercel cannot open a file on your laptop, so Tailscale Funnel gives the store an address on the internet. No port of your router has to be opened, and the store turns away everybody who does not bring the secret.

1. Copy the store to the laptop, give it a secret and start it:

   ```bash
   rsync -a --exclude .env --exclude 'data/*' store/ t14:ascii-bouquet/
   ssh t14 'cd ascii-bouquet && umask 077 && echo "STORE_SECRET=$(openssl rand -hex 32)" > .env'
   ssh t14 'cd ascii-bouquet && docker compose up -d --build --wait'
   ```

2. Open it to the internet. The first time, this prints a link where you allow Funnel for your network. After that it prints the address, which can take ten minutes to work:

   ```bash
   ssh -t t14 'sudo tailscale funnel --bg --https=8443 8787'
   ```

3. Tell the app on Vercel about it, with your own address in the first line, and deploy again:

   ```bash
   npx vercel env add STORE_URL --environment production --type config --value https://t14.example.ts.net:8443
   npx vercel env add TRUST_PROXY --environment production --type config --value vercel
   secret=$(ssh t14 'cut -d= -f2 ascii-bouquet/.env')
   printf %s "$secret" | npx vercel env add STORE_SECRET --environment production --type secret
   openssl rand -hex 32 | tr -d '\n' | npx vercel env add RATE_LIMIT_SALT --environment production --type secret
   npx vercel --prod
   ```

   `/api/health` should now answer `{"ok":true,"shortLinks":true}`.

4. Open the laptop in the [list of machines](https://login.tailscale.com/admin/machines) and choose **Disable key expiry**. Otherwise Tailscale logs it out after some months, and the short links go with it.

**Short links only open while the laptop is on.** When it is off, the builder only offers long links, and a short link says that the bouquet is out of reach. Nothing is lost. [Keep the laptop awake](#5-keep-the-laptop-awake) says how it stays on with the lid closed.

After a change in `store/`, run the first and the last command of step 1 again. To close the way from the internet:

```bash
ssh -t t14 'sudo tailscale funnel --https=8443 off'
```

### The file and its copies

Everything is in `data/bouquets.db`, in the folder of the store. This shows how many letters there are:

```bash
sqlite3 data/bouquets.db 'select count(*) from bouquets'
```

Once a day, the store copies the file to `data/backups/`. It keeps the last 14 copies. The letters are in there too. Copy one to another computer now and then, because a broken disk takes all of them with it. To go back to a copy, run this in the folder of the store:

```bash
docker compose down
rm -f data/bouquets.db-wal data/bouquets.db-shm
cp data/backups/bouquets-2026-12-24.db data/bouquets.db
docker compose up -d --wait
```

## Run everything at home

This runs the app, the store and a Cloudflare Tunnel in Docker, without Vercel. The tunnel connects from the inside, so no port of your router has to be opened. It was written for a ThinkPad T14, and any computer with Docker works.

You need a domain on Cloudflare and [Docker Engine](https://docs.docker.com/engine/install/) on the laptop.

### 1. Create the tunnel

In the Cloudflare dashboard, open **Networking > Tunnels**, create a tunnel and give it a name. The next page shows an installation command. Do not run it, only copy the token from it, the long text that starts with `eyJ`.

### 2. Write the settings

In the folder of this repository, with your own address and token:

```bash
cat > .env <<END
NEXT_PUBLIC_SITE_URL=https://flowers.example.com
TUNNEL_TOKEN=eyJ...
STORE_SECRET=$(openssl rand -hex 32)
RATE_LIMIT_SALT=$(openssl rand -hex 32)
END
chmod 600 .env
```

### 3. Start everything

```bash
docker compose up -d --build --wait
```

The command returns as soon as the app, the store and the tunnel are healthy. If it complains, `docker compose logs` says why.

### 4. Connect the address

Back in the dashboard, open the tunnel and choose **Routes > Add route > Published application**. Pick your domain and enter `http://app:3000` as the service URL. `app` is the name of the service in `compose.yml`.

Open your address in a browser. On the laptop itself, the app also answers at http://localhost:3000. No other computer in your network can reach that port.

### 5. Keep the laptop awake

A laptop goes to sleep when the lid is closed. This turns it off, also for the case that nobody touches it for a while:

```bash
sudo mkdir -p /etc/systemd/logind.conf.d
printf '[Login]\nHandleLidSwitch=ignore\n' | sudo tee /etc/systemd/logind.conf.d/lid.conf
sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
```

This starts Docker whenever the laptop starts, and Docker starts the app again:

```bash
sudo systemctl enable docker
```

Restart the laptop once, close the lid and open your address on a phone to see that both work.

**Links stop working while the laptop is off, asleep or offline.** This is also true for long links, because the page that opens them comes from the laptop. Nothing is lost. They work again as soon as it is back.

The short links are in `store/data/`, together with [a copy for each of the last days](#the-file-and-its-copies). To go back to a copy, run the commands from there in this folder, with `store/data/` instead of `data/`.

### Update

```bash
git pull
docker compose pull
docker compose up -d --build --wait
```

## Add a flower

Every flower is described in one file. This adds an anemone.

1. Give it a number at the end of `FLOWER` in `lib/bouquet/ids.ts`:

   ```ts
   anemone: 13,
   ```

   The number becomes part of every shared link. Never change a number and never use one twice, or old links will show the wrong flowers.

2. Describe it in `lib/engine/species/anemone.ts`:

   ```ts
   import { COLOR, FLOWER } from "@/lib/bouquet/ids";
   import { mix, type Rgb } from "../math";
   import { ball, petal } from "../petal";
   import type { Species } from "./types";

   const EYE: Rgb = [0.36, 0.28, 0.56];

   export const anemone: Species = {
     id: FLOWER.anemone,
     name: "anemone",
     plural: "anemones",
     headScale: 0.85,
     defaultColor: COLOR.white,
     // Every color, the ones found in nature first.
     colors: [COLOR.white, COLOR.purple, COLOR.pink, COLOR.red, COLOR.lilac, COLOR.blue, COLOR.blush, COLOR.coral, COLOR.peach, COLOR.yellow],
     // Two rings of broad petals around a dark eye with a wreath of stamens.
     build(mesh, at, { deep, light }, rng) {
       for (let i = 0; i < 8; i++) {
         const upper = i % 2;
         petal(mesh, at, {
           th: (i * Math.PI) / 4 + (rng() - 0.5) * 0.12,
           r0: 0.06,
           y0: 0.05 * upper,
           length: 0.72 - 0.1 * upper,
           width: 0.5,
           profile: "round",
           a0: 0.3 + 0.3 * upper,
           a1: 0.05 + 0.1 * upper,
           cup: -0.08,
           twist: 0.03,
           color: (u, v) => mix(deep, light, 0.1 + 0.9 * u - 0.45 * v * v),
         });
       }
       ball(mesh, at, [0, 0.1, 0], 0.13, EYE, 0.8);
       for (let i = 0; i < 20; i++) {
         const a = (i * Math.PI) / 10;
         ball(mesh, at, [0.24 * Math.cos(a), 0.2, 0.24 * Math.sin(a)], 0.028, EYE, 1, 3);
       }
     },
   };
   ```

   A petal starts at the distance `r0` and the height `y0`. It bends from the angle `a0` at its base to `a1` at its tip, where 0 lies flat and 1.57 stands straight up. All options are explained in `lib/engine/petal.ts`. Take every random number from `rng`, so that a link always grows the same flower.

3. Add it to the list in `lib/engine/species/index.ts`.

4. Look at it. `npm run snapshot species` draws every flower large, and `npm run snapshot small` draws it as small as it is in a bouquet. Change the numbers until you recognize it in both.

5. Run `npm test`. It checks for every flower that the closed parcel hides it and that the letter stays in front of it.

The builder, its little pictures and the links find the new flower by themselves. "Surprise me" only uses it once it is part of an arrangement in `lib/bouquet/presets.ts`.

## How it works

Every petal is a small grid of triangles, bent along a curve. The graphics card draws the bouquet eight times finer than the characters, in 2 by 4 points per character. It then compares these eight points with the shape of every character in the font and picks the one that fits best. That is why the edges of petals turn into slashes, brackets and dots.

| Folder | What is in there |
|---|---|
| `app/` | The pages and two API routes |
| `components/` | The builder, the gift and everything they are made of |
| `lib/bouquet/` | What a bouquet is: names, colors, limits and the format of the link |
| `lib/engine/` | The shapes and the drawing, without React. `stage.ts` puts it together |
| `lib/server/` | Short links: asks the store and tells visitors apart |
| `store/` | The store: a program of its own that keeps short links in a SQLite file |
| `scripts/` | Pictures and measurements |

[DECISIONS.md](DECISIONS.md) says why things are the way they are, and [PLAN.md](PLAN.md) is what they were built from.

## Frame times

`npm run measure` turns the largest possible bouquet for three seconds under a moving pointer, first at the normal resolution and then at the highest: 15 flowers, every kind of greenery and a long letter.

| Window | Slider | Average time per frame | Frames per second | Time for drawing |
|---|---|---|---|---|
| 1440 x 900 on a sharp screen, 2 pixels per point | normal | 16.7 ms | 60 | 5.5 ms |
| | highest | 16.7 ms | 60 | 6.8 ms |
| 390 x 844 with 3 pixels per point, like a phone | normal | 16.7 ms | 60 | 1.1 ms |
| | highest | 16.7 ms | 60 | 1.3 ms |
| The same without a graphics card | normal | 33.0 ms | 30 | 25 ms |
| | highest | 40.7 ms | 25 | 31 ms |

Measured on 26 December 2026 on an Apple M4 with 10 cores and 16 GB of memory, with macOS 27.0 and Chromium 161 without a visible window. 60 frames per second is the pace of the screen, so most of the time the app only waits. The chip saves power when it has little to do, so drawing could be faster than in this table.

No real phone was measured. The last two rows are the closest answer: the processor alone manages a window of that size with 25 to 30 frames per second. When a device needs more than 24 ms per frame, the app tries larger and fewer characters, and keeps them if that helps.

## License

The code is released under the [MIT License](LICENSE). The IBM Plex Mono fonts in `app/fonts` keep their own license, the [SIL Open Font License 1.1](app/fonts/LICENSE.txt).
