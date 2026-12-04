# Bandeja de mensajes (4/12/2026)

Archivo nuevo `Bandeja.gs` (prefijo `bj`). Ganchos, todos dentro de `Controles_Bot.gs` y con `typeof` (sin Bandeja.gs todo sigue igual):

- `cbTrasBot_`: `bjTrasBot_(acc, b, r)` anota cada mensaje que llega (bot_local), lo que contesta el bot (`bot_bandeja`, lo manda n8n) y atiende `bot_bandeja_tomar` (n8n busca el mensaje que escribió el dueño).
- `cbSalon_` (restaurantes) y `cbManejarTurnos_` (turnos): ops `bandeja_*` van a `bjApi_` sin lock (no traba al bot mientras sale un mensaje).
- `cbPanelResto_` y `cbPanelTurnos_`: `bjPanel_('resto'|'turnos')` agrega el botón **Mensajes** con contador.
- Pestaña Conversaciones del modal del bot: "Ver la charla" abre la bandeja.

Pestaña `Bot_Mensajes` en cada planilla (se crea sola). Limpieza diaria de lo que tiene más de 35 días: correr `bjInstalar` una vez.

n8n (`n8n/bandeja_parche.js`): nodo "Anotar en bandeja" en el bot y workflow `Nodelico_Bandeja_Enviar` (webhook `bandeja-enviar`).

Pruebas: `node pruebas/bandeja/bandeja.test.js` (datos ficticios) y `node pruebas/bandeja/ui.js /carpeta` (capturas).
