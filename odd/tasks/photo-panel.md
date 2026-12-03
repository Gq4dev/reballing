# Photo panel (PHP) for service galleries

Objective: let the client manage service gallery photos on Hostinger shared hosting without Git or rebuilds.
Branch: `feat/photo-panel` · Delivery: ask-on-risk · Tests: functional checks against `php -S` (no PHP test runner in repo).

## Specs

- S1. "armemos el panel en php" — a password-protected `/admin/` panel in PHP, runnable on Hostinger shared hosting.
- S2. The client can add, delete, reorder and caption photos of each service gallery, with no GitHub account and no rebuild ("que el cliente pueda editar fotos autonomamente", "algo que no sea muy complejo").
- S3. Uploads are resized and converted to WebP on the server (phone photos must not be served at full size).
- S4. Service pages render their gallery from the panel's data at runtime; a service with no photos shows no gallery section.
- S5. Client-managed photos live outside the build output (`/galeria/` on the server), so redeploying `dist/` never overwrites them.
- S6. Existing gallery photos are migrated once into the panel's storage (seed).
- Assumption: only the per-service galleries become editable; equipment and training photos stay fixed.

## Tasks

- T1 (S1-S3, S5) PHP panel: auth, CSRF, upload/resize, delete, reorder, caption, hardening (.htaccess) — inline — done, commit 4998a9b
- T2 (S4) Runtime gallery on service pages — inline — done, commit 25a2ada
- T3 (S6) Seed script + deploy/admin docs in README — inline — done, commit 25a2ada
- T4 Independent security verification (Risk item 2) — delegated — done: no blockers, 8 advisories fixed (commit below)

## Log

- L1 (2026-12-03) User: "que me propones para que el cliente pueda editar fotos autonomamente? algo qu eno sea muy compleho" → "necesita usuario en git? vamos a subir a hostinger finalmente" → "hosting compartido, armemos el panel en php"
- L2 Local PHP 8.4 at C:/php has no php.ini; enable gd/exif/fileinfo with `-d extension_dir=C:/php/ext -d extension=gd -d extension=exif -d extension=fileinfo`.
- L3 Client photos reach 24 MB / 50 MP: limits raised to 30 MB / 64 MP; resize happens before EXIF rotation to keep GD peak memory low. Hostinger hPanel needs upload_max_filesize >= 32M, post_max_size >= 200M, memory_limit >= 640M.
- L4 Functional checks (php -S, scratch web root): 18/18 pass — login/wrong password/CSRF/logged-out upload, 24 MB phone photo + PNG upload → WebP <= 1600 px, fake and PHP-disguised images rejected, alt escaped, reorder, traversal delete ignored, delete, unknown slug, logout, lockout after 5 failures, data.json served. Service page renders gallery from data.json (screenshot). Gotcha: MSYS curl needs Windows paths (cygpath -m) for -F @file.
- L5 Security review: no blockers. Fixed advisories: atomic login check+record, IPv6 /64 keys, global 50 failures/hour ceiling; per-photo save + set_time_limit; refuse to overwrite corrupt data.json; HTTPS redirect for /admin/; SameSite=Lax; gc_maxlifetime = idle timeout; extension checks; no-cache for data.json. Suite now 20/20.
