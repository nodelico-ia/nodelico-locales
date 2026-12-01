# Plantillas de WhatsApp para el Nivel 3 (Reactivador)

Hay que cargarlas en Meta (WhatsApp Manager › Plantillas de mensajes) y esperar la aprobación.
Categoría: **Marketing** (Meta no acepta reactivación como "Utilidad"). Idioma: **Español (ARG)** `es_AR`.
Cada mensaje de marketing se cobra aparte (en Argentina, unos USD 0,06 por mensaje); lo paga el local.

## nodelico_seguimiento
Variables: {{1}} nombre, {{2}} local, {{3}} qué consultó.

> Hola {{1}}, cómo va? Te escribo de {{2}} por tu consulta de {{3}}. Si querés, te paso los horarios libres de esta semana y te guardo uno. Si no querés que te escribamos, respondé BAJA.

Ejemplo para Meta: Rocío · Salvia Estética · depilación láser piernas completas

## nodelico_volver (locales de turnos)
Variables: {{1}} nombre, {{2}} días, {{3}} servicio, {{4}} local.

> Hola {{1}}! Ya pasaron {{2}} días desde tu {{3}} en {{4}}. Si querés repetirlo, contestá este mensaje y te paso los horarios libres. Si no querés más recordatorios, respondé BAJA.

Ejemplo para Meta: Ana · 35 · limpieza facial · Salvia Estética

## nodelico_volver_pedido (restaurantes y locales de pedidos)
Variables: {{1}} nombre, {{2}} local.

> Hola {{1}}! Hace un tiempo que no te vemos por {{2}}. Si se te antoja, contestá este mensaje y te tomamos el pedido o la reserva. Si no querés más mensajes, respondé BAJA.

Ejemplo para Meta: Lucía · Cantina La Esquina

## Cuando estén aprobadas
En n8n, workflow **Nodelico_Reactivador (Nivel 3)**, nodo **Preparar**: cambiar `ENVIAR_DE_VERDAD = false` a `true`.
