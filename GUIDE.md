# Closet guide

How to use, set up and change Closet. For an overview, see the [README](README.md).

**Use it:** [People](#people) · [Photos](#photos) · [Tags](#tags) · [Daily pick](#daily-pick)
**Set it up:** [Settings](#settings) · [HTTPS](#https) · [Local name](#local-name) · [Spotify](#spotify) · [AI photos](#ai-photos)
**Look after it:** [Backups](#backups) · [Day to day](#day-to-day) · [Development](#development)

---

## Use it

### People

- **Add a person:** on the profiles screen, tap **Add person**. On a phone, open your avatar menu, then **Profiles**.
- **Change a person:** tap your avatar to rename, change the photo or remove. **Remove** deletes all of that person's data.
- **Switch person:** tap your avatar, then **Switch to …**.

Each person has their own address, like `http://<server-ip>:8530/sam/build`. Bookmark it on their phone.

### Photos

- Put one piece flat on a plain background.
- Get close, so the piece fills the frame.
- For white pieces, use a coloured background. White on white does not cut out well.
- For dark pieces, use bright daylight and a light grey background.

You can add many photos at once. Each cutout takes about 5–8 seconds. If a cutout fails, the piece keeps its photo. Open it and tap **Try again**.

### Tags

| Tag | Values | Note |
|---|---|---|
| Category | headwear, outerwear, top, bottom, shoes | A piece can have two, like an overshirt (top and outerwear). |
| Weather | hot, warm, cool, cold, rainy, windy | No weather tag means "any weather". |
| Style | Casual, Work, Dressy, Athletic, Lounge, Outdoor | Add your own with **Add style**. |
| Dress / abaya | on or off | A dress clears the bottoms row. Outerwear can still go over it. |

In a piece's detail view you can:

- Change its tags.
- **Retake photo**: the tags and outfits stay.
- **Share**: the piece shows in everyone's closet.

**Layers:** the Tops and Outerwear rows have **+ Layer**, for up to 3 pieces each.

### Daily pick

Closet picks the same outfit all day. **Shuffle** gives another one.

1. An outfit planned for today on the calendar comes first.
2. If none, it uses a saved outfit that suits the weather.
3. If none, it builds one piece by piece.

The rules:

- **Rest days:** tops rest 5 days and bottoms 3 days. Shoes, outerwear and headwear can repeat.
- **Temperature** (from the day's high): cold below 45 °F, cool below 65 °F, warm below 80 °F, then hot.
- **Rain and wind:** rain over 50 % adds *rainy*. Wind over 20 mph adds *windy*.
- **Outerwear:** shows when the high is below 60 °F, or on rainy or windy days.

To change the rules, edit `server/src/rules.ts`, then run `docker compose up -d --build app`.

---

## Set it up

### Settings

Set these in `.env`, then run `docker compose up -d`.

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `8530` | The app's port. |
| `LAT`, `LON` | New York City | Your location, for the weather. |
| `TZ` | UTC | Your timezone, like `Europe/London`. |
| `TEMP_UNIT` | `F` | Show `C` or `F`. |
| `IDLE_TIMEOUT_SECONDS` | `90` | A big screen goes back to profiles after this. `0` turns it off. |
| `REMBG_MODEL` | `isnet-general-use` | The cutout model. `u2net` is 2x faster, with softer edges. |
| `REMBG_URL` | `http://rembg:7000` | The cutout service. Do not change it. |
| `SPOTIFY_*` | empty | See [Spotify](#spotify). |
| `OPENROUTER_API_KEY`, `AI_MODEL`, `OPENAI_API_KEY`, `OPENAI_IMAGE_MODEL` | empty | See [AI photos](#ai-photos). |

### HTTPS

Closet works on plain HTTP. You need HTTPS only to install it as an app, to keep a tablet screen on, and for Spotify.

**Tailscale (easiest):**

```sh
tailscale serve --bg --https=8443 http://127.0.0.1:8530
```

Open `https://<machine>.<tailnet>.ts.net:8443`. To stop it, run `tailscale serve --https=8443 off`.

> Do not use `tailscale serve` on a port that is already a Funnel. It turns that Funnel off. Check with `tailscale funnel status`.

**Caddy (home network only):** use `closet.home { tls internal; reverse_proxy 127.0.0.1:8530 }`, then install Caddy's root certificate on each device.

On the tablet, open the HTTPS address and tap **Install app** or **Add to Home screen**.

### Local name

To use a name like `closet.home`, do one of these:

- **Router, Pi-hole or AdGuard:** add `closet.home → <server-ip>`. Open `http://closet.home:8530`.
- **No port in the address:** use a reverse proxy. With Caddy: `http://closet.home { reverse_proxy 127.0.0.1:8530 }`.
- **One device:** add `<server-ip>  closet.home` to its hosts file.

### Spotify

A small player on Build. Each person needs Spotify Premium. Do the setup one time:

1. Open the [Spotify dashboard](https://developer.spotify.com/dashboard) and tap **Create app**.
   - Redirect URI: `https://<your-closet-address>/api/spotify/callback`. It must be HTTPS.
   - API: **Web API**.
2. Under **User Management**, add each person's Spotify account (up to 5).
3. Copy the Client ID and secret into `.env` as `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET`. Set `SPOTIFY_REDIRECT_URI` to the same URI. Run `docker compose up -d`.
4. Each person: open Closet over HTTPS, tap your avatar, then **Connect Spotify**.

If no speakers show, open Spotify on the speaker and tap **Refresh**. Backups include the Spotify tokens.

### AI photos

Optional. An AI model redraws each piece as a clean product photo. It takes about 30 seconds and costs about 2¢ per piece.

- Your photos go to the AI provider. Leave this off to keep them on your server.
- The AI can change small details, like a logo. Check those pieces.
- Your own photo stays. Switch with **Your photo / Perfect**.

To turn it on:

1. Make a key at [openrouter.ai](https://openrouter.ai) and add some credit.
2. Set `OPENROUTER_API_KEY` in `.env`, then run `docker compose up -d app`.
3. Optional: set `OPENAI_API_KEY` too. Closet uses it for prints the first model refuses.

To make AI photos for all old pieces:

```sh
docker compose run --rm --no-deps -T app node dist/enhance.js
```

---

## Look after it

### Backups

`backup.sh` copies the database and the photos. It keeps the newest 14 copies.

```sh
./backup.sh /path/to/backups/closet        # keep 14
./backup.sh /path/to/backups/closet 30     # keep 30
```

Use a different disk. To run it each night at 03:15, add this with `crontab -e`:

```cron
15 3 * * * /path/to/closet/backup.sh /path/to/backups/closet >> /path/to/backups/closet/backup.log 2>&1
```

Make the backup folder first. If cron cannot write the log, the job does not run.

**Restore:**

```sh
cd /path/to/closet
docker compose stop app
cp /path/to/backups/closet/latest/closet.db data/closet.db
rm -f data/closet.db-wal data/closet.db-shm
rsync -a --delete /path/to/backups/closet/latest/images/ data/images/
docker compose start app
```

To go back further, use a dated folder in place of `latest`.

### Day to day

| Task | Command |
|---|---|
| Check status | `docker compose ps` |
| Read logs | `docker compose logs -f app` |
| Free memory after many photos | `docker restart closet-rembg` |
| Redo all cutouts | `docker compose run --rm --no-deps -T app node dist/reprocess.js` |

- **Memory:** the cutout service uses about 1.7 GB, up to 2.5 GB.
- **Data:** `./data` holds `closet.db` and the `images/` folder.
- **File owner:** both containers run as user `1000:1000`. If your user id is different (`id -u`), change `user:` in `docker-compose.yml`.

---

## Development

With Node 22:

```sh
cd server && npm install && npm run build && npm test     # type-check and rule tests
cd web && npm install && npx tsc -b                        # type-check the frontend
docker compose up -d --build app                           # rebuild and restart
```

| Folder | Holds |
|---|---|
| `server/` | Express, SQLite and the photo pipeline |
| `server/migrations/` | Database changes, one numbered `.sql` file each |
| `server/src/rules.ts` | The daily-pick rules |
| `web/` | React, Vite and Tailwind |
| `web/src/styles/tokens.css` | Colours and design tokens |

**Database changes:** add a new numbered `.sql` file to `server/migrations/`. Each file runs one time, in order. Keep the old data. See `007_people.sql` for an example.
