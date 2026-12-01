/**
 * Single source of truth for business data.
 *
 * Contact fields set to `null` are NOT rendered on the page nor emitted in
 * structured data (JSON-LD). Publishing fake address/phone data hurts local
 * SEO, so fill these in only with the real values.
 */
export interface Address {
  street: string;
  locality: string;
  region: string;
  postalCode: string;
  country: string;
}

export interface OpeningHours {
  /** schema.org day names, e.g. ["Monday", "Tuesday"] */
  days: string[];
  opens: string; // "09:00"
  closes: string; // "18:00"
  label: string; // human readable, e.g. "Lunes a viernes de 9 a 18 h"
}

export const site = {
  name: 'Reballing Temperley',
  tagline: 'Servicio técnico especializado en reparación electrónica avanzada',
  description:
    'Reparación de placas de video, notebooks gamer y motherboards con diagnóstico a nivel componente. Laboratorio propio en Temperley, zona sur del GBA. Consultá por envíos.',
  // TODO: confirm shipping coverage (Instagram bio is truncated: "Envíos por ...").
  shippingLabel: 'Recibimos equipos por envío. Consultá cobertura y costos.',
  areaLabel: 'Temperley, zona sur del Gran Buenos Aires',
  locale: 'es_AR',
  lang: 'es-AR',

  // Social share image (1200x630 PNG/JPG in /public). Pending: set to '/og-image.png' once added.
  ogImage: null as string | null,

  // --- Contact data (pending: fill with real values) ---
  phone: null as string | null, // "+54 11 0000-0000"
  whatsapp: null as string | null, // digits only with country code, e.g. "5491100000000"
  email: null as string | null,
  address: null as Address | null,
  geo: null as { latitude: number; longitude: number } | null,
  openingHours: [] as OpeningHours[],
  mapsUrl: null as string | null,

  // --- Social / proof (real data) ---
  social: {
    instagram: 'https://www.instagram.com/reballing.temperley/',
    youtube: 'https://www.youtube.com/@reballingtemperley',
  },
  stats: {
    youtubeSince: 2021,
    youtubeVideos: 402,
    youtubeViews: 520000,
    youtubeSubscribers: 4710,
    instagramFollowers: 9233,
  },
} as const;

export const whatsappLink = (message = 'Hola, quiero consultar por una reparación.') =>
  site.whatsapp
    ? `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(message)}`
    : null;

/** Primary contact CTA: WhatsApp when configured, Instagram DM otherwise. */
export const primaryContact = () => {
  const wa = whatsappLink();
  return wa
    ? { href: wa, label: 'Consultar por WhatsApp' }
    : { href: 'https://ig.me/m/reballing.temperley', label: 'Consultar por Instagram' };
};
