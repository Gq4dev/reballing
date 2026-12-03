// Panel interactions: confirmations, upload on file pick, and drag-to-reorder of whole cards.
const busy = document.querySelector('[data-busy]');
const showBusy = (text) => {
  if (!busy) return;
  if (text) busy.querySelector('p').textContent = text;
  busy.hidden = false;
};

document.addEventListener('submit', (event) => {
  const message = event.target.dataset.confirm;
  if (message && !window.confirm(message)) event.preventDefault();
});

// Upload as soon as files are picked: no second "Subir" click.
for (const form of document.querySelectorAll('[data-auto-submit]')) {
  const input = form.querySelector('input[type="file"]');
  input?.addEventListener('change', () => {
    if (!input.files.length) return;
    showBusy(input.files.length > 1 ? `Subiendo ${input.files.length} fotos y optimizándolas…` : 'Subiendo y optimizando la foto…');
    form.submit();
  });
}

// Drag to reorder. Mouse: press and move. Touch: long-press, then drag (a quick swipe still scrolls).
const list = document.querySelector('[data-sortable]');
const reorderForm = document.querySelector('[data-reorder-form]');
if (list && reorderForm) {
  const MOUSE_THRESHOLD = 6;
  const LONG_PRESS_MS = 250; // below Chrome's own long-press gesture (~500 ms)
  const TOUCH_SLOP = 10;
  const EDGE = 80;
  const IGNORE = 'textarea, input, button, a, label, select';

  let pending = null; // { card, x, y, type, timer, armed }
  let drag = null; // { card, ghost, dx, dy, startOrder }
  let scrollTimer = 0;
  let pointerY = 0;

  const order = () => [...list.children].map((li) => li.dataset.file);
  const renumber = () => list.querySelectorAll('.photo-pos').forEach((el, i) => { el.textContent = String(i + 1); });

  const clearPending = () => {
    if (!pending) return;
    window.clearTimeout(pending.timer);
    pending.card.classList.remove('is-armed');
    pending = null;
  };

  const start = (x, y) => {
    const { card } = pending;
    clearPending();
    const rect = card.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    const img = card.querySelector('img');
    const media = card.querySelector('.photo-media').getBoundingClientRect();
    ghost.style.width = `${media.width}px`;
    ghost.style.height = `${media.height}px`;
    if (img) ghost.append(img.cloneNode());
    document.body.append(ghost);
    drag = { card, ghost, dx: x - rect.left, dy: y - rect.top, startOrder: order().join() };
    card.classList.add('is-dragging');
    document.body.classList.add('is-sorting');
    scrollTimer = window.setInterval(() => {
      if (pointerY < EDGE) window.scrollBy(0, -14);
      else if (pointerY > window.innerHeight - EDGE) window.scrollBy(0, 14);
    }, 16);
    move(x, y);
  };

  const move = (x, y) => {
    drag.ghost.style.left = `${x - drag.dx}px`;
    drag.ghost.style.top = `${y - drag.dy}px`;
    const target = document.elementFromPoint(x, y)?.closest('[data-sortable] > li');
    if (!target || target === drag.card) return;
    const items = [...list.children];
    const after = items.indexOf(target) > items.indexOf(drag.card);
    // On narrow screens Chrome can jump to the top when a card is re-inserted: keep the scroll position.
    const scrollTop = window.scrollY;
    target[after ? 'after' : 'before'](drag.card);
    if (window.scrollY !== scrollTop) window.scrollTo(0, scrollTop);
    renumber();
  };

  const end = (save) => {
    clearPending();
    if (!drag) return;
    const { card, ghost, startOrder } = drag;
    drag = null;
    ghost.remove();
    card.classList.remove('is-dragging');
    document.body.classList.remove('is-sorting');
    window.clearInterval(scrollTimer);
    const files = order();
    if (!save) {
      const byFile = new Map([...list.children].map((li) => [li.dataset.file, li]));
      for (const file of startOrder.split(',')) list.append(byFile.get(file));
      renumber();
      return;
    }
    if (files.join() === startOrder) return;
    for (const file of files) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = 'order[]';
      input.value = file;
      reorderForm.append(input);
    }
    showBusy('Guardando el orden…');
    reorderForm.submit();
  };

  const press = (card, x, y, type) => {
    pending = { card, x, y, type, timer: 0, armed: false };
    pointerY = y;
    if (type === 'touch') {
      pending.timer = window.setTimeout(() => {
        if (!pending) return;
        pending.armed = true;
        pending.card.classList.add('is-armed');
        navigator.vibrate?.(15);
      }, LONG_PRESS_MS);
    }
  };

  // Returns true when the gesture is (now) a drag, so the caller can block scrolling.
  const track = (x, y) => {
    pointerY = y;
    if (drag) {
      move(x, y);
      return true;
    }
    if (!pending) return false;
    const distance = Math.hypot(x - pending.x, y - pending.y);
    if (pending.type === 'mouse') {
      if (distance > MOUSE_THRESHOLD) start(x, y);
    } else if (pending.armed) {
      start(x, y);
    } else if (distance > TOUCH_SLOP) {
      clearPending(); // The finger is scrolling, not dragging.
    }
    return drag !== null;
  };

  const cardAt = (target) => (target.closest(IGNORE) ? null : target.closest('[data-sortable] > li'));

  // Mouse and pen: pointer events.
  list.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch' || event.button !== 0 || drag || pending) return;
    const card = cardAt(event.target);
    if (card) press(card, event.clientX, event.clientY, 'mouse');
  });
  document.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'touch') track(event.clientX, event.clientY);
  });
  document.addEventListener('pointerup', (event) => {
    if (event.pointerType !== 'touch') end(true);
  });

  // Touch: touch events, because Chrome cancels pointer events as soon as it decides to scroll.
  list.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1 || drag || pending) return;
    const card = cardAt(event.target);
    const t = event.touches[0];
    if (card) press(card, t.clientX, t.clientY, 'touch');
  }, { passive: true });
  document.addEventListener('touchmove', (event) => {
    if (!drag && !pending) return;
    const t = event.touches[0];
    if (track(t.clientX, t.clientY) || pending?.armed) event.preventDefault();
  }, { passive: false });
  document.addEventListener('touchend', () => end(true));
  document.addEventListener('touchcancel', () => end(false));
  list.addEventListener('contextmenu', (event) => {
    if (pending || drag) event.preventDefault();
  });
  list.addEventListener('dragstart', (event) => event.preventDefault());
}
