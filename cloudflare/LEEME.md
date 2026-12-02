# Worker de Cloudflare "nodelico-subdominios"

Copia del código que corre en Cloudflare (Workers & Pages → nodelico-subdominios). Plan gratis.

- `nombre.nodelico.com` → muestra `local.nodelico.com` (GitHub Pages). `nodelico.com` → `/web`. `www` → `nodelico.com`.
- `/_n/pagina?l=slug[&t=…][&a=…]` → copia rápida de la página pública del local, guardada en KV (`PAGINAS`, namespace `nodelico-paginas`).
  - Primera visita: se espera a Apps Script y queda guardada. Después sale al instante.
  - Se actualiza sola: cron cada 10 minutos (Settings → Trigger events → `*/10 * * * *`), al visitar si pasaron 10 minutos, y cuando el panel cambia stock, plato del día, fotos, horarios o carta (`/_n/refrescar?l=slug`).
  - Solo guarda en KV si la página cambió (el plan gratis permite 1.000 escrituras por día).
  - Mesa (`m=`), panel (`k=`), "mi turno" (`c=`) y cualquier otro parámetro NO pasan por la copia: van directo a Apps Script.
- `rapido.nodelico.com` es el mismo Worker; lo usa `local.nodelico.com` (que no pasa por Cloudflare).

Límites del plan gratis a tener en cuenta: 20 páginas por pasada del cron (si hay más se reparten en tandas), 100.000 lecturas y 1.000 escrituras de KV por día.
