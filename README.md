# Finanzas personales

## 1. Probar en la portátil
En la carpeta ejecuta `python -m http.server 8000` y abre http://localhost:8000. Sin configurar nada funciona en modo demo.

## 2. Base de datos (Supabase)
1. Crea un proyecto en https://supabase.com.
2. SQL Editor: ejecuta `schema.sql` y luego `migracion_002.sql` y `migracion_003.sql`. Para WhatsApp, despliega `supabase/functions/notificar-whatsapp`.
3. Authentication > Users: crea tu usuario (correo y contraseña).
4. Authentication: desactiva el registro de nuevos usuarios.
5. Copia la URL del proyecto y la clave `sb_publishable_...` en `config.js`.

## 3. Publicar en GitHub Pages
    git init
    git add .
    git commit -m "feat: registro, dashboard y movimientos"
    git branch -M main
    git remote add origin https://github.com/TU_USUARIO/finanzas.git
    git push -u origin main

En GitHub: Settings > Pages > Deploy from a branch > `main` / `(root)`.
URL: https://TU_USUARIO.github.io/finanzas/

## Tarjetas
Ejecuta `migracion_cuentas.sql` en Supabase (una sola vez).

## Importar historial
En Google Sheets: Archivo > Descargar > Microsoft Excel (.xlsx) y cárgalo en la web.

## 4. En el celular
Abre la URL y usa "Agregar a pantalla de inicio".
