import type { APIRoute } from 'astro';
import { getImage } from 'astro:assets';
import { homeHeroPhoto } from '../../config/hero';

/** Default home hero photo, so the PHP panel (Portada) can preview it. */
export const GET: APIRoute = async () => {
  const image = await getImage({ src: homeHeroPhoto, width: 960, format: 'webp', quality: 70 });
  const width = Number(image.attributes.width ?? 960);
  const height = Number(image.attributes.height ?? Math.round((960 * homeHeroPhoto.height) / homeHeroPhoto.width));
  return new Response(JSON.stringify({ src: image.src, w: width, h: height }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
