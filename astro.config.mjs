import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// TODO: replace with the final production domain before deploying.
// It is used for canonical URLs, Open Graph tags and the sitemap.
export default defineConfig({
  site: 'https://www.reballingtemperley.com.ar',
  trailingSlash: 'always',
  integrations: [sitemap()],
});
