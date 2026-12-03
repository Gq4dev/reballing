<?php
declare(strict_types=1);

const ADMIN_ENTRY = true;
require __DIR__ . '/lib.php';

header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('X-Robots-Tag: noindex, nofollow');
header("Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
header('Cache-Control: no-store');

$config = load_config();
$services = load_services();
$setupError = null;
try {
    ensure_storage();
} catch (RuntimeException $e) {
    $setupError = $e->getMessage();
}
if (empty($config['password_hash'])) {
    $setupError = 'Falta configurar la contraseña del panel (admin/config.local.php).';
}
if (!function_exists('imagewebp') || !class_exists('finfo') || !function_exists('mb_substr')) {
    $setupError = 'Al servidor le faltan extensiones de PHP (GD con WebP, fileinfo o mbstring).';
}

start_session();

/** Panel tab (not a service) for the home page hero photo. */
const HERO_TAB = 'portada';

/** Redirects back to the panel (Post/Redirect/Get), keeping the selected service. */
function back(?string $slug = null): never
{
    header('Location: ./' . ($slug !== null ? '?s=' . rawurlencode($slug) : ''), true, 303);
    exit;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $setupError === null) {
    // A body larger than post_max_size arrives with $_POST and $_FILES empty.
    if (empty($_POST) && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
        flash('Las fotos superan el tamaño máximo que acepta el servidor. Subilas de a menos.', 'error');
        back(isset($_GET['s']) ? (string) $_GET['s'] : null);
    }
    if (!csrf_valid()) {
        flash('La sesión del formulario venció. Probá de nuevo.', 'error');
        back();
    }
    $action = (string) ($_POST['action'] ?? '');

    if ($action === 'login') {
        $login = attempt_login((string) ($_POST['password'] ?? ''), (string) $config['password_hash']);
        if ($login['wait'] > 0) {
            flash('Demasiados intentos. Esperá ' . (int) ceil($login['wait'] / 60) . ' minutos.', 'error');
            back();
        }
        if (!$login['ok']) {
            usleep(500_000);
            flash('Contraseña incorrecta.', 'error');
            back();
        }
        session_regenerate_id(true);
        $_SESSION['auth'] = true;
        $_SESSION['last_seen'] = time();
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        back();
    }

    if (!is_logged_in()) {
        back();
    }

    if ($action === 'logout') {
        $_SESSION = [];
        session_regenerate_id(true);
        back();
    }

    if ($action === 'hero-upload' || $action === 'hero-reset') {
        try {
            if ($action === 'hero-reset') {
                $previous = set_hero(null);
                flash('Se volvió a la foto original de la portada.');
            } else {
                @set_time_limit(60);
                $hero = store_upload($_FILES['hero'] ?? [], MAX_HERO_SIDE);
                try {
                    $previous = set_hero($hero);
                } catch (RuntimeException $e) {
                    delete_photo_file($hero['file']);
                    throw $e;
                }
                flash('Foto de portada actualizada.');
            }
            if ($previous !== null) {
                delete_photo_file($previous);
            }
        } catch (RuntimeException $e) {
            flash($e->getMessage(), 'error');
        }
        back(HERO_TAB);
    }

    $slug = (string) ($_POST['slug'] ?? '');
    if (!isset($services[$slug])) {
        flash('Servicio desconocido.', 'error');
        back();
    }
    $file = (string) ($_POST['file'] ?? '');

    try {
        switch ($action) {
            case 'upload':
                $uploads = $_FILES['photos'] ?? null;
                $count = is_array($uploads['name'] ?? null) ? count($uploads['name']) : 0;
                if ($count === 0 || ($count === 1 && (int) $uploads['error'][0] === UPLOAD_ERR_NO_FILE)) {
                    flash('Elegí al menos una foto.', 'error');
                    break;
                }
                $added = 0;
                for ($i = 0; $i < $count; $i++) {
                    @set_time_limit(60); // each phone photo takes ~1-3 s to process on shared hosting
                    try {
                        $photo = store_upload([
                            'name' => $uploads['name'][$i],
                            'tmp_name' => $uploads['tmp_name'][$i],
                            'error' => $uploads['error'][$i],
                        ]);
                        $photo['alt'] = clean_alt("Trabajo de {$services[$slug]} en Reballing Temperley");
                    } catch (RuntimeException $e) {
                        flash($e->getMessage(), 'error');
                        continue;
                    }
                    // Saved one by one so a timeout mid-batch keeps the photos already processed.
                    try {
                        update_photos($slug, fn (array $photos) => array_merge($photos, [$photo]));
                        $added++;
                    } catch (RuntimeException $e) {
                        delete_photo_file($photo['file']);
                        flash($e->getMessage(), 'error');
                        break;
                    }
                }
                if ($added > 0) {
                    flash($added === 1 ? 'Se agregó 1 foto.' : "Se agregaron {$added} fotos.");
                }
                break;

            case 'delete':
                $removed = false;
                update_photos($slug, function (array $photos) use ($file, &$removed) {
                    return array_filter($photos, function ($p) use ($file, &$removed) {
                        $match = $p['file'] === $file;
                        $removed = $removed || $match;
                        return !$match;
                    });
                });
                if ($removed) {
                    delete_photo_file($file);
                    flash('Foto eliminada.');
                }
                break;

            case 'reorder':
                $order = $_POST['order'] ?? null;
                $order = is_array($order) ? array_values(array_map('strval', $order)) : [];
                $applied = false;
                update_photos($slug, function (array $photos) use ($order, &$applied) {
                    $current = array_column($photos, 'file');
                    $sortedCurrent = $current;
                    $sortedOrder = $order;
                    sort($sortedCurrent);
                    sort($sortedOrder);
                    if ($sortedCurrent !== $sortedOrder) {
                        return $photos; // The list changed meanwhile (another tab): keep it as is.
                    }
                    $byFile = array_column($photos, null, 'file');
                    $applied = true;
                    return array_map(fn ($file) => $byFile[$file], $order);
                });
                $applied
                    ? flash('Orden guardado.')
                    : flash('Las fotos cambiaron mientras ordenabas. Recargá la página y probá de nuevo.', 'error');
                break;

            case 'alt':
                $alt = clean_alt((string) ($_POST['alt'] ?? ''));
                if ($alt === '') {
                    flash('La descripción no puede quedar vacía.', 'error');
                    break;
                }
                update_photos($slug, fn (array $photos) => array_map(
                    fn ($p) => $p['file'] === $file ? array_merge($p, ['alt' => $alt]) : $p,
                    $photos
                ));
                flash('Descripción guardada.');
                break;

            default:
                flash('Acción desconocida.', 'error');
        }
    } catch (RuntimeException $e) {
        flash($e->getMessage(), 'error');
    }
    back($slug);
}

// ---------------------------------------------------------------------------
// View
// ---------------------------------------------------------------------------

$selected = (string) ($_GET['s'] ?? array_key_first($services) ?? '');
if ($selected !== HERO_TAB && !isset($services[$selected])) {
    $selected = (string) (array_key_first($services) ?? '');
}
$gallery = ['services' => []];
if ($setupError === null && is_logged_in()) {
    try {
        $gallery = read_gallery();
    } catch (RuntimeException $e) {
        // Shown instead of the photo list (e.g. a damaged data.json); never a blank 500 page.
        $setupError = $e->getMessage();
    }
}
$photos = $gallery['services'][$selected]['photos'] ?? [];
$hero = $gallery['hero'] ?? null;
$defaultHero = load_default_hero();
$flashes = take_flashes();
$csrf = csrf_token();
?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Administración · Reballing Temperley</title>
  <link rel="icon" href="/favicon-circular.png">
  <link rel="stylesheet" href="panel.css">
  <script src="panel.js" defer></script>
</head>
<body>
<svg width="0" height="0" class="sprite" aria-hidden="true">
  <symbol id="i-image" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></symbol>
  <symbol id="i-grid" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></symbol>
  <symbol id="i-external" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></symbol>
  <symbol id="i-logout" viewBox="0 0 24 24"><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3"/></symbol>
  <symbol id="i-trash" viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></symbol>
  <symbol id="i-upload" viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></symbol>
  <symbol id="i-move" viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/></symbol>
</svg>

<?php if ($setupError !== null || !is_logged_in() || !$services): ?>
<main class="auth">
  <div class="auth-card">
    <div class="brand">
      <img src="/favicon-circular.png" alt="" width="44" height="44">
      <div><strong>Reballing Temperley</strong><span>Administración del sitio</span></div>
    </div>
    <?php foreach ($flashes as $f): ?>
      <p class="flash <?= $f['type'] === 'error' ? 'is-error' : 'is-ok' ?>" role="status"><?= h($f['message']) ?></p>
    <?php endforeach; ?>
    <?php if ($setupError !== null): ?>
      <p class="flash is-error"><?= h($setupError) ?></p>
    <?php elseif (!is_logged_in()): ?>
      <form method="post" class="login">
        <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
        <input type="hidden" name="action" value="login">
        <label for="password">Contraseña</label>
        <input id="password" name="password" type="password" autocomplete="current-password" required autofocus>
        <button class="btn">Ingresar</button>
      </form>
    <?php else: ?>
      <p class="flash is-error">No se encontró la lista de servicios (admin/services.json).</p>
    <?php endif; ?>
  </div>
</main>

<?php else: ?>
<div class="shell">
  <aside class="sidebar">
    <div class="brand">
      <img src="/favicon-circular.png" alt="" width="40" height="40">
      <div><strong>Reballing Temperley</strong><span>Administración</span></div>
    </div>
    <nav aria-label="Secciones">
      <p class="nav-title">Inicio</p>
      <a href="?s=<?= HERO_TAB ?>" <?= $selected === HERO_TAB ? 'aria-current="page"' : '' ?>>
        <svg class="icon"><use href="#i-image"/></svg><span>Portada</span>
      </a>
      <p class="nav-title">Galerías de servicios</p>
      <?php foreach ($services as $slug => $name): ?>
        <a href="?s=<?= h(rawurlencode($slug)) ?>" <?= $slug === $selected ? 'aria-current="page"' : '' ?>>
          <svg class="icon"><use href="#i-grid"/></svg><span><?= h($name) ?></span>
          <span class="count"><?= count($gallery['services'][$slug]['photos'] ?? []) ?></span>
        </a>
      <?php endforeach; ?>
    </nav>
    <div class="sidebar-foot">
      <a href="/" target="_blank" rel="noopener"><svg class="icon"><use href="#i-external"/></svg><span>Ver el sitio</span></a>
      <form method="post">
        <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
        <button name="action" value="logout"><svg class="icon"><use href="#i-logout"/></svg><span>Salir</span></button>
      </form>
    </div>
  </aside>

  <main class="main">
    <?php foreach ($flashes as $f): ?>
      <p class="flash <?= $f['type'] === 'error' ? 'is-error' : 'is-ok' ?>" role="status"><?= h($f['message']) ?></p>
    <?php endforeach; ?>

    <?php if ($selected === HERO_TAB): ?>
      <header class="page-head">
        <div>
          <p class="eyebrow">Inicio</p>
          <h1>Portada</h1>
          <p class="muted">Foto de fondo de la parte de arriba de <a href="/" target="_blank" rel="noopener">la página de inicio</a>. Se ve oscurecida detrás del título: conviene una foto horizontal.</p>
        </div>
        <form method="post" enctype="multipart/form-data" action="?s=<?= HERO_TAB ?>" class="head-actions" data-auto-submit>
          <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
          <input type="hidden" name="action" value="hero-upload">
          <label class="btn">
            <svg class="icon"><use href="#i-upload"/></svg> Cambiar foto
            <input type="file" name="hero" accept="image/jpeg,image/png,image/webp" required>
          </label>
        </form>
      </header>

      <section class="panel hero-current">
        <?php $current = $hero !== null
            ? ['src' => '/galeria/' . $hero['file'], 'w' => $hero['w'], 'h' => $hero['h']]
            : $defaultHero; ?>
        <?php if ($current !== null): ?>
          <img src="<?= h($current['src']) ?>" alt="Foto actual de la portada" width="<?= (int) $current['w'] ?>" height="<?= (int) $current['h'] ?>">
        <?php endif; ?>
        <div class="hero-meta">
          <span class="badge <?= $hero !== null ? 'is-custom' : '' ?>"><?= $hero !== null ? 'Foto subida desde el panel' : 'Foto original del sitio' ?></span>
          <?php if ($hero !== null): ?>
            <form method="post" data-confirm="¿Volver a la foto original? La foto actual se elimina.">
              <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
              <input type="hidden" name="action" value="hero-reset">
              <button class="btn btn-ghost btn-small">Volver a la foto original</button>
            </form>
          <?php endif; ?>
        </div>
        <p class="muted small">JPG, PNG o WebP · hasta 30 MB. Se optimiza automáticamente.</p>
      </section>

    <?php else: ?>
      <header class="page-head">
        <div>
          <p class="eyebrow">Galería de servicio</p>
          <h1><?= h($services[$selected]) ?></h1>
          <p class="muted">
            <?= count($photos) ?> <?= count($photos) === 1 ? 'foto' : 'fotos' ?> en
            <a href="/servicios/<?= h(rawurlencode($selected)) ?>/" target="_blank" rel="noopener">la página del servicio</a>,
            en el mismo orden que acá. Si no hay fotos, la sección no se muestra.
          </p>
        </div>
        <form method="post" enctype="multipart/form-data" action="?s=<?= h(rawurlencode($selected)) ?>" class="head-actions" data-auto-submit>
          <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
          <input type="hidden" name="slug" value="<?= h($selected) ?>">
          <input type="hidden" name="action" value="upload">
          <label class="btn">
            <svg class="icon"><use href="#i-upload"/></svg> Agregar fotos
            <input type="file" name="photos[]" accept="image/jpeg,image/png,image/webp" multiple required>
          </label>
        </form>
      </header>

      <?php if (!$photos): ?>
        <section class="panel empty">
          <svg class="icon icon-lg"><use href="#i-image"/></svg>
          <p>Todavía no hay fotos en este servicio.</p>
          <p class="muted small">Usá "Agregar fotos". JPG, PNG o WebP · hasta 30 MB cada una.</p>
        </section>
      <?php else: ?>
        <?php if (count($photos) > 1): ?>
          <p class="muted hint" data-drag-hint><svg class="icon"><use href="#i-move"/></svg> Arrastrá las tarjetas para cambiar el orden (en el celular, mantené apretado y arrastrá). Se guarda al soltar.</p>
        <?php endif; ?>
        <ol class="photos" <?= count($photos) > 1 ? 'data-sortable' : '' ?>>
          <?php foreach ($photos as $i => $p): ?>
            <li class="photo" data-file="<?= h($p['file']) ?>">
              <div class="photo-media">
                <img src="/galeria/<?= h($p['file']) ?>" alt="" width="<?= (int) ($p['w'] ?? 0) ?>" height="<?= (int) ($p['h'] ?? 0) ?>" loading="lazy" draggable="false">
                <span class="photo-pos"><?= $i + 1 ?></span>
                <form method="post" class="photo-delete" data-confirm="¿Eliminar esta foto? No se puede deshacer.">
                  <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
                  <input type="hidden" name="slug" value="<?= h($selected) ?>">
                  <input type="hidden" name="file" value="<?= h($p['file']) ?>">
                  <input type="hidden" name="action" value="delete">
                  <button class="icon-btn" aria-label="Eliminar foto" title="Eliminar foto"><svg class="icon"><use href="#i-trash"/></svg></button>
                </form>
              </div>
              <form method="post" class="alt">
                <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
                <input type="hidden" name="slug" value="<?= h($selected) ?>">
                <input type="hidden" name="file" value="<?= h($p['file']) ?>">
                <input type="hidden" name="action" value="alt">
                <label for="alt-<?= $i ?>">Descripción <span>(la lee Google)</span></label>
                <textarea id="alt-<?= $i ?>" name="alt" rows="3" maxlength="<?= MAX_ALT_LENGTH ?>" required><?= h((string) ($p['alt'] ?? '')) ?></textarea>
                <button class="btn btn-small btn-ghost">Guardar</button>
              </form>
            </li>
          <?php endforeach; ?>
        </ol>
        <?php if (count($photos) > 1): ?>
          <form method="post" hidden data-reorder-form action="?s=<?= h(rawurlencode($selected)) ?>">
            <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
            <input type="hidden" name="slug" value="<?= h($selected) ?>">
            <input type="hidden" name="action" value="reorder">
          </form>
        <?php endif; ?>
      <?php endif; ?>
    <?php endif; ?>
  </main>
</div>
<?php endif; ?>
<div class="busy" data-busy hidden><span class="spinner"></span><p>Subiendo y optimizando…</p></div>
</body>
</html>
