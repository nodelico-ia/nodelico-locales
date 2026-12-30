// Demos por plan: un local ficticio por plan o agregado, con lo que trae y una guía corta para venderlo.
// Las vistas son: la página real del local (iframe), capturas del panel y charlas de WhatsApp de ejemplo.
(function () {
  var IMG = 'demos/img/';

  var D = {
    pagina: {
      local: 'Tijera Zurda', rubro: 'Peluquería · Palermo', color: '#7A4E5E', letra: 'T',
      plan: 'Plan Página · por mes',
      resumen: 'La página del local con turnos online y un panel en el celular del dueño. El cliente se atiende solo desde la página, a cualquier hora.',
      items: [
        { t: 'Página propia (tijera-zurda.nodelico.com) que se abre con un QR' },
        { t: 'Servicios o carta con precios, fotos y PDF' },
        { t: 'Turnos o reservas online: cambiar, cancelar y lista de espera' },
        { t: 'Pedidos para retirar o delivery, con envío calculado por km' },
        { t: 'Seña o cobro con link de Mercado Pago' },
        { t: 'Promos, opiniones con link a Google y tarjeta de puntos' },
        { t: 'Base de clientes y panel en el celular del dueño' },
        { t: 'Asistente del panel (cambia precios y bloquea horarios escribiendo) y ficha de cada cliente, en peluquería, estética, canchas y lavaderos' }
      ],
      guia: {
        quien: 'Locales que hoy toman turnos o pedidos por teléfono o Instagram y todavía no quieren un bot. Es la entrada más barata y después se sube de plan sin cambiar nada.',
        dif: 'Es la base de todos los planes. Lo que la diferencia de los niveles: no contesta WhatsApp. Si el cliente escribe, contesta el dueño.',
        mostrar: [
          { t: 'Sacá un turno en la página, como si fueras cliente.', v: 'pagina' },
          { t: 'Mostrá que el turno aparece al toque en el panel, con lo que facturó el mes.', v: 'panel' },
          { t: 'Mostrá el link para cambiar o cancelar: menos llamadas y menos ausentes.', v: 'turno' }
        ],
        frase: 'Tus clientes sacan turno solos a las 11 de la noche, y vos lo ves en el celular a la mañana.'
      },
      vistas: [
        { id: 'pagina', n: 'Página del local', tipo: 'iframe', src: 'index.html?l=tijera-zurda', nota: 'Es la página real de la demo. Podés sacar un turno de prueba.' },
        { id: 'panel', n: 'Panel del dueño', tipo: 'carrusel', url: 'tijera-zurda.nodelico.com/panel', fotos: [
          { f: 'pagina-agenda', t: 'Agenda del día', s: 'Cada turno con servicio, precio y de dónde vino. Marca si llegó o no vino.' },
          { f: 'pagina-clientes', t: 'Clientes y para volver a llamar', s: 'El panel avisa quién debería volver. En este plan el dueño le escribe a mano con un toque.' },
          { f: 'pagina-numeros', t: 'Números del mes', s: 'Facturado, ticket promedio, ausentes y comisión por profesional.' },
          { f: 'crm-asistente', t: 'Asistente del panel', s: 'El dueño escribe "subí 10% todo" y le muestra cómo queda antes de hacerlo.' },
          { f: 'crm-ficha', t: 'Ficha de cada cliente', s: 'Notas, alergias, cumpleaños y lo que se hizo en cada visita.' }
        ] },
        { id: 'turno', n: 'Turno paso a paso', tipo: 'telfotos', fotos: [
          { f: 'pagina-turno', t: 'Elige día y hora', s: 'Solo ve los horarios libres de verdad.' },
          { f: 'pagina-link', t: 'Su link para cambiar o cancelar', s: 'Sin llamar al local, hasta las horas antes que el dueño elija.' }
        ] }
      ]
    },

    n1: {
      local: 'Pizzería Atilio', rubro: 'Pizzería y delivery · Villa Crespo', color: '#B3261E', letra: 'P',
      plan: 'Nivel 1 · Recepcionista IA · por mes',
      resumen: 'Un bot que contesta el WhatsApp del local las 24 horas, como lo haría una persona del mostrador.',
      base: 'Todo lo del Plan Página, más:',
      items: [
        { t: 'Bot en el WhatsApp del local (y en Instagram) las 24 horas', nuevo: 1 },
        { t: 'Contesta precios, horarios, zonas de envío y preguntas frecuentes', nuevo: 1 },
        { t: 'Toma pedidos, reservas y turnos por chat y los carga solo en el panel', nuevo: 1 },
        { t: 'Escribe como una persona: con pausas, sin menús de robot', nuevo: 1 },
        { t: 'Ante un reclamo o un enojo deja de contestar y avisa al dueño', nuevo: 1 },
        { t: 'Conectamos el número del local a Meta (incluido)', nuevo: 1 }
      ],
      guia: {
        quien: 'Locales que pierden pedidos o consultas porque nadie contesta rápido: de noche, en la hora pico o el domingo.',
        dif: 'El Plan Página espera a que el cliente entre a la página. El Nivel 1 lo atiende en el WhatsApp, donde el cliente ya está escribiendo.',
        mostrar: [
          { t: 'Pedido por WhatsApp: fijate que el total sale de los precios reales de la carta.', v: 'pedido' },
          { t: 'Reclamo: el bot no discute, le pasa la charla al dueño y le avisa.', v: 'reclamo' },
          { t: 'Preguntale cuántos mensajes le quedan sin contestar un sábado a la noche.', v: null }
        ],
        frase: 'Cada mensaje que contestás tarde es un pedido que se va a la pizzería de al lado.'
      },
      vistas: [
        { id: 'pedido', n: 'Pedido por WhatsApp', tipo: 'chat', titulo: 'Pizzería Atilio', sub: 'en línea', nota: 'Ejemplo armado con el bot real. En el WhatsApp de verdad contesta con pausas de persona, entre 15 y 40 segundos.', guion: [
          { s: 'Sábado' },
          { c: 'hola! siguen abiertos? llegan a villa crespo?', h: '23:12' },
          { b: 'Hola! Sí, la cocina está abierta hasta las 00:30. A Villa Crespo llegamos, el envío sale $1.800', h: '23:12' },
          { c: 'dale. una muzza grande y media docena de empanadas de carne', h: '23:13' },
          { b: 'Perfecto. Muzza grande $12.500 + 6 empanadas de carne $10.800 + envío $1.800.\nTotal $25.100. A qué dirección te lo mando y a nombre de quién?', h: '23:13' },
          { c: 'thames 1234 3B, a nombre de lucía. pago en efectivo', h: '23:14' },
          { b: 'Listo Lucía, ya está anotado. Sale en unos 40 minutos, te aviso cuando va en camino', h: '23:14' },
          { sys: 'Pedido nuevo en el panel · Delivery · $25.100' }
        ] },
        { id: 'reclamo', n: 'Reclamo derivado', tipo: 'chat', titulo: 'Pizzería Atilio', sub: 'en línea', nota: 'Las palabras que activan el aviso (reclamo, devolución, hablar con alguien) las elige el dueño en su planilla.', guion: [
          { s: 'Domingo' },
          { c: 'el pedido de ayer llegó frío y una hora tarde. no está bien', h: '12:40' },
          { b: 'Uh, perdoná Martín. Ya le paso tu mensaje a Javier, el encargado, que te escribe en un rato', h: '12:40' },
          { sys: 'El bot dejó de contestar en esta charla' },
          { s: 'Mientras tanto, en el celular del dueño', fuerte: 1 },
          { aviso: 1, t: 'Aviso para el encargado', q: 'el pedido de ayer llegó frío y una hora tarde. no está bien', quien: 'Martín · 11 5555-0142 · cliente desde agosto, 6 pedidos', bot: ['Escribirle', 'Retomar bot'] }
        ] },
        { id: 'pagina', n: 'Página del local', tipo: 'iframe', src: 'index.html?l=pizzeria-atilio', nota: 'La página sigue estando: el bot manda este link cuando alguien quiere ver la carta con fotos.' }
      ]
    },

    n2: {
      local: 'Gualtieri Barber Club', rubro: 'Barbería · Almagro', color: '#8A6A3B', letra: 'G',
      plan: 'Nivel 2 · Agendador y CRM · por mes',
      resumen: 'El bot ya no solo contesta: también escribe primero para recordar el turno, y el local conoce a cada cliente.',
      base: 'Todo lo del Nivel 1, más:',
      items: [
        { t: 'Recordatorio por WhatsApp 24 h antes, para confirmar o cambiar', nuevo: 1 },
        { t: 'En restaurantes: aviso de "tu pedido está listo" o "va en camino"', nuevo: 1 },
        { t: 'Ficha de cada cliente: qué se hizo, notas, alergias y cumpleaños', nuevo: 1 },
        { t: 'Cumpleaños de la semana y quién debería volver, en el panel', nuevo: 1 },
        { t: 'Asistente del panel: "subí 10% todo" y lo hace', nuevo: 1 }
      ],
      guia: {
        quien: 'Locales de turnos donde cada ausencia es plata perdida: barberías, estética, consultorios, canchas. También restaurantes con mucho retiro y delivery.',
        dif: 'El Nivel 1 contesta cuando el cliente escribe. El Nivel 2 escribe primero: recuerda el turno el día anterior y guarda la historia de cada cliente.',
        mostrar: [
          { t: 'Turno por WhatsApp y, al día siguiente, el recordatorio que sale solo.', v: 'chat' },
          { t: 'La ficha: cómo le cortaron la última vez, sin preguntarle.', v: 'panel' },
          { t: 'El asistente: subir todos los precios con un mensaje.', v: 'panel', foto: 2 }
        ],
        frase: 'Si el recordatorio te salva dos ausencias por semana, el plan se paga solo.'
      },
      vistas: [
        { id: 'chat', n: 'Turno y recordatorio', tipo: 'chat', titulo: 'Gualtieri Barber Club', sub: 'en línea', nota: 'El recordatorio sale solo el día anterior, a la hora del turno.', guion: [
          { s: 'Jueves 4/12' },
          { c: 'buenas, tenés para corte y barba el sábado?', h: '19:05' },
          { b: 'Hola! El sábado tengo con Tincho a las 10:30 o a las 12, y con Leo a las 11:15. Corte y barba sale $21.000', h: '19:05' },
          { c: '10:30 con tincho', h: '19:06' },
          { b: 'Listo Pablo, te anoté el sábado 6/12 a las 10:30 con Tincho. Si necesitás cambiarlo, desde acá: gualtieri-barber.nodelico.com/t/4F2K', h: '19:06' },
          { s: 'Viernes 5/12 · 24 h antes, sin que nadie haga nada', fuerte: 1 },
          { b: 'Hola Pablo, te recuerdo tu turno de mañana sábado a las 10:30 con Tincho (corte y barba). Contestá SÍ para confirmar o CAMBIAR si no llegás', h: '10:30', auto: 'Recordatorio automático' },
          { c: 'sí', h: '10:41' },
          { b: 'Genial, te esperamos', h: '10:41' },
          { sys: 'Turno confirmado en la agenda' }
        ] },
        { id: 'panel', n: 'Fichas y asistente', tipo: 'carrusel', url: 'gualtieri-barber.nodelico.com/panel', fotos: [
          { f: 'crm-ficha', t: 'Ficha técnica del corte', s: 'Máquina, degradé, barba y productos. El próximo barbero sabe qué hacer.' },
          { f: 'crm-cumple', t: 'Cumpleaños y para volver a llamar', s: 'Quién cumple esta semana y quién ya debería haber vuelto.' },
          { f: 'crm-asistente', t: 'Asistente del panel', s: 'El dueño escribe "subí 10% todo" y el asistente le muestra cómo queda antes de hacerlo.' },
          { f: 'crm-agenda', t: 'Agenda con ficha', s: 'Desde cada turno se abre la ficha del cliente.' }
        ] },
        { id: 'pagina', n: 'Página del local', tipo: 'iframe', src: 'index.html?l=gualtieri-barber', nota: 'Diseño propio para barberías.' }
      ]
    },

    n3: {
      local: 'Ofelia Estética', rubro: 'Estética y depilación · Belgrano', color: '#6E8B74', letra: 'O',
      plan: 'Nivel 3 · Reactivador · por mes',
      resumen: 'El bot va a buscar las ventas que se estaban perdiendo: a quien preguntó y no reservó, y a quien dejó de venir.',
      base: 'Todo lo del Nivel 2, más:',
      items: [
        { t: 'Seguimiento a las 48 h a quien preguntó precio y no reservó', nuevo: 1 },
        { t: 'Mensaje a clientes que no vuelven hace 30 días (o lo que dure cada servicio)', nuevo: 1 },
        { t: 'Ofrece horarios libres reales y reserva en la misma charla', nuevo: 1 },
        { t: 'Cada mensaje trae baja fácil: con "BAJA" no se le escribe más', nuevo: 1 },
        { t: 'Lista del día en el panel: a quién se escribió y quién volvió', nuevo: 1 }
      ],
      guia: {
        quien: 'Locales con clientes que vuelven cada tanto (estética, peluquería, canchas, delivery) y que ya tienen una base de clientes armada.',
        dif: 'El Nivel 2 cuida los turnos que ya existen. El Nivel 3 crea turnos nuevos: vuelve a escribirle a quien se enfrió.',
        mostrar: [
          { t: 'Seguimiento: preguntó el precio, no reservó, y a las 48 h el bot le ofrece horarios.', v: 'seguimiento' },
          { t: 'Clienta que no vuelve: el bot la invita con un horario concreto.', v: 'vuelve' },
          { t: 'La lista del día: cuántas volvieron este mes y cuánto facturaron.', v: 'lista' }
        ],
        frase: 'Es más barato que vuelva una clienta que ya tenés que conseguir una nueva.'
      },
      vistas: [
        { id: 'seguimiento', n: 'Seguimiento 48 h', tipo: 'chat', titulo: 'Ofelia Estética', sub: 'en línea', nota: 'Si la clienta reserva antes de las 48 h, no se le escribe. Fuera de las 24 h de la última charla, WhatsApp pide usar un mensaje aprobado por Meta.', guion: [
          { s: 'Miércoles 3/12' },
          { c: 'hola! cuánto sale depilación láser piernas completas?', h: '18:22' },
          { b: 'Hola! Piernas completas sale $38.000 la sesión. Con el pack de 6 queda en $34.000 cada una. Lo hace Caro, de martes a sábado', h: '18:23' },
          { c: 'buenísimo, lo veo y te aviso', h: '18:25' },
          { s: 'Viernes 5/12 · 48 h después, no reservó', fuerte: 1 },
          { b: 'Hola Rocío, cómo va? Te escribo por la depilación láser que consultaste. Esta semana Caro tiene lugar el sábado a las 11 o el martes a las 17. Te guardo alguno?\n\nSi no querés que te escribamos, respondé BAJA', h: '18:25', auto: 'Seguimiento automático' },
          { c: 'dale el sábado a las 11', h: '18:40' },
          { b: 'Hecho, te anoté el sábado 6/12 a las 11 con Caro', h: '18:40' },
          { sys: 'Volvió por seguimiento · $38.000' }
        ] },
        { id: 'vuelve', n: 'Clienta que no vuelve', tipo: 'chat', titulo: 'Ofelia Estética', sub: 'en línea', nota: 'Los días los define cada servicio en la planilla: una limpieza facial cada 30 días, uñas cada 21.', guion: [
          { s: 'Su última limpieza facial fue hace 35 días', fuerte: 1 },
          { b: 'Hola Ana! Ya pasó un mes de tu limpieza facial con Sofi. Si querés repetirla, esta semana hay lugar el jueves a las 16 o el viernes a las 10:30\n\nSi no querés más recordatorios, respondé BAJA', h: '11:00', auto: 'Invitación a volver' },
          { c: 'jueves 16 me viene genial', h: '11:24' },
          { b: 'Listo Ana, jueves 11/12 a las 16 con Sofi. Te espero', h: '11:24' },
          { sys: 'Volvió por invitación · $26.000' },
          { s: 'Otra clienta, el mismo día' },
          { b: 'Hola Lucía! Pasaron 5 semanas de tu esmaltado semipermanente con Vale. Esta semana hay lugar el miércoles a las 15. Te lo guardo?\n\nSi no querés más recordatorios, respondé BAJA', h: '11:00', auto: 'Invitación a volver' },
          { c: 'BAJA', h: '13:02' },
          { b: 'Listo, no te escribimos más. Cuando quieras, acá estamos', h: '13:02' },
          { sys: 'Baja anotada · no se le vuelve a escribir' }
        ] },
        { id: 'lista', n: 'Lista del día', tipo: 'lista', nota: 'El dueño ve esta lista en la pestaña Reactivador de su planilla. Los mensajes salen solos a la mañana, con tope diario, y quien pidió la baja nunca recibe nada.' },
        { id: 'pagina', n: 'Página del local', tipo: 'iframe', src: 'index.html?l=ofelia-estetica', nota: 'Diseño propio para estética.' }
      ]
    },

    salon: {
      local: 'Cantina Pirovano', rubro: 'Restaurante con salón · San Telmo', color: '#C8553D', letra: 'P',
      plan: 'Gestión del salón · incluida en la lista de gastronomía con mesas',
      resumen: 'Para restaurantes con mesas y personal. Ordena lo de adentro: pedidos desde la mesa, cocina, caja y costos. Viene en todos los planes de gastronomía con salón (desde $ 75.000 por mes).',
      base: 'Incluida en cualquier plan de gastronomía con salón:',
      items: [
        { t: 'Pedido desde la mesa con el QR, sin esperar al mozo', nuevo: 1 },
        { t: 'Pantalla de cocina con tiempos de cada pedido', nuevo: 1 },
        { t: 'Mesas abiertas, reservadas y por cobrar', nuevo: 1 },
        { t: 'Caja con arqueo y ventas por medio de pago', nuevo: 1 },
        { t: 'Costo y margen de cada plato, y stock de ingredientes', nuevo: 1 },
        { t: 'Accesos para mozo, cocina y encargado, con permisos', nuevo: 1 }
      ],
      guia: {
        quien: 'Restaurantes, bares y cafés con mesas y empleados. No le sirve a un delivery sin salón ni a un local de turnos.',
        dif: 'Los planes atienden al cliente de afuera (página, WhatsApp, recordatorios). Este agregado ordena el salón: mesas, cocina, caja y cuánto gana con cada plato.',
        mostrar: [
          { t: 'El cliente pide desde la mesa con el QR.', v: 'mesa' },
          { t: 'El pedido cae en la pantalla de cocina, con tiempos.', v: 'panel', foto: 1 },
          { t: 'Costos: cuánto le deja cada plato. Ahí se suele cerrar.', v: 'panel', foto: 3 }
        ],
        frase: 'Sabés cuánto vendiste y cuánto ganaste antes de bajar la persiana.'
      },
      vistas: [
        { id: 'mesa', n: 'Pedido desde la mesa', tipo: 'telfotos', fotos: [
          { f: 'salon-mesa-carta', t: 'La carta en la mesa', s: 'Escanea el QR de su mesa y ve la carta con fotos.' },
          { f: 'salon-mesa-pedido', t: 'Pedido enviado', s: 'El pedido va directo a la cocina con el número de mesa.' }
        ] },
        { id: 'panel', n: 'Panel del salón', tipo: 'carrusel', url: 'cantina-pirovano.nodelico.com/panel', fotos: [
          { f: 'salon-inicio', t: 'Inicio', s: 'Lo vendido hoy, ventas por hora, qué atender ahora y lo más pedido.' },
          { f: 'salon-cocina', t: 'Pantalla de cocina', s: 'Para hacer, en preparación y listo, con minutos de cada pedido.' },
          { f: 'salon-mesas', t: 'Mesas', s: 'Cuáles están libres, abiertas o reservadas.' },
          { f: 'salon-costos', t: 'Costos y margen', s: 'Con la receta de cada plato calcula costo, ganancia y margen.' },
          { f: 'salon-equipo', t: 'Equipo y permisos', s: 'El dueño elige qué ve cada encargado. Mozo y cocina ven solo lo suyo.' }
        ] },
        { id: 'mozo', n: 'Celular del mozo', tipo: 'telfotos', fotos: [
          { f: 'salon-mozo', t: 'Vista del mozo', s: 'Toma el pedido en la mesa desde su celular.' }
        ] }
      ]
    },

    inmo: {
      local: 'Larrañaga Propiedades', rubro: 'Inmobiliaria · Belgrano y Núñez', color: '#1F5C4D', letra: 'L',
      plan: 'Rubro inmobiliarias · Inmobiliaria completa · por mes',
      resumen: 'Atiende las consultas de venta y alquiler por WhatsApp, califica al interesado y agenda la visita. Además administra los alquileres: cobros, ajustes, servicios, reclamos y actas.',
      base: 'En un solo sistema:',
      items: [
        { t: 'Catálogo de venta y alquiler con ficha y fotos de cada propiedad (sin la dirección exacta)', nuevo: 1 },
        { t: 'Bot que reconoce la propiedad, pide garantía, ingresos, mascotas o forma de pago, y agenda la visita', nuevo: 1 },
        { t: 'Interesados con embudo, origen (Zonaprop, Argenprop, Instagram) y la charla completa', nuevo: 1 },
        { t: 'Cruce: a quién le sirve cada propiedad nueva, y opinión después de la visita', nuevo: 1 },
        { t: 'Informe al dueño con consultas, visitas, ofertas y opiniones, listo para WhatsApp', nuevo: 1 },
        { t: 'Cobros con recibo y recargo, ajustes por ICL o IPC del BCRA y aviso de fin de contrato', nuevo: 1 },
        { t: 'Servicios de cada propiedad, facturas leídas del mail y comprobantes revisados con IA', nuevo: 1 },
        { t: 'Portal del inquilino y del propietario, reclamos, liquidaciones y actas con fotos', nuevo: 1 }
      ],
      guia: {
        quien: 'Inmobiliarias que venden y alquilan, y administraciones de alquileres de 10 a 250 contratos.',
        dif: 'Tokko, 2clics o Mapaprop publican en portales. Nodelico es la capa que contesta al toque por WhatsApp, califica y agenda, y además administra los contratos.',
        mostrar: [
          { t: 'La página: catálogo con filtros y la ficha de la casa de Villa Urquiza.', v: 'pagina' },
          { t: 'Consulta de alquiler: el bot pide los requisitos y agenda la visita.', v: 'alquiler' },
          { t: 'Consulta de venta y, después de la visita, la opinión que arma el informe al dueño.', v: 'venta' },
          { t: 'El inquilino: recordatorio de pago, "Ya pagué" y reclamo desde su portal.', v: 'inquilino' },
          { t: 'Después abrí el panel real: Interesados, Cartera, Cobros, Contratos y Actas.', v: null }
        ],
        frase: 'La consulta que entra a las 11 de la noche por Zonaprop ya tiene la visita agendada cuando llegás a la oficina.'
      },
      vistas: [
        { id: 'pagina', n: 'Página de la inmobiliaria', tipo: 'iframe', src: 'index.html?l=larranaga-propiedades', nota: 'Es la página real de la demo. Filtrá por venta o alquiler y abrí una ficha.' },
        { id: 'alquiler', n: 'Consulta de alquiler', tipo: 'chat', titulo: 'Larrañaga Propiedades', sub: 'en línea', nota: 'Ejemplo armado con los datos reales de la demo. En el WhatsApp de verdad contesta con pausas de persona.', guion: [
          { s: 'Domingo' },
          { c: 'Hola! vi en zonaprop el 2 ambientes de belgrano, sigue disponible?', h: '22:47' },
          { b: 'Hola! Sí, sigue disponible. Es un 2 ambientes contrafrente de 50 m² con balcón aterrazado, a 3 cuadras de Cabildo. Alquiler $620.000 + $90.000 de expensas. Las fotos: larranaga-propiedades.nodelico.com/#p=P04\nPara coordinar la visita contame: qué garantía tenés (propietaria o seguro de caución), si tenés ingresos demostrables, cuántos van a vivir, si tenés mascotas y para cuándo te querés mudar', h: '22:47' },
          { c: 'seguro de caución, trabajo en relación de dependencia. somos 2 y tenemos un gato. me quiero mudar en enero', h: '22:50' },
          { b: 'Perfecto, el depto acepta mascotas. Para verlo tengo el martes a las 11 o a las 17:30, o el miércoles a las 10. Cuál te queda mejor?', h: '22:50' },
          { c: 'martes 11', h: '22:51' },
          { b: 'Listo Valentina, te anoté el martes a las 11 con Martín. La dirección exacta te la paso por acá el lunes. Si no podés venir, avisame', h: '22:51' },
          { sys: 'Interesada nueva en el panel · Zonaprop · Calificada · Visita agendada' }
        ] },
        { id: 'venta', n: 'Consulta de venta y opinión', tipo: 'chat', titulo: 'Larrañaga Propiedades', sub: 'en línea', nota: 'El pedido de opinión se manda con un toque desde el panel. Lo que contesta va al informe del dueño.', guion: [
          { s: 'Jueves' },
          { c: 'buenas, me interesa el semipiso de núñez. es apto crédito?', h: '11:40' },
          { b: 'Hola! Sí, es apto crédito. Son 118 m² con 3 dormitorios (uno en suite), cochera fija y vista al río. U$S 289.000. Fotos: larranaga-propiedades.nodelico.com/#p=P08\nCómo pensás pagarlo, contado o con crédito hipotecario? Necesitás vender otra propiedad antes?', h: '11:41' },
          { c: 'con crédito, no tenemos que vender nada', h: '11:43' },
          { b: 'Genial. Te puedo mostrar el semipiso el sábado a las 10:30 o el lunes a las 17:30', h: '11:43' },
          { c: 'el lunes', h: '11:44' },
          { b: 'Listo Martín, quedó el lunes a las 17:30 con Sofía', h: '11:44' },
          { s: 'Martes, después de la visita', fuerte: 1 },
          { b: 'Hola Martín, gracias por venir a ver el semipiso de Núñez. Nos contás en un minuto qué te pareció? larranaga-propiedades.nodelico.com/#opinion', h: '10:05', auto: 'Enviado desde el panel' },
          { sys: 'Martín puso 4 de 5 · "Me interesa, tengo dudas" · queda en el informe al dueño' }
        ] },
        { id: 'inquilino', n: 'Inquilino y cobros', tipo: 'chat', titulo: 'Larrañaga Propiedades', sub: 'en línea', nota: 'El recordatorio sale con un toque desde Cobros. El inquilino entra a su portal con el link, sin usuario ni contraseña.', guion: [
          { s: 'Día 12' },
          { b: 'Hola Tomás, te recuerdo el alquiler de diciembre de Av. Inventada 900 7° A: $550.000 (vencía el 10, lleva recargo de 0,5% por día). Podés pagar y avisar desde tu portal: larranaga-propiedades.nodelico.com/#inquilino', h: '10:00', auto: 'Enviado desde Cobros' },
          { sys: 'Tomás toca "Ya pagué" en el portal → el cobro queda Informado y la inmobiliaria emite el recibo R-00012' },
          { sys: 'Desde el mismo portal carga un reclamo: "Salta la térmica cuando uso el horno" → aparece en Reclamos' },
          { s: 'Mientras tanto, en el panel', fuerte: 1 },
          { aviso: 1, t: 'Contrato por terminar', q: 'Av. Inventada 900 7° A termina el mes que viene', quien: 'Tomás Ejemplo · dueño Jorge Medina', txt: 'También sale un mail a los 90 y a los 30 días. Desde acá le preguntás a cada uno si renueva.', bot: ['Avisar al dueño', 'Avisar al inquilino'] }
        ] }
      ]
    },

    web: {
      local: 'Almacén Bertoldi', rubro: 'Restaurante de autor · Chacarita', color: '#3F5A3A', letra: 'B',
      plan: 'Agregado · Web a medida · pago único',
      resumen: 'Una web con la marca del local y su propio dominio, conectada a sus reservas. Se paga una vez; después lleva mantenimiento.',
      base: 'Se suma a cualquier plan:',
      items: [
        { t: 'Diseño propio con la marca del local', nuevo: 1 },
        { t: 'Dominio propio (almacenbertoldi.com.ar), a nombre del local', nuevo: 1 },
        { t: 'Conectada a la carta y las reservas', nuevo: 1 },
        { t: 'Correo con su dominio (reservas@...)', nuevo: 1 },
        { t: 'Mantenimiento por mes después de entregada', nuevo: 1 }
      ],
      guia: {
        quien: 'Locales con una marca cuidada que quieren aparecer en Google con su propio nombre, o que hoy pagan una web en Wix o WordPress.',
        dif: 'Todos los planes ya traen una página (nombre.nodelico.com) con diseño de Nodelico. La web a medida es la marca del local, en su dominio y con las secciones que quiera.',
        mostrar: [
          { t: 'Almacén Bertoldi en el celular: así se ve una web a medida.', v: 'cel' },
          { t: 'La misma web en la computadora.', v: 'pc' },
          { t: 'Comparala con la página que ya viene en cualquier plan.', v: 'comparar' }
        ],
        frase: 'Tu web, con tu nombre y tu dominio, conectada a tus reservas.'
      },
      vistas: [
        { id: 'cel', n: 'En el celular', tipo: 'iframe', src: 'muestras/almacen-bertoldi/', nota: 'Muestra en vivo. La reserva no guarda nada.' },
        { id: 'pc', n: 'En la computadora', tipo: 'alta', url: 'almacenbertoldi.com.ar', f: 'web-escritorio', nota: 'Se puede bajar con la rueda del mouse o el dedo.' },
        { id: 'comparar', n: 'Página incluida, para comparar', tipo: 'iframe', src: 'index.html?l=cantina-pirovano', nota: 'Esta es la página que trae cualquier plan, con el diseño de Nodelico.' }
      ]
    }
  };

  var ORDEN = ['pagina', 'salon', 'web', 'n1', 'n2', 'n3', 'inmo'];
  var VIEJOS = { resto: 1, pelu: 1, barber: 1, estetica: 1, cancha: 1, clases: 1, vino: 1 };
  // En planes.html (versión para clientes) no hay guía de venta ni botón para mostrarla.
  var CLIENTE = document.body.classList.contains('cliente');
  var main = document.getElementById('demo'), actual = null, vistaActual = null, timers = [];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function limpiarTimers() { timers.forEach(clearTimeout); timers = []; }
  var quieto = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function izquierda(d) {
    var h = '<div class="col">';
    h += '<span class="plan-chip">' + (/^Nivel \d/.test(d.plan) ? 'Próximamente · ' : '') + esc(d.plan) + '</span>';
    h += '<div class="ficha-local"><div class="avatar" style="background:' + d.color + '">' + d.letra + '</div><div><h2>' + esc(d.local) + '</h2><p>' + esc(d.rubro) + '</p></div></div>';
    h += '<p class="resumen">' + esc(d.resumen) + '</p>';
    h += '<div class="incluye"><h3>Qué trae</h3>' + (d.base ? '<p class="base">' + esc(d.base) + '</p>' : '') + '<ul>';
    d.items.forEach(function (i) { h += '<li' + (i.nuevo && d.base && d.base.indexOf('Todo') === 0 ? ' class="nuevo"' : '') + '>' + esc(i.t) + '</li>'; });
    h += '</ul></div>';
    var g = d.guia;
    if (CLIENTE) return h + '<aside class="ideal"><h3>Ideal para</h3><p>' + esc(g.quien) + '</p><p class="frase">' + esc(g.frase) + '</p></aside></div>';
    h += '<aside class="guia"><div class="bloque"><h3>Para quién</h3><p>' + esc(g.quien) + '</p></div>';
    h += '<div class="bloque"><h3>Qué lo diferencia</h3><p class="dif">' + esc(g.dif) + '</p></div>';
    h += '<div class="bloque"><h3>Qué mostrar, en este orden</h3><ol>';
    g.mostrar.forEach(function (m) {
      h += '<li>' + (m.v ? '<a href="#" role="button" data-ir="' + m.v + '"' + (m.foto != null ? ' data-foto="' + m.foto + '"' : '') + '>' + esc(m.t) + '</a>' : esc(m.t)) + '</li>';
    });
    h += '</ol></div><div class="bloque"><h3>Frase para cerrar</h3><p class="frase">' + esc(g.frase) + '</p></div></aside>';
    return h + '</div>';
  }

  function mostrar(k, vista, foto) {
    var d = D[k] || D.pagina; k = D[k] ? k : 'pagina';
    actual = k; limpiarTimers();
    document.querySelectorAll('.tabs button').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.d === k ? 'true' : 'false'); });
    var h = izquierda(d);
    h += '<div class="escenario"><div class="vistas" role="group" aria-label="Qué ver">';
    d.vistas.forEach(function (v) { h += '<button type="button" data-v="' + v.id + '">' + esc(v.n) + '</button>'; });
    h += '</div><div class="lienzo" id="lienzo"></div><p class="nota-vista" id="nota"></p></div>';
    main.innerHTML = h;
    main.querySelectorAll('.vistas button').forEach(function (b) { b.onclick = function () { verVista(b.dataset.v); }; });
    main.querySelectorAll('[data-ir]').forEach(function (b) {
      b.onclick = function (ev) {
        ev.preventDefault();
        verVista(b.dataset.ir, b.dataset.foto != null ? +b.dataset.foto : 0);
        if (innerWidth < 1020) document.getElementById('lienzo').scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
      };
    });
    verVista(vista || d.vistas[0].id, foto || 0);
  }

  function verVista(id, foto) {
    var d = D[actual], v = d.vistas.filter(function (x) { return x.id === id; })[0] || d.vistas[0];
    vistaActual = v.id; limpiarTimers();
    main.querySelectorAll('.vistas button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === v.id ? 'true' : 'false'); });
    var l = document.getElementById('lienzo');
    document.getElementById('nota').textContent = v.nota || '';
    if (v.tipo === 'iframe') l.innerHTML = '<div class="tel"><iframe id="vista" title="' + esc(d.local) + '" src="' + esc(v.src) + '" loading="lazy"></iframe></div>';
    else if (v.tipo === 'chat') chat(l, d, v);
    else if (v.tipo === 'carrusel' || v.tipo === 'telfotos') carrusel(l, v, foto || 0);
    else if (v.tipo === 'alta') l.innerHTML = '<div class="pantalla"><div class="navegador alto"><div class="barra"><i></i><i></i><i></i><span>' + esc(v.url) + '</span></div><div class="marco-alto"><img class="foto" src="' + IMG + v.f + '.webp" alt="Web de ' + esc(d.local) + ' en la computadora" width="1366" height="4681" loading="lazy"></div></div></div>';
    else if (v.tipo === 'lista') lista(l);
    try { history.replaceState(null, '', '#' + actual + (v.id !== d.vistas[0].id ? '/' + v.id : '')); } catch (e) {}
  }

  function carrusel(l, v, i) {
    var n = v.fotos.length; i = Math.max(0, Math.min(n - 1, i));
    var f = v.fotos[i], tel = v.tipo === 'telfotos';
    var img = '<img class="foto" src="' + IMG + f.f + '.webp" alt="' + esc(f.t) + '">';
    var h = tel ? '<div class="tel-carrusel"><div class="tel"><div class="img-scroll">' + img + '</div></div>'
                : '<div class="pantalla"><div class="navegador"><div class="barra"><i></i><i></i><i></i><span>' + esc(v.url) + '</span></div>' + img + '</div>';
    h += '<div class="carrusel-pie"><p>' + esc(f.t) + '<small>' + esc(f.s) + '</small></p>';
    if (n > 1) h += '<div class="flechas"><button type="button" data-p="-1" aria-label="Anterior">←</button><button type="button" data-p="1" aria-label="Siguiente">→</button></div>';
    h += '</div>';
    if (n > 1) { h += '<div class="puntos">'; for (var k = 0; k < n; k++) h += '<i' + (k === i ? ' class="on"' : '') + '></i>'; h += '</div>'; }
    h += '</div>';
    l.innerHTML = h;
    l.querySelectorAll('[data-p]').forEach(function (b) { b.onclick = function () { carrusel(l, v, (i + (+b.dataset.p) + n) % n); }; });
  }

  function burbuja(m) {
    if (m.s) return '<div class="sep' + (m.fuerte ? ' fuerte' : '') + '">' + esc(m.s) + '</div>';
    if (m.sys) return '<div class="sistema">' + esc(m.sys) + '</div>';
    if (m.aviso) return '<div class="aviso"><div class="t">' + esc(m.t) + '</div><b>' + esc(m.quien) + '</b><q>' + esc(m.q) + '</q>' + esc(m.txt || 'El bot dejó de contestarle. Cuando lo resuelvas, lo podés volver a prender.') + '<div class="b"><span>' + esc(m.bot[0]) + '</span><span>' + esc(m.bot[1]) + '</span></div></div>';
    var c = m.c != null;
    return '<div class="msg ' + (c ? 'c' : 'b') + (m.auto ? ' auto' : '') + '">' + (m.auto ? '<span class="tag">' + esc(m.auto) + '</span>' : '') + esc(c ? m.c : m.b) + '<span class="h">' + esc(m.h || '') + '</span></div>';
  }

  function chat(l, d, v) {
    l.innerHTML = '<div class="tel"><div class="wa"><div class="wa-top"><div class="avatar" style="background:' + d.color + '">' + d.letra + '</div><div><b>' + esc(v.titulo) + '</b><small>' + esc(v.sub) + '</small></div></div><div class="wa-cuerpo" id="wa"></div></div></div><button type="button" class="repetir" id="repetir">Repetir</button>';
    var cu = document.getElementById('wa');
    document.getElementById('repetir').onclick = function () { verVista(v.id); };
    if (quieto) { cu.innerHTML = v.guion.map(burbuja).join(''); return; }
    var t = 300;
    v.guion.forEach(function (m) {
      var bot = m.b != null || m.aviso;
      if (bot) {
        timers.push(setTimeout(function () { var e = document.createElement('div'); e.className = 'escribiendo'; e.innerHTML = '<i></i><i></i><i></i>'; cu.appendChild(e); cu.scrollTop = cu.scrollHeight; }, t));
        t += 900 + Math.min(1100, (m.b || '').length * 9);
      }
      timers.push(setTimeout(function () {
        var e = cu.querySelector('.escribiendo'); if (e) e.remove();
        cu.insertAdjacentHTML('beforeend', burbuja(m)); cu.scrollTop = cu.scrollHeight;
      }, t));
      t += m.c != null ? 1100 : m.s ? 900 : 700;
    });
  }

  function lista(l) {
    var filas1 = [
      ['Rocío F.', 'Depilación láser piernas · preguntó el miércoles', 'Volvió · sáb 11:00', 'ok'],
      ['Marina D.', 'Limpieza facial · preguntó el jueves', 'Mensaje enviado', 'env'],
      ['Julieta P.', 'Pack de uñas · preguntó hoy', 'Sale el domingo', 'esp']
    ];
    var filas2 = [
      ['Ana P.', 'Limpieza facial con Sofi · hace 35 días', 'Volvió · jue 16:00', 'ok'],
      ['Lucía D.', 'Semipermanente con Vale · hace 5 semanas', 'Pidió la baja', 'baja'],
      ['Carla E.', 'Lifting de pestañas · hace 7 semanas', 'Mensaje enviado', 'env'],
      ['Paula F.', 'Masaje descontracturante · hace 33 días', 'Mensaje enviado', 'env']
    ];
    function fila(r) { return '<div class="fila"><div><b>' + esc(r[0]) + '</b></div><div><small>' + esc(r[1]) + '</small></div><span class="est ' + r[3] + '">' + esc(r[2]) + '</span></div>'; }
    l.innerHTML = '<div class="lista"><div class="lista-top"><div><b>Reactivador</b><small>Ofelia Estética · viernes 5/12</small></div><small>Datos de ejemplo</small></div>' +
      '<div class="kpis"><div class="kpi"><small>Escritos este mes</small><b>38</b></div><div class="kpi"><small>Volvieron</small><b>11</b></div><div class="kpi"><small>Facturado por ellos</small><b>$352.000</b></div><div class="kpi"><small>Bajas</small><b>2</b></div></div>' +
      '<h4>Preguntaron y no reservaron <small>· seguimiento a las 48 h</small></h4>' + filas1.map(fila).join('') +
      '<h4>No vuelven hace tiempo <small>· según cada servicio</small></h4>' + filas2.map(fila).join('') +
      '<div class="pie-l">A cada persona se le escribe una sola vez por motivo. Quien responde BAJA no recibe más mensajes.</div></div>';
  }

  // Modo presentación: oculta la guía de venta para mostrarle la página a un cliente.
  var modo = document.getElementById('modo');
  if (modo) {
  function ponerModo(on) {
    document.body.classList.toggle('presentar', on);
    modo.setAttribute('aria-pressed', on ? 'true' : 'false');
    modo.textContent = on ? 'Mostrar guía de venta' : 'Ocultar guía de venta';
    try { localStorage.setItem('nl_demo_presentar', on ? '1' : ''); } catch (e) {}
  }
  modo.onclick = function () { ponerModo(!document.body.classList.contains('presentar')); };
  var pres = false; try { pres = localStorage.getItem('nl_demo_presentar') === '1'; } catch (e) {}
  if (/[?&]presentar/.test(location.search)) pres = true;
  ponerModo(pres);
  }

  document.querySelectorAll('.tabs button').forEach(function (b) { b.onclick = function () { mostrar(b.dataset.d); }; });

  function desdeHash() {
    var hash = (location.hash || '').slice(1).split('/');
    if (VIEJOS[hash[0]]) { location.replace('rubros.html#' + hash[0]); return; }
    var k = ORDEN.indexOf(hash[0]) >= 0 ? hash[0] : 'pagina';
    if (k === actual && (hash[1] || D[k].vistas[0].id) === vistaActual) return;
    mostrar(k, hash[1]);
  }
  window.addEventListener('hashchange', desdeHash);
  desdeHash();
})();
