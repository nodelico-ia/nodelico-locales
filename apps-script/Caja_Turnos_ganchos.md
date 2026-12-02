# Ganchos de Caja_Turnos.gs

Cambios mínimos en otros archivos de Apps Script (cada uno reemplaza el texto de "Antes" por el de "Después").

## Turnos_Local.gs

Antes:
```js
  return nlSalida_(r, e);
}
```
Después:
```js
  if (typeof cjAnotar_ === 'function') cjAnotar_(body, Object.assign({ slug }, T), r); // Caja_Turnos.gs: historial
  return nlSalida_(r, e);
}
```

## Turnos_Local.gs

Antes:
```js
  if (esPanel && String(b.k || q.k || '') !== String(cfg.codigo_panel || '-')) return accion ? { resp: { ok: false, error: 'El código del panel no es válido.' } } : { html: NL_NOEXISTE };
```
Después:
```js
  const cjR = esPanel && typeof cjRol_ === 'function' ? cjRol_(ss, cfg, b.k || q.k) : null; // Caja_Turnos.gs: dueño o profesional
  if (esPanel && !cjR && String(b.k || q.k || '') !== String(cfg.codigo_panel || '-')) return accion ? { resp: { ok: false, error: 'El código del panel no es válido.' } } : { html: NL_NOEXISTE };
```

## Turnos_Local.gs

Antes:
```js
  if (typeof clManejar_ === 'function') { const rc
```
Después:
```js
  if (typeof cjManejar_ === 'function') { const rj = cjManejar_(q, b, T, ss, D, L, lock, cjR); if (rj) return rj; } // Caja_Turnos.gs
  if (typeof clManejar_ === 'function') { const rc
```

## Turnos_Local.gs

Antes:
```js
fotos: String(r.Fotos || '').split(',').filter(Boolean).length }))
```
Después:
```js
fotos: String(r.Fotos || '').split(',').filter(Boolean).length, cobrado: String(r.Cobrado == null ? '' : r.Cobrado).trim() === '' ? null : tuNum_(r.Cobrado), medio: r['Medio de pago'] || '' }))
```

## Turnos_Local.gs

Antes:
```js
const pr = tuNum_(r.Precio); f.atendidos++;
```
Después:
```js
const pr = typeof cjMonto_ === 'function' ? cjMonto_(r, tot, f) : tuNum_(r.Precio); f.atendidos++;
```

## Turnos_Local.gs

Antes:
```js
return { ok: true, titulo, desde: tuEtiqueta_(desde)
```
Después:
```js
return { ok: true, caja: typeof cjNumeros_ === 'function' ? cjNumeros_(ss, desde, hasta) : null, titulo, desde: tuEtiqueta_(desde)
```

## Turnos_Local.gs

Antes:
```js
</script>${TU_BOT_UI}${TM.panelUi || ''}
```
Después:
```js
</script>${TU_BOT_UI}${TM.panelUi || ''}${typeof cjPanelUi_ === 'function' ? cjPanelUi_(D, L) : ''}
```

## Resumen_Turnos.gs

Antes:
```js
    ops: ops, promedio:
```
Después:
```js
    caja: typeof cjResumenDia_ === 'function' ? cjResumenDia_(ss, hoy) : null, // Caja_Turnos.gs
    ops: ops, promedio:
```

## Resumen_Turnos.gs

Antes:
```js
  if (R.ops.length) h += bloque('Opiniones de hoy'
```
Después:
```js
  if (R.caja) { const C = R.caja; // Caja_Turnos.gs: lo cobrado de verdad
    h += bloque('Caja de hoy', '<table style="width:100%;border-collapse:collapse;font-size:14px">' + fila('Cobrado', rsPlata_(C.cobrado + C.propinas)) +
      Object.keys(C.porMedio).map(m => fila('&nbsp;&nbsp;' + rsEsc_(m), rsPlata_(C.porMedio[m]))).join('') + (C.propinas ? fila('Propinas (de los profesionales)', rsPlata_(C.propinas)) : '') +
      (C.productos ? fila('Productos vendidos', rsPlata_(C.productos)) : '') + (C.gastos ? fila('Gastos', rsPlata_(C.gastos)) : '') +
      fila('Cierre de caja', C.cerrada ? (C.dif ? (C.dif < 0 ? 'faltaron ' : 'sobraron ') + rsPlata_(Math.abs(C.dif)) : 'justo') : 'sin cerrar') + '</table>' +
      (C.sinCobrar ? '<div style="font-size:12px;color:' + mut + ';margin-top:6px">' + C.sinCobrar + ' turno(s) atendido(s) sin cobrar en el panel.</div>' : '')); }
  if (R.ops.length) h += bloque('Opiniones de hoy'
```
