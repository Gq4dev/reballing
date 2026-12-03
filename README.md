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
`/admin/`, without Git or rebuilds. Requires PHP 8.1+ with the GD (WebP), fileinfo and mbstring extensions,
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

### First install

1. `php scripts/admin-password.php` — sets the panel password (min. 12 characters) in `public/admin/config.local.php`.
2. `npm run build`.
3. `node scripts/seed-gallery.mjs` — converts the current gallery photos (`scripts/gallery-seed.json`)
   into `galeria-seed/galeria/`.
4. Upload `dist/` contents to `public_html/` and `galeria-seed/galeria/` to `public_html/galeria/`
   (including the hidden `.htaccess` files).
5. In hPanel → **PHP Configuration**: PHP 8.1+, `upload_max_filesize` ≥ 32M, `post_max_size` ≥ 200M,
   `memory_limit` ≥ 640M (phone photos reach 25 MB / 50 MP).
6. Enable the SSL certificate and **Force HTTPS** in hPanel (the panel also redirects `/admin/` to HTTPS).
7. Open `https://<domain>/admin/` and log in.

### Later deploys

Rebuild and upload `dist/` only. Never upload `galeria-seed/` again (it would replace the client's photos).
To change the password, run step 1 again and upload `dist/admin/config.local.php`.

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

- [ ] Real domain in `astro.config.mjs` (`site`) and `public/robots.txt`.
- [ ] Contact data in `src/config/site.ts`: `phone`, `whatsapp`, `email`, `address`, `geo`, `openingHours`, `mapsUrl`.
      Fields left as `null` are not rendered nor emitted in structured data.
- [ ] Confirm shipping coverage (`shippingLabel`).
- [ ] Confirm warranty wording and lab equipment mentioned in copy.
- [ ] Add `public/og-image.png` (1200x630) and set `ogImage: '/og-image.png'`.
- [ ] Real customer testimonials in `src/data/testimonials.ts`.
- [ ] After deploy: Google Search Console (submit `sitemap-index.xml`) and Google Business Profile
      with exactly the same name, address and phone as the site.
