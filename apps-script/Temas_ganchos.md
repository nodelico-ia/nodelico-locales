# Ganchos de Temas.gs en el proyecto Apps Script

Temas.gs vive en el proyecto Apps Script `Nodelico_Setup_Fase1`. Para que funcione, estos archivos llaman a sus funciones (todas con `typeof ... === 'function'`, así que sin Temas.gs todo sigue igual):

- **Turnos_Local.gs**
  - `tuTema_(D)` ahora llama a `tuTemaBase_(D)` (el diseño del rubro de siempre) y le pasa el resultado a `tmAplicar_`.
  - CSS del panel: al final del `<style>` va `${TM.panelCss || ''}`.
  - HTML del panel: antes de `</body>` va `${TM.panelUi || ''}` (botón "Estilo" con vista previa).
  - `tuManejar_`: después del gancho de Clases.gs, `tmManejar_` atiende la acción `panel_estilo`.
- **Alta.gs** (`alCrear_`, turnos): `Object.assign(cfg, tmAlta_(d))` guarda el tema elegido en el formulario.

Planilla (Configuración): `tema`, `tema_color`, `tema_letra`. `migrarTemasTodo()` agrega esas filas a la plantilla, las demos y todos los locales de turnos.
