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

- T1 (S1-S3, S5) PHP panel: auth, CSRF, upload/resize, delete, reorder, caption, hardening (.htaccess) — inline — commit: pending
- T2 (S4) Runtime gallery on service pages — inline — commit: pending
- T3 (S6) Seed script + deploy/admin docs in README — inline — commit: pending
- T4 Independent security verification (Risk item 2) — delegated — pending

## Log

- L1 (2026-12-03) User: "que me propones para que el cliente pueda editar fotos autonomamente? algo qu eno sea muy compleho" → "necesita usuario en git? vamos a subir a hostinger finalmente" → "hosting compartido, armemos el panel en php"
- L2 Local PHP 8.4 at C:/php has no php.ini; enable gd/exif/fileinfo with `-d extension_dir=C:/php/ext -d extension=gd -d extension=exif -d extension=fileinfo`.
