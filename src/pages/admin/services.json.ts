import type { APIRoute } from 'astro';
import { services } from '../../data/services';

/** Service list read by the PHP photo panel (public/admin/index.php). */
export const GET: APIRoute = () =>
  new Response(JSON.stringify(services.map(({ slug, name }) => ({ slug, name }))), {
    headers: { 'Content-Type': 'application/json' },
  });
