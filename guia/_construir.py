# Arma las páginas de la guía del panel (guia/*.html) a partir de los textos de este archivo.
# Uso: python3 guia/_construir.py   (desde la raíz del repo). Las capturas están en guia/img/.
import html, os

AQUI = os.path.dirname(os.path.abspath(__file__))
e = html.escape


def tel(img, cap, alt=None):
    return (f'<figure><div class="tel"><div class="pant"><img src="img/{img}.webp" alt="{e(alt or cap)}" loading="lazy"></div></div>'
            f'<figcaption>{cap}</figcaption></figure>')


def pareja(a, b, cap):
    return (f'<figure><div class="pareja"><div class="tel"><div class="pant"><img src="img/{a}.webp" alt="" loading="lazy"></div></div>'
            f'<div class="tel"><div class="pant"><img src="img/{b}.webp" alt="" loading="lazy"></div></div></div>'
            f'<figcaption>{cap}</figcaption></figure>')


def pc(img, cap):
    return (f'<figure><div class="pc"><div class="top"><i></i><i></i><i></i></div><img src="img/{img}.webp" alt="{e(cap)}" loading="lazy"></div>'
            f'<figcaption>{cap}</figcaption></figure>')


def recorte(img, cap):
    return f'<figure><div class="recorte"><img src="img/{img}.webp" alt="{e(cap)}" loading="lazy"></div><figcaption>{cap}</figcaption></figure>'


def func(id, titulo, donde, texto, pasos=None, ojo=None, fig='', clase='', ambar=False):
    out = [f'<section class="func {clase}{" sola" if not fig else ""}" id="{id}"><div>']
    if donde:
        out.append(f'<span class="donde">{donde}</span>')
    out.append(f'<h3>{titulo}</h3>')
    for p in (texto if isinstance(texto, list) else [texto]):
        out.append(f'<p>{p}</p>')
    if pasos:
        out.append('<ul class="pasos">' + ''.join(f'<li>{x}</li>' for x in pasos) + '</ul>')
    if ojo:
        out.append(f'<div class="ojo{" ambar" if ambar else ""}">{ojo}</div>')
    out.append(f'</div>{fig}</section>')
    return ''.join(out)


def parte(titulo, sub, cuerpo):
    return f'<div class="parte"><div class="cab"><h2>{titulo}</h2><span>{sub}</span></div>{"".join(cuerpo)}</div>'


def b(x):
    return f'<span class="boton">{x}</span>'


HEAD = '''<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#FAFAF8">
<title>{titulo}</title>
<meta name="description" content="{desc}">
<link rel="icon" href="../web/marca/icono-32.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..700&family=Geist:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="guia.css?v=1">
</head><body>
<header class="barra"><div class="in">
<a class="logo" href="./"><img src="../web/marca/nodelico-icono.svg" alt="">Nodelico<small>Guía del panel</small></a>
<span class="sp"></span><a class="volver" href="../panel.html">Abrir mi panel</a>
</div></header>
'''

PIE = '''<section class="ayuda"><div class="caja"><div><h2>¿Algo no te cierra?</h2>
<p>Escribinos y lo vemos juntos. Si querés cambiar algo de tu página o de tu panel, también lo hacemos nosotros.</p></div>
<a href="mailto:contacto@nodelico.com">contacto@nodelico.com</a></div></section>
<footer class="pie"><span>Nodelico · Las capturas son de locales de prueba, con datos inventados.</span>
<span><a href="./">Todas las guías</a> · <a href="../privacidad.html">Privacidad</a></span></footer>
</body></html>
'''

BASICOS = '''<aside class="basicos"><h2>Antes de empezar</h2><ol>
<li><b>Entrá con el link que te pasamos.</b> Es tu llave: no lo publiques. Si lo perdés, te mandamos uno nuevo y el viejo deja de andar.</li>
<li><b>Tenelo como app.</b> En iPhone, desde Safari: Compartir y "Agregar a inicio". En Android, desde Chrome: menú ⋮ y "Agregar a la pantalla principal".</li>
<li><b>Tus datos son tuyos.</b> Todo lo que pasa en el panel queda guardado también en una planilla de Google a tu nombre. Es tu respaldo: no hace falta abrirla.</li>
{extra}
</ol></aside>'''


def pagina(archivo, titulo, desc, antetitulo, h1, bajada, rubros, extra_basico, indice, partes, preguntas):
    out = [HEAD.format(titulo=e(titulo), desc=e(desc))]
    out.append('<section class="portada"><div>')
    out.append(f'<div class="antetitulo">{antetitulo}</div><h1>{h1}</h1><p class="bajada">{bajada}</p>')
    out.append('<div class="rubros">' + ''.join(f'<span>{r}</span>' for r in rubros) + '</div></div>')
    out.append(BASICOS.format(extra=f'<li>{extra_basico}</li>' if extra_basico else ''))
    out.append('</section>')
    out.append('<div class="indice"><div class="tit">Ir a</div><nav>' +
               ''.join(f'<a href="#{i}"{" class=\"nuevo\"" if n else ""}>{t}</a>' for i, t, n in indice) + '</nav></div>')
    out.extend(partes)
    if preguntas:
        out.append(parte('Preguntas que nos hacen', '', ['<div class="preg">' + ''.join(
            f'<details><summary>{q}</summary><p>{r}</p></details>' for q, r in preguntas) + '</div>']))
    out.append(PIE)
    with open(os.path.join(AQUI, archivo), 'w', encoding='utf-8') as f:
        f.write(''.join(out))


# ═══════════════════════════════ TURNOS ═══════════════════════════════
MP_TURNOS = func('mercado-pago', 'Cobrar con Mercado Pago', 'Pestaña <b>Caja</b> · botón Conectar',
    ['Si conectás tu cuenta de Mercado Pago, podés cobrar con QR, con un link por WhatsApp o con el Point. Cuando el pago se aprueba, '
     'se carga solo en la caja, baja el stock si vendiste un producto y el turno queda cobrado. La plata va directo a tu cuenta: nosotros no la tocamos.'],
    ['La primera vez tocá ' + b('Conectar') + ' en el aviso de Mercado Pago y aceptá en la página de Mercado Pago.',
     'Para cobrar: ' + b('Cobrar') + ' en el turno y después ' + b('Cobrar con Mercado Pago') + '. Elegís QR, link o Point.',
     'El cliente puede pagar con débito, crédito, dinero en cuenta o en cuotas.',
     'Con Mercado Pago conectado, la seña también se paga online y el turno se confirma solo.'],
    'Las transferencias a un CBU de banco y el efectivo no se pueden detectar solos: esos los marcás vos al cobrar. '
    'Si ves "Falta que Nodelico active la conexión", escribinos y lo dejamos andando.',
    pareja('mp-opciones', 'mp-pagado', 'Las tres formas de cobrar y el aviso de pago aprobado, que ya queda en la caja.'), clase='doble', ambar=True)


FACTURAS = lambda donde: func('facturas', 'Facturación electrónica', donde,
    ['Si querés, el panel hace la factura electrónica de ARCA (ex AFIP) con tu CUIT y tu punto de venta. Es opcional y la activamos solo si la pedís. '
     'Nodelico nunca factura por vos.'],
    ['Ves los cobros que todavía no tienen factura, cada uno con su botón ' + b('Facturar') + '. También podés hacer una factura a mano.',
     'Factura C si sos monotributista; A o B si sos responsable inscripto. Para anular una, se hace una nota de crédito.',
     'Cada factura tiene su comprobante con el QR de ARCA, para imprimir o mandar por WhatsApp.',
     'Si querés, factura sola a consumidor final cada pocos minutos: todos los cobros o solo los de Mercado Pago.'],
    'Para empezar hace falta un certificado de ARCA. El panel te explica cada paso, y si preferís lo hacemos juntos. '
    'Podés probar primero en modo prueba, que no tiene validez fiscal.', '')

