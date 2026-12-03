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

            case 'move':
                $step = ($_POST['dir'] ?? '') === 'up' ? -1 : 1;
                update_photos($slug, function (array $photos) use ($file, $step) {
                    $index = array_search($file, array_column($photos, 'file'), true);
                    $target = $index === false ? -1 : $index + $step;
                    if ($target >= 0 && $target < count($photos)) {
                        [$photos[$index], $photos[$target]] = [$photos[$target], $photos[$index]];
                    }
                    return $photos;
                });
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
if (!isset($services[$selected])) {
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
$flashes = take_flashes();
$csrf = csrf_token();
?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Panel de fotos · Reballing Temperley</title>
  <link rel="stylesheet" href="panel.css">
  <script src="panel.js" defer></script>
</head>
<body>
<header class="bar">
  <strong>Panel de fotos</strong>
  <?php if (is_logged_in()): ?>
    <form method="post">
      <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
      <button name="action" value="logout" class="link">Salir</button>
    </form>
  <?php endif; ?>
</header>

<main>
  <?php foreach ($flashes as $f): ?>
    <p class="flash <?= $f['type'] === 'error' ? 'is-error' : 'is-ok' ?>" role="status"><?= h($f['message']) ?></p>
  <?php endforeach; ?>

  <?php if ($setupError !== null): ?>
    <p class="flash is-error"><?= h($setupError) ?></p>

  <?php elseif (!is_logged_in()): ?>
    <form method="post" class="card login">
      <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
      <input type="hidden" name="action" value="login">
      <label for="password">Contraseña</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required autofocus>
      <button class="btn">Ingresar</button>
    </form>

  <?php elseif (!$services): ?>
    <p class="flash is-error">No se encontró la lista de servicios (admin/services.json).</p>

  <?php else: ?>
    <nav class="tabs" aria-label="Servicios">
      <?php foreach ($services as $slug => $name): ?>
        <a href="?s=<?= h(rawurlencode($slug)) ?>" <?= $slug === $selected ? 'aria-current="page"' : '' ?>>
          <?= h($name) ?>
          <span class="count"><?= count($gallery['services'][$slug]['photos'] ?? []) ?></span>
        </a>
      <?php endforeach; ?>
    </nav>

    <section class="card">
      <h1><?= h($services[$selected]) ?></h1>
      <p class="muted">
        Las fotos se ven en <a href="/servicios/<?= h(rawurlencode($selected)) ?>/" target="_blank" rel="noopener">la página del servicio</a>
        en el mismo orden que acá. Si no hay fotos, la sección no se muestra.
      </p>
      <form method="post" enctype="multipart/form-data" class="upload" action="?s=<?= h(rawurlencode($selected)) ?>">
        <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
        <input type="hidden" name="slug" value="<?= h($selected) ?>">
        <input type="hidden" name="action" value="upload">
        <label class="btn btn-ghost">
          Elegir fotos
          <input type="file" name="photos[]" accept="image/jpeg,image/png,image/webp" multiple required data-file-input>
        </label>
        <span class="muted" data-file-label>JPG, PNG o WebP · hasta 30 MB cada una</span>
        <button class="btn">Subir</button>
      </form>
    </section>

    <?php if (!$photos): ?>
      <p class="muted empty">Todavía no hay fotos en este servicio.</p>
    <?php endif; ?>

    <ol class="photos">
      <?php foreach ($photos as $i => $p): ?>
        <li class="photo">
          <img src="/galeria/<?= h($p['file']) ?>" alt="" width="<?= (int) ($p['w'] ?? 0) ?>" height="<?= (int) ($p['h'] ?? 0) ?>" loading="lazy">
          <form method="post" class="alt">
            <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
            <input type="hidden" name="slug" value="<?= h($selected) ?>">
            <input type="hidden" name="file" value="<?= h($p['file']) ?>">
            <input type="hidden" name="action" value="alt">
            <label for="alt-<?= $i ?>">Descripción (la lee Google y los lectores de pantalla)</label>
            <textarea id="alt-<?= $i ?>" name="alt" rows="2" maxlength="<?= MAX_ALT_LENGTH ?>" required><?= h((string) ($p['alt'] ?? '')) ?></textarea>
            <button class="btn btn-small">Guardar</button>
          </form>
          <div class="actions">
            <?php foreach (['up' => '↑ Subir', 'down' => '↓ Bajar'] as $dir => $label): ?>
              <form method="post">
                <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
                <input type="hidden" name="slug" value="<?= h($selected) ?>">
                <input type="hidden" name="file" value="<?= h($p['file']) ?>">
                <input type="hidden" name="action" value="move">
                <input type="hidden" name="dir" value="<?= $dir ?>">
                <button class="btn btn-small btn-ghost" <?= ($dir === 'up' && $i === 0) || ($dir === 'down' && $i === count($photos) - 1) ? 'disabled' : '' ?>><?= $label ?></button>
              </form>
            <?php endforeach; ?>
            <form method="post" data-confirm="¿Eliminar esta foto? No se puede deshacer.">
              <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
              <input type="hidden" name="slug" value="<?= h($selected) ?>">
              <input type="hidden" name="file" value="<?= h($p['file']) ?>">
              <input type="hidden" name="action" value="delete">
              <button class="btn btn-small btn-danger">Eliminar</button>
            </form>
          </div>
        </li>
      <?php endforeach; ?>
    </ol>
  <?php endif; ?>
</main>
</body>
</html>
