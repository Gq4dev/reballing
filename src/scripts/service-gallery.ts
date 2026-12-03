// Renders a service gallery from the PHP panel's data (/galeria/data.json).
// The section stays hidden when the file is missing or the service has no photos.
//
// Desktop: a 3-column grid showing the first VISIBLE_PHOTOS, with a "see all" toggle for the rest.
// Phones: a swipeable carousel (CSS scroll-snap) with a position counter.
// Both: clicking a photo opens a full-screen viewer (arrows, swipe, Esc).

interface Photo {
  file: string;
  alt: string;
  w: number;
  h: number;
}

const FILE_PATTERN = /^[a-f0-9]{24}\.webp$/;
const VISIBLE_PHOTOS = 6;
const SWIPE_PX = 50;

async function loadPhotos(slug: string): Promise<Photo[]> {
  try {
    const res = await fetch('/galeria/data.json', { cache: 'no-cache' });
    if (!res.ok) return [];
    const data = await res.json();
    return (data?.services?.[slug]?.photos ?? []).filter(
      (p: Photo) => typeof p?.file === 'string' && FILE_PATTERN.test(p.file),
    );
  } catch {
    return [];
  }
}

const photoUrl = (p: Photo) => `/galeria/${p.file}`;
const photoAlt = (p: Photo) => (typeof p.alt === 'string' ? p.alt : '');

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// ---------------------------------------------------------------------------
// Full-screen viewer (one per page, shared by every gallery)
// ---------------------------------------------------------------------------

interface Viewer {
  open(photos: Photo[], index: number): void;
}

function createViewer(): Viewer {
  const dialog = el('dialog', 'lightbox');
  dialog.setAttribute('aria-label', 'Foto ampliada');
  const figure = el('figure', 'lightbox-figure');
  const img = el('img', 'lightbox-img');
  const caption = el('figcaption', 'lightbox-caption');
  const counter = el('p', 'lightbox-counter');
  const close = el('button', 'lightbox-btn lightbox-close', '✕');
  const prev = el('button', 'lightbox-btn lightbox-prev', '‹');
  const next = el('button', 'lightbox-btn lightbox-next', '›');
  close.setAttribute('aria-label', 'Cerrar');
  prev.setAttribute('aria-label', 'Foto anterior');
  next.setAttribute('aria-label', 'Foto siguiente');
  for (const b of [close, prev, next]) b.type = 'button';
  figure.append(img, caption);
  dialog.append(close, prev, figure, next, counter);
  document.body.append(dialog);

  let photos: Photo[] = [];
  let index = 0;

  const show = (i: number) => {
    index = (i + photos.length) % photos.length;
    const p = photos[index];
    img.src = photoUrl(p);
    img.alt = photoAlt(p);
    caption.textContent = photoAlt(p);
    counter.textContent = `${index + 1} / ${photos.length}`;
    const single = photos.length < 2;
    prev.hidden = single;
    next.hidden = single;
    // Warm up the neighbours so swiping feels instant.
    for (const n of [index + 1, index - 1]) new Image().src = photoUrl(photos[(n + photos.length) % photos.length]);
  };

  prev.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));
  close.addEventListener('click', () => dialog.close());
  // Click on the dark backdrop (outside the photo and the buttons) closes it.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target === figure) dialog.close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(index - 1);
    else if (event.key === 'ArrowRight') show(index + 1);
  });
  dialog.addEventListener('close', () => document.documentElement.classList.remove('has-lightbox'));

  let startX = 0;
  let startY = 0;
  dialog.addEventListener('touchstart', (event) => {
    startX = event.touches[0].clientX;
    startY = event.touches[0].clientY;
  }, { passive: true });
  dialog.addEventListener('touchend', (event) => {
    const dx = event.changedTouches[0].clientX - startX;
    const dy = event.changedTouches[0].clientY - startY;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) show(index + (dx < 0 ? 1 : -1));
  });

  return {
    open(list, i) {
      photos = list;
      show(i);
      document.documentElement.classList.add('has-lightbox');
      dialog.showModal();
    },
  };
}

let viewer: Viewer | null = null;

// ---------------------------------------------------------------------------
// Gallery
// ---------------------------------------------------------------------------

async function renderGallery(container: HTMLElement): Promise<void> {
  const slug = container.dataset.gallery;
  const section = container.closest<HTMLElement>('[data-gallery-section]');
  if (!slug || !section) return;

  const photos = await loadPhotos(slug);
  if (photos.length === 0) return;

  const orientations = new Set(photos.map((p) => p.w > p.h));
  container.classList.toggle('is-mixed', orientations.size > 1);

  photos.forEach((p, i) => {
    const item = el('button', 'gallery-item');
    item.type = 'button';
    item.setAttribute('aria-label', `Ver foto ${i + 1} de ${photos.length}${photoAlt(p) ? `: ${photoAlt(p)}` : ''}`);
    if (i >= VISIBLE_PHOTOS) item.classList.add('is-extra');
    const img = el('img');
    img.src = photoUrl(p);
    img.alt = photoAlt(p);
    if (p.w > 0 && p.h > 0) {
      img.width = p.w;
      img.height = p.h;
    }
    if (p.w > p.h) img.classList.add('is-landscape');
    img.loading = 'lazy';
    img.decoding = 'async';
    item.append(img);
    item.addEventListener('click', () => {
      viewer ??= createViewer();
      viewer.open(photos, i);
    });
    container.append(item);
  });

  const controls = el('div', 'gallery-controls');

  // Phones: position in the carousel.
  if (photos.length > 1) {
    const counter = el('p', 'gallery-counter', `1 / ${photos.length}`);
    controls.append(counter);
    let frame = 0;
    container.addEventListener('scroll', () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const first = container.firstElementChild as HTMLElement | null;
        const step = first ? first.offsetWidth + parseFloat(getComputedStyle(container).columnGap || '0') : 1;
        const current = Math.min(photos.length, Math.round(container.scrollLeft / step) + 1);
        counter.textContent = `${current} / ${photos.length}`;
      });
    }, { passive: true });
  }

  // Desktop: reveal the photos beyond the first rows.
  if (photos.length > VISIBLE_PHOTOS) {
    const more = el('button', 'btn btn-ghost gallery-more', `Ver las ${photos.length} fotos`);
    more.type = 'button';
    more.setAttribute('aria-expanded', 'false');
    more.addEventListener('click', () => {
      const expanded = container.classList.toggle('is-expanded');
      more.setAttribute('aria-expanded', String(expanded));
      more.textContent = expanded ? 'Ver menos' : `Ver las ${photos.length} fotos`;
      if (!expanded) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    controls.append(more);
  }

  if (controls.childElementCount > 0) container.after(controls);
  section.hidden = false;
}

document.querySelectorAll<HTMLElement>('[data-gallery]').forEach((el) => void renderGallery(el));
