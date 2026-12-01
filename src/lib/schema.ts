import { site } from '../config/site';
import type { Faq, Service } from '../data/services';

/** LocalBusiness JSON-LD. Contact fields are only emitted when configured. */
export function localBusinessSchema(siteUrl: URL) {
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': new URL('/#business', siteUrl).href,
    name: site.name,
    description: site.description,
    url: siteUrl.href,
    ...(site.ogImage ? { image: new URL(site.ogImage, siteUrl).href } : {}),
    logo: new URL('/logo.png', siteUrl).href,
    areaServed: site.areaLabel,
    sameAs: Object.values(site.social),
    knowsAbout: [
      'Reballing',
      'Reparación de placas de video',
      'Reparación de notebooks gamer',
      'Reparación de motherboards',
      'Microsoldadura BGA',
    ],
  };

  if (site.phone) schema.telephone = site.phone;
  if (site.email) schema.email = site.email;
  if (site.address) {
    schema.address = {
      '@type': 'PostalAddress',
      streetAddress: site.address.street,
      addressLocality: site.address.locality,
      addressRegion: site.address.region,
      postalCode: site.address.postalCode,
      addressCountry: site.address.country,
    };
  }
  if (site.geo) {
    schema.geo = { '@type': 'GeoCoordinates', ...site.geo };
  }
  if (site.openingHours.length > 0) {
    schema.openingHoursSpecification = site.openingHours.map((h) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: h.days,
      opens: h.opens,
      closes: h.closes,
    }));
  }
  if (site.mapsUrl) schema.hasMap = site.mapsUrl;

  return schema;
}

export function serviceSchema(service: Service, pageUrl: URL, siteUrl: URL) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: service.h1,
    description: service.seoDescription,
    url: pageUrl.href,
    serviceType: service.name,
    areaServed: site.areaLabel,
    provider: { '@id': new URL('/#business', siteUrl).href },
  };
}

export function courseSchema(name: string, description: string, pageUrl: URL, siteUrl: URL) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name,
    description,
    url: pageUrl.href,
    inLanguage: site.lang,
    provider: {
      '@type': 'Organization',
      name: site.name,
      sameAs: Object.values(site.social),
      url: siteUrl.href,
    },
    hasCourseInstance: [
      { '@type': 'CourseInstance', courseMode: 'Online' },
      { '@type': 'CourseInstance', courseMode: 'Onsite' },
    ],
  };
}

export function videoSchema(video: { id: string; title: string; uploadDate: string }, thumbnailUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: video.title,
    description: `${video.title}. Video del canal de ${site.name}.`,
    thumbnailUrl,
    uploadDate: video.uploadDate,
    contentUrl: `https://www.youtube.com/watch?v=${video.id}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${video.id}`,
    publisher: { '@type': 'Organization', name: site.name },
  };
}

export function faqSchema(faqs: Faq[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}

export function breadcrumbSchema(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}
