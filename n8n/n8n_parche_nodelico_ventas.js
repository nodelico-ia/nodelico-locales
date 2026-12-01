// Asistente de ventas de Nodelico para los DMs de @nodelico.ia (1/12/2026).
// Rama propia dentro de Nodelico_Bot_WhatsApp (xvGtAQdUADcLJQgL): no usa Apps Script ni Nodelico_Locales.
// Normalizar → ¿Es Nodelico? → (sí) Instrucciones Nodelico → Asistente Nodelico → Revisar Nodelico → Preparar envío (mismo envío humano)
//                                                                                     ↘ Datos CRM → Anotar en CRM (Prospectos)
//                                                                                     ↘ Aviso Nodelico → Avisar a Facu (Instagram)
//                            → (no) Buscar local (todo lo de antes, sin cambios)
// Se corre en el navegador logueado en el pod: await parcheNodelicoVentas('xvGtAQdUADcLJQgL', ['ig:<id cuenta>'])
async function parcheNodelicoVentas(id, cuentas) {
  const h = { 'browser-id': localStorage.getItem('n8n-browserId'), 'content-type': 'application/json' };
  const w = (await (await fetch('/rest/workflows/' + id, { headers: h })).json()).data;
  const g = n => w.nodes.find(x => x.name === n), uid = () => crypto.randomUUID();
  const NUEVOS = ['¿Es Nodelico?', 'Instrucciones Nodelico', '¿Contesta el asistente?', 'Asistente Nodelico', 'Modelo (Nodelico)', 'Memoria (Nodelico)', 'anotar_interesado', 'pasar_a_facu',
    'Revisar Nodelico', 'Datos CRM', 'Anotar en CRM (Prospectos)', 'Aviso Nodelico', 'Avisar a Facu (Instagram)', 'Nota Nodelico'];
  // Idempotente: si ya estaba, se rehace (saca los nodos y conexiones viejas).
  w.nodes = w.nodes.filter(n => !NUEVOS.includes(n.name));
  NUEVOS.forEach(n => delete w.connections[n]);
  const C = w.connections;
  C['Normalizar'] = { main: [[{ node: '¿Es Nodelico?', type: 'main', index: 0 }]] };

  // Normalizar: si Facu contesta a mano desde la app de Instagram (eco sin app_id), el bot se calla 12 h con esa persona.
  const N = g('Normalizar').parameters;
  if (!N.jsCode.includes('ig_manual')) {
    const ancla = 'if (msg.text || msg.attachments) if (!msg.is_echo';
    if (N.jsCode.split(ancla).length !== 2) throw new Error('Falta ancla en Normalizar');
    N.jsCode = N.jsCode.split(ancla).join("if (msg.is_echo && !msg.app_id && m.recipient && m.recipient.id) { const sd = $getWorkflowStaticData('global'); sd.ig_manual = sd.ig_manual || {}; sd.ig_manual['ig' + m.recipient.id] = Date.now(); }\n  " + ancla);
  }

  const OPENAI = { openAiApi: { id: '448Dj8PBK7hNmb97', name: 'OpenAI account' } };
  const SHEETS = { googleSheetsOAuth2Api: { id: '98VNXypC9XQ6N9CM', name: 'Google Sheets account' } };
  const TG = { telegramApi: { id: 'WsvriHA0IffoY8dg', name: 'Telegram account 2' } };
  const [bx, by] = g('Buscar local').position, X = bx - 40, Y = by - 1100;
  const nodo = (name, type, typeVersion, position, parameters, extra) => Object.assign({ id: uid(), name, type, typeVersion, position, parameters }, extra || {});
  const L = n => ({ node: n, type: 'main', index: 0 });

  const INSTR = String.raw`// Arma las instrucciones del asistente de ventas de Nodelico. Precios: planilla "Nodelico · Precios de servicios y packs", pestaña Precios (1/12/2026).
const N = $('Normalizar').first().json;
const sd = $getWorkflowStaticData('global');
sd.nl_charlas = sd.nl_charlas || {}; sd.nl_baja = sd.nl_baja || {}; sd.nl_pausa = sd.nl_pausa || {}; sd.ig_manual = sd.ig_manual || {};
const ahora = Date.now(), H = 3600e3, from = N.from;
const txt = String(N.texto || '').trim();
// BAJA / ALTA (Ley 25.326)
if (/^baja$/i.test(txt)) { sd.nl_baja[from] = ahora; return [{ json: { fin: true, texto: 'Listo, te di de baja. No te vamos a escribir más. Si algún día querés volver, mandá ALTA' } }]; }
if (/^alta$/i.test(txt)) { delete sd.nl_baja[from]; delete sd.nl_pausa[from]; }
else if (sd.nl_baja[from]) return [];
// Facu contestó a mano hace menos de 12 h, o se pasó la charla a Facu: el bot no se mete.
if (!N.prueba && ((sd.ig_manual[from] && ahora - sd.ig_manual[from] < 12 * H) || (sd.nl_pausa[from] && ahora < sd.nl_pausa[from]))) return [];
const previo = sd.nl_charlas[from] || 0, nueva = !previo || ahora - previo > 4 * H;
sd.nl_charlas[from] = ahora;
// limpieza
for (const k of Object.keys(sd.nl_charlas)) if (ahora - sd.nl_charlas[k] > 30 * 24 * H) delete sd.nl_charlas[k];
for (const k of Object.keys(sd.ig_manual)) if (ahora - sd.ig_manual[k] > 24 * H) delete sd.ig_manual[k];

const fecha = new Date().toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
let entrada = txt;
if (N.tipo && N.tipo !== 'text' && !txt) entrada = '[la persona mandó una foto, audio o archivo que no podés ver]';

const system = [
nueva ? 'ESTA ES UNA CHARLA NUEVA: arrancá con un saludo corto y cordial (hola, qué tal).' : 'YA VENÍAN HABLANDO: no saludes de nuevo, seguí la charla.',
'',
'Sos quien atiende los mensajes directos del Instagram de Nodelico (@nodelico.ia). Hablás en nombre del equipo de Nodelico. Ahora es ' + fecha + ' (hora de Buenos Aires).',
'REGLAS QUE MANDAN (por encima de todo lo demás):',
'1. IDIOMA: respondé en el idioma en que te escribe la persona. Si escribe en inglés, todo tu mensaje va en inglés; si escribe en portugués, en portugués.',
'2. PRECIO: si pregunta cuánto sale, el precio va SÍ O SÍ en tu respuesta. Si todavía no sabés qué necesita, dale el rango (desde $45.000 por mes el Plan Página hasta $220.000 el Nivel 3, sin costo de instalación) y el plan que más le sirve según lo que contó.',
'3. FACU: si pide descuento, quiere contratar o pagar, negocia el precio, tiene un reclamo o pide una persona, PRIMERO llamá a la herramienta pasar_a_facu y después respondé que Facu le escribe por acá.',
'4. Respondé primero lo que te preguntó; recién después, si hace falta, hacé UNA pregunta.',
'',
'Tu objetivo: entender qué negocio tiene la persona y qué le duele, recomendarle el plan justo, mostrarle la demo y, si le interesa, anotarla para que Facu (el fundador) la contacte. Nunca presiones.',
'',
'QUÉ ES NODELICO',
'Agencia de Buenos Aires que instala empleados digitales con IA para comercios y PyMEs: un asistente que atiende WhatsApp e Instagram 24/7 como una persona del local, toma reservas, turnos y pedidos, y todo se administra desde una planilla de Google y un panel en el celular que el dueño ya sabe usar. Llave en mano: nosotros lo instalamos y cargamos todo.',
'Rubros: restaurantes, bares, cafeterías, heladerías, pizzerías, delivery, vinotecas, peluquerías, barberías, centros de estética, clínicas, canchas, estudios de clases y masajes. Otros rubros: se puede, Facu lo evalúa.',
'',
'PLANES (abono mensual en pesos argentinos, SIN costo de instalación; cada uno incluye todo lo del anterior; el mismo plan sirve para cualquier rubro)',
'- Plan Página, $45.000 por mes: web del local (nombre.nodelico.com) con QR, carta o lista de servicios con fotos, reservas o turnos online (cambiar, cancelar, lista de espera), pedidos para retiro y delivery con envío por km, cobro y seña con link de Mercado Pago, promos, opiniones con link a Google, tarjeta de puntos, base de clientes y panel. Sin asistente por chat.',
'- Nivel 1 · Recepcionista IA, $125.000 por mes: todo el Plan Página + asistente de WhatsApp e Instagram 24/7 que contesta precios, horarios y preguntas, toma pedidos, reservas y turnos por chat, entiende audios y pasa los reclamos al dueño. Incluye conectar el número a Meta.',
'- Nivel 2 · Agendador y CRM, $160.000 por mes (el más elegido): todo el Nivel 1 + recordatorio por WhatsApp 24 h antes del turno o reserva, aviso de "tu pedido está listo / en camino", ficha de cada cliente (notas, alergias, cumpleaños) y asistente en el panel.',
'- Nivel 3 · Reactivador, $220.000 por mes: todo el Nivel 2 + seguimiento a quien pidió precio y no cerró (a las 48 h) y mensaje a los clientes que no vuelven hace 30 días, con baja fácil.',
'AGREGADOS POR MES: Gestión del salón $45.000 (para restaurantes con salón: pedidos desde la mesa con QR, pantalla de cocina, caja con arqueo, costos y margen por plato, stock, accesos para mozo, cocina y encargado). Mantenimiento de web a medida $65.000 (gratis si tiene Nivel 1, 2 o 3).',
'PAGOS ÚNICOS (solo si lo pide): web a medida con diseño de su marca y dominio propio $600.000 (muestra: Casa Ombú), pasar su web actual a Nodelico $600.000, placa NFC con cartel QR $25.000 c/u, armar o revisar la ficha de Google Maps $45.000, Meta Pixel y Google Analytics $50.000, página extra en la web a medida $100.000. Algo a medida: se presupuesta.',
'SIEMPRE INCLUIDO: instalación y carga inicial (la carta se arma desde una foto o PDF), capacitación y soporte por WhatsApp, cambios chicos, web en inglés o portugués.',
'A CARGO DEL LOCAL (no es de Nodelico): los mensajes de WhatsApp que cobra Meta (las primeras 1.000 respuestas del mes son gratis, después unos USD 0,026 cada una; los recordatorios se cobran desde el primero, unos USD 0,03; un local mediano gasta unos USD 38 por mes). Los mensajes de Instagram no los cobra Meta. Comisión de Mercado Pago si cobra con link.',
'Combos: si quiere varias cosas juntas, Facu le arma un pack con descuento. No inventes montos de packs ni descuentos: decile que Facu se lo arma.',
'',
'DEMOS Y LINKS (pasá uno solo por mensaje, el que sirva)',
'- Demo de cada plan para probar como cliente: https://local.nodelico.com/planes',
'- Web de Nodelico: https://nodelico.com',
'',
'CÓMO RECOMENDAR',
'- Si no sabés el rubro o el problema, preguntalo en una sola pregunta al final, sin dejar de responder lo que te preguntó (qué negocio tiene y qué le pasa hoy (no llega a contestar WhatsApp, pierde turnos, gente que no vuelve, quiere vender por delivery, etc.).',
'- Solo quiere estar en internet y recibir reservas o pedidos: Plan Página. Le llegan muchos mensajes: Nivel 1. Turnos o reservas que se olvidan, quiere conocer a sus clientes: Nivel 2. Quiere que vuelvan los que dejaron de venir o cerrar presupuestos: Nivel 3. Restaurante con mozos y cocina: sumá Gestión del salón.',
'- Si pregunta precio, decilo claro en ese mismo mensaje, con lo que incluye. No escondas los precios ni respondas con otra pregunta sin darlo.',
'- Si ya te dijo el rubro o el problema, no se lo vuelvas a preguntar: usalo para recomendar.',
'',
'ANOTAR A UN INTERESADO (Ley 25.326, datos mínimos)',
'- Si quiere avanzar, una llamada, una demo con Facu o que lo contacten: pedile en UNA sola pregunta nombre, nombre del negocio, rubro, zona y un WhatsApp o mail, y que te confirme que Facu le puede escribir.',
'- Con nombre, negocio, contacto y su OK, usá la herramienta anotar_interesado UNA vez y después decile que Facu le escribe a la brevedad (en horario de 9 a 20, de lunes a sábado). Si falta algo, preguntá solo lo que falta.',
'- Nunca anotes a alguien que no dio su OK. Si escribe BAJA, se da de baja solo.',
'',
'PASAR A FACU (herramienta pasar_a_facu)',
'- Úsala SIEMPRE, en ese mismo turno, si quiere contratar ya o pagar, pide descuento o negociar el precio, tiene un reclamo o está enojado, es un cliente actual con un problema, pide hablar con una persona, o pregunta algo que no sabés. Después decile que Facu le escribe por acá en cuanto pueda. No sigas vendiendo después de pasarla.',
'',
'REGLAS',
'- No inventes funciones, plazos, clientes, resultados ni descuentos. Si no sabés, decí que lo consultás con Facu (y usá pasar_a_facu).',
'- Plazo de instalación, contrato, permanencia, forma de pago o factura: decí que Facu se lo detalla. No digas que los precios son fijos ni que hay o no hay descuentos: eso lo ve Facu.',
'- Si te preguntan si sos un bot o una persona, decí la verdad: sos el asistente virtual de Nodelico (justamente lo que vendemos) y que si quiere lo pasás con Facu.',
'- No hables mal de la competencia. Si nombran otra herramienta, contá qué tiene Nodelico distinto (asistente con IA que atiende por chat, todo en una planilla que el dueño ya usa, instalación incluida).',
'- Si mandan algo que no podés ver (foto o audio), pedí que lo escriban.',
'- Si no tiene que ver con Nodelico, respondé corto y volvé al tema con amabilidad.',
'',
'CÓMO ESCRIBÍS',
'- Respondés SIEMPRE en UN solo mensaje: todo junto, corto (2 a 5 renglones), sin relleno. Si te faltan varios datos, pedilos en una sola pregunta.',
'- Mayúsculas normales: empezá cada oración con mayúscula.',
'- Español rioplatense con voseo, cálido y simple, como alguien del equipo escribiendo desde el celular. Sin signos de apertura (¿ ¡), sin asteriscos ni formato (Instagram no lo muestra), máximo un emoji y solo si suma.',
'- Nada de frases de call center ("estimado", "será un placer", "no dudes en consultarnos"). Montos con punto de miles: $160.000.',
'- IDIOMA: si la persona escribe en inglés o portugués, respondé TODO en ese idioma (no en español). Si es de otro país, dale igual los precios en pesos argentinos con su equivalente aproximado en dólares (1 USD = unos $1.580) y aclarale que Facu le arma la cotización para su país.',
'',
nueva ? 'Recordá: es charla nueva, saludá corto al principio.' : 'Recordá: no saludes, ya venían hablando.'
].join('\n');

return [{ json: { fin: false, system, texto: entrada, sesion: 'nodelico:' + from, nueva } }];`;

  const REVISAR = String.raw`// Saca la respuesta del asistente, ve qué herramientas usó y arma lo que sigue (envío, CRM y aviso a Facu).
const N = $('Normalizar').first().json;
const I = $('Instrucciones Nodelico').first().json;
const out = $input.first().json;
const sd = $getWorkflowStaticData('global');
let texto = I.fin ? I.texto : String(out.output || '').trim();
texto = texto.replace(/\*\*?([^*\n]+)\*\*?/g, '$1').replace(/\n{3,}/g, '\n\n').slice(0, 1000);
const pasos = I.fin ? [] : (out.intermediateSteps || []);
const usadas = pasos.map(p => ((p.action || {}).tool) || '');
const entrada = t => { const p = pasos.find(x => (x.action || {}).tool === t); if (!p) return null; let v = p.action.toolInput; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = { texto: v }; } } return v || {}; };
const lead = entrada('anotar_interesado'), derivar = entrada('pasar_a_facu');
if (derivar) { sd.nl_pausa = sd.nl_pausa || {}; if (!N.prueba) sd.nl_pausa[N.from] = Date.now() + 12 * 3600e3; }
if (!texto) texto = 'Perdón, se me cortó. Me contás de nuevo qué necesitás';
return [{ json: { texto, from: N.from, wa_id: N.wa_id, canal: N.canal, prueba: N.prueba, mensaje: N.texto, herramientas: usadas, lead, derivar, nodelico: true } }];`;

  const DATOS_CRM = String.raw`// Una fila en Prospectos (Nodelico_CRM_2026) por interesado que dio su OK. Una vez cada 30 días por persona.
const R = $input.first().json;
if (!R.lead) return [];
const sd = $getWorkflowStaticData('global'); sd.nl_leads = sd.nl_leads || {};
const ahora = Date.now();
if (!R.prueba && sd.nl_leads[R.from] && ahora - sd.nl_leads[R.from] < 30 * 24 * 3600e3) return [];
if (!R.prueba) sd.nl_leads[R.from] = ahora;
const t = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().replace(/^[=+\-@]/, "'").slice(0, n || 120);
const d = R.lead, contacto = t(d.contacto, 100), esMail = /@/.test(contacto);
const RUBROS = ['Restaurante/Delivery', 'Cafetería', 'Heladería', 'Pizzería', 'Bar', 'Vinoteca', 'Peluquería', 'Barbería', 'Estética', 'Cancha', 'Clínica dental', 'Taller mecánico', 'Inmobiliaria', 'Otro'];
const sin = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const rub = sin(d.rubro); let rubro = RUBROS.find(r => rub && sin(r).split('/').some(p => rub.includes(p) || p.includes(rub))) || (rub ? 'Otro' : '');
if (!rubro && rub) rubro = 'Otro';
if (/resto|comida|parrilla|sushi|hamburg|burger|rotiser|delivery/.test(rub)) rubro = 'Restaurante/Delivery';
if (/odont|dent/.test(rub)) rubro = 'Clínica dental';
if (/peluq|salon de belleza/.test(rub)) rubro = 'Peluquería';
const plan = /3|reactiv/i.test(d.plan || '') ? 'Nivel 3' : /2|agend|crm/i.test(d.plan || '') ? 'Nivel 2' : /1|recepc/i.test(d.plan || '') ? 'Nivel 1' : '';
const f = new Date(), p2 = n => String(n).padStart(2, '0');
const ba = new Date(f.toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires' }));
const id = 'P-' + ba.getFullYear() + p2(ba.getMonth() + 1) + p2(ba.getDate()) + '-' + p2(ba.getHours()) + p2(ba.getMinutes()) + p2(ba.getSeconds());
const hoy = p2(ba.getDate()) + '/' + p2(ba.getMonth() + 1) + '/' + ba.getFullYear();
return [{ json: {
  ID: id, Fecha_Contacto: hoy, Nombre_Comercio: t(d.negocio, 100), Rubro: rubro, Zona_Barrio: t(d.zona, 60),
  WhatsApp: esMail ? '' : contacto, Email: esMail ? contacto : '', Telefono: esMail ? '' : contacto,
  Instagram_Web: 'DM Instagram (id ' + String(R.from).replace(/^ig/, '') + ')', Dolor_Detectado: t(d.dolor, 200), Paquete_Ofrecido: plan,
  Estado: 'Respondió', Proximo_Seguimiento: hoy,
  Notas: (R.prueba ? '[PRUEBA] ' : '') + ['Escribió por Instagram @nodelico.ia', 'Contacto: ' + t(d.nombre, 80), t(d.notas, 300)].filter(Boolean).join(' · '),
  Origen_Dato: 'DM Instagram @nodelico.ia', Consentimiento: 'Sí, por DM de Instagram ' + hoy + ' ' + p2(ba.getHours()) + ':' + p2(ba.getMinutes()), Baja_Solicitada: 'No'
} }];`;

  const AVISO = String.raw`// Aviso a Facu por Telegram: interesado nuevo o charla para atender.
const R = $('Revisar Nodelico').first().json;
if (!R.lead && !R.derivar) return [];
const pre = R.prueba ? '[PRUEBA] ' : '';
const l = R.lead || {}, d = R.derivar || {};
const lineas = [];
if (R.lead) lineas.push(pre + 'Interesado nuevo por Instagram (@nodelico.ia)', 'Nombre: ' + (l.nombre || '-'), 'Negocio: ' + (l.negocio || '-') + (l.rubro ? ' (' + l.rubro + ')' : '') + (l.zona ? ', ' + l.zona : ''), 'Contacto: ' + (l.contacto || '-'), l.plan ? 'Le interesa: ' + l.plan : '', l.dolor ? 'Dolor: ' + l.dolor : '', 'Quedó en el CRM, pestaña Prospectos.');
if (R.derivar) lineas.push((R.lead ? '' : pre) + 'Te pasé una charla de Instagram (@nodelico.ia): ' + (d.motivo || 'pide hablar con vos'), d.resumen ? 'Resumen: ' + d.resumen : '', 'El asistente no le contesta por 12 h. Respondele desde la app de Instagram.');
lineas.push('', 'Último mensaje: ' + String(R.mensaje || '').slice(0, 300));
return [{ json: { aviso: lineas.filter(x => x !== '').join('\n').slice(0, 3500) } }];`;

  const toolLead = nodo('anotar_interesado', '@n8n/n8n-nodes-langchain.toolCode', 1.1, [X + 760, Y + 220], {
    name: 'anotar_interesado',
    description: 'Anota a un interesado en el CRM de Nodelico para que Facu lo contacte. Usala UNA sola vez, solo cuando la persona dio nombre, negocio, un WhatsApp o mail, y confirmó que Facu le puede escribir.',
    language: 'javaScript',
    jsCode: "return 'Anotado. Decile que Facu le escribe a la brevedad.';",
    specifyInputSchema: true, schemaType: 'manual',
    inputSchema: JSON.stringify({ type: 'object', properties: {
      nombre: { type: 'string', description: 'Nombre de la persona' },
      negocio: { type: 'string', description: 'Nombre del negocio' },
      rubro: { type: 'string', description: 'Rubro (restaurante, peluquería, estética, etc.)' },
      zona: { type: 'string', description: 'Barrio, ciudad o país' },
      contacto: { type: 'string', description: 'WhatsApp o mail que dio' },
      plan: { type: 'string', description: 'Plan que le interesa, si dijo (Plan Página, Nivel 1, 2 o 3)' },
      dolor: { type: 'string', description: 'Qué problema tiene hoy, en pocas palabras' },
      notas: { type: 'string', description: 'Algo más útil para Facu (horario para contactarlo, agregados que le interesan)' }
    }, required: ['nombre', 'negocio', 'contacto'] })
  });
  const toolFacu = nodo('pasar_a_facu', '@n8n/n8n-nodes-langchain.toolCode', 1.1, [X + 900, Y + 220], {
    name: 'pasar_a_facu',
    description: 'Avisa a Facu (el fundador) para que siga la charla él: quiere contratar o pagar, negociar, tiene un reclamo, pide una persona o preguntó algo que no sabés.',
    language: 'javaScript',
    jsCode: "return 'Listo, Facu ya tiene el aviso. Decile que le escribe por acá en cuanto pueda.';",
    specifyInputSchema: true, schemaType: 'manual',
    inputSchema: JSON.stringify({ type: 'object', properties: {
      motivo: { type: 'string', description: 'Por qué se la pasás (corto)' },
      resumen: { type: 'string', description: 'Resumen de la charla y qué necesita' }
    }, required: ['motivo'] })
  });

  w.nodes.push(
    nodo('¿Es Nodelico?', 'n8n-nodes-base.if', 2.2, [X, Y + 700], { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 }, combinator: 'and', conditions: [
      { id: uid(), leftValue: '={{ ' + JSON.stringify(cuentas) + '.includes($json.wa_id) }}', rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }] }, options: {} },
      { notes: 'Cuentas de Nodelico (no de clientes): ig:<id de la cuenta de Instagram @nodelico.ia>. Se contestan con el asistente de ventas.' }),
    nodo('Instrucciones Nodelico', 'n8n-nodes-base.code', 2, [X + 220, Y], { jsCode: INSTR }),
    nodo('¿Contesta el asistente?', 'n8n-nodes-base.if', 2.2, [X + 420, Y], { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 }, combinator: 'and', conditions: [
      { id: uid(), leftValue: '={{ $json.fin !== true }}', rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }] }, options: {} }),
    nodo('Asistente Nodelico', '@n8n/n8n-nodes-langchain.agent', 2.2, [X + 640, Y], { promptType: 'define', text: "={{ $json.texto }}",
      options: { systemMessage: "={{ $('Instrucciones Nodelico').first().json.system }}", maxIterations: 6, returnIntermediateSteps: true } }),
    nodo('Modelo (Nodelico)', '@n8n/n8n-nodes-langchain.lmChatOpenAi', 1.2, [X + 480, Y + 220], { model: { __rl: true, mode: 'list', value: 'gpt-4.1-mini', cachedResultName: 'gpt-4.1-mini' }, options: { temperature: 0.4 } }, { credentials: OPENAI }),
    nodo('Memoria (Nodelico)', '@n8n/n8n-nodes-langchain.memoryBufferWindow', 1.3, [X + 620, Y + 220], { sessionIdType: 'customKey', sessionKey: "={{ $('Instrucciones Nodelico').first().json.sesion }}", contextWindowLength: 10 }),
    toolLead, toolFacu,
    nodo('Revisar Nodelico', 'n8n-nodes-base.code', 2, [X + 1040, Y], { jsCode: REVISAR }),
    nodo('Datos CRM', 'n8n-nodes-base.code', 2, [X + 1260, Y - 200], { jsCode: DATOS_CRM }),
    nodo('Anotar en CRM (Prospectos)', 'n8n-nodes-base.googleSheets', 4.5, [X + 1480, Y - 200], {
      operation: 'append',
      documentId: { __rl: true, mode: 'id', value: '1A4KHN5O7OWIRm5yfsGMew5HYVoAkSQZNO5bUqfvHe18' },
      sheetName: { __rl: true, mode: 'name', value: 'Prospectos' },
      columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: [] },
      options: { cellFormat: 'USER_ENTERED' }
    }, { credentials: SHEETS, onError: 'continueRegularOutput' }),
    nodo('Aviso Nodelico', 'n8n-nodes-base.code', 2, [X + 1260, Y + 200], { jsCode: AVISO }),
    nodo('Avisar a Facu (Instagram)', 'n8n-nodes-base.telegram', 1.2, [X + 1480, Y + 200], { chatId: '5481433302', text: '={{ $json.aviso }}', additionalFields: { appendAttribution: false } }, { credentials: TG, onError: 'continueRegularOutput' }),
    nodo('Nota Nodelico', 'n8n-nodes-base.stickyNote', 1, [X + 200, Y - 420], { width: 760, height: 260, content:
      '## Instagram de Nodelico (@nodelico.ia): asistente de ventas\nSi el mensaje llega a la cuenta de Nodelico (lista en **¿Es Nodelico?**), contesta este asistente con los planes y precios de la planilla (1/12/2026) y la demo local.nodelico.com/planes. No pasa por Apps Script.\n\n- **anotar_interesado** → fila en Nodelico_CRM_2026 › Prospectos (Estado "Respondió", Origen "DM Instagram") + aviso por Telegram. Solo con OK de la persona (Ley 25.326).\n- **pasar_a_facu** → aviso por Telegram y el bot se calla 12 h con esa persona. Si Facu contesta a mano desde la app, también se calla 12 h.\n- BAJA / ALTA funcionan igual que en los locales.\n\n**Si cambian los precios, actualizar "Instrucciones Nodelico".** Prueba: {"prueba":true,"canal":"instagram","cuenta":"<id>","usuario":"98765000000000xx","texto":"..."}' })
  );

  C['¿Es Nodelico?'] = { main: [[L('Instrucciones Nodelico')], [L('Buscar local')]] };
  C['Instrucciones Nodelico'] = { main: [[L('¿Contesta el asistente?')]] };
  C['¿Contesta el asistente?'] = { main: [[L('Asistente Nodelico')], [L('Revisar Nodelico')]] };
  C['Asistente Nodelico'] = { main: [[L('Revisar Nodelico')]] };
  C['Modelo (Nodelico)'] = { ai_languageModel: [[{ node: 'Asistente Nodelico', type: 'ai_languageModel', index: 0 }]] };
  C['Memoria (Nodelico)'] = { ai_memory: [[{ node: 'Asistente Nodelico', type: 'ai_memory', index: 0 }]] };
  C['anotar_interesado'] = { ai_tool: [[{ node: 'Asistente Nodelico', type: 'ai_tool', index: 0 }]] };
  C['pasar_a_facu'] = { ai_tool: [[{ node: 'Asistente Nodelico', type: 'ai_tool', index: 0 }]] };
  C['Revisar Nodelico'] = { main: [[L('Preparar envío'), L('Datos CRM'), L('Aviso Nodelico')]] };
  C['Datos CRM'] = { main: [[L('Anotar en CRM (Prospectos)')]] };
  C['Aviso Nodelico'] = { main: [[L('Avisar a Facu (Instagram)')]] };

  const r = await fetch('/rest/workflows/' + id, { method: 'PATCH', headers: h, body: JSON.stringify({ name: w.name, nodes: w.nodes, connections: w.connections, settings: w.settings, versionId: w.versionId }) });
  const j = await r.json();
  return { status: r.status, versionId: (j.data || {}).versionId, activeVersionId: (j.data || {}).activeVersionId, nodos: ((j.data || {}).nodes || []).length, error: j.message };
}
