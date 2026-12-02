# oTmenenniyDLC — website

The official site for the **oTmenenniyDLC** Minecraft client: landing page, product
catalog, registration/login, personal cabinet, key activation and HWID management.

- **Zero dependencies** — only Node.js built-ins (`node:http`, `node:sqlite`, `fetch`).
- **No build step** — vanilla HTML/CSS/JS single-page app with hash routing.
- **RU / EN** interface, **light / dark** theme, responsive layout down to phones.
- **Licers** license validation happens server-side, including Ed25519 signature checks.

---

## Requirements

- Node.js **22 or newer** (uses the built-in `node:sqlite` module).
- Windows, Linux or macOS.

## Run locally

```bat
cd site
npm start
```

or double-click **`start.bat`** (opens the browser automatically).

Then open <http://localhost:8090>.

The server creates `site/data/site.db` on first start and prints the active
configuration, including whether Licers was detected.

## Project layout

```
site/
  server.js              HTTP server, REST API, SQLite, Licers integration
  package.json           scripts + engine requirement
  start.bat              Windows convenience launcher
  public/
    index.html           app shell
    css/style.css        themes, scene overlays, responsive rules
    js/app.js            SPA router, views, cabinet, modals
    js/i18n.js           RU/EN strings
    assets/bg-night.jpg  Minecraft night scene used as the page background
    assets/favicon.svg   lightning logo
  data/site.db           users, sessions, audit log (created at runtime)
  screenshots/           reference captures of the finished UI
  tools/shot.js          dev-only screenshot helper (Chrome DevTools Protocol)
  Dockerfile             production image (Node 22 + built-in SQLite)
  render.yaml            Render blueprint for a free demo deployment
  DEPLOY.md              hosting, domain and key-product setup
```

## Configuration

Everything is optional and set through environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8090` | HTTP port |
| `HOST` | `0.0.0.0` | Bind address |
| `OTD_DB` | `data/site.db` | Path to the SQLite database |
| `OTD_LOG` | enabled | Set to `0` to silence request logs |
| `OTD_SECURE_COOKIE` | off | Set to `1` behind HTTPS so the session cookie gets `Secure` |
| `LICERS_BASE_URL` | `https://licers.com` | Licers API base URL |
| `LICERS_PRODUCT_ID` | — | Licers product UUID for subscription keys |
| `LICERS_PRODUCT_ID_BETA` | — | Separate product UUID for Beta keys (falls back to the main one) |
| `LICERS_PRODUCT_ID_RESET` | — | Separate product UUID for HWID-reset keys (falls back to the main one) |
| `OTD_BETA_KEY_PREFIX` | — | Optional required prefix for Beta keys, e.g. `BETA` |
| `OTD_RESET_KEY_PREFIX` | — | Optional required prefix for reset keys, e.g. `RSET` |
| `LICERS_PUBLIC_KEY` | — | Ed25519 public key (base64) used to verify responses |
| `LICERS_API_KEY` | — | Licers management key (reserved; not needed for activation) |
| `LOADER_FILE` | — | Full path to the loader installer to serve from `/download` |

If the Licers variables are not provided, the server also reads
`licers.properties` from:

1. `%APPDATA%\oTmenenniyDLCLoader\licers.properties` (Windows),
2. `site/licers.properties`,
3. the project root.

Environment variables always win over the properties file.

### Loader download

`/download` is available only to signed-in users; anonymous visitors are
redirected to `/#/login`. The route serves the first existing file from:

1. `LOADER_FILE`,
2. `../release/oTmenenniyDLC-Setup-1.0.0.exe`,
3. `public/downloads/oTmenenniyDLC-Setup-1.0.0.exe`.

Put the built installer in one of those places; until then `/download` returns a
JSON error explaining what is missing.

### Key types

Keys are separated by purpose and each key can be used only once:

- **Subscription** — `POST /api/activate` with `purpose: "sub"`.
- **Beta** — `POST /api/activate` with `purpose: "beta"`; also grants the BETA role.
- **HWID reset** — `POST /api/hwid/reset` with the reset key. It cannot reset HWID
  without a valid key and does not use a time cooldown.

