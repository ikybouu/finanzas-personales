# Finanzas personales

Web estática (HTML, CSS y JavaScript) con datos en Supabase.

## Archivos
- `index.html`, `styles.css`: pantalla.
- `app.js`: registro, dashboard y saldos. `cuentas.js`: tarjetas. `boleta.js`: QR y foto. `importar.js`: Excel/CSV. `errores.js`: muestra errores en pantalla.
- `config.js`: tu URL y clave de Supabase (NO se sobrescribe; `config.ejemplo.js` es solo una plantilla).
- `schema.sql`, `migracion_002.sql`, `migracion_003.sql`, `migracion_cuentas.sql`: base de datos, en ese orden.
- `supabase/functions/notificar-whatsapp/index.ts`: confirmación por WhatsApp (opcional).

## Base de datos (una sola vez)
Supabase > SQL Editor, origen **Database** (no Logs). Ejecuta en orden solo los que falten.
Comprobar: `select to_regclass('public.accounts');` (si devuelve null, falta `migracion_cuentas.sql`).

## config.js
    window.CONFIG = { url: 'https://TU-PROYECTO.supabase.co', key: 'sb_publishable_...' };

## Probar en la portátil
    python -m http.server 8080
Abre http://localhost:8080

## Publicar
    git add .
    git commit -m "actualización"
    git push
Settings > Pages > rama `main`, carpeta `/ (root)`. Tras cambiar archivos: Ctrl + F5.