ESTILO = lambda donde: func('estilo', 'Estilo de tu página y tu panel', donde,
    ['Elegís cómo se ven tu página y tu panel: un tema, un color principal y una letra. Lo ves cambiar en el momento, antes de guardar.'],
    ['Temas: Rosa nude, Cereza, Lavanda, Durazno, Salvia, Minimal y Noche. "Automático" deja el diseño pensado para tu rubro.',
     'Color principal: tocá uno de la lista o el + para elegir el tuyo, por ejemplo el de tu logo.',
     'Letra: Elegante, Editorial, Moderna o Fuerte.',
     b('Guardar estilo') + ' lo aplica en tu página y en el panel. ' + b('Ver mi página') + ' te muestra cómo quedó.'],
    None, tel('turnos-estilo', 'El selector de estilo, con la vista previa de cada tema.'))

turnos = [
    parte('El día a día', 'Agenda, cobros y clientes', [
        func('agenda', 'Agenda', 'Pestaña <b>Agenda</b>',
            ['Ves los turnos del día ordenados por profesional, con el servicio, el precio y de dónde vino cada uno (página, WhatsApp, panel o teléfono). '
             'Con las flechas de arriba pasás de día y con ' + b('Hoy') + ' volvés.'],
            ['Cuando llega el cliente tocá ' + b('Llegó') + '. Si no vino, ' + b('No vino') + '. Así tus números y la lista de faltas quedan bien.',
             b('WhatsApp') + ' abre la charla con el cliente para avisarle algo.',
             b('+ Nuevo turno') + ' para cargar uno que te pidieron por teléfono o en persona.',
             b('Bloquear horario') + ' cierra un rato (un trámite, un almuerzo largo) para que nadie reserve ahí.',
             'Si te equivocaste, ' + b('Deshacer') + ' vuelve el turno a como estaba.'],
            'Cuando se cancela un turno y hay gente en la lista de espera, arriba aparece el aviso con el botón <b>Avisarles</b>: '
            'les escribís con un toque y el horario no queda vacío.',
            tel('turnos-agenda', 'Agenda del día con un turno cambiado por el cliente y otro confirmado.')),
        func('cobrar', 'Cobrar un turno', 'En la agenda, después de tocar <b>Llegó</b>',
            ['Cuando el cliente paga, tocá ' + b('Cobrar') + ' en su turno. Ponés el monto, la propina si dejó, y cómo pagó: efectivo, transferencia, '
             'Mercado Pago, débito, crédito o gift card. Queda anotado en la caja del día.'],
            ['Si pagó una parte, el turno muestra lo cobrado y el botón ' + b('Cobrar resto') + '.',
             'Si hubo seña, ya figura como cobrada.',
             b('Vender producto') + ' cobra un shampoo o una crema aunque no tenga turno.'],
            None, tel('turnos-cobrar', 'Cobro de un corte: monto, propina y medio de pago.')),
        func('caja', 'Caja', 'Pestaña <b>Caja</b>',
            ['Es lo que entró de verdad en el día: turnos cobrados, señas y productos. Arriba ves cuánto fue en efectivo, cuánto por otros medios y los gastos.'],
            [b('+ Venta de producto') + ' y ' + b('+ Gasto') + ' para anotar lo que no pasa por un turno, como comprar algodón o pagar el delivery del almuerzo.',
             'Al final del día, ' + b('Cerrar caja') + ': contás el efectivo y el panel te dice si sobra o falta. Si cerraste antes de tiempo, ' + b('Reabrir') + '.',
             'Para ver otro día, cambiá la fecha con las flechas de arriba.'],
            'Todo queda también en las pestañas Cobros, Gastos y Cierres_Caja de tu planilla.',
            tel('turnos-caja', 'Caja del día con lo cobrado por medio de pago, propinas y gastos.')),
        func('clientes', 'Clientes y "para volver a llamar"', 'Pestaña <b>Clientes</b>',
            ['El panel sabe cada cuánto vuelve la gente según el servicio (por ejemplo, un color cada 6 semanas). Si alguien se pasó de esa fecha y no tiene turno, '
             'aparece en <b>Para volver a llamar</b>. El número rojo en la pestaña te dice cuántos hay.'],
            [b('WhatsApp') + ' abre el mensaje ya escrito. Después de tocarlo, esa persona sale de la lista por 3 semanas.',
             'En <b>Lista de espera</b> está quien pidió que le avises si se libera un lugar. Se borran solos a los 30 días.',
             'En <b>Todos los clientes</b> ves cuántas veces vino cada uno y cuándo fue la última.'],
            '¿Querés tu propio texto para "volver a llamar"? Lo cargamos en tu planilla y podés usar el nombre, el servicio y las semanas.',
            tel('turnos-clientes', 'Clientes para volver a llamar y lista de espera.')),
        func('ficha', 'Ficha técnica del cliente', 'Botón <b>+ Ficha técnica</b> en cada turno, o <b>Ficha</b> en Clientes',
            ['Todo lo que tenés que recordar de cada cliente, en un solo lugar: la fórmula del color, alergias o cuidados, preferencias, cumpleaños y cómo te conoció.'],
            ['<b>Test de alergia al color:</b> anotás fecha y resultado. Si falta o venció (a los 180 días), el turno muestra "Sin test de alergia".',
             '<b>Fotos:</b> solo con el permiso del cliente, y quedan privadas. Para subirlas a redes hace falta otro permiso.',
             '<b>No volver a escribirle:</b> si alguien te pide que no le mandes más mensajes, lo marcás acá y no aparece más para llamar.',
             'La ficha técnica cambia según el servicio: color, corte, barba, uñas, pestañas, cejas o tratamiento.'],
            None, recorte('turnos-ficha', 'Ficha con fórmula, alergias, test de alergia y fotos.')),
        func('opiniones', 'Opiniones', 'Pestaña <b>Opiniones</b>',
            ['Después del turno el cliente puede dejar su opinión desde tu página. Las ves acá para responder rápido si algo salió mal. '
             'A los que quedaron contentos, la página les ofrece dejar la reseña en Google.'],
            None, None, ''),
    ]),
    parte('Tu negocio', 'Números, productos y equipo', [
        func('numeros', 'Números', 'Pestaña <b>Números</b>',
            ['Elegís <b>Esta semana</b>, <b>Este mes</b> o <b>Mes pasado</b> y ves lo facturado, los atendidos, el ticket promedio y cuántos no vinieron. '
             'Abajo, lo de cada profesional con su comisión, cómo te conocieron tus clientes y la caja del período.'],
            ['Solo cuentan los turnos marcados como ' + b('Llegó') + '. Por eso conviene marcarlos todos los días.',
             'La comisión de cada profesional se carga en la pestaña <b>Horarios</b>, al abrir su nombre.'],
            None, pc('turnos-numeros', 'Números del mes con facturación, comisión por profesional y medios de pago.'), clase='ancha'),
        func('productos', 'Productos y stock', 'Pestaña <b>Productos</b>',
            ['Cargás lo que vendés (shampoo, cremas) y lo que usás para trabajar (tinturas, oxidante). El stock baja solo con cada venta y sube cuando cargás una compra.'],
            [b('+ Producto') + ' para sumar uno, con precio, costo y stock mínimo.',
             b('Stock') + ' para cargar lo que compraste. ' + b('Editar') + ' para cambiar precio o costo.',
             'Si algo baja del mínimo, arriba aparece "Queda poco".'],
            None, tel('turnos-productos', 'Productos de venta e insumos, con aviso de stock bajo.')),
        func('equipo', 'Equipo: un link para cada profesional', 'Pestaña <b>Equipo</b>',
            ['Cada profesional puede tener su propio link al panel. Con ese link ve solo su agenda, sus clientes del día, sus números y su comisión. '
             'No ve la caja, los gastos ni la agenda de los demás.'],
            [b('Crear link') + ' y después ' + b('Mandar por WhatsApp') + ' o ' + b('Copiar') + '.',
             'Si alguien deja de trabajar con vos, ' + b('Quitar acceso') + ': su link deja de andar en el momento.',
             'Más abajo está el <b>Historial de cambios</b>: quién hizo qué y cuándo desde el panel.'],
            None, pareja('turnos-equipo', 'turnos-profesional', 'A la izquierda, los links del equipo. A la derecha, lo que ve una profesional con su link.'), clase='doble'),
        FACTURAS('Pestaña <b>Facturas</b>'),
        func('fotos', 'Fotos de trabajos', 'Pestaña <b>Fotos</b>',
            ['Las fotos que subas acá se ven en tu página, para que quien entra vea cómo trabajás. Usá solo fotos con permiso de la persona.'], None, None, ''),
    ]),
    parte('Cobrar antes y vender más', 'Seña, packs, gift cards y Mercado Pago', [
        func('sena', 'Seña', 'Se configura en la pestaña <b>Servicios</b> · se marca en la <b>Agenda</b>',
            ['La seña la decidís vos y viene apagada. Podés pedirla en algunos servicios (campo "Seña" de cada servicio) o solo en los largos, '
             'con un monto fijo o un porcentaje.'],
            ['El turno queda en <b>Seña pendiente</b> hasta que llega el pago. Cuando lo ves, tocá ' + b('Seña recibida') + ' y queda en la caja.',
             'Si la seña no llega en el tiempo que elegiste, el horario se libera solo y el turno se cancela.',
             'El cliente la paga por tu alias o CBU, o con tu link de Mercado Pago. Con Mercado Pago conectado se confirma sola.',
             'El bot de WhatsApp también la pide cuando el servicio lleva seña.'],
            None, tel('turnos-profesional', 'Un turno con seña pendiente y el botón Seña recibida.', 'Agenda con seña pendiente')),
        func('packs', 'Packs de sesiones y gift cards', 'Página <b>Packs y gift cards</b> · los packs se arman en la pestaña <b>Servicios</b>',
            ['Tu página suma una sección para comprar packs (por ejemplo, 4 limpiezas faciales) y regalar gift cards.'],
            ['<b>Packs:</b> los armás en la pestaña <b>Servicios</b> del panel, en "Packs de sesiones". Cuando alguien compra uno, lo anotás en Packs_Clientes. '
             'Las sesiones usadas se descuentan solas cada vez que marcás ' + b('Llegó') + ' en ese servicio, y quien tiene pack no paga seña.',
             '<b>Abonos mensuales:</b> son packs que vencen a los 30 días.',
             '<b>Gift cards:</b> en la pestaña Gift_Cards cargás para quién es, de quién y el monto. El código, el saldo, el vencimiento y el link '
             'para compartir se completan solos. Se usan como medio de pago al cobrar.'],
            None, tel('turnos-regalos', 'La página de packs y gift cards que ven tus clientes.')),
        MP_TURNOS,
        func('consentimiento', 'Consentimiento e indicaciones', 'Pestaña <b>Servicios</b>, al abrir cada servicio',
            ['Para tratamientos que lo necesitan, podés pedir que el cliente acepte un consentimiento antes de reservar. Queda anotado en el turno.',
             'También podés cargar qué hacer <b>antes de venir</b> (por ejemplo, venir sin maquillaje) y los <b>cuidados después</b>. '
             'Se los mostramos al cliente cuando confirma el turno.'], None, None, ''),
    ]),
    parte('Más herramientas', 'Asistente, fila sin turno y estilo', [
        func('asistente', 'Asistente', 'Botón <b>Asistente</b>, abajo a la derecha',
            ['Para cambios rápidos sin abrir la planilla. Le escribís como a una persona y antes de tocar nada te pide que confirmes.'],
            ['"Subí el corte y peinado a 20000" o "aumentá todo un 10%".',
             'Cambiar duraciones, pausar o activar un servicio, sumar uno nuevo.',
             'Bloquear horarios, ver los turnos de un día o buscar un cliente.',
             'Casi todo tiene ' + b('Deshacer') + ' por si te equivocaste.'],
            'Los turnos que ya estaban tomados mantienen el precio de antes.',
            recorte('turnos-asistente', 'El asistente cambiando un precio, con la opción de deshacer.')),
        func('fila', 'Fila sin turno', 'Barberías · botón <b>Fila</b> en el panel',
            ['Para los que caen sin turno. El cliente se anota desde un link o un QR en la puerta y ve cuántos tiene adelante. Vos manejás la fila desde el panel.'],
            [b('Llamar') + ' abre WhatsApp con el mensaje "te toca" listo para mandar.',
             b('Se fue') + ' saca a quien no esperó. Abajo podés anotar a alguien que llegó en persona.',
             b('Cerrar fila') + ' cuando no tomás más gente por hoy.',
             'El link para tus clientes está abajo de todo: pegalo en Instagram o imprimilo con un QR.'],
            'La fila se activa en tu planilla (fila sin turno = Sí). Si la querés, te la dejamos prendida.',
            tel('turnos-fila', 'La fila de una barbería con tres personas esperando.')),
        ESTILO('Botón <b>Estilo</b>, arriba'),
        func('repetidos', 'Clientes repetidos', 'Botón <b>Repetidos</b>, arriba (aparece solo si hay)',
            ['A veces la misma persona queda cargada dos veces, por ejemplo una vez desde la página y otra desde el panel. '
             'Este botón te muestra las fichas con el mismo número o el mismo nombre y apellido para juntarlas en una.'], None, None, ''),
    ]),
    parte('Lo que ve tu cliente', 'Tu página de turnos', [
        func('pagina', 'Reservar, cambiar y cancelar', 'Tu página: <b>tunombre.nodelico.com</b>',
            ['El cliente elige el servicio, con quién y el horario. Solo ve horarios libres de verdad, así que no hay turnos pisados. '
             'Al confirmar recibe un link para cambiar o cancelar sin llamarte, hasta las horas antes que vos elijas.'],
            ['Si no hay lugar, se anota en la lista de espera.',
             'En estética y uñas, cada servicio va solo a quien lo hace según su especialidad.',
             'Cada noche te llega por mail un resumen del día y los turnos de mañana.'],
            None, pareja('turnos-pagina-1', 'turnos-pagina-2', 'Elegir con quién y elegir día y hora, desde el celular.'), clase='doble'),
    ]),
]

