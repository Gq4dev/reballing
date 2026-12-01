import type { ImageMetadata } from 'astro';
import rogRtx3070Ti from '../assets/videos/Lhh1VzHAZy0.jpg';
import tarjetasGraficas from '../assets/videos/qgxmfeGkZNc.jpg';
import notebooksGamers from '../assets/videos/nyoTpJTuoDo.jpg';
import rtx3090Ventus from '../assets/videos/sCld0ek2oeo.jpg';
import capacitacionDia1 from '../assets/videos/TLpsBe_s2g0.jpg';
import capacitacionDia2 from '../assets/videos/JOzIBJ9z-uo.jpg';
import reballingCpuIntel from '../assets/videos/bfURBWrHzZE.jpg';
import asusRogStrixG815 from '../assets/videos/5W6ZhTpGhHI.jpg';
import motherboardB850 from '../assets/videos/InjtAwmj_oc.jpg';
import pcMantenimiento from '../assets/videos/ob4anBV0Gjk.jpg';
import osciloscopioConsumo from '../assets/videos/PUG1_yigveg.jpg';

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
  reballingCpuIntel: { id: 'bfURBWrHzZE', title: 'Reballing de CPU Intel', uploadDate: '2023-02-06', vertical: false, thumb: reballingCpuIntel },
  asusRogStrixG815: { id: '5W6ZhTpGhHI', title: 'Reparación ASUS ROG Strix G815LW sin video', uploadDate: '2026-03-17', vertical: false, thumb: asusRogStrixG815 },
  motherboardB850: { id: 'InjtAwmj_oc', title: 'Reparación de motherboard B850 con pines rotos', uploadDate: '2026-03-18', vertical: false, thumb: motherboardB850 },
  pcMantenimiento: { id: 'ob4anBV0Gjk', title: 'Actualizaciones, armado y mantenimiento de PC', uploadDate: '2026-04-19', vertical: true, thumb: pcMantenimiento },
  osciloscopioConsumo: { id: 'PUG1_yigveg', title: 'Analizando consumo con el osciloscopio', uploadDate: '2023-02-23', vertical: false, thumb: osciloscopioConsumo },
} satisfies Record<string, Video>;
