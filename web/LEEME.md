# Sitio principal · nodelico.com

Página de ventas de Nodelico. Se sirve desde esta carpeta (`web/`) y el Worker de Cloudflare la muestra en `nodelico.com` y `www.nodelico.com`.

## Cómo cambiar textos

1. Editá `i18n/es.json` (todos los textos están ahí, nada en el HTML).
2. Corré `node web/construir.js` desde la raíz del repo.
3. Commit de `web/` (incluye el `index.html` generado).

No edites los `index.html` a mano: se pisan en cada construcción. El marco común (cabeza, menú y pie) está en `_base.html` y el contenido de cada página en `_paginas/`: `inicio`, `servicios`, `planes`, `calculadora`, `contacto` y `rubro` (que genera `/estetica/`, `/peluquerias/`, etc. a partir de `rubro_pags` en `es.json`). Para sumar un rubro, agregá un objeto a `rubro_pags`.

## Sumar un idioma o un país

1. Copiá `i18n/es.json` a `i18n/pt.json` (o `en.json`, `es-mx.json`, etc.).
2. Cambiá `"lang"`, `"locale"`, `"nombre_idioma"` y `"ruta"` (por ejemplo `"pt/"`).
3. Traducí los textos y corré `node web/construir.js`.

El script genera `web/pt/index.html`, agrega los `hreflang` para Google, el selector de idioma del pie y el `sitemap.xml`. Un país con otro trato o moneda (por ejemplo México) puede ser su propio archivo con ruta `mx/`.

## Configuración (`config.json`)

- `leadUrl`: URL del Apps Script que recibe el formulario (`accion: "lead_web"`). Vacío = el formulario no envía.
- `whatsapp`: número de Nodelico en formato internacional sin `+` (ej. `5491100000000`). Si no hay `leadUrl`, el formulario abre WhatsApp.
- `email`: último recurso si no hay ninguno de los dos.
- `demos`: link a la página de demos por rubro.

## Marca

`marca/` tiene el logo en SVG (texto ya convertido a trazos), el ícono, los PNG para el navegador y la imagen para compartir en redes (`og.png`).
Colores: grafito `#202327`, verde en línea `#16A05A`, blanco tiza `#FAFAF8`. Letras: Bricolage Grotesque (títulos), Geist (texto), Geist Mono (datos).
