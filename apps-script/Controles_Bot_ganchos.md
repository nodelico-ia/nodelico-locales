# Ganchos de Controles_Bot.gs (3/12/2026)

Todos con `typeof`, así que sin Controles_Bot.gs todo sigue igual. El texto exacto (antes → después) está en `Controles_Bot_ganchos.json`.

- **Bot.gs · botInterceptar_**: después de `botCanalDespues_`, `cbTrasBot_(acc, b, r)` (pausa de todo el local, registro en Bot_Actividad, Origen del pedido, acción `bot_salud`).
- **Turnos_Local.gs · tuManejar_**: después de `cjManejar_`, `cbManejarTurnos_` (acción `panel_bot`; profesionales no).
- **Turnos_Local.gs · panel**: antes de `</body>`, `cbPanelTurnos_(D, L, k)` (botón "Bot WhatsApp").
- **Pagina_Local.gs · panel de restaurantes**: envuelve la salida con `cbPanelResto_(html, V, L)` (menú "Bot de WhatsApp" y botón Cancelar en Pedidos).
- Restaurantes: acción `salon_bot` registrada en `RP_ACC` y `EX_ACCIONES` (permisos de `rpPuede_`: dueño y encargado).

Activadores (los crea `cbInstalar`, ya corrido el 3/12): `cbReportesDelMes` (día 1, 9 h) y `cbVigilar` (cada 30 min, mail si n8n no contesta).
n8n: workflow `Nodelico_Alertas_Bot` (s5OATj0Za7ukcA8q) es el Error Workflow del bot y cada 15 min llama a `bot_salud` → Telegram a Facu.
Pruebas: `GS=<carpeta con los .gs y ganchos aplicados> node pruebas/controles_bot/cb.test.js` y `node pruebas/controles_bot/ui.js`.
