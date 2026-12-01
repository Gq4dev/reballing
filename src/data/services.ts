import type { ImageMetadata } from 'astro';
import { videos, type Video } from './videos';
import pcFroznBlanco from '../assets/pc/pc-frozn-blanco-taichi.jpg';
import pcFroznRojo from '../assets/pc/pc-frozn-rojo-msi-rtx.jpg';
import pcThermaltake from '../assets/pc/pc-thermaltake-rgb-gigabyte.jpg';
import placaNotebookChipsRetirados from '../assets/trabajos/placa-notebook-gpu-vram-retiradas.jpg';
import cpuBgaRetirado from '../assets/trabajos/cpu-bga-retirado.jpg';
import osciloscopioI2c from '../assets/trabajos/osciloscopio-decodificacion-i2c.jpg';
import osciloscopioSenal from '../assets/equipos/osciloscopio-siglent-senal-cian.jpg';
import moboMsiTomahawk from '../assets/trabajos/mobo-msi-tomahawk.jpg';
import moboTomahawkDetalle from '../assets/trabajos/mobo-tomahawk-detalle.jpg';
import moboBancoTrabajo from '../assets/trabajos/mobo-banco-trabajo.jpg';
import moboB550mPrueba from '../assets/trabajos/mobo-b550m-prueba.jpg';
import moboEtapaAlimentacion from '../assets/trabajos/mobo-etapa-alimentacion.jpg';
import moboPuenteReparacion from '../assets/trabajos/mobo-puente-reparacion.jpg';
import diagSiglentLogo from '../assets/trabajos/diag-siglent-logo.jpg';
import diagSiglentDoble from '../assets/trabajos/diag-siglent-doble.jpg';
import diagRigol from '../assets/trabajos/diag-rigol.jpg';
import diagSiglentSenal from '../assets/trabajos/diag-siglent-senal.jpg';
import diagBancoOsciloscopios from '../assets/trabajos/diag-banco-osciloscopios.jpg';
import diagPuestoMedicion from '../assets/trabajos/diag-puesto-medicion.jpg';
import diagInstekAnalogico from '../assets/trabajos/diag-instek-analogico.jpg';
import gpuGalaxLogo from '../assets/trabajos/gpu-galax-logo.jpg';
import gpuRogStrix from '../assets/trabajos/gpu-rog-strix.jpg';
import gpuEvga3060ti from '../assets/trabajos/gpu-evga-3060ti.jpg';
import gpuPcbSinDisipador from '../assets/trabajos/gpu-pcb-sin-disipador.jpg';
import gpuNucleoPads from '../assets/trabajos/gpu-nucleo-pads.jpg';
import gpuVramSamsung from '../assets/trabajos/gpu-vram-samsung.jpg';
import notebooksLaboratorioLogo from '../assets/trabajos/notebooks-laboratorio-logo.jpg';
import notebooksEnPrueba from '../assets/trabajos/notebooks-en-prueba.jpg';
import notebookLenovoLegion from '../assets/trabajos/notebook-lenovo-legion.jpg';
import notebookRyzenGeforce from '../assets/trabajos/notebook-ryzen-geforce.jpg';
import notebookPlacaMadre from '../assets/trabajos/notebook-placa-madre.jpg';
import notebookGamerRevision from '../assets/trabajos/notebook-gamer-revision.jpg';

export interface Faq {
  q: string;
  a: string;
}

export interface Service {
  slug: string;
  /** Short name for cards and navigation. */
  name: string;
  /** <title> tag: primary keyword first, max ~60 chars. */
  seoTitle: string;
  /** Meta description: max ~155 chars. */
  seoDescription: string;
  h1: string;
  summary: string;
  icon: string;
  /** Heading for the symptoms list. Defaults to "Fallas que reparamos". */
  symptomsTitle?: string;
  symptoms: string[];
  /** Optional faint background photo for the service card on the home page. */
  cover?: ImageMetadata;
  /** Optional photo gallery of real work for this service. */
  gallery?: { src: ImageMetadata; alt: string }[];
  /** Optional example repair video shown beside the page hero. */
  video?: Video;
  process: { title: string; text: string }[];
  faqs: Faq[];
}