pagina('turnos.html', 'Guía del panel · Peluquería, barbería y estética',
       'Cómo usar el panel de turnos de Nodelico: agenda, caja, clientes, seña, packs, Mercado Pago y más.',
       'Guía del panel · Turnos', 'Peluquería, barbería y estética',
       'Todo lo que podés hacer desde tu panel, explicado paso por paso. Leelo una vez y tenelo a mano para cuando entre alguien nuevo al equipo.',
       ['Peluquerías', 'Barberías', 'Estética', 'Uñas y pestañas', 'Spa'],
       '<b>Los servicios, precios y horarios</b> se cambian en las pestañas <b>Servicios</b> y <b>Horarios</b> del panel, o con el Asistente.',
       [('agenda', 'Agenda', 0), ('cobrar', 'Cobrar', 0), ('caja', 'Caja', 1), ('clientes', 'Clientes', 0), ('ficha', 'Ficha técnica', 0),
        ('numeros', 'Números', 0), ('productos', 'Productos', 0), ('equipo', 'Link por profesional', 1), ('facturas', 'Factura electrónica', 1), ('sena', 'Seña', 1),
        ('packs', 'Packs y gift cards', 1), ('mercado-pago', 'Mercado Pago', 1), ('asistente', 'Asistente', 0), ('fila', 'Fila sin turno', 1),
        ('estilo', 'Estilo', 1), ('pagina', 'Tu página', 0)],
       turnos,
       [('¿Puedo ver los turnos en mi Google Calendar?', 'Sí. En el panel, pestaña <b>Calendario</b>, escribí tu mail de Google y tocá Conectar. Te llega un mail de Google para sumar el calendario "Turnos" de tu local. Cada turno nuevo, cambio o cancelación aparece solo en unos minutos.'),
        ('¿Tengo que marcar Llegó en todos los turnos?', 'Conviene, sí. Los números, la comisión de cada profesional, las sesiones de los packs y la lista de "volver a llamar" salen de ahí.'),
        ('¿Puedo usar el panel desde la compu?', 'Sí. Es el mismo link: en la compu se ve más ancho, con todo a la vista.'),
        ('¿Tengo que abrir la planilla de Google?', 'No. Todo se maneja desde el panel. La planilla queda como respaldo a tu nombre; si igual cambiás algo ahí, el panel y tu página lo toman solos en unos minutos.'),
        ('Un profesional dejó de trabajar conmigo. ¿Qué hago?', 'En Equipo tocá Quitar acceso en su nombre. Su link deja de andar y sus turnos viejos quedan en tus números.')])

