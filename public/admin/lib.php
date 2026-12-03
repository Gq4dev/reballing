<?php
declare(strict_types=1);

/*
 * Gallery admin panel — shared helpers.
 *
 * Storage layout on the server (outside the Astro build output, so redeploys never touch it):
 *   /galeria/data.json   { "version": 1, "services": { "<slug>": { "photos": [ {file, alt, w, h} ] } } }
 *   /galeria/<hex>.webp  resized photos
 */

if (!defined('ADMIN_ENTRY')) {
    http_response_code(404);
    exit;
}

// Phone photos reach ~25 MB / 50 MP; decoding 64 MP in GD needs ~256 MB of RAM.
const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;
const MAX_SOURCE_PIXELS = 64_000_000;
const MAX_OUTPUT_SIDE = 1600;
const WEBP_QUALITY = 80;
const MAX_ALT_LENGTH = 200;
const MAX_LOGIN_FAILURES = 5;
const LOCKOUT_SECONDS = 15 * 60;
const SESSION_IDLE_SECONDS = 2 * 60 * 60;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_FILE_PATTERN = '/^[a-f0-9]{24}\.webp$/';

function gallery_dir(): string
{
    return dirname(__DIR__) . DIRECTORY_SEPARATOR . 'galeria';
}

function state_dir(): string
{
    return __DIR__ . DIRECTORY_SEPARATOR . 'state';
}

function h(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Ensures a directory exists and denies direct web access / script execution inside it. */
function ensure_dir(string $dir, string $htaccess): void
{
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('No se pudo crear la carpeta ' . basename($dir) . '.');
    }
    $file = $dir . DIRECTORY_SEPARATOR . '.htaccess';
    if (!is_file($file) && file_put_contents($file, $htaccess) === false) {
        throw new RuntimeException('No se pudo proteger la carpeta ' . basename($dir) . '.');
    }
}

function ensure_storage(): void
{
    // Same rules the seed script copies (public/admin/.htaccess-galeria).
    ensure_dir(gallery_dir(), (string) file_get_contents(__DIR__ . DIRECTORY_SEPARATOR . '.htaccess-galeria'));
    ensure_dir(state_dir(), "Require all denied\n");
}

function load_config(): array
{
    $file = __DIR__ . DIRECTORY_SEPARATOR . 'config.local.php';
    if (!is_file($file)) {
        return [];
    }
    $config = require $file;
    return is_array($config) ? $config : [];
}

/** Services (slug => name) published by the Astro build in admin/services.json. */
function load_services(): array
{
    $raw = @file_get_contents(__DIR__ . DIRECTORY_SEPARATOR . 'services.json');
    $list = is_string($raw) ? json_decode($raw, true) : null;
    $services = [];
    if (is_array($list)) {
        foreach ($list as $item) {
            if (is_array($item) && is_string($item['slug'] ?? null) && is_string($item['name'] ?? null)) {
                $services[$item['slug']] = $item['name'];
            }
        }
    }
    return $services;
}

// ---------------------------------------------------------------------------
// Session, CSRF and login throttling
// ---------------------------------------------------------------------------

function start_session(): void
{
    $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_name('rt_admin');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/admin/',
        'secure' => $secure,
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    ini_set('session.use_strict_mode', '1');
    session_start();

    if (!empty($_SESSION['auth'])) {
        if (time() - (int) ($_SESSION['last_seen'] ?? 0) > SESSION_IDLE_SECONDS) {
            $_SESSION = [];
            session_regenerate_id(true);
            flash('La sesión expiró. Ingresá de nuevo.', 'error');
        } else {
            $_SESSION['last_seen'] = time();
        }
    }
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
}

function is_logged_in(): bool
{
    return !empty($_SESSION['auth']);
}

function csrf_token(): string
{
    return (string) $_SESSION['csrf'];
}

function csrf_valid(): bool
{
    $sent = $_POST['csrf'] ?? '';
    return is_string($sent) && $sent !== '' && hash_equals(csrf_token(), $sent);
}

