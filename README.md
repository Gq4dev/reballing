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
