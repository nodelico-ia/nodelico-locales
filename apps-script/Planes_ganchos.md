# Planes.gs · ganchos

`plPuerta_` frena en el servidor lo que el local no contrató. Va primero en `doGet` y `doPost` de **Pagina_Local.gs**:

```js
function doGet(e) { var plg = typeof plPuerta_ === 'function' ? plPuerta_(e, {}) : null; if (plg) return plg; ...
function doPost(e) {
  var b = {}; try { ... } catch (x) {}
  var pl = typeof plPuerta_ === 'function' ? plPuerta_(e, b) : null; if (pl) return pl;
  ...
```

Local sin plan cargado (columna Plan vacía en Locales) = pasa todo, como antes.
