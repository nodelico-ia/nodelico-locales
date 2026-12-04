// Bandeja de mensajes del panel (4/12/2026). Se corre en el navegador logueado en el pod de n8n. Idempotente.
// 1. Nodelico_Bot_WhatsApp (xvGtAQdUADcLJQgL): nodo "Anotar en bandeja" después de "Preparar envío" (segunda salida:
//    corre cuando terminó el envío). Manda a Apps Script lo que contestó el bot (accion bot_bandeja).
// 2. Workflow nuevo Nodelico_Bandeja_Enviar: webhook POST /webhook/bandeja-enviar {id}. Busca el mensaje en Apps Script
//    (bot_bandeja_tomar, con la credencial del bot) y lo manda por WhatsApp con la misma credencial y el mismo cuerpo
//    que "Enviar por WhatsApp". Instagram responde "todavía no conectado" hasta que exista la credencial de IG.
// No pone claves en ningún lado: copia las credenciales de los nodos que ya existen.
async function parcheBandeja(botId) {
  const h = { 'browser-id': localStorage.getItem('n8n-browserId'), 'content-type': 'application/json' };
  const uid = () => crypto.randomUUID();
  const w = (await (await fetch('/rest/workflows/' + botId, { headers: h })).json()).data;
  const g = n => { const x = w.nodes.find(y => y.name === n); if (!x) throw new Error('Falta nodo ' + n); return x; };
  const BL = g('Buscar local'), EW = g('Enviar por WhatsApp');
  const nodo = (name, type, typeVersion, position, parameters, extra) => Object.assign({ id: uid(), name, type, typeVersion, position, parameters }, extra || {});
  const si = expr => ({ conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 }, combinator: 'and', conditions: [
    { id: uid(), leftValue: '={{ ' + expr + ' }}', rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }] }, options: {} });
  const apps = (name, pos, body) => nodo(name, 'n8n-nodes-base.httpRequest', 4.2, pos, Object.assign({}, BL.parameters, { jsonBody: body, options: { timeout: 20000 } }),
    { credentials: BL.credentials, onError: 'continueRegularOutput' });
  const out = {};

  // 1. Anotar lo que contesta el bot
  if (!w.nodes.some(n => n.name === 'Anotar en bandeja')) {
    const p = g('Preparar envío').position;
    w.nodes.push(apps('Anotar en bandeja', [p[0] + 110, p[1] + 260],
      "={{ JSON.stringify({ accion: 'bot_bandeja', wa_id: $json.wa_id, whatsapp: $json.from, texto: $json.texto || '', prueba: $json.prueba === true }) }}"));
    w.nodes.find(n => n.name === 'Anotar en bandeja').notes = 'Bandeja del panel: guarda lo que contestó el bot en Bot_Mensajes de la planilla del local. Corre después del envío.';
    w.connections['Preparar envío'].main[0].push({ node: 'Anotar en bandeja', type: 'main', index: 0 });
    const r = await fetch('/rest/workflows/' + botId, { method: 'PATCH', headers: h, body: JSON.stringify({ name: w.name, nodes: w.nodes, connections: w.connections, settings: w.settings, versionId: w.versionId }) });
    const j = await r.json();
    out.bot = { status: r.status, antes: w.versionId, versionId: (j.data || {}).versionId, error: j.message };
  } else out.bot = { ya: true, versionId: w.versionId };

  // 2. Workflow de envío
  const lista = (await (await fetch('/rest/workflows?filter=' + encodeURIComponent(JSON.stringify({ name: 'Nodelico_Bandeja_Enviar' })), { headers: h })).json()).data || [];
  if (lista.length) { out.enviar = { ya: true, id: lista[0].id }; return out; }
  const resp = (name, pos, expr) => nodo(name, 'n8n-nodes-base.respondToWebhook', 1.1, pos, { respondWith: 'json', responseBody: expr, options: {} });
  const nodes = [
    nodo('Panel (enviar)', 'n8n-nodes-base.webhook', 2, [0, 0], { httpMethod: 'POST', path: 'bandeja-enviar', responseMode: 'responseNode', options: {} }, { webhookId: uid() }),
    apps('Tomar mensaje', [220, 0], "={{ JSON.stringify({ accion: 'bot_bandeja_tomar', id: String(($json.body || {}).id || '') }) }}"),
    nodo('¿Hay mensaje?', 'n8n-nodes-base.if', 2.2, [440, 0], si('$json.ok === true && !!$json.texto')),
    nodo('¿Instagram?', 'n8n-nodes-base.if', 2.2, [660, -80], si("$json.canal === 'instagram'")),
    nodo('Enviar por WhatsApp', 'n8n-nodes-base.httpRequest', 4.2, [880, 20], Object.assign({}, EW.parameters, { options: { timeout: 20000 } }),
      { credentials: EW.credentials, onError: 'continueRegularOutput', notes: 'Misma credencial y mismo cuerpo que el bot.' }),
    resp('Responder', [1100, 20], "={{ JSON.stringify({ ok: !!($json.messages && $json.messages[0]), error: $json.error ? String($json.error.message || $json.error.description || JSON.stringify($json.error)).slice(0, 200) : '' }) }}"),
    resp('Responder (Instagram)', [880, -200], "={{ JSON.stringify({ ok: false, error: 'Instagram todavía no está conectado para contestar desde el panel.' }) }}"),
    resp('Responder (sin mensaje)', [660, 160], "={{ JSON.stringify({ ok: false, error: $json.error || 'No encontramos el mensaje.' }) }}"),
    nodo('Nota', 'n8n-nodes-base.stickyNote', 1, [-40, -320], { width: 620, height: 220, content:
      '## Bandeja del panel: enviar a mano\nEl panel (Apps Script, Bandeja.gs) deja el mensaje en una cola de 10 min y llama a este webhook solo con un id. Acá se busca el mensaje con la clave del bot (bot_bandeja_tomar, sirve una vez) y se manda por WhatsApp con la credencial de Meta. Cada envío es una sola ejecución (no hay polling).\n\n**Instagram:** cuando exista la credencial de la página, reemplazar "Responder (Instagram)" por un envío como "Enviar por Instagram" del bot (from = ig<id>).' })
  ];
  const L = node => ({ node, type: 'main', index: 0 });
  const connections = {
    'Panel (enviar)': { main: [[L('Tomar mensaje')]] }, 'Tomar mensaje': { main: [[L('¿Hay mensaje?')]] },
    '¿Hay mensaje?': { main: [[L('¿Instagram?')], [L('Responder (sin mensaje)')]] },
    '¿Instagram?': { main: [[L('Responder (Instagram)')], [L('Enviar por WhatsApp')]] },
    'Enviar por WhatsApp': { main: [[L('Responder')]] }
  };
  const r2 = await fetch('/rest/workflows', { method: 'POST', headers: h, body: JSON.stringify({ name: 'Nodelico_Bandeja_Enviar', nodes, connections, settings: { executionOrder: 'v1', errorWorkflow: w.settings.errorWorkflow }, active: false }) });
  const j2 = await r2.json();
  out.enviar = { status: r2.status, id: (j2.data || {}).id, versionId: (j2.data || {}).versionId, error: j2.message };
  return out;
}
// Publicar (activar) una versión: POST /rest/workflows/:id/activate { versionId }.
async function publicar(id) {
  const h = { 'browser-id': localStorage.getItem('n8n-browserId'), 'content-type': 'application/json' };
  const w = (await (await fetch('/rest/workflows/' + id, { headers: h })).json()).data;
  const r = await fetch('/rest/workflows/' + id + '/activate', { method: 'POST', headers: h, body: JSON.stringify({ versionId: w.versionId }) });
  const j = await r.json(); return { status: r.status, active: (j.data || {}).active, activeVersionId: (j.data || {}).activeVersionId, error: j.message };
}
