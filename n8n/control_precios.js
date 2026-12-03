// ── Control de precios (3/12/2026): ningún precio sale si no está en la planilla del local ──
// Válidos: los números del contexto que arma Apps Script (carta, servicios, envío, seña, promos) y los que devolvieron
// las herramientas (total del pedido, costo de envío, seña). También sumas de hasta 8 de esos precios (totales de un pedido),
// la mitad (2x1, segunda al 50%) y descuentos o porcentajes que figuren en el contexto.
// Si un precio no cierra: si en esa línea se nombra un solo producto o servicio de la planilla, se cambia por su precio real;
// si no, la respuesta se cambia por una derivación y se avisa (precio_bloqueado).
function controlPrecios(texto, contexto, observaciones) {
  const num = s => Number(String(s).replace(/[.\s]/g, '').replace(',', '.'));
  const fuente = String(contexto || '') + '\n' + (observaciones || []).join('\n');
  const base = new Set(), pct = new Set([10, 15, 20, 25, 30, 50]);
  for (const m of fuente.matchAll(/(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/g)) { const v = num(m[0]); if (v >= 100) base.add(Math.round(v)); }
  for (const m of fuente.matchAll(/(\d{1,2})\s?%/g)) pct.add(Number(m[1]));
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const lista = []; // productos y servicios de la planilla: líneas "- Nombre — $ X" del contexto
  for (const l of String(contexto || '').split('\n')) { const m = l.match(/^-\s*(.+?)\s+—\s+(?:desde\s+)?\$\s?([\d.]+)/i); if (m) lista.push({ n: norm(m[1].trim()), p: num(m[2]) }); }
  // Un producto se reconoce por su nombre completo o por una palabra suya de 4+ letras que no tenga otro producto.
  const palabras = x => (x.n.match(/[a-zñ]{4,}/g) || []).filter(w => !/^(para|plato|promo|porcion|grande|chica|chico|media|medio|doble|simple|casero|casera|especial|clasico|clasica)$/.test(w));
  const cuenta = {}; lista.forEach(x => new Set(palabras(x)).forEach(w => { cuenta[w] = (cuenta[w] || 0) + 1; }));
  // Si dice "bife de chorizo" y en la planilla solo está "bife de lomo", no es ese producto.
  const deX = (txt, w) => (txt.match(new RegExp(w + '\\s+(?:de|del|a la|al)\\s+([a-zñ]+)')) || [])[1];
  const nombra = (seg, x) => { const l = norm(seg); return l.includes(x.n) || palabras(x).some(w => {
    if (cuenta[w] !== 1 || !new RegExp('(^|[^a-zñ])' + w).test(l)) return false;
    const dice = deX(l, w), tiene = deX(x.n, w); return !(dice && tiene && dice !== tiene); }); };
  const items = [...new Set(lista.map(x => x.p))];
  const extras = [...base].filter(v => !items.includes(v)); // envío, seña, mínimos, totales de herramientas
  const variantes = p => { const o = [p, Math.round(p / 2), Math.round(p * 1.5)]; for (const d of pct) o.push(Math.round(p * (100 - d) / 100), Math.round(p * d / 100), Math.round(p + p * (100 - d) / 100)); return o; };
  const directos = new Set(base), conDescuento = new Set(); for (const p of base) variantes(p).forEach(v => conDescuento.add(v));
  // Mitades, descuentos y porcentajes solo valen si en esa parte del mensaje se habla de promo, descuento o seña.
  const hablaPromo = seg => /%|promo|descuento|2 ?x ?1|mitad|off|se[ñn]a|seg(unda|undo)|rebaja|oferta/i.test(seg);
  // ¿Es un total de hasta 8 productos de la planilla (más, como mucho, un envío o una seña)?
  const mcd = (a, b) => b ? mcd(b, a % b) : a;
  const paso = items.reduce((g, p) => mcd(g, p), 0) || 1;
  let tabla = null;
  const armar = monto => {
    if (!items.length || monto <= 0 || monto % paso) return false;
    const M = monto / paso; if (M > 60000) return false;
    if (!tabla || tabla.length <= M) {
      const T = Math.max(M, 1); tabla = new Uint8Array(T + 1).fill(255); tabla[0] = 0;
      const pz = items.map(p => p / paso);
      for (let x = 1; x <= T; x++) for (const p of pz) if (p <= x && tabla[x - p] + 1 < tabla[x]) tabla[x] = tabla[x - p] + 1;
    }
    return tabla[M] <= 8;
  };
  const cerca = (set, v) => { for (const x of set) if (Math.abs(x - v) <= 1) return true; return false; };
  const total = v => armar(v) || extras.some(e => armar(v - e));
  // Si la línea nombra un solo producto, el precio tiene que ser el de ese producto (o varias unidades, mitad, descuento).
  const okItem = (v, x, seg) => { const s = new Set(hablaPromo(seg) ? variantes(x.p) : [x.p]); for (let k = 2; k <= 10; k++) s.add(x.p * k); return cerca(s, v) || extras.some(e => cerca(s, v - e)); };
  const esTotal = seg => /total|qued|ser[ií]a|son |suma|en total|con (el )?env[ií]o|\+|=/i.test(seg);
  const fmt = v => '$' + String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  // Precios en la respuesta: "$ 12.500", "$12500", "12.500 pesos", "12 mil", "12,5 mil", "12k", "12 lucas".
  const re = /\$\s?(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?(?:\s?(mil|k)\b)?|\b(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?\s?(mil|k|lucas)\b|\b(\d{1,3}(?:\.\d{3})+|\d{3,})\s?pesos\b/gi;
  const malos = [];
  let arreglado = 0;
  let salida = String(texto || '').split('\n').map(linea => {
    let out = '', desde = 0;
    for (const m of linea.matchAll(re)) {
      const [m0, a, aMil, b, bDec, bMil, c] = m, fin = m.index + m0.length;
      const seg = linea.slice(desde, fin); // lo que se dice desde el precio anterior hasta este
      out += linea.slice(desde, m.index); desde = fin;
      let v = a ? num(a) * (aMil ? 1000 : 1) : b ? (num(b) + (bDec ? Number('0.' + bDec) : 0)) * 1000 : num(c);
      v = Math.round(v);
      const cands = lista.filter(x => nombra(seg, x));
      let bien;
      if (cands.length === 1) bien = okItem(v, cands[0], seg) || (esTotal(seg) && total(v));
      else bien = cerca(directos, v) || (hablaPromo(seg) && cerca(conDescuento, v)) || ((cands.length > 1 || esTotal(seg)) && total(v));
      if (bien) { out += m0; continue; }
      if (cands.length === 1) { arreglado++; malos.push({ dijo: v, real: cands[0].p, item: cands[0].n }); out += fmt(cands[0].p); continue; }
      malos.push({ dijo: v, real: null }); out += m0;
    }
    return out + linea.slice(desde);
  }).join('\n');
  const bloqueado = malos.some(x => x.real === null);
  if (bloqueado) salida = 'Ese precio prefiero confirmártelo con alguien del local, así no te paso un dato mal. Ya les aviso y te escriben por acá';
  return { texto: salida, malos, arreglado, bloqueado };
}