Configure the separate Licers products described above for strict separation.
Without them, all purposes fall back to `LICERS_PRODUCT_ID`, so a subscription
key would also be accepted for a reset. Used keys are stored in `key_uses` and
cannot be replayed.

## What the site does

- **Registration / login** — nickname + password only (no email). Passwords are
  hashed with `scrypt` and random salts; sessions are HttpOnly cookies.
- **Cabinet** — a dashboard with identity, subscription progress, account data,
  HWID (show / copy / edit), three key-purpose cards (subscription, Beta, HWID
  reset), password change and logout. There is no banner editor.
- **Key activation** — the key and the account HWID are validated against Licers
  (`POST /api/v1/validate`). The response nonce, product ID and Ed25519 signature
  are verified before the subscription is stored. The HWID must match the value
  shown in the loader.
- **Products** — 30 days (400 ₽), 90 days (550 ₽), forever (700 ₽),
  beta + forever (1100 ₽). Every purchase button opens the FunPay profile
  <https://funpay.com/users/20461076/>.
- **Community** — Telegram only: <https://t.me/otmenenniy1337>.
- **Scene** — the supplied Minecraft night screenshot (aurora, snowy spruce
  forest, frozen lake with reflections, warm cabin and lanterns) is used as the
  page background at full quality. Light snowfall runs on the main menu only;
  the Santa hat is rendered on every route.

### API

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness probe |
| `GET` | `/api/config` | Public links and feature flags shown by the UI |
| `POST` | `/api/register` | Create an account |
| `POST` | `/api/login` | Start a session |
| `POST` | `/api/logout` | End the session |
| `GET` | `/api/me` | Current user |
| `POST` | `/api/activate` | Validate and redeem a subscription or Beta key (`purpose`) |
| `POST` | `/api/hwid` | Save the device HWID |
| `POST` | `/api/hwid/reset` | Reset the HWID with a dedicated reset key |
| `POST` | `/api/password` | Change the password |

## Resetting local data

Delete `site/data/site.db` (and its `-shm` / `-wal` files) while the server is
stopped to start with a clean database. Back it up first if it contains real
accounts.

## Screenshots

`site/screenshots/` holds reference captures of the finished UI:

| File | View |
| --- | --- |
| `01-home.png`, `02-home-full.png` | Home, dark, RU |
| `03-products.png`, `04-products-full.png` | Products |
| `05-register.png`, `06-login.png` | Auth pages |
| `07-cabinet.png`, `08-cabinet-full.png` | Cabinet, dark |
| `09-home-light-en.png`, `10-cabinet-light-en.png` | Light theme, EN |
| `11-mobile-home.png`, `12-mobile-register.png` | Mobile |
| `13-modal-activate.png`, `14-modal-hwid.png` | Modals, dark |
| `15-modal-activate-light.png` | Activation modal, light |
| `16-modal-reset.png` | HWID reset by key, dark |

Regenerate them with the server running:

```bat
node tools\shot.js
```

The helper launches headless Chrome (override with `CHROME_PATH`), logs in with
`SHOT_USER` / `SHOT_PASS` (default `SnowFox` / `snowpass123`) and writes to
`screenshots/`. The default demo account is created automatically if missing.

## Deployment notes

See **`DEPLOY.md`** for a step-by-step free hosting guide (Render demo and
Oracle Always Free with a persistent database), domain options, the Docker
commands and the key-product checklist.

- Put the site behind a reverse proxy (nginx, Caddy, Cloudflare) with HTTPS and
  set `OTD_SECURE_COOKIE=1`.
- Run it with a process manager, e.g. `pm2 start server.js --node-args="--no-warnings"`.
- Keep `data/site.db` on a persistent volume and back it up regularly. Free
  hosting tiers with an ephemeral filesystem will lose accounts on redeploy.
- The server binds to `0.0.0.0` by default; set `HOST=127.0.0.1` if the proxy
  runs on the same machine.