# ═══════════════════════════════ RESTAURANTES ═══════════════════════════════
resto = [
    parte('El servicio', 'Pedidos, cocina, mesas y reservas', [
        func('menu', 'Cómo está armado el panel', 'Menú <b>☰</b>, arriba a la izquierda',
            ['En el celular el menú se abre con el botón de las tres rayas. En la compu queda siempre a la izquierda. Está ordenado en cinco grupos: '
             '<b>Operación</b>, <b>Ventas</b>, <b>Carta</b>, <b>Clientes</b> y <b>Local</b>. El número rojo al lado de una sección te dice que hay algo nuevo.'],
            [b('Activar sonido') + ' hace que suene cuando entra un pedido o te llaman de una mesa. Dejalo prendido en la tablet del mostrador.',
             b('Avisos') + ' te manda una notificación al celular aunque tengas el panel cerrado. En iPhone, primero instalá el panel como app.'],
            None, tel('resto-menu', 'El menú del panel con todas las secciones.')),
        func('inicio', 'Inicio', 'Menú › <b>Inicio</b>',
            ['El resumen del día: lo vendido, los pedidos, el ticket promedio, las reservas, las mesas abiertas y las ventas por hora. '
             'En <b>Para atender</b> te avisa lo que necesita tu atención: la caja sin abrir, opiniones nuevas o platos sin stock.'],
            None, None, pc('resto-inicio', 'Inicio con lo vendido hoy, ventas por hora y lo que hay para atender.'), clase='ancha'),
        func('pedidos', 'Pedidos y llamados de mesa', 'Menú › <b>Pedidos</b>',
            ['Acá entra todo: lo que piden desde la mesa con el QR, lo que piden por WhatsApp y lo que cargan tus mozos. '
             'Arriba están los <b>llamados de mesa</b> (llama al mozo, pide la cuenta) y abajo los <b>pedidos abiertos</b>.'],
            ['Cuando atendiste un llamado, tocá ' + b('Atendido') + '.',
             b('Cargar pedido') + ' para uno que te hicieron en persona o por teléfono.',
             'Cada pedido pasa por sus estados hasta entregado. En delivery y retiro, marcalo como listo o en camino.'],
            None, pareja('resto-pedidos', 'resto-cargar', 'Un llamado de mesa con los pedidos abiertos, y la carga de un pedido para la mesa 2.'), clase='doble'),
        func('cocina', 'Cocina', 'Menú › <b>Cocina</b>',
            ['Una pantalla pensada para la cocina, en tres columnas: <b>Para hacer</b>, <b>En preparación</b> y <b>Listo para entregar</b>. '
             'Podés dejarla abierta en una tablet o una tele.'],
            ['Cada comanda tiene su botón para pasarla a la columna siguiente.',
             'Si le das un link con el rol Cocina (en Ajustes › Equipo), esa persona ve solo esta pantalla.'],
            None, pc('resto-cocina', 'La pantalla de cocina con las comandas en tres columnas.'), clase='ancha'),
        func('mesas', 'Mesas y QR', 'Menú › <b>Mesas</b>',
            ['Cada mesa tiene un QR fijo. Con la mesa cerrada, el cliente ve la carta pero no puede pedir. Cuando se sientan, abrís la mesa; cuando pagan, la cerrás.'],
            [b('Abrir mesa') + ' y ' + b('Cerrar mesa') + ' según llegan y se van.',
             b('Cargar pedido') + ' si el pedido lo toma el mozo.',
             b('Imprimir QR de mesas') + ' te arma los carteles listos para imprimir.'],
            None, tel('resto-mesas', 'Las mesas del salón, libres y abiertas.')),
        func('reservas', 'Reservas', 'Menú › <b>Reservas</b>',
            ['Las reservas que entran por la página, por WhatsApp o las que cargás vos. Las ves por día, con cuántas personas vienen y en qué mesa.'],
            [b('Cargar reserva') + ' para una que te piden por teléfono.',
             'Cuando llegan, ' + b('Llegó') + '. Si no vinieron, ' + b('No vino') + '.',
             'Podés pedir seña para grupos grandes. Se configura en Ajustes y la decidís vos.'],
            None, pc('resto-reservas', 'Reservas del día con mesa, cantidad de personas y estado.'), clase='ancha'),
    ]),
    parte('Ventas', 'Caja, números, mozos, delivery y gift cards', [
        func('caja', 'Caja', 'Menú › <b>Caja</b>',
            ['Abrí la caja al empezar el turno con el efectivo que hay. Durante el día se suma todo lo vendido, separado por medio de pago, y podés anotar los gastos.'],
            ['Al cerrar contás el efectivo y el panel te muestra la diferencia.',
             'Cuando cerrás la caja te llega un resumen del día por mail.'],
            None, pc('resto-caja', 'La caja con ventas por medio de pago y el detalle del día.'), clase='ancha'),
        FACTURAS('Menú › <b>Facturación</b>'),
        func('mozos', 'Mozos y propinas', 'Menú › <b>Mozos y propinas</b>',
            ['Cuánto vendió cada mozo, cuántas mesas atendió y sus propinas, de hoy, 7 días o 30 días.'],
            ['Sumá a cada mozo en Ajustes › Equipo con el rol Mozo. Con su link abre sus mesas y sus ventas se cuentan solas.',
             b('+ Cargar propina') + ' para anotar la propina de una mesa.',
             'Cada mozo, con su link, ve solo <b>Mis ventas</b>.'], None, ''),
        func('delivery', 'Delivery', 'Menú › <b>Delivery</b>',
            ['Los pedidos con envío del día: quién los lleva, a qué hora salieron, cuánto tardaron y cuáles están demorados (más de 45 minutos sin entregar).'],
            ['Asignás un repartidor a cada pedido.', 'Ves el tiempo de entrega promedio para saber si estás cumpliendo.'], None, ''),
        func('gift', 'Gift cards', 'Menú › <b>Gift cards</b>',
            ['Para que tus clientes regalen una comida o una botella. Cada gift card tiene un código, un saldo y un vencimiento.'],
            [b('+ Nueva gift card') + ': ponés para quién es, de quién y el monto. Con ' + b('Compartir') + ' mandás el link.',
             b('Usar una gift card') + ' cuando la presentan: escribís el código y se descuenta del saldo.',
             b('Montos en la página') + ' elige qué montos se ofrecen en tu página.'],
            None, tel('resto-gift', 'Gift cards activas, saldo a usar y lo vendido en 30 días.')),
    ]),
    parte('Carta', 'Platos, stock, promos y costos', [
        func('carta', 'Carta y stock', 'Menú › <b>Carta y stock</b>',
            ['Tu carta, por categorías. Tocá el nombre de un plato para cambiarle el nombre, el precio o la descripción.'],
            ['El botón de la derecha lo marca <b>Sin stock</b>: en la carta aparece como "Sin stock hoy" y no se puede pedir. Volvés a tocar y queda en <b>Hay</b>.',
             b('+ Foto') + ' para sumarle foto al plato.',
             b('Agregar plato') + ' para uno nuevo. ' + b('Carta en PDF') + ' te arma la carta para imprimir o mandar.'],
            None, tel('resto-carta', 'La carta con platos sin stock tachados.')),
        func('promos', 'Promociones', 'Menú › <b>Promociones</b>',
            ['Armás promos como 2x1, segunda unidad al 50% o un descuento, y elegís qué días valen. Las activas se aplican solas en los pedidos de la mesa, '
             'del panel y de WhatsApp, y el descuento queda anotado en el pedido.'],
            [b('Nueva promo') + ' para crearla. Con el interruptor la prendés o la apagás sin borrarla.'],
            None, tel('resto-promos', 'Dos promos: una para los martes y otra activa hoy.')),
        func('costos', 'Costos', 'Menú › <b>Costos</b>',
            ['En <b>Platos y margen</b> ves cuánto te cuesta hacer cada plato y cuánto ganás. En <b>Ingredientes y stock</b> cargás lo que comprás; '
             'con las recetas, el stock de ingredientes baja solo con cada pedido.'],
            None, None, pc('resto-costos', 'Costo y margen de cada plato.'), clase='ancha'),
        func('compras', 'Compras y proveedores', 'Menú › <b>Compras y proveedores</b>',
            ['Cargás lo que te trae cada proveedor y se suma solo al stock. Si lo pagás con plata de la caja, queda como egreso.'],
            [b('+ Cargar compra') + ' con el proveedor, lo que trajo y el total.',
             'En <b>Proveedores</b> tenés sus datos a mano.',
             '<b>Stock por unidad</b> sirve para vinos, bebidas o productos envasados: cada venta descuenta una unidad y en 0 queda sin stock.'], None, ''),
        func('gustos', 'Gustos de helado', 'Heladerías · Menú › <b>Gustos</b>',
            ['La lista de gustos del día. Si uno se terminó, lo tocás y aparece tachado en tu página.'], None, None, ''),
    ]),
    parte('Clientes y local', 'Puntos, opiniones, equipo y estilo', [
        func('clientes', 'Clientes y puntos', 'Menú › <b>Clientes y puntos</b>',
            ['Quiénes te compran, cuántas veces y cuánto. Si usás la tarjeta de puntos, ves los puntos de cada uno y los canjes.'],
            None, None, pc('resto-clientes', 'Clientes con visitas, gasto y puntos.'), clase='ancha'),
        func('opiniones', 'Opiniones', 'Menú › <b>Opiniones</b>',
            ['Lo que dejan tus clientes al terminar. Las nuevas te esperan arriba para que respondas rápido si algo salió mal; a los que quedaron contentos, '
             'la página les ofrece dejar la reseña en Google.'],
            [b('Vista') + ' cuando la leíste, ' + b('Resuelta') + ' cuando lo solucionaste.',
             b('Ver resueltas') + ' muestra las anteriores, con filtro por estrellas.'], None, ''),
        func('equipo', 'Equipo, permisos e historial', 'Menú › <b>Ajustes</b>',
            ['Cada persona entra con su propio link y su rol. El <b>Mozo</b> ve sus mesas y pedidos, <b>Cocina</b> ve solo la pantalla de cocina, '
             'y el <b>Encargado</b> ve lo que vos elijas. El panel completo es solo tuyo.'],
            ['En Ajustes › Equipo sumás a cada persona y le mandás su link. Si se va, apagás su acceso.',
             'Al encargado le marcás qué puede hacer: reservas, caja, carta, promos, clientes, opiniones, números, costos, horarios o ajustes.',
             'El <b>Historial</b> muestra quién cambió qué y cuándo, también lo que se cambió a mano en la planilla.'],
            None, pc('resto-permisos', 'Elegir qué puede hacer un encargado.'), clase='ancha'),
        func('horarios', 'Horarios', 'Menú › <b>Horarios</b>',
            ['Los horarios de cada día y las fechas especiales (feriados, vacaciones). La página, el bot y las reservas los respetan solos.'], None, None, ''),
        ESTILO('Menú › <b>Estilo</b>').replace('tel(', 'tel(').replace('turnos-estilo', 'turnos-estilo'),
    ]),
]

