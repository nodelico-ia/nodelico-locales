# Resto_Plus.gs: ganchos en otros archivos de Apps Script

Todos con `typeof` para que nada se rompa si falta Resto_Plus.gs.

- **Pagina_Local.gs**
  - `doGet`: `rpInterceptar_(e)` primero (página de gift card `?l=slug&gc=CODIGO` de restaurantes).
  - `nlAgregar_`: después de escribir la fila, `rpTrasAgregar_(ss, hoja, obj)` (stock por unidad y avisos al celular).
  - Página pública (`L.tipo === 'pagina'`): `rpPagina_(html, ss, L)` (estilo, gift cards, gustos).
  - Panel (`N_salon`): `rpPanel_(PP_panel_(html, V, L), V, L)` (pestañas nuevas, estilo, botón Avisos).
- **Panel_Pro.gs**
  - `ppPuede_`: `rpPuede_(p, b)` decide los permisos de las acciones nuevas.
  - `ppEsLectura_`: las acciones de `RP_ACC` con op `ver` son solo lectura.
  - `ppQue_`: `rpQue_(b, r)` describe en el Historial.
  - `ppAnotar_`: `rpTrasCambio_(ss, p, b, r)` (mozo que abre la mesa, horas de salida y entrega, stock al cancelar, resumen al cerrar la caja).
- **Resumen_Diario.gs**: `enviarResumenesDelDia` saltea el local si `rpYaMandado_(slug)` (cerró la caja hace menos de 3 h).

Avisos: el Worker de Cloudflare (`cloudflare/worker.js`) tiene `/_n/push/clave` y `/_n/push`; `sw.js` en la raíz muestra la notificación.
