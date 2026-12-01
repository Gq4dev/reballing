import type { ImageMetadata } from 'astro';
import rogRtx3070Ti from '../assets/videos/Lhh1VzHAZy0.jpg';
import tarjetasGraficas from '../assets/videos/qgxmfeGkZNc.jpg';
import notebooksGamers from '../assets/videos/nyoTpJTuoDo.jpg';
import rtx3090Ventus from '../assets/videos/sCld0ek2oeo.jpg';
import capacitacionDia1 from '../assets/videos/TLpsBe_s2g0.jpg';
import capacitacionDia2 from '../assets/videos/JOzIBJ9z-uo.jpg';

export interface Video {
  /** YouTube video id. */
  id: string;
  title: string;
  /** ISO publish date (from the channel RSS feed). */
  uploadDate: string;
  /** true for YouTube Shorts (9:16). */
  vertical: boolean;
  thumb: ImageMetadata;
}

/**
 * Curated videos from youtube.com/@reballingtemperley.
 * Thumbnails are stored locally so the page makes no request to YouTube
 * until the visitor presses play.
 */
export const videos = {
  rogRtx3070Ti: { id: 'Lhh1VzHAZy0', title: 'Reparación ROG RTX 3070 Ti con explosión', uploadDate: '2026-10-01', vertical: false, thumb: rogRtx3070Ti },
  tarjetasGraficas: { id: 'qgxmfeGkZNc', title: 'Reparación profesional de tarjetas gráficas', uploadDate: '2026-11-03', vertical: true, thumb: tarjetasGraficas },
  notebooksGamers: { id: 'nyoTpJTuoDo', title: 'Reparación profesional de notebooks gamers', uploadDate: '2026-10-08', vertical: true, thumb: notebooksGamers },
  rtx3090Ventus: { id: 'sCld0ek2oeo', title: 'Reparamos esta RTX 3090 MSI Ventus', uploadDate: '2026-10-15', vertical: true, thumb: rtx3090Ventus },
  capacitacionDia1: { id: 'TLpsBe_s2g0', title: 'Capacitación de reballing: día 1', uploadDate: '2026-09-26', vertical: true, thumb: capacitacionDia1 },
  capacitacionDia2: { id: 'JOzIBJ9z-uo', title: 'Capacitación día 2: las temidas Lenovo', uploadDate: '2026-09-28', vertical: true, thumb: capacitacionDia2 },
} satisfies Record<string, Video>;