pagina('restaurantes.html', 'Guía del panel · Restaurantes y pedidos',
       'Cómo usar el panel de Nodelico en restaurantes, cafeterías, heladerías, pizzerías, bares y vinotecas.',
       'Guía del panel · Restaurantes y pedidos', 'Restaurantes, cafés, bares y vinotecas',
       'Todo lo que podés hacer desde tu panel, del pedido de la mesa al cierre de caja. Leelo una vez y pasáselo a tu encargado.',
       ['Restaurantes', 'Cafeterías', 'Heladerías', 'Pizzerías y delivery', 'Bares', 'Vinotecas'],
       '<b>En una vinoteca</b> la página pide confirmar que el cliente es mayor de 18 antes de mostrar el catálogo.',
       [('menu', 'El menú', 0), ('inicio', 'Inicio', 0), ('pedidos', 'Pedidos', 0), ('cocina', 'Cocina', 0), ('mesas', 'Mesas y QR', 0),
        ('reservas', 'Reservas', 0), ('caja', 'Caja', 0), ('mozos', 'Mozos', 1), ('delivery', 'Delivery', 1), ('gift', 'Gift cards', 1), ('facturas', 'Factura electrónica', 1),
        ('carta', 'Carta y stock', 0), ('promos', 'Promos', 0), ('costos', 'Costos', 0), ('compras', 'Compras', 1), ('equipo', 'Equipo', 0), ('estilo', 'Estilo', 1)],
       resto,
       [('¿Puedo ver las reservas en mi Google Calendar?', 'Sí. En <b>Reservas</b>, arriba, escribí tu mail de Google y tocá Conectar. Cada reserva nueva, cambio o cancelación aparece sola en unos minutos.'),
        ('¿Cómo hago para que la cocina vea solo sus pedidos?', 'En Ajustes › Equipo creá una persona con el rol Cocina y abrí su link en la tablet de la cocina.'),
        ('¿El cliente puede pedir desde la mesa sin que yo la abra?', 'No. Con la mesa cerrada ve la carta pero no puede pedir. Así no te llegan pedidos de una mesa vacía.'),
        ('¿Puedo cambiar un precio desde el celular?', 'Sí, en Carta y stock tocás el nombre del plato. El cambio se ve enseguida en tu página y lo toma el bot de WhatsApp.'),
        ('Se cortó internet en el local. ¿Pierdo algo?', 'No. Todo queda guardado en tu planilla. El panel muestra lo último que vio y se pone al día cuando vuelve la conexión.')])

