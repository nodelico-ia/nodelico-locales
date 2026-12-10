# Turnos en Google Calendar (7/12/2026)

Archivo: `Calendario.gs` (prefijo `gc`) en el proyecto Apps Script Nodelico_Setup_Fase1. Vale para todos los planes y rubros.

- Cada local tiene su calendario **"Turnos · <local>"** en la cuenta de Nodelico (oculto en la vista de Nodelico).
- `gcSincronizar` corre cada 10 minutos (activador de `gcInstalar()`) y deja el calendario igual a la planilla:
  Por aviso (10/12): cada 10 minutos solo mira los locales que recibieron un pedido que escribe (`gcAnotar_` en doPost/doGet, marca `gcs_<slug>` en caché 6 h). La vuelta completa (cambios a mano en la planilla, cambio de día) va cada `GC_COMPLETA` = 60 minutos.
  - **Turnos** (peluquería, estética, barbería, canchas, sesiones): un evento por turno. Seña pendiente = ⏳ amarillo, llegó = ✓ verde, no vino = ✗ gris.
  - **Reservas** (gastronomía): un evento por reserva, con la duración `reserva_duracion_min` (90 si no hay).
  - **Inscripciones** (clases): un evento por clase con anotados ("Yoga · 5/12 anotados") y la lista de nombres.
  - Nuevo → se crea; cambio → se actualiza; cancelado o seña vencida → se borra. No importa si entró por la página, el bot, el panel o la planilla.
  - Ventana: 7 días atrás a 120 adelante. Solo toca los eventos que creó (etiqueta `nid`); lo que el dueño agregue a mano queda.
  - Si la planilla de un local no cambió, no toca el calendario (huella por local). Hasta 250 cambios por local por vuelta; el resto sigue en la próxima.
- **El dueño lo ve en su Google Calendar**: en el panel, pestaña **Calendario** (turnos, canchas, clases) o la tarjeta arriba de **Reservas** (restaurantes), escribe su Gmail y toca Conectar. Se comparte solo lectura y Google le manda el aviso. Solo el dueño ve esa pestaña.
- **Cada profesional ve sus turnos** (10/12): si la persona tiene **Mail** en Profesionales, se le arma un calendario "Turnos · <persona> · <local>" con solo sus turnos (o sus clases), compartido solo lectura (Google le manda el mail). El mail se carga en el alta (opcional, por persona), en Horarios (campo "Mail de Google") o en la pestaña Calendario ("Cada persona, con sus turnos en su celular"). Cambia el mail → se le saca al viejo y se comparte al nuevo. Se renombra → mismo calendario. Sin mail → se le quita el acceso y se borra su calendario. Canchas y lavaderos no lo muestran. Estado en `GC_E_<slug>.p`.
- Desde el editor: `gcCompartir('slug', 'mail')`, `gcSincronizarLocal('slug')`, `gcEstado()`.
- Necesita el servicio avanzado **Google Calendar API** (identificador `Calendar`) para compartir.

## Ganchos

| Archivo | Qué |
|---|---|
| Horarios.gs | `hoManejar_` atiende `panel_gc_ver` / `panel_gc` (solo dueño) · `hoUi_` agrega `gcUi_` |
| Horarios.gs | campo Mail en la tarjeta de cada persona (`hoVer_`/`hoProfe_` usan `gcColMail_`) |
| Alta.gs | `profes` lleva `m` (mail) y después de `alFilas_(…'Profesionales'…)` llama `gcAltaMails_` |
| Resto_Plus.gs | `RP_ACC.salon_calendario` (solo dueño, con historial) · `rpPanel_` agrega `gcPanelResto_` |

## Pruebas

`node pruebas/calendario/gc.test.js`, capturas `node pruebas/calendario/ui.js /tmp/gc`: 64 pruebas con planillas y calendario ficticios.
