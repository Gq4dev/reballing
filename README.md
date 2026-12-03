# Reballing Temperley — website

Static, SEO-focused website built with [Astro](https://astro.build).

## Commands

| Command           | Action                                  |
| ----------------- | --------------------------------------- |
| `npm install`     | Install dependencies                    |
| `npm run dev`     | Dev server at `http://localhost:4321`   |
| `npm run build`   | Build static site into `dist/`          |
| `npm run preview` | Preview the production build locally    |

## Deploy

`npm run build` produces plain HTML/CSS in `dist/`. Upload that folder to any static host
(Netlify, Vercel, Cloudflare Pages, or a classic cPanel `public_html`).

## Photo panel (Hostinger)

Service galleries ("Algunos de nuestros trabajos") are managed by the client from a small PHP panel at
`/admin/`, without Git or rebuilds. Requires PHP 8.1+ (tested on 8.5) with the GD (WebP), fileinfo and mbstring extensions,
which Hostinger shared hosting provides.

| Path on the server        | What it is                                                     | Source                          |
| ------------------------- | -------------------------------------------------------------- | ------------------------------- |
| `/admin/`                 | The panel (`index.php`, `lib.php`, assets, `services.json`)    | `public/admin/` → `dist/admin/` |
| `/admin/config.local.php` | Password hash — **never commit**                               | `scripts/admin-password.php`    |
| `/admin/state/`           | Login throttling data (created at runtime, web access denied)  | runtime                         |
| `/galeria/`               | Client photos (`*.webp`) and `data.json` read by service pages | seed once, then the panel       |

`/galeria/` is **not** part of `dist/`, so uploading a new build never overwrites the client's photos.
Service pages load `/galeria/data.json` in the browser; a service without photos shows no gallery
(locally, `npm run dev` has no `/galeria/`, so galleries are hidden).

### Automatic deploy (GitHub Actions)

Every push to `main` builds the site and uploads `dist/` over FTP
(`.github/workflows/deploy-hostinger.yml`). It never touches `galeria/`, `admin/config.local.php`
or `admin/state/` on the server. It can also be run by hand: GitHub → Actions → *Deploy to Hostinger* → *Run workflow*.

Configure once in GitHub → Settings → Secrets and variables → Actions:

| Kind     | Name             | Value (from hPanel → Files → FTP Accounts)                     |
| -------- | ---------------- | -------------------------------------------------------------- |
| Secret   | `FTP_SERVER`     | FTP host / IP                                                  |
| Secret   | `FTP_USERNAME`   | FTP user                                                       |
| Secret   | `FTP_PASSWORD`   | FTP password                                                   |
| Variable | `FTP_SERVER_DIR` | Folder of the site as seen by that FTP user, ending in `/` (e.g. `public_html/`) |
| Variable | `FTP_PROTOCOL`   | `ftps` (default). Use `ftp` only if the server does not accept FTPS |

### First install on Hostinger

1. Domain is `reballingtemperley.com.ar` (no www) in `astro.config.mjs`, `public/robots.txt` and `public/.htaccess`.
2. hPanel → **PHP Configuration**: PHP 8.1+, `upload_max_filesize` ≥ 32M, `post_max_size` ≥ 200M,
   `memory_limit` ≥ 640M (phone photos reach 25 MB / 50 MP).
3. hPanel → SSL certificate active. Do **not** rely on hPanel's "Force HTTPS": it writes to `public_html/.htaccess`,
   which every deploy replaces with `public/.htaccess` (that file already forces HTTPS and redirects www → no-www).
4. Configure the GitHub secrets/variables above and push to `main` (or run the workflow by hand).
5. Upload by FTP/File Manager, **once**:
   - `galeria-seed/galeria/` → `public_html/galeria/` (from `node scripts/seed-gallery.mjs`), including its hidden `.htaccess`.
   - `public/admin/config.local.php` → `public_html/admin/config.local.php`
     (from `php scripts/admin-password.php` with the client's real password).
6. Open `https://<domain>/admin/`, log in, and check a service page shows its gallery.

Never upload `galeria-seed/` again (it would replace the client's photos). To change the password,
run `php scripts/admin-password.php` and upload only `admin/config.local.php`.

### Local test of the panel (Docker)

Apache + PHP 8.3 with the same limits as hPanel; `.htaccess` rules apply, so protections are tested too.

```sh
php scripts/admin-password.php            # once: local password
npm run build
node scripts/seed-gallery.mjs galeria-local   # once: initial photos (git-ignored)
docker compose up -d --build
```

- Panel: http://localhost:8080/admin/ — site: http://localhost:8080/
- After changing the site, run `npm run build` again (no container restart needed).
- Reset photos: `rm -rf galeria-local` and run the seed again. Stop: `docker compose down`.
- The HTTPS redirect of `/admin/` is skipped on `localhost` only.

## Where to edit

- `src/config/site.ts` — business data (contact, hours, address, social, stats).
- `src/data/services.ts` — service pages content, SEO titles/descriptions and FAQs.
- `src/data/testimonials.ts` — real customer reviews (section hidden while empty).

## Pending before going live

- [ ] Contact data in `src/config/site.ts`: `phone`, `whatsapp`, `email`, `address`, `geo`, `openingHours`, `mapsUrl`.
      Fields left as `null` are not rendered nor emitted in structured data.
- [ ] Confirm shipping coverage (`shippingLabel`).
- [ ] Confirm warranty wording and lab equipment mentioned in copy.
- [ ] Add `public/og-image.png` (1200x630) and set `ogImage: '/og-image.png'`.
- [ ] Real customer testimonials in `src/data/testimonials.ts`.
- [ ] After deploy: Google Search Console (submit `sitemap-index.xml`) and Google Business Profile
      with exactly the same name, address and phone as the site.
