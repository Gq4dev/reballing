// Renders a service gallery from the PHP panel's data (/galeria/data.json).
// The section stays hidden when the file is missing or the service has no photos.

interface Photo {
  file: string;
  alt: string;
  w: number;
  h: number;
}

const FILE_PATTERN = /^[a-f0-9]{24}\.webp$/;

async function renderGallery(container: HTMLElement): Promise<void> {
  const slug = container.dataset.gallery;
  const section = container.closest<HTMLElement>('[data-gallery-section]');
  if (!slug || !section) return;

  let photos: Photo[] = [];
  try {
    const res = await fetch('/galeria/data.json', { cache: 'no-cache' });
    if (!res.ok) return;
    const data = await res.json();
    photos = (data?.services?.[slug]?.photos ?? []).filter(
      (p: Photo) => typeof p?.file === 'string' && FILE_PATTERN.test(p.file),
    );
  } catch {
    return;
  }
  if (photos.length === 0) return;

  const orientations = new Set(photos.map((p) => p.w > p.h));
  container.classList.toggle('is-mixed', orientations.size > 1);
  for (const p of photos) {
    const img = document.createElement('img');
    img.src = `/galeria/${p.file}`;
    img.alt = typeof p.alt === 'string' ? p.alt : '';
    if (p.w > 0 && p.h > 0) {
      img.width = p.w;
      img.height = p.h;
    }
    if (p.w > p.h) img.classList.add('is-landscape');
    img.loading = 'lazy';
    img.decoding = 'async';
    container.append(img);
  }
  section.hidden = false;
}

document.querySelectorAll<HTMLElement>('[data-gallery]').forEach((el) => void renderGallery(el));
