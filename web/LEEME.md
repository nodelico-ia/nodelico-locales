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
- `whatsapp` también muestra el botón flotante (todas las páginas menos Contacto) y la opción "Escribinos por WhatsApp" en Contacto y en las páginas por rubro. Vacío = no aparece.
- `agenda`: link de la página de reservas de Google Calendar (cuenta Nodelico, turnos de 30 min lun a vie 10 a 18). Muestra "Agendá una demo por videollamada". Vacío = no aparece.
- `medir`: `true` manda contadores anónimos (visitas y clics) al mismo Apps Script de `leadUrl` (`accion: "evento_web"`, archivo `apps-script/Web_Medicion.gs`). Se ven en el CRM, pestaña `Web_Resumen`. Sin cookies ni datos personales. Solo cuenta en nodelico.com. Para no contar tus visitas, abrí una vez `nodelico.com/?nomedir` en cada equipo (`?medir` lo vuelve a activar).
- `bot`: `false` = se vende sin el bot de WhatsApp. Los textos de `i18n/sin-bot/<idioma>.json` pisan a los de `i18n/` (objetos se mezclan, listas se reemplazan, `rubro_pags` por slug), el inicio muestra la página real de las demos y los planes con bot quedan como "Próximamente". Para volver a venderlos: `true` y `node web/construir.js`. Si cambia un precio, tocarlo también en `sin-bot/`.
- `demos`: link a la página de demos por rubro.

## Marca

`marca/` tiene el logo en SVG (texto ya convertido a trazos), el ícono, los PNG para el navegador y la imagen para compartir en redes (`og.png`).
Colores: grafito `#202327`, verde en línea `#16A05A`, blanco tiza `#FAFAF8`. Letras: Bricolage Grotesque (títulos), Geist (texto), Geist Mono (datos).
