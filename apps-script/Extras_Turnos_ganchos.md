# Ganchos de Extras_Turnos.gs (2/12/2026)

- Bot.gs · botContextoResto_: `xtBotResto_(ss, cfg, lineas)` antes del `return` (promos y seña de reservas).
- Bot.gs · botContextoTurnos_: `xtBotContexto_(ss, D, lineas)` antes del `return` (seña, consentimiento, packs/abonos, gift cards, fila).
- Bot.gs · botDisponible_: devuelve `sena` y `requiere_consentimiento`.
- Bot.gs · botTurno_: pasa `consentimiento: xtConsBot_(b)` y devuelve `xtBotTurno_(r, D, serv)`.
- Belleza.gs · beSenaServ_(r, cfg): seña automática por duración (`sena_desde_min` + `sena_auto`).
- Belleza.gs · beManejar_: primero `xtManejar_` (páginas ?fila=1, ?fila=panel&k=, ?dup=1&k= y acciones xt_*).
- Belleza.gs · BE_CFG_FILAS: filas nuevas sena_desde_min, sena_auto, fila_activa, fila_min_persona, fila_max.
- Belleza.gs · beFilas_/beHtmlRegalos_: fila "Fila sin turno" y textos de abonos en barberías y canchas.
- Turnos_Local.gs · tuDatos_: `beSenaServ_(r, cfg)`.
- Turnos_Local.gs · tuHtmlPanel_: `xtPanelUi_(D, L, k)` después de `caPanelUi_` (botones Fila y Repetidos).