export const services: Service[] = [
  {
    slug: 'reparacion-placas-de-video',
    video: videos.rogRtx3070Ti,
    cover: gpuRogStrix,
    name: 'Placas de video',
    seoTitle: 'Reparación de placas de video en Temperley | Reballing Temperley',
    seoDescription:
      'Reparamos placas de video NVIDIA y AMD: sin imagen, artefactos, cortocircuitos, VRAM y GPU. Diagnóstico a nivel componente en laboratorio propio.',
    h1: 'Reparación de placas de video',
    summary:
      'Recuperamos placas de video NVIDIA GeForce y AMD Radeon con fallas de GPU, memorias VRAM, etapa de alimentación y conectores.',
    icon: 'gpu',
    symptoms: [
      'No da imagen o no la detecta el sistema',
      'Artefactos, rayas o pantallazos de colores',
      'Se apaga la PC al iniciar juegos o en carga',
      'Cortocircuito, olor a quemado o componentes dañados',
      'Ventiladores que no giran o temperaturas muy altas',
      'Conector PCIe, HDMI o DisplayPort dañado',
    ],
    gallery: [
      { src: gpuGalaxLogo, alt: 'Placa de video Galax GeForce RTX en el laboratorio de Reballing Temperley' },
      { src: gpuRogStrix, alt: 'Placa de video ASUS ROG Strix con el sello de Reballing Temperley' },
      { src: gpuEvga3060ti, alt: 'Placa de video EVGA GeForce RTX 3060 Ti reparada' },
      { src: gpuPcbSinDisipador, alt: 'Placa de video GeForce RTX sin disipador, con la GPU y las memorias a la vista' },
      { src: gpuNucleoPads, alt: 'Núcleo de GPU con pads térmicos durante el mantenimiento' },
      { src: gpuVramSamsung, alt: 'Chip de memoria Samsung retirado de una placa de video' },
    ],
    process: [
      { title: 'Diagnóstico', text: 'Medición de líneas de alimentación, consumo y pruebas de estrés para identificar el componente exacto que falla.' },
      { title: 'Presupuesto', text: 'Presupuesto fijo según la gama del equipo. Solo se modifica si hay que reemplazar algún componente de mayor costo.' },
      { title: 'Reparación', text: 'Reemplazo de MOSFETs, controladores, memorias VRAM o reballing de GPU con estación de retrabajo profesional.' },
      { title: 'Pruebas', text: 'Benchmarks y pruebas de estrés prolongadas antes de la entrega.' },
    ],
    faqs: [
      { q: '¿Conviene reparar una placa de video o comprar otra?', a: 'Depende del modelo y de la falla. Con el diagnóstico te decimos si conviene repararla.' },
      { q: '¿Reparan placas con artefactos?', a: 'Sí. Los artefactos suelen deberse a memorias VRAM o a la soldadura de la GPU. Se identifican en el diagnóstico y se reparan a nivel componente.' },
    ],
  },
  {
    slug: 'reballing',
    video: videos.reballingCpuIntel,
    cover: cpuBgaRetirado,
    name: 'Reballing BGA',
    seoTitle: 'Reballing de GPU y chips BGA | Reballing Temperley',
    seoDescription:
      'Reballing y reemplazo de chips BGA en placas de video, notebooks y motherboards. Estación de retrabajo profesional y perfiles térmicos controlados.',
    h1: 'Reballing y reemplazo de chips BGA',
    summary:
      'Renovamos las soldaduras de chips BGA (GPU, chipset, memorias) con estación de retrabajo y perfiles térmicos controlados.',
    icon: 'chip',
    symptoms: [
      'Equipo que enciende pero no da imagen',
      'Imagen que aparece al calentar o presionar la placa',
      'Fallas intermitentes por soldaduras fatigadas',
      'Chip gráfico dañado que requiere reemplazo',
    ],
    gallery: [
      { src: placaNotebookChipsRetirados, alt: 'Placa de notebook con la GPU y las memorias VRAM retiradas para reballing' },
      { src: cpuBgaRetirado, alt: 'Procesador BGA retirado de la placa, con su matriz de esferas de soldadura' },
    ],
    process: [
      { title: 'Diagnóstico', text: 'Confirmamos que la falla es de soldadura o del chip, descartando otras causas antes de intervenir.' },
      { title: 'Extracción', text: 'Retiro del chip con perfil térmico controlado para no dañar la placa.' },
      { title: 'Reballing', text: 'Limpieza de pads y colocación de nuevas esferas de soldadura con stencil.' },
      { title: 'Montaje y pruebas', text: 'Reinstalación y pruebas de estrés prolongadas antes de la entrega.' },
    ],
    faqs: [
      { q: '¿Qué es el reballing?', a: 'Es el proceso de retirar un chip BGA, renovar las microesferas de soldadura que lo unen a la placa y volver a colocarlo. Soluciona fallas por soldaduras fatigadas por calor.' },
      { q: '¿El reballing es lo mismo que un reflow?', a: 'No. El reflow solo recalienta la soldadura existente y suele ser temporal. El reballing reemplaza la soldadura completa y es una reparación de fondo.' },
    ],
  },
  {
    slug: 'reparacion-notebooks-gamer',
    video: videos.asusRogStrixG815,
    cover: notebooksLaboratorioLogo,
    name: 'Notebooks gamer',
    seoTitle: 'Reparación de notebooks gamer | Reballing Temperley',
    seoDescription:
      'Servicio técnico de notebooks gamer ASUS ROG, MSI, Lenovo Legion, Acer Nitro/Predator, HP Omen y Dell Alienware. Reparación de placa a nivel componente.',
    h1: 'Reparación de notebooks gamer',
    summary:
      'Servicio técnico especializado en notebooks gamer: ASUS ROG/TUF, MSI, Lenovo Legion, Acer Nitro/Predator, HP Omen, Dell Alienware y más.',
    icon: 'laptop',
    symptoms: [
      'No enciende o no carga la batería',
      'Enciende pero no da imagen',
      'Sobrecalentamiento y bajo rendimiento en juegos',
      'Se apaga sola o se reinicia',
      'Daño por líquido',
      'Fallas en la GPU dedicada',
    ],
    gallery: [
      { src: notebooksLaboratorioLogo, alt: 'Notebooks gamer en el laboratorio de Reballing Temperley' },
      { src: notebooksEnPrueba, alt: 'Notebooks en etapa de pruebas en el laboratorio' },
      { src: notebookLenovoLegion, alt: 'Notebook gamer Lenovo Legion' },
      { src: notebookRyzenGeforce, alt: 'Notebook gamer con procesador AMD Ryzen 7 y placa de video NVIDIA GeForce RTX' },
      { src: notebookPlacaMadre, alt: 'Placa madre de notebook en el banco de trabajo' },
      { src: notebookGamerRevision, alt: 'Notebook gamer en revisión' },
    ],
    process: [
      { title: 'Diagnóstico', text: 'Análisis de la placa madre con fuente de laboratorio, cámara térmica e instrumental de medición.' },
      { title: 'Presupuesto', text: 'Presupuesto fijo según la gama del equipo. Solo se modifica si hay que reemplazar algún componente de mayor costo.' },
      { title: 'Reparación', text: 'Reparación a nivel componente: etapas de carga, alimentación, BIOS, GPU y CPU.' },
      { title: 'Mantenimiento', text: 'Limpieza interna y cambio de pasta y pads térmicos para mantener temperaturas bajas.' },
    ],
    faqs: [
      { q: '¿Qué marcas de notebooks gamer reparan?', a: 'Trabajamos con todas las marcas: ASUS, MSI, Lenovo, Acer, HP, Dell, Gigabyte y otras.' },
      { q: '¿Mi notebook mojada tiene arreglo?', a: 'Muchas veces sí, si se actúa rápido. Apagala, no la cargues y traela cuanto antes para evitar la corrosión.' },
    ],
  },
  {
    slug: 'reparacion-motherboards',
    video: videos.motherboardB850,
    cover: moboMsiTomahawk,
    name: 'Motherboards',
    seoTitle: 'Reparación de motherboards de PC y notebook | Reballing Temperley',
    seoDescription:
      'Reparación de motherboards de PC y notebook a nivel componente: no enciende, BIOS, etapa VRM, cortocircuitos y zócalos dañados.',
    h1: 'Reparación de motherboards',
    summary:
      'Reparamos motherboards de PC de escritorio y notebook: alimentación, VRM, BIOS, cortocircuitos y zócalos dañados.',
    icon: 'board',
    symptoms: [
      'La PC no enciende o no da POST',
      'BIOS corrupto tras una actualización fallida',
      'Cortocircuito en la línea de alimentación',
      'Etapa VRM quemada',
      'Pines del zócalo del procesador dañados',
      'Puertos USB, red o audio que dejaron de funcionar',
    ],
    gallery: [
      { src: moboMsiTomahawk, alt: 'Motherboard MSI MAG Tomahawk en el banco de trabajo' },
      { src: moboTomahawkDetalle, alt: 'Detalle del disipador de una motherboard MSI Tomahawk' },
      { src: moboBancoTrabajo, alt: 'Motherboard de PC en reparación en el banco de trabajo' },
      { src: moboB550mPrueba, alt: 'Motherboard MSI B550M-A PRO en prueba con placa de video' },
      { src: moboEtapaAlimentacion, alt: 'Etapa de alimentación (VRM) de una motherboard' },
      { src: moboPuenteReparacion, alt: 'Reparación de placa con puente de cable soldado' },
    ],
    process: [
      { title: 'Diagnóstico', text: 'Medición de líneas, inyección de tensión y cámara térmica para ubicar cortocircuitos.' },
      { title: 'Presupuesto', text: 'Presupuesto fijo según la gama del equipo. Solo se modifica si hay que reemplazar algún componente de mayor costo.' },
      { title: 'Reparación', text: 'Reemplazo de componentes, reprogramación de BIOS y reconstrucción de pistas.' },
      { title: 'Pruebas', text: 'Pruebas de funcionamiento y estabilidad antes de la entrega.' },
    ],
    faqs: [
      { q: '¿Pueden reprogramar el BIOS?', a: 'Sí. Reprogramamos memorias BIOS con programador externo cuando el firmware está dañado.' },
    ],
  },
  {
    slug: 'servicio-tecnico-pc-escritorio',
    video: videos.pcMantenimiento,
    cover: pcThermaltake,
    name: 'PC de escritorio',
    seoTitle: 'Servicio técnico de PC de escritorio | Reballing Temperley',
    seoDescription:
      'Limpieza y mantenimiento de PC de escritorio, instalación de sistema operativo y actualización de hardware. Servicio técnico en Temperley, zona sur.',
    h1: 'Servicio técnico de PC de escritorio',
    summary:
      'Limpieza integral, instalación de sistema operativo y actualizaciones de hardware para tu PC de escritorio.',
    icon: 'pc',
    symptomsTitle: 'Qué incluye',
    symptoms: [
      'Limpieza interna completa y control de temperaturas',
      'Cambio de pasta y pads térmicos',
      'Instalación de sistema operativo y drivers',
      'Actualización de hardware: memoria, SSD, placa de video y fuente',
      'Revisión de compatibilidad entre componentes',
      'PC lenta, que se cuelga o se reinicia',
    ],
    gallery: [
      { src: pcFroznRojo, alt: 'PC gamer con placa de video MSI GeForce RTX y disipador Frozn con iluminación roja' },
      { src: pcFroznBlanco, alt: 'Disipador Frozn blanco y placa de video Radeon Taichi con iluminación violeta' },
      { src: pcThermaltake, alt: 'PC en gabinete Thermaltake con ventiladores RGB y placa de video Gigabyte GeForce RTX' },
    ],
    process: [
      { title: 'Revisión', text: 'Revisamos el estado general del equipo, temperaturas y componentes.' },
      { title: 'Presupuesto', text: 'Presupuesto fijo según la gama del equipo. Solo se modifica si hay que reemplazar algún componente de mayor costo.' },
      { title: 'Trabajo', text: 'Limpieza, instalación de sistema o actualización de hardware según lo que necesite tu PC.' },
      { title: 'Pruebas', text: 'Pruebas de estabilidad y temperaturas antes de la entrega.' },
    ],
    faqs: [
      { q: '¿Cada cuánto conviene limpiar la PC?', a: 'Depende del ambiente y del uso. Una limpieza periódica ayuda a mantener temperaturas bajas y un funcionamiento estable.' },
      { q: '¿Instalan el sistema operativo con los drivers?', a: 'Sí. Instalamos el sistema operativo con los drivers necesarios para que el equipo quede listo para usar.' },
      { q: '¿Me ayudan a elegir qué actualizar?', a: 'Sí. Revisamos la compatibilidad de tu equipo y te recomendamos qué componentes conviene actualizar según el uso.' },
    ],
  },
  {
    slug: 'diagnostico-electronico',
    video: videos.osciloscopioConsumo,
    cover: diagSiglentDoble,
    name: 'Diagnóstico a nivel componente',
    seoTitle: 'Diagnóstico electrónico a nivel componente | Reballing Temperley',
    seoDescription:
      'Diagnóstico electrónico profesional de placas a nivel componente con instrumental de laboratorio. Sabé qué falla y cuánto cuesta antes de reparar.',
    h1: 'Diagnóstico electrónico a nivel componente',
    summary:
      'Identificamos el componente exacto que falla con instrumental de laboratorio, para reparar solo lo necesario.',
    icon: 'scope',
    symptoms: [
      'Equipos derivados por otros técnicos',
      'Segunda opinión de diagnóstico',
    ],
    gallery: [
      { src: osciloscopioI2c, alt: 'Osciloscopio Siglent decodificando la comunicación I2C de una placa' },
      { src: osciloscopioSenal, alt: 'Medición de una señal de alta frecuencia en el osciloscopio' },
      { src: diagSiglentLogo, alt: 'Osciloscopio Siglent en el laboratorio de Reballing Temperley' },
      { src: diagSiglentDoble, alt: 'Osciloscopios Siglent midiendo señales con el logo de Reballing Temperley de fondo' },
      { src: diagRigol, alt: 'Osciloscopio Rigol del laboratorio' },
      { src: diagSiglentSenal, alt: 'Medición de señales en el osciloscopio Siglent SDS2104X Plus' },
      { src: diagBancoOsciloscopios, alt: 'Banco de medición con varios osciloscopios y fuente de laboratorio' },
      { src: diagPuestoMedicion, alt: 'Puesto de medición completo con osciloscopios e instrumental' },
      { src: diagInstekAnalogico, alt: 'Osciloscopio analógico Instek en el laboratorio' },
    ],
    process: [
      { title: 'Recepción', text: 'Registro del equipo y de la falla reportada.' },
      { title: 'Medición', text: 'Osciloscopio, multímetro, fuente de laboratorio, cámara térmica y microscopio.' },
      { title: 'Informe', text: 'Te explicamos la causa de la falla y las opciones de reparación.' },
    ],
    faqs: [
      { q: '¿Qué significa reparar a nivel componente?', a: 'Significa reparar la placa reemplazando el componente puntual que falló (un capacitor, un MOSFET, un chip) en lugar de cambiar la placa completa.' },
    ],
  },
];

export const generalFaqs: Faq[] = [
  { q: '¿Cómo se calcula el presupuesto?', a: 'Presupuesto fijo según la gama del equipo. Solo se modifica si hay que reemplazar algún componente de mayor costo.' },
  { q: '¿Cuánto demora una reparación?', a: 'Depende de la falla y de la disponibilidad de repuestos. Con el diagnóstico te damos un plazo estimado.' },
  { q: '¿Hacen envíos?', a: 'Sí, recibimos equipos por envío. Consultanos por cobertura y costos.' },
  { q: '¿Las reparaciones tienen garantía?', a: 'Sí, todas las reparaciones tienen garantía. Consultá las condiciones según el tipo de trabajo.' },
];