function flash(string $message, string $type = 'ok'): void
{
    $_SESSION['flash'][] = ['type' => $type, 'message' => $message];
}

function take_flashes(): array
{
    $messages = $_SESSION['flash'] ?? [];
    unset($_SESSION['flash']);
    return $messages;
}

function client_key(): string
{
    return hash('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
}

/** Runs $fn with an exclusive lock on a JSON file and persists what it returns (null = no write). */
function with_json_file(string $file, callable $fn)
{
    $handle = fopen($file . '.lock', 'c');
    if ($handle === false || !flock($handle, LOCK_EX)) {
        throw new RuntimeException('No se pudo bloquear el archivo de datos.');
    }
    try {
        $raw = is_file($file) ? file_get_contents($file) : '';
        $data = $raw ? json_decode($raw, true) : null;
        [$result, $newData] = $fn(is_array($data) ? $data : []);
        if ($newData !== null) {
            $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
            $json = json_encode($newData, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if ($json === false || file_put_contents($tmp, $json . "\n") === false || !rename($tmp, $file)) {
                @unlink($tmp);
                throw new RuntimeException('No se pudieron guardar los cambios.');
            }
        }
        return $result;
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

/** Returns seconds left in the lockout for this client (0 when allowed to try). */
function login_lockout_remaining(): int
{
    $file = state_dir() . DIRECTORY_SEPARATOR . 'login.json';
    return with_json_file($file, function (array $data) {
        $entry = $data[client_key()] ?? null;
        $remaining = is_array($entry) ? (int) ($entry['until'] ?? 0) - time() : 0;
        return [max(0, $remaining), null];
    });
}

function record_login_result(bool $success): void
{
    $file = state_dir() . DIRECTORY_SEPARATOR . 'login.json';
    with_json_file($file, function (array $data) use ($success) {
        $key = client_key();
        $now = time();
        foreach ($data as $k => $entry) {
            if (!is_array($entry) || (($entry['until'] ?? 0) < $now && ($entry['last'] ?? 0) < $now - LOCKOUT_SECONDS)) {
                unset($data[$k]);
            }
        }
        if ($success) {
            unset($data[$key]);
        } else {
            $entry = $data[$key] ?? ['count' => 0, 'until' => 0];
            $entry['count'] = (int) $entry['count'] + 1;
            $entry['last'] = $now;
            if ($entry['count'] >= MAX_LOGIN_FAILURES) {
                $entry['until'] = $now + LOCKOUT_SECONDS;
                $entry['count'] = 0;
            }
            $data[$key] = $entry;
        }
        return [null, $data];
    });
}

// ---------------------------------------------------------------------------
// Gallery data
// ---------------------------------------------------------------------------

function data_file(): string
{
    return gallery_dir() . DIRECTORY_SEPARATOR . 'data.json';
}

function read_gallery(): array
{
    return with_json_file(data_file(), fn (array $data) => [normalize_gallery($data), null]);
}

function normalize_gallery(array $data): array
{
    $services = is_array($data['services'] ?? null) ? $data['services'] : [];
    foreach ($services as $slug => $service) {
        $photos = is_array($service['photos'] ?? null) ? $service['photos'] : [];
        $services[$slug] = ['photos' => array_values(array_filter($photos, fn ($p) =>
            is_array($p) && is_string($p['file'] ?? null) && preg_match(PHOTO_FILE_PATTERN, $p['file'])))];
    }
    return ['version' => 1, 'services' => $services];
}

/** Applies $mutate to the photo list of $slug and saves the result. */
function update_photos(string $slug, callable $mutate): void
{
    with_json_file(data_file(), function (array $data) use ($slug, $mutate) {
        $data = normalize_gallery($data);
        $photos = $data['services'][$slug]['photos'] ?? [];
        $data['services'][$slug] = ['photos' => array_values($mutate($photos))];
        return [null, $data];
    });
}

function clean_alt(string $alt): string
{
    $alt = trim(preg_replace('/\s+/u', ' ', $alt) ?? '');
    return mb_substr($alt, 0, MAX_ALT_LENGTH);
}

// ---------------------------------------------------------------------------
// Image processing
// ---------------------------------------------------------------------------

/**
 * Validates an uploaded image, fixes phone orientation, resizes it and stores it as WebP.
 * Returns the stored photo entry. Throws RuntimeException with a user-facing message.
 */
function store_upload(array $file): array
{
    $name = (string) ($file['name'] ?? 'archivo');
    $error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error === UPLOAD_ERR_INI_SIZE || $error === UPLOAD_ERR_FORM_SIZE) {
        throw new RuntimeException("«{$name}» es demasiado pesada.");
    }
    if ($error !== UPLOAD_ERR_OK || !is_uploaded_file((string) $file['tmp_name'])) {
        throw new RuntimeException("«{$name}» no se pudo subir.");
    }
    $tmp = (string) $file['tmp_name'];
    if (filesize($tmp) > MAX_UPLOAD_BYTES) {
        throw new RuntimeException("«{$name}» supera los 30 MB.");
    }
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($tmp);
    $info = @getimagesize($tmp);
    if (!in_array($mime, ALLOWED_MIME, true) || $info === false || !in_array($info['mime'], ALLOWED_MIME, true)) {
        throw new RuntimeException("«{$name}» no es una imagen JPG, PNG o WebP.");
    }
    [$width, $height] = $info;
    if ($width < 1 || $height < 1 || $width * $height > MAX_SOURCE_PIXELS) {
        throw new RuntimeException("«{$name}» tiene una resolución demasiado grande.");
    }

    @ini_set('memory_limit', '640M');
    $image = match ($info['mime']) {
        'image/jpeg' => @imagecreatefromjpeg($tmp),
        'image/png' => @imagecreatefrompng($tmp),
        'image/webp' => @imagecreatefromwebp($tmp),
    };
    if (!$image) {
        throw new RuntimeException("«{$name}» está dañada o no se puede leer.");
    }

    try {
        // Resize before rotating so the rotation copy is small (keeps peak memory low).
        $image = resize_to_fit($image, MAX_OUTPUT_SIDE);
        if ($info['mime'] === 'image/jpeg') {
            $image = apply_exif_orientation($image, $tmp);
        }

        $stored = bin2hex(random_bytes(12)) . '.webp';
        $target = gallery_dir() . DIRECTORY_SEPARATOR . $stored;
        imagepalettetotruecolor($image);
        if (!imagewebp($image, $target, WEBP_QUALITY)) {
            @unlink($target);
            throw new RuntimeException("«{$name}» no se pudo convertir.");
        }
        return ['file' => $stored, 'alt' => '', 'w' => imagesx($image), 'h' => imagesy($image)];
    } finally {
        imagedestroy($image);
    }
}

function apply_exif_orientation(GdImage $image, string $path): GdImage
{
    if (!function_exists('exif_read_data')) {
        return $image;
    }
    $exif = @exif_read_data($path);
    $rotation = match ((int) ($exif['Orientation'] ?? 1)) {
        3 => 180,
        6 => -90,
        8 => 90,
        default => 0,
    };
    if ($rotation === 0) {
        return $image;
    }
    $rotated = imagerotate($image, $rotation, 0);
    if ($rotated === false) {
        return $image;
    }
    imagedestroy($image);
    return $rotated;
}

function resize_to_fit(GdImage $image, int $maxSide): GdImage
{
    $w = imagesx($image);
    $h = imagesy($image);
    $scale = $maxSide / max($w, $h);
    if ($scale >= 1) {
        return $image;
    }
    $nw = max(1, (int) round($w * $scale));
    $nh = max(1, (int) round($h * $scale));
    $resized = imagecreatetruecolor($nw, $nh);
    imagealphablending($resized, false);
    imagesavealpha($resized, true);
    imagecopyresampled($resized, $image, 0, 0, 0, 0, $nw, $nh, $w, $h);
    imagedestroy($image);
    return $resized;
}

function delete_photo_file(string $file): void
{
    if (preg_match(PHOTO_FILE_PATTERN, $file)) {
        @unlink(gallery_dir() . DIRECTORY_SEPARATOR . $file);
    }
}
