# Turnos en Google Calendar (7/12/2026)

Archivo: `Calendario.gs` (prefijo `gc`) en el proyecto Apps Script Nodelico_Setup_Fase1. Vale para todos los planes y rubros.

- Cada local tiene su calendario **"Turnos · <local>"** en la cuenta de Nodelico (oculto en la vista de Nodelico).
- `gcSincronizar` corre cada 10 minutos (activador de `gcInstalar()`) y deja el calendario igual a la planilla:
  - **Turnos** (peluquería, estética, barbería, canchas, sesiones): un evento por turno. Seña pendiente = ⏳ amarillo, llegó = ✓ verde, no vino = ✗ gris.
  - **Reservas** (gastronomía): un evento por reserva, con la duración `reserva_duracion_min` (90 si no hay).
  - **Inscripciones** (clases): un evento por clase con anotados ("Yoga · 5/12 anotados") y la lista de nombres.
  - Nuevo → se crea; cambio → se actualiza; cancelado o seña vencida → se borra. No importa si entró por la página, el bot, el panel o la planilla.
  - Ventana: 7 días atrás a 120 adelante. Solo toca los eventos que creó (etiqueta `nid`); lo que el dueño agregue a mano queda.
  - Si la planilla de un local no cambió, no toca el calendario (huella por local). Hasta 250 cambios por local por vuelta; el resto sigue en la próxima.
- **El dueño lo ve en su Google Calendar**: en el panel, pestaña **Calendario** (turnos, canchas, clases) o la tarjeta arriba de **Reservas** (restaurantes), escribe su Gmail y toca Conectar. Se comparte solo lectura y Google le manda el aviso. Solo el dueño ve esa pestaña.
- Desde el editor: `gcCompartir('slug', 'mail')`, `gcSincronizarLocal('slug')`, `gcEstado()`.
- Necesita el servicio avanzado **Google Calendar API** (identificador `Calendar`) para compartir.

## Ganchos

| Archivo | Qué |
|---|---|
| Horarios.gs | `hoManejar_` atiende `panel_gc_ver` / `panel_gc` (solo dueño) · `hoUi_` agrega `gcUi_` |
| Resto_Plus.gs | `RP_ACC.salon_calendario` (solo dueño, con historial) · `rpPanel_` agrega `gcPanelResto_` |

## Pruebas

`node pruebas/calendario/gc.test.js`: 37 pruebas con planillas y calendario ficticios.