# ═══════════════════════════════ CANCHAS ═══════════════════════════════
canchas = [
    parte('Las canchas', 'Grilla, turnos fijos y deportes', [
        func('grilla', 'Grilla', 'Pestaña <b>Grilla</b>',
            ['Todas tus canchas en columnas y las horas del día en filas. De un vistazo ves qué está libre, qué está reservado y qué es turno fijo. '
             'Los colores te dicen si está reservada, si ya llegaron o si falta la seña.'],
            ['Tocá un hueco libre para cargar un turno ahí mismo.',
             'Con las flechas de arriba pasás de día.',
             'Abajo de la grilla elegís el <b>deporte de cada cancha</b> (fútbol 5, fútbol 7, pádel, tenis y otros). '
             'Cuando alguien reserva elige primero el deporte y ve solo esas canchas.'],
            None, tel('canchas-grilla', 'La grilla con las canchas de fútbol y pádel.')),
        func('fijos', 'Turnos fijos', 'Pestaña <b>Fijos</b>',
            ['Para los equipos que juegan siempre el mismo día y a la misma hora. Ocupan el horario todas las semanas y aparecen solos en la agenda.'],
            [b('+ Nuevo turno fijo') + ': cancha, día de la semana, hora, deporte y quién es.',
             'Si una semana no vienen, cancelá solo ese día desde la grilla. El fijo sigue para las semanas siguientes.',
             b('Editar') + ' para cambiar el horario, ' + b('Dar de baja') + ' cuando dejan de venir.'],
            None, tel('canchas-fijos', 'Turnos fijos de martes, jueves y viernes.')),
        func('agenda', 'Agenda', 'Pestaña <b>Agenda</b>',
            ['La lista de turnos del día, cancha por cancha. Cuando llegan, ' + b('Llegó') + '; si no vinieron, ' + b('No vino') +
             '. Si el turno tenía seña y te llegó, ' + b('Seña recibida') + '.'], None, None, ''),
        func('precios', 'Precio por horario', 'Pestaña <b>Precios</b>, al abrir cada turno',
            ['Podés cobrar distinto a la noche y el fin de semana: campos "Precio de noche" y "Precio de finde". '
             'La noche empieza a la hora que elijas en la pestaña <b>Horarios</b> (si no, a las 18). La página y el bot muestran el precio que corresponde.'], None, None, ''),
    ]),
    parte('La plata', 'Caja, buffet y Mercado Pago', [
        func('caja', 'Caja y buffet', 'Pestaña <b>Caja</b>',
            ['Todo lo del día en una pantalla: lo que entró por canchas, lo del buffet, los gastos y lo que falta cobrar.'],
            ['En <b>Turnos del día</b> tocá ' + b('Cobrar') + ' en cada partido y elegí cómo pagaron.',
             'En <b>Buffet</b> tocás lo que se llevan (agua, gaseosa, alquiler de paletas) y se arma el ticket. El stock baja solo.',
             'Anotá los gastos del día, como el hielo o la limpieza.',
             b('Cerrar caja') + ' te arma el resumen del día para mandarlo por WhatsApp.'],
            None, tel('canchas-caja', 'Caja del día con canchas, buffet, gastos y lo que falta cobrar.')),
        func('mercado-pago', 'Cobrar con Mercado Pago', 'Pestaña <b>Caja</b>',
            ['Con tu cuenta de Mercado Pago conectada, cobrás un partido o un ticket del buffet con QR, con un link por WhatsApp o con el Point. '
             'Cuando se aprueba, se carga solo en la caja y el turno queda cobrado. La plata va directo a tu cuenta.'],
            ['Tocá ' + b('Cobrar') + ' y después ' + b('Cobrar con Mercado Pago') + '.',
             'Con Mercado Pago conectado, la seña también se paga online desde la página y el turno se confirma solo.'],
            'Las transferencias a un CBU de banco y el efectivo los marcás vos al cobrar. Si ves "Falta que Nodelico active la conexión", escribinos.',
            pareja('canchas-cobrar', 'mp-opciones', 'Cobro de un partido y las tres formas de cobrar con Mercado Pago.'), clase='doble', ambar=True),
        func('sena', 'Seña', 'La activamos nosotros cuando la pedís',
            ['Si querés, pedís seña para reservar. El turno queda en <b>Seña pendiente</b> hasta que la recibís; si no llega a tiempo, el horario se libera solo. '
             'La seña la decidís vos y viene apagada.'], None, None, ''),
    ]),
    parte('Más', 'Clientes, números, equipo y estilo', [
        func('resto', 'Clientes, números y equipo', 'Pestañas <b>Clientes</b>, <b>Números</b>, <b>Productos</b> y <b>Equipo</b>',
            ['Funcionan igual que en el panel de turnos: quién juega y cada cuánto, lo facturado por semana o mes, los productos con stock y un link propio para cada empleado, '
             'que ve solo lo suyo.'],
            ['Los productos del buffet se cargan en <b>Productos</b>.',
             'Desde Equipo podés darle un link al encargado del turno noche.'],
            '<a href="turnos.html#clientes">Ver cómo se usan Clientes, Números, Productos y Equipo</a>', ''),
        FACTURAS('Pestaña <b>Facturas</b>'),
        func('asistente', 'Asistente', 'Botón <b>Asistente</b>, abajo a la derecha',
            ['Para cambiar precios, bloquear una cancha o ver los turnos de un día sin abrir la planilla. Antes de tocar nada te pide que confirmes.'], None, None, ''),
        ESTILO('Botón <b>Estilo</b>, arriba'),
        func('pagina', 'Lo que ve el jugador', 'Tu página: <b>tunombre.nodelico.com</b>',
            ['El jugador elige el deporte, la cancha o la primera libre, y el horario. Reserva en tres toques, sin llamar, y recibe un link para cambiar o cancelar.'],
            None, None, ''),
    ]),
]

pagina('canchas.html', 'Guía del panel · Canchas y complejos',
       'Cómo usar el panel de Nodelico en canchas de fútbol, pádel y complejos deportivos.',
       'Guía del panel · Canchas', 'Canchas y complejos',
       'La grilla, los turnos fijos, el buffet y la caja, explicados paso por paso para vos y para quien atiende el complejo.',
       ['Fútbol 5 y 7', 'Pádel', 'Tenis', 'Complejos'],
       '<b>Los deportes, precios y canchas</b> se cambian en las pestañas <b>Precios</b> y <b>Horarios</b> del panel, o con el Asistente.',
       [('grilla', 'Grilla', 0), ('fijos', 'Turnos fijos', 1), ('agenda', 'Agenda', 0), ('precios', 'Precio por horario', 1),
        ('caja', 'Caja y buffet', 1), ('mercado-pago', 'Mercado Pago', 1), ('sena', 'Seña', 0), ('facturas', 'Factura electrónica', 1), ('estilo', 'Estilo', 1)],
       canchas,
       [('¿Puedo ver las reservas de las canchas en mi Google Calendar?', 'Sí. En el panel, pestaña <b>Calendario</b>, escribí tu mail de Google y tocá Conectar. Cada turno nuevo, cambio o cancelación aparece solo en unos minutos.'),
        ('Un equipo fijo avisó que esta semana no viene. ¿Lo doy de baja?', 'No. Cancelá solo ese día desde la grilla. El turno fijo sigue para las semanas que vienen.'),
        ('¿Puedo ver el buffet separado de las canchas?', 'Sí. En la caja ves por un lado lo de canchas, por otro el buffet y los gastos, y el total del día.')])

# ═══════════════════════════════ CLASES ═══════════════════════════════
clases = [
    parte('Las clases', 'Grilla, alumnos y presentes', [
        func('clases', 'Clases de la semana', 'Pestaña <b>Clases</b>',
            ['La semana con cada clase, su horario, el profe y cuántos lugares quedan. Tocá una clase para ver quiénes se anotaron.'],
            ['Marcá ' + b('Vino') + ' o ' + b('Faltó') + ' a cada alumno.',
             b('+ Anotar a alguien') + ' si te avisó por WhatsApp o se anotó en persona.',
             'Si no podés dar una clase, ' + b('Suspender la clase') + ': se cancelan las reservas, a cada alumno se le devuelve la clase y te queda el mensaje listo para avisarles por WhatsApp.',
             'Con las flechas pasás de semana.'], None, ''),
        func('alumnos', 'Alumnos', 'Pestaña <b>Alumnos</b>',
            ['Cada alumno entra a tu página con su WhatsApp y un PIN de 4 números, sin contraseñas. Desde ahí reserva, cancela, se anota en la lista de espera '
             'y ve cuántas clases le quedan.'],
            [b('+ Nuevo alumno') + ' para cargar a alguien que se anotó en persona.',
             b('+ Pack') + ' cuando compra un pack de clases. Las clases se descuentan solas cuando viene.',
             'Si se olvidó el PIN, ' + b('Reiniciar PIN') + '.'], None, ''),
        func('qr', 'Presente con QR', 'Botón <b>QR de presente</b>, arriba',
            ['Imprimís un cartel con un QR y lo pegás en la entrada. Cada alumno lo escanea al llegar y queda presente en la clase que está por empezar. '
             'Si no estaba anotado y hay lugar, lo anota y lo descuenta del pack.'],
            ['El QR anda desde 45 minutos antes de la clase hasta que termina.', 'Es siempre el mismo: lo imprimís una sola vez.'],
            None, pareja('clases-qr', 'clases-presente', 'El cartel con el QR y lo que ve el alumno cuando lo escanea.'), clase='doble'),
        func('sesiones', 'Masajes y clases particulares', 'Botón <b>Sesiones</b>',
            ['Las sesiones individuales, como masajes o clases particulares, van con turno. El botón Sesiones te lleva a la agenda, que funciona como la de una peluquería.'],
            None, '<a href="turnos.html#agenda">Ver cómo se usa la agenda de turnos</a>', ''),
    ]),
    parte('Cobros y números', 'Cuotas, packs y asistencia', [
        func('cobros', 'Cobros y cuotas', 'Pestaña <b>Cobros</b>',
            ['Quién pagó la cuota del mes y quién debe, con lo que entró en el mes por cada medio. Los filtros <b>Deben</b>, <b>Por cobrar</b> y <b>Pagaron</b> te dejan ver cada grupo.'],
            [b('+ Registrar cobro') + ': elegís si paga cuota, pack, clase suelta u otro, el monto y cómo pagó.',
             b('Mandar recordatorios por WhatsApp') + ' arma el mensaje para cada uno que debe. Lo mandás vos desde tu WhatsApp.',
             'Al alumno que debe, la página le muestra la cuota pendiente con el botón para mandarte el comprobante.',
             'La cuota de cada alumno se carga en la planilla (Alumnos, "Cuota mensual") o al cobrar, marcando "cambiar su cuota de cada mes".'],
            None, pareja('clases-cobros', 'clases-cobrar', 'Cobros del mes y el registro de una cuota.'), clase='doble'),
        func('numeros', 'Números', 'Pestaña <b>Números</b>',
            ['Cómo viene el estudio en las últimas 4, 8 o 12 semanas: clases dadas, ocupación promedio, asistencia y alumnos nuevos.'],
            ['<b>Ocupación por clase y por horario:</b> qué clases se llenan y cuáles conviene mover.',
             '<b>Dejaron de venir:</b> alumnos que venían seguido y hace 3 semanas o más que no vienen. Es el momento de escribirles.',
             '<b>Pago a profes:</b> cuánto le toca a cada profe, por clase dada o por alumno presente, según cómo lo cargues en la planilla.'],
            None, tel('clases-numeros', 'Números con ocupación por clase y alumnos que dejaron de venir.')),
        FACTURAS('Pestaña <b>Facturas</b>'),
    ]),
]

