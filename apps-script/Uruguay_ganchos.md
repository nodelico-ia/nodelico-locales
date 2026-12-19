# Uruguay: teléfonos (Uruguay_ganchos.json)

Para que un local de Uruguay funcione igual que uno argentino. Uruguay tiene la misma hora que Buenos Aires (UTC-3, sin horario de verano), usa "$" para sus pesos y habla de vos, así que lo único que hacía falta tocar son los teléfonos.

- Un número uruguayo se escribe `099 123 456` (o `99 123 456`). Antes quedaba mal guardado o daba error ("con código de área, sin 0 ni 15"). Ahora pasa a `59899123456`, que es como lo usa WhatsApp.
- Los números argentinos quedan exactamente igual que antes (10 dígitos → 549…; con 54 o 549 adelante, igual).
- 17 ganchos en 11 archivos: Alta, Clases, Bot, Reserva_Mesa, Turnos_Local (página de turnos y panel), Pagina_Local (página del local, tarjeta, opiniones, reservas y pedidos cargados a mano), Canchas, Lavadero, Panel_Pro, Controles_Bot y Cobros_MP.

## Pruebas

`node pruebas/uruguay/tel.test.js` (45 casos, uruguayos y argentinos). Las pruebas que usan `_vivo` (acceso, agenda, caja, controles del bot, delivery, historial, horarios, informe mensual, proteger datos) siguen pasando con los ganchos aplicados.

## Pasar a producción

1. En el editor de Apps Script de Nodelico_Setup_Fase1, recargar la página justo antes (otros hilos lo editan).
2. Aplicar los ganchos a los 11 archivos (cada "antes" aparece una sola vez) y guardar enseguida.
3. Implementar → Administrar implementaciones → nueva versión de la implementación web.
4. Copiar los archivos del editor a `apps-script/_vivo` (ver `_vivo/actualizar.py`) y re-pegar el Worker (`node cloudflare/motor/construir.js`), porque el Worker tiene copia de Alta, Bot y Canchas.
5. Probar con un número ficticio uruguayo en la página de turnos de una demo.

## Lo que falta para México, Colombia o Chile (más adelante)

Ahí sí cambia la hora (UTC-6/-5/-4 o -3), el trato (tú) y la moneda: hace falta un dato "país" por local que el código lea en lugar de `America/Argentina/Buenos_Aires`. Ver el análisis en https://claude.ai/artifact/14iVFovQc2X2EwsHwzeBCH
