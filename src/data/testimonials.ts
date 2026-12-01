export interface Testimonial {
  author: string;
  text: string;
  /** Where the review was published, e.g. "Google", "Instagram". */
  source: string;
  rating?: number;
}

/**
 * Real customer reviews only (copied from Google / Instagram with consent).
 * The testimonials section is hidden while this list is empty: fabricated
 * reviews violate Google's guidelines and can trigger penalties.
 */
export const testimonials: Testimonial[] = [];
