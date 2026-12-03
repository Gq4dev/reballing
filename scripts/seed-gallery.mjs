// Builds the initial /galeria folder for the PHP photo panel from scripts/gallery-seed.json.
// Usage: node scripts/seed-gallery.mjs [outputDir]   (default: galeria-seed/galeria)
// Upload the resulting folder ONCE to public_html/galeria on the server; after that the panel owns it.
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const MAX_SIDE = 1600; // keep in sync with MAX_OUTPUT_SIDE in public/admin/lib.php
const QUALITY = 80; // keep in sync with WEBP_QUALITY in public/admin/lib.php

const root = resolve(import.meta.dirname, '..');
const outDir = resolve(process.argv[2] ?? join(root, 'galeria-seed', 'galeria'));
const dataFile = join(outDir, 'data.json');

if (existsSync(dataFile)) {
  console.error(`Ya existe ${dataFile}. Borrá la carpeta si querés regenerarla.`);
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const seed = JSON.parse(readFileSync(join(root, 'scripts', 'gallery-seed.json'), 'utf8'));
const services = {};
let total = 0;

for (const [slug, { photos }] of Object.entries(seed)) {
  services[slug] = { photos: [] };
  for (const { source, alt } of photos) {
    const file = `${randomBytes(12).toString('hex')}.webp`;
    const info = await sharp(join(root, source))
      .rotate()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: QUALITY })
      .toFile(join(outDir, file));
    services[slug].photos.push({ file, alt, w: info.width, h: info.height });
    total++;
  }
}

writeFileSync(dataFile, `${JSON.stringify({ version: 1, services }, null, 4)}\n`);
copyFileSync(join(root, 'public', 'admin', '.htaccess-galeria'), join(outDir, '.htaccess'));
console.log(`${total} fotos generadas en ${outDir}`);
