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
  // WhatsApp: digits only with country code (used in wa.me links) + display format.
  whatsapp: '5491141411577',
  whatsappDisplay: '+54 9 11 4141-1577',
  email: null as string | null,
  address: null as Address | null,
  // Pin of the Google Business Profile listing.
  geo: { latitude: -34.7845542, longitude: -58.3932087 } as { latitude: number; longitude: number } | null,
  openingHours: [] as OpeningHours[],
  // Google Business Profile (stable CID link).
  mapsUrl: 'https://maps.google.com/?cid=17709512306330351777' as string | null,
  // Same listing as an embeddable map (no API key needed).
  mapsEmbedUrl: 'https://www.google.com/maps?cid=17709512306330351777&output=embed' as string | null,

  // --- Social / proof (real data) ---
  social: {
    instagram: 'https://www.instagram.com/reballing.temperley/',
    youtube: 'https://www.youtube.com/@reballingtemperley',
    facebook: 'https://www.facebook.com/reballingtemperley',
  },
  stats: {
    experienceYears: 25,
    youtubeSince: 2021,
    youtubeVideos: 402,
    youtubeViews: 520000,
    youtubeSubscribers: 4710,
    instagramFollowers: 9233,
  },
} as const;

export const whatsappLink = (message = 'Hola, quiero consultar por una reparación.') =>
  `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(message)}`;

/** Primary contact CTA: WhatsApp is the only contact channel. */
export const primaryContact = (message?: string) => ({
  href: whatsappLink(message),
  label: 'Consultar por WhatsApp',
});