pagina('clases.html', 'Guía del panel · Clases y masajes',
       'Cómo usar el panel de Nodelico en estudios de yoga, pilates, cerámica, danza y centros de masajes.',
       'Guía del panel · Clases', 'Clases, estudios y masajes',
       'La grilla de clases, los alumnos, el presente con QR y las cuotas, explicados paso por paso.',
       ['Yoga y pilates', 'Cerámica y talleres', 'Danza', 'Masajes'],
       '<b>Las clases, horarios y cupos</b> se cambian en la pestaña <b>Horarios</b> del panel.',
       [('clases', 'Clases', 0), ('alumnos', 'Alumnos', 0), ('qr', 'Presente con QR', 1), ('sesiones', 'Masajes', 0),
        ('cobros', 'Cobros y cuotas', 1), ('numeros', 'Números', 1), ('facturas', 'Factura electrónica', 1)],
       clases,
       [('¿Puedo ver las clases en mi Google Calendar?', 'Sí. En el panel, pestaña <b>Calendario</b>, escribí tu mail de Google y tocá Conectar. Cada clase con anotados aparece con la lista de quiénes vienen, y se actualiza sola.'),
        ('¿El alumno necesita bajarse una app?', 'No. Entra a tu página con su WhatsApp y su PIN. Si quiere, la guarda en la pantalla de inicio.'),
        ('¿Qué pasa si alguien cancela?', 'Se libera el lugar y, si había lista de espera, el primero puede tomarlo.')])

# ═══════════════════════════════ ALQUILERES ═══════════════════════════════
alquileres = [
    parte('Si sos propietario', 'Panel simple: tus propiedades', [
        func('duenio-ficha', 'Cada propiedad con su ficha', 'Pestaña <b>Propiedades</b> · botón Abrir',
            ['Si contrataste el plan Propietario, el panel tiene solo cuatro pestañas: Propiedades, Cobros, Contratos y Reclamos. '
             'Tocá una propiedad y se abre su ficha con todo lo de esa propiedad.'],
            ['<b>Resumen:</b> inquilino, alquiler, lo que falta cobrar, servicios y reclamos abiertos.',
             '<b>Contrato:</b> fechas, ajuste, depósito y el acceso del inquilino a la página. Desde acá ajustás el alquiler por el índice o tocás <b>Cambiar alquiler</b> para poner otro monto a mano (por ejemplo, un arreglo de palabra), elegir desde qué mes rige y cambiar cómo se ajusta. Cada cambio queda anotado.',
             '<b>Pagos</b>, <b>Servicios</b>, <b>Reclamos</b> y <b>Gastos</b> de esa propiedad, con los mismos botones de siempre.'],
            None, pc('alq-duenio-ficha', 'La ficha de una propiedad, con sus pestañas.'), clase='ancha'),
        func('duenio-fotos', 'Fotos y videos de la entrega', 'Ficha de la propiedad · pestaña <b>Fotos y videos</b>',
            ['Al cargar un contrato aparece el botón ' + b('Subir fotos y videos de la entrega') + '. Sacá fotos y videos de cada ambiente: si después pasa algo, tenés la evidencia con fecha.'],
            [b('+ Fotos') + ' y ' + b('+ Videos') + ' desde el celular o la compu. Se pueden elegir varios a la vez.',
             'Quedan en tu Drive, en una carpeta privada por propiedad, y anotados en la planilla con fecha y contrato.',
             'Los videos pueden pesar hasta 300 MB cada uno. Mientras sube, no cierres la pantalla.'],
            None, pc('alq-duenio-fotos', 'Fotos y videos guardados como evidencia del estado.'), clase='ancha'),
    ]),
    parte('El mes', 'Cobros, recibos y ajustes', [
        func('cobros', 'Cobros del mes', 'Pestaña <b>Cobros</b>',
            ['Todos los alquileres del mes con su estado: pendiente, vencido (con el recargo por día de atraso ya calculado), avisó que pagó o pagado. '
             'Arriba ves lo cobrado, lo que falta y los reclamos abiertos.'],
            ['La primera vez del mes tocá ' + b('Generar cobros del mes') + ': se arma un cobro por cada contrato vigente.',
             b('Registrar pago') + ' cuando entra la plata. Si paga menos, queda como pago parcial. Se hace el recibo numerado para imprimir o mandar por WhatsApp.',
             b('Recordar') + ' arma el mensaje con el monto, el vencimiento y tu alias.',
             'Si el inquilino pagó con Mercado Pago desde su portal, el pago aparece solo, con su recibo.'],
            None, pc('alq-cobros', 'Cobros del mes, con el aviso de un contrato que termina en 80 días.'), clase='ancha'),
        func('ajustes', 'Ajustes por ICL o IPC', 'Pestaña <b>Contratos</b> · botón Ajustar',
            ['Cuando a un contrato le toca el ajuste, el botón Ajustar se pone oscuro. Al tocarlo, el panel trae el índice del Banco Central y te muestra el porcentaje, '
             'el alquiler nuevo y de dónde salió el cálculo.'],
            ['<b>ICL:</b> el índice del día del ajuste dividido por el del inicio del período, como dice la ley de alquileres.',
             '<b>IPC:</b> la inflación acumulada de los meses del período, con los datos que publica el INDEC.',
             'Si todavía no salió el dato de la fecha exacta, te avisa que es provisorio. Podés cambiar el porcentaje a mano.',
             'Al aplicarlo, queda anotado en el contrato y te arma el mensaje para avisarle al inquilino.'],
            None, pc('alq-ajuste', 'Ajuste por ICL calculado con el índice del BCRA.'), clase='ancha'),
        func('fin', 'Contratos que terminan', 'Aviso arriba del panel',
            ['90 días antes de que termine un contrato aparece un aviso. Con ' + b('Avisar') + ' mandás por WhatsApp un mensaje al dueño y otro al inquilino para hablar de la renovación.'],
            ['Queda anotado a quién le avisaste.', 'Si cargaste el mail del inquilino, le llega un recordatorio a los 90 y a los 30 días, y a vos un resumen.',
             'El inquilino y el dueño también lo ven en sus portales.'], None, ''),
    ]),
    parte('Propietarios', 'Liquidación y portal', [
        func('liquidaciones', 'Liquidaciones', 'Pestaña <b>Liquidaciones</b>',
            ['Por cada propietario: lo cobrado del mes, menos tu comisión y los gastos a su cargo (arreglos, ABL). Las expensas no entran porque van al consorcio.'],
            ['Imprimila o mandala por WhatsApp.', b('Marcar como liquidado') + ' cuando le transferiste.'],
            None, pc('alq-liq', 'Liquidación de un propietario con la comisión y los gastos.'), clase='ancha'),
        func('portal-duenio', 'Portal del propietario', 'Pestaña <b>Propietarios</b>',
            ['Cada dueño tiene su link para ver, desde el celular, sus propiedades, si el inquilino pagó, la liquidación del mes, los últimos 6 meses, los servicios, '
             'los reclamos y las actas. No puede cambiar nada.'],
            [b('Mandar') + ' le envía su link por WhatsApp. ' + b('Copiar link') + ' si preferís mandarlo por mail.',
             'El link es personal: cada dueño ve solo lo suyo.'],
            None, tel('alq-propietario', 'Lo que ve el propietario en su celular.')),
    ]),
    parte('Inquilinos', 'Portal, servicios, reclamos y actas', [
        func('portal', 'Portal del inquilino', 'Tu página · botón <b>Soy inquilino</b>',
            ['El inquilino entra con su WhatsApp y el código del contrato (lo ves en Contratos). Ve cuánto paga este mes, su contrato y el próximo ajuste.'],
            ['Paga con ' + b('Pagar con Mercado Pago') + ' si conectaste tu cuenta: el pago se registra solo. Si transfiere, toca ' + b('Ya pagué') + '.',
             'Sube el comprobante de cada servicio a su cargo (luz, gas, agua).',
             'Hace reclamos y ve en qué estado están.'],
            None, tel('alq-portal', 'El portal del inquilino con el botón de Mercado Pago.')),
        func('servicios', 'Servicios de cada propiedad', 'Pestaña <b>Servicios</b>',
            ['Cada propiedad con su luz, gas, agua, ABL y expensas, el número de cliente y quién lo paga. Cada mes ves cuáles están pagos, con deuda o sin comprobante.'],
            ['Tocá ' + b('Ver comprobante') + ' para ver lo que subió el inquilino.',
             'En la liquidación el dueño ve cómo están las cuentas de su propiedad.'], None, ''),
        func('facturas-mail', 'Facturas por mail', 'Pestaña <b>Facturas</b>',
            ['Si adherís los servicios a la factura digital con el mail de facturas que te muestra el panel (o reenviás las facturas ahí), el panel las lee solo y las cruza por el número de cliente.'],
            ['Cada factura nueva trae la "deuda anterior": si es cero, el mes anterior se marca como pagado solo; si no, queda con deuda.',
             'Con la lectura con IA activada, también lee el PDF (total y vencimiento) y revisa que el comprobante que sube el inquilino coincida con la factura.'],
            'Si tenés 10 propiedades adheridas, ves el estado de todas cada mes sin entrar a ninguna oficina virtual.', '', ambar=True),
        func('actas', 'Acta de entrega y devolución', 'Pestaña <b>Actas</b>',
            ['Al entregar la propiedad armás el acta desde el celular: cada ambiente con su estado, un comentario y fotos. También los medidores y las llaves.'],
            [b('+ Nueva acta') + ', elegís el contrato y te arma los ambientes según la propiedad.',
             b('Guardar y mandar al inquilino') + ': la ve en su portal con las fotos y toca ' + b('Estoy de acuerdo') + ' o manda observaciones. Queda registrado quién y cuándo.',
             'En la devolución se copian los ambientes de la entrega para comparar.', 'Se imprime con espacio para las firmas.'],
            None, tel('alq-acta', 'El acta como la ve el inquilino, con las fotos de cada ambiente.')),
        func('importar', 'Cargar todo desde un Excel', 'Pestaña <b>Propiedades</b> · Importar desde Excel',
            ['Si ya tenés tus propiedades y contratos en un Excel, los subís de una vez. El panel reconoce las columnas y te muestra qué va a cargar antes de guardar.'],
            ['Bajá la planilla modelo si empezás de cero.', 'No se duplica: lo que ya estaba se saltea.',
             'A cada inquilino se le arma su código para entrar al portal.'], None, ''),
    ]),
]

