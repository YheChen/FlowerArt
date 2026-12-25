# ascii-bouquet

Make a bouquet out of text characters, write a letter and send both as a link. Whoever opens the link unwraps a parcel, turns the bouquet around and finds the letter on the back.

![The closed parcel, the open bouquet and the letter on its back](docs/overview.png)

The flowers are real 3D shapes, drawn as characters in the browser. There are 12 kinds of flowers, 3 kinds of greenery, 5 papers and 6 ribbons. The bouquet and the letter are written into the link itself, so sharing needs no account and no database.

- [Run it on your computer](#run-it-on-your-computer)
- [Settings](#settings)
- [Put it online with Vercel](#put-it-online-with-vercel)
- [Run it at home on a ThinkPad](#run-it-at-home-on-a-thinkpad)
- [Add a flower](#add-a-flower)
- [How it works](#how-it-works)
- [Frame times](#frame-times)

## Run it on your computer

You need Node.js 22.13 or newer. Version 26, the current LTS release, is the best choice.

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

To try it on a phone in the same Wi-Fi, run `npm run build` and `npm start`, then open `http://` followed by the address of your computer and `:3000`. `npm run dev` only answers this computer.

## Settings

| Variable | Needed | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Online, except on Vercel | The public address, for example `https://flowers.example.com`. Messengers use it to load the preview image. It becomes part of the pages, so build the app again after changing it |
| `DATABASE_URL` | No | A Postgres database. It turns on short links |
| `RATE_LIMIT_SALT` | With a database | A long random text, for example from `openssl rand -hex 32`. The address of a visitor is only stored as a hash with this salt |
| `TRUST_PROXY` | With a database | Which proxy tells the address of a visitor: `vercel`, `cloudflare` or `none` |

Without a database there are only long links. Their letter is in the part after the `#`, which browsers never send to a server. A short link stores the bouquet and the letter in the database, and the builder says so. One visitor can make 20 short links per hour.

To try short links on your own computer, copy `.env.example` to `.env.local`, fill in the last three lines and create the tables:

```bash
npm run db:migrate
```

## Put it online with Vercel

Run this in the project folder. The first time, it asks you to log in and creates the project:

```bash
npx vercel --prod
```

That is all. The build settings are right as they are, no variables are needed, and everything except short links works now. Run the same command again after every change. `.vercelignore` keeps backups and other private files out of the upload.

Or push this repository to GitHub and import it at https://vercel.com/new. Then Vercel deploys every push by itself.

To add short links:

1. Open **Storage** in the project, create a **Neon** database and connect it to the project. This sets `DATABASE_URL`. The extras that Neon offers, Auth and Realtime, are not needed.
2. Add `RATE_LIMIT_SALT` and set `TRUST_PROXY` to `vercel`.
3. Copy the connection string from the Neon console and create the tables from your computer:

   ```bash
   DATABASE_URL='postgres://...' npm run db:migrate
   ```

4. Deploy again. `/api/health` should now answer `{"ok":true,"shortLinks":true}`.

## Run it at home on a ThinkPad

This runs the app, its database and a Cloudflare Tunnel in Docker. The tunnel connects from the inside, so no port of your router has to be opened. It was written for a ThinkPad T14 with Ubuntu or Debian, and any computer with Docker works.

You need a domain on Cloudflare and [Docker Engine](https://docs.docker.com/engine/install/) on the laptop.

### 1. Create the tunnel

In the Cloudflare dashboard, open **Networking > Tunnels**, create a tunnel and give it a name. The next page shows an installation command. Do not run it, only copy the token from it, the long text that starts with `eyJ`.

### 2. Write the settings

In the folder of this repository, with your own address and token:

```bash
cat > .env <<END
NEXT_PUBLIC_SITE_URL=https://flowers.example.com
TUNNEL_TOKEN=eyJ...
POSTGRES_PASSWORD=$(openssl rand -hex 24)
RATE_LIMIT_SALT=$(openssl rand -hex 32)
END
chmod 600 .env
```

Keep this file. The database remembers the password from its first start.

### 3. Start everything

```bash
docker compose up -d --build --wait
```

The command returns as soon as the app, the database and the tunnel are healthy. If it complains, `docker compose logs` says why.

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

### 6. Back up the short links

```bash
scripts/backup.sh
```

This saves the database to `backups/` and deletes backups that are older than 14 days. To run it every night, open the timetable with `crontab -e` and add this line with the path of your folder. Your user has to be in the `docker` group for that.

```
15 3 * * * /home/you/ascii-bouquet/scripts/backup.sh >> /home/you/ascii-bouquet/backups/backup.log 2>&1
```

The backups contain the letters. Copy them to another computer now and then, because a broken disk takes the backups with it. To restore one:

```bash
gunzip -c backups/bouquets-2026-12-24.sql.gz | docker compose exec -T postgres psql --quiet --username=bouquets
```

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
| `lib/server/` | Short links: database, ids and the limit per hour |
| `scripts/` | Pictures, measurements, the migration and the backup |

[DECISIONS.md](DECISIONS.md) says why things are the way they are, and [PLAN.md](PLAN.md) is what they were built from.

## Frame times

`npm run measure` turns the largest possible bouquet for five seconds under a moving pointer: 15 flowers, every kind of greenery and a long letter.

| Window | Average time per frame | Frames per second | Time for drawing |
|---|---|---|---|
| 1440 x 900 at double resolution | 16.7 ms | 60 | 5.5 ms |
| 390 x 844 at triple resolution, like a phone | 16.7 ms | 60 | 1.0 ms |
| The same without a graphics card | 29.9 ms | 33 | 25 ms |

Measured on 24 December 2026 on an Apple M4 with 10 cores and 16 GB of memory, with macOS 27.0 and Chromium 161 without a visible window. 60 frames per second is the pace of the screen, so most of the time the app only waits. The chip saves power when it has little to do. At full speed, the large window takes 1.4 ms as well.

No real phone was measured. The last row is the closest answer: the processor alone manages a window of that size with more than 30 frames per second. When a device needs more than 24 ms per frame, the app tries larger and fewer characters, and keeps them if that helps.
