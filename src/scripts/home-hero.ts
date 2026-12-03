// Swaps the home hero background for the photo the client set in the PHP panel
// (/galeria/data.json → hero). The photo bundled with the build is the fallback.

const FILE_PATTERN = /^[a-f0-9]{24}\.webp$/;
const REVEAL_TIMEOUT_MS = 2500;

function reveal(img: HTMLImageElement): void {
  img.classList.remove('is-pending');
}

async function applyPanelHero(img: HTMLImageElement): Promise<void> {
  const timer = window.setTimeout(() => reveal(img), REVEAL_TIMEOUT_MS);
  try {
    const res = await fetch('/galeria/data.json', { cache: 'no-cache' });
    const file = res.ok ? (await res.json())?.hero?.file : null;
    if (typeof file === 'string' && FILE_PATTERN.test(file)) {
      const custom = new Image();
      custom.src = `/galeria/${file}`;
      await custom.decode();
      img.removeAttribute('srcset');
      img.removeAttribute('sizes');
      img.src = custom.src;
      // Panel photos are arbitrary: use the standard hero dimming, not the bundled photo's tuning.
      img.classList.remove('hero-photo--vivid');
    }
  } catch {
    // Missing data or a broken photo: keep the bundled one.
  } finally {
    window.clearTimeout(timer);
    reveal(img);
  }
}

const hero = document.querySelector<HTMLImageElement>('[data-hero-photo]');
if (hero) void applyPanelHero(hero);