pagina('alquileres.html', 'Guía del panel · Administración de alquileres',
       'Cómo usar el panel de Nodelico para administrar alquileres: cobros, ajustes por ICL, liquidaciones, portal del propietario y del inquilino.',
       'Guía del panel · Alquileres', 'Administración de alquileres',
       'Cobros, ajustes, liquidaciones, servicios y actas, explicados paso por paso. Si sos propietario, empezá por tu panel simple.',
       ['Inmobiliarias', 'Administradores', 'Dueños con varias propiedades'],
       '<b>Propiedades, contratos y propietarios</b> se cargan en la planilla o de una vez desde un Excel.',
       [('duenio-ficha', 'Propietario: ficha', 1), ('duenio-fotos', 'Fotos y videos', 1), ('cobros', 'Cobros', 0), ('ajustes', 'Ajustes ICL e IPC', 1), ('fin', 'Fin de contrato', 0), ('liquidaciones', 'Liquidaciones', 0),
        ('portal-duenio', 'Portal del propietario', 1), ('portal', 'Portal del inquilino', 0), ('servicios', 'Servicios', 0), ('facturas-mail', 'Facturas por mail', 1),
        ('actas', 'Actas con fotos', 1), ('importar', 'Importar Excel', 1)],
       alquileres,
       [('¿El inquilino tiene que bajarse una app?', 'No. Entra a tu página con su WhatsApp y el código del contrato (o, si sos propietario, con el usuario y la contraseña que le das desde Contratos). Si quiere, la guarda en la pantalla de inicio.'),
        ('¿Puedo consultar la deuda de AySA o Edesur con el número de cliente?', 'Las empresas no dan una forma pública de consultarla. Por eso el control es con las facturas por mail y los comprobantes del inquilino.'),
        ('¿El cobro con Mercado Pago tiene costo?', 'Mercado Pago cobra su comisión de siempre a tu cuenta. La plata va directo a vos: nosotros no la tocamos.'),
        ('¿Puedo cambiar el alquiler aunque el contrato diga otra cosa?', 'Sí. En Contratos (o en la ficha de la propiedad) tocá Cambiar alquiler: ponés el monto, desde qué mes rige y el motivo. Los cobros sin pagar de ese mes en adelante pasan al monto nuevo.'),
        ('¿El propietario puede cambiar algo?', 'No. Su portal es solo para mirar. Si quiere cambiar algo, te escribe.')])

# ═══════════════════════════════ ÍNDICE ═══════════════════════════════
TARJ = [
    ('restaurantes.html', 'Restaurantes y pedidos', 'Restaurantes, cafeterías, heladerías, pizzerías, bares y vinotecas.', 'resto-menu'),
    ('turnos.html', 'Peluquería, barbería y estética', 'Turnos, caja, fichas, seña, packs y gift cards.', 'turnos-agenda'),
    ('clases.html', 'Clases y masajes', 'Grilla de clases, alumnos, presente con QR y cuotas.', 'clases-cobros'),
    ('canchas.html', 'Canchas y complejos', 'Grilla de canchas, turnos fijos, buffet y caja.', 'canchas-fijos'),
    ('alquileres.html', 'Administración de alquileres', 'Cobros, ajustes por ICL, liquidaciones, portal del dueño y del inquilino, actas.', 'alq-cobros'),
]
idx = [HEAD.format(titulo='Guía del panel · Nodelico', desc='Cómo usar el panel de Nodelico, según tu rubro.')]
idx.append('<section class="portada" style="grid-template-columns:1fr;padding-bottom:28px"><div><div class="antetitulo">Guía del panel</div>'
           '<h1>Tu panel, explicado</h1><p class="bajada">Elegí tu rubro. Cada guía cuenta qué hace cada parte del panel y cómo usarla en el día a día, con capturas de locales de prueba.</p></div></section>')
idx.append('<div class="tarjetas">' + ''.join(
    f'<a class="tarjeta" href="{h}"><div><h2>{t}</h2><p>{d}</p><span class="ir">Abrir la guía →</span></div>'
    f'<div class="mini"><img src="img/{i}.webp" alt="" loading="lazy"></div></a>' for h, t, d, i in TARJ) + '</div>')
idx.append(PIE)
with open(os.path.join(AQUI, 'index.html'), 'w', encoding='utf-8') as f:
    f.write(''.join(idx))
print('listo')
