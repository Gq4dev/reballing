import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Production domain (no www): used for canonical URLs, Open Graph tags and the sitemap.
// Keep in sync with public/robots.txt and the redirects in public/.htaccess.
export default defineConfig({
  site: 'https://reballingtemperley.com.ar',
  trailingSlash: 'always',
  integrations: [sitemap()],
});
