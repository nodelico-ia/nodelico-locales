# Casos de clientes · nodelico.com/casos/

Cada caso es un archivo `.json` en esta carpeta. `construir.js` arma `nodelico.com/casos/` (lista + programa de comercios fundadores) y una página por caso en `nodelico.com/casos/<slug>/`.

## Publicar un caso

1. Copiá `_ejemplo.json` a `<slug>.json` (sin guion bajo adelante) y completá los datos reales.
2. Dejá `"publicado": false` y corré `node web/construir.js --vista-previa`. Se arma en `web/_vista/` (no se sube a GitHub). Abrí `web/_vista/casos/<slug>/index.html` o servilo con `npx serve web/_vista`, sacá captura y mandásela al comercio.
3. Con la aprobación del comercio por escrito (mail o WhatsApp), guardala en su carpeta de Drive, cambiá a `"publicado": true`, sacá `"ficticio"`, corré `node web/construir.js` y hacé commit de `web/`.

## Campos

- `slug`: la dirección (`casos/<slug>/`). Minúsculas y guiones.
- `local`, `rubro`, `barrio`, `plan`, `desde`, `periodo`: la ficha.
- `titular`: una frase con el resultado principal, en pasado y con el nombre del local.
- `resumen`: dos frases. Quién es y qué cambió.
- `metricas`: hasta 3, cada una `[número, qué es, detalle]`. Solo números medidos (ver el kit de pilotos); si no se midió, no va.
- `cita`, `autor`, `cargo`: palabras del dueño, tal como las dijo.
- `partida`, `armamos`, `cambio`: párrafos (o ítems en `armamos`).
- `logo` y `foto`: opcionales, rutas dentro de `web/` (por ejemplo `casos/img/salvia-logo.png`). Solo fotos que entregó o aprobó el comercio.
- `url` y `url_texto`: opcional, su web, Instagram o página de Nodelico.
- `orden`: para ordenar la lista (menor primero).

Nunca: datos de clientes del comercio, capturas de chats sin tapar, ni números redondeados para arriba.
