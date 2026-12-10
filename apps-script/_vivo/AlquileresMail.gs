// ─────────────────────────────────────────────────────────────
// Alquileres: lectura de facturas de servicios desde el Gmail de Nodelico (9/12/2026).
// Va en un archivo aparte porque GmailApp suma un permiso nuevo al proyecto: subirlo al editor recién cuando el dueño
// de la cuenta esté para aprobar el permiso (correr apInstalar desde el editor y aceptar). Hasta entonces el resto
// de AlquileresPlus.gs funciona igual y el panel muestra "Lectura del mail: sin activar".
// ─────────────────────────────────────────────────────────────
// Índice número de cliente → servicio, de todas las administraciones (o de una sola planilla).
function apIndiceServicios_(soloId) {
  const out = [], lc = SpreadsheetApp.openById(nlProp_('LOCALES_ID'));
  nlLeer_(lc, 'Locales').filter(r => aqEs_(r.Tipo) && r.Planilla && (!soloId || r.Planilla === soloId)).forEach(r => {
    try { const ss = SpreadsheetApp.openById(r.Planilla); asServicios_(ss).forEach(s => { const d = apDigitos_(s.num); if (d.length >= 6) out.push({ slug: r.Slug, ss, s, d }); }); } catch (e) { console.log('ap índice ' + r.Slug + ': ' + e); }
  });
  return out;
}
function apEtiqueta_(n) { return GmailApp.getUserLabelByName(n) || GmailApp.createLabel(n); }
// Disparador (cada 3 h) o botón del panel. Lee los mails de facturas de los últimos 40 días que no se procesaron.
function apFacturasMail(soloId) {
  const mail = apMailFacturas_(), hecho = apEtiqueta_('Nodelico/Facturas'), sin = apEtiqueta_('Nodelico/Facturas sin cruzar');
  const q = '{to:' + mail + ' deliveredto:' + mail + ' ' + AP_REMITENTES.map(x => 'from:' + x).join(' ') + '} newer_than:40d -label:nodelico-facturas -label:nodelico-facturas-sin-cruzar';
  const hilos = GmailApp.search(q, 0, 30); if (!hilos.length) return { leidas: 0, cruzadas: 0 };
  const IX = apIndiceServicios_(soloId); let leidas = 0, cruzadas = 0;
  hilos.forEach(h => {
    let alguna = false;
    h.getMessages().forEach(msg => {
      leidas++;
      const txt = msg.getSubject() + '\n' + msg.getPlainBody(), plano = apDigitos_(txt.replace(/[\s\-\/.]/g, '')), pdfs = msg.getAttachments().filter(a => /pdf/i.test(a.getContentType()) && a.getSize() < 8e6);
      let datos = null, hits = IX.filter(x => plano.indexOf(x.d) >= 0);
      if (apGeminiOk_() && pdfs.length) {
        datos = apGemini_([{ inline_data: { mime_type: 'application/pdf', data: Utilities.base64Encode(pdfs[0].getBytes()) } }, { text: AP_PROMPT_FACTURA }]);
        if (datos && datos.es_factura === false) datos = null;
        const d = datos && apDigitos_(datos.numero_cliente); if (d && d.length >= 5) { const h2 = IX.filter(x => x.d === d || x.d.indexOf(d) >= 0 || d.indexOf(x.d) >= 0); if (h2.length) hits = h2; }
      }
      if (!datos) datos = apFacturaTexto_(txt);
      hits.forEach(x => { apRegistrarFactura_(x.ss, x.s, datos, pdfs[0] || null, msg); cruzadas++; alguna = true; });
    });
    h.addLabel(alguna ? hecho : sin);
  });
  PropertiesService.getScriptProperties().setProperty('AP_FACTURAS_ULTIMA', apAhora_() + ' · ' + leidas + ' mails, ' + cruzadas + ' facturas cruzadas');
  return { leidas, cruzadas };
}
// Códigos de confirmación de reenvío de Gmail (cuando la administración configura el reenvío a facturas@).
function apCodigosReenvio_(adm) {
  if (!adm) return [];
  const out = [];
  GmailApp.search('from:forwarding-noreply@google.com newer_than:7d', 0, 10).forEach(h => { const sj = h.getFirstMessageSubject(), m = sj.match(/\(#(\d+)\)/); if (m && sj.toLowerCase().indexOf(adm) >= 0) out.push(m[1]); });
  return out;
}
