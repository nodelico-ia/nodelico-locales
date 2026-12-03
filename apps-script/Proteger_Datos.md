# Proteger datos (3/12/2026)

Archivo: `Proteger_Datos.gs` (prefijo `pd`), en el proyecto Apps Script Nodelico_Setup_Fase1.
Ganchos en otros archivos: `Proteger_Datos_ganchos.json` (se aplican con `node pruebas/aplicar_ganchos.js`).

## 1. Turnos y reservas duplicados

| Camino | Antes | Ahora |
|---|---|---|
| Página de turnos y canchas (`tu_reservar`) | Candado + revisa que el horario siga libre | Igual, y guarda en la planilla antes de soltar el candado |
| Bot de WhatsApp (turnos) | Usa `tu_reservar` | Igual que la página |
| Bot de WhatsApp (reservas de restaurante) | Candado + capacidad (pestaña Espacios) | Igual, y guarda antes de soltar el candado |
| Clases (página y bot) | Candado + cupo | Igual, y guarda antes de soltar el candado |
| Panel de turnos y canchas (`panel_nuevo`) | **No revisaba**: se podían dar dos turnos al mismo horario | Avisa "Ese horario ya está ocupado para Carla: 18:30 Ana (Corte)". Si el dueño toca Guardar otra vez en 3 minutos, lo da igual |
| Panel del restaurante (`salon_reserva`) | **No miraba la capacidad**, y el ID no tenía nada al azar | Mira la capacidad igual que el bot, con el mismo "tocá Guardar otra vez"; el ID lleva dos cifras al azar |

Si el candado no llega en 20 s (mucha gente a la vez), la página dice "Hay mucha gente reservando a la vez. Probá de nuevo en unos segundos."

## 2. Backups semanales

- `pdInstalarBackups()` (ya corrido el 3/12): activador `pdBackupSemanal` los domingos entre las 4 y las 5 (hora de Buenos Aires).
- Copia el registro `Nodelico_Locales` y la planilla de cada local a **NODELICO_OPERACIONES › Backups de locales › aaaa-mm-dd**.
- Guarda 8 semanas. Las carpetas más viejas van a la papelera de Drive (se recuperan durante 30 días).
- Si son muchos locales, corta a los 4,5 minutos y sigue sola un minuto después (`pdBackupSeguir`).
- Si alguna copia falla, manda un mail a la cuenta de Nodelico.
- Las copias no se comparten con nadie: quedan solo en el Drive de Nodelico (Ley 25.326).
- Backup puntual antes de un cambio grande: `pdBackupAhora('estudio-bruma')`.

## 3. Cómo restaurar

Desde el editor de Apps Script (Nodelico_Setup_Fase1), en cualquier archivo, correr por ejemplo:

```js
pdRestaurar('estudio-bruma', '2026-12-06')            // toda la planilla
pdRestaurar('estudio-bruma', '2026-12-06', 'Turnos')  // solo una pestaña
```

- Primero guarda una copia de cómo está ahora ("antes de restaurar") en la carpeta de backups. Si la restauración no era lo que se quería, se restaura desde esa copia.
- Copia valores y fórmulas a la **misma** planilla: el link, la página, el panel y el bot siguen igual. Formatos y validaciones no se tocan.
- La fecha es el nombre de la carpeta del backup.

## 4. Pruebas

- `node pruebas/proteger_datos/pd.test.js` con `GS=<carpeta con los .gs y los ganchos aplicados>`: 25 pruebas con datos ficticios (página, bot, panel, restaurante, mensaje de candado, limpieza de 8 semanas).
- `pdProbarRestauracion()` en Apps Script (3/12, OK): arma una planilla ficticia, la respalda, borra dos turnos, pisa un nombre y vacía Clientes; restaura y compara. Resultado: `{"roto_antes_de_restaurar":true,"igual_al_original_despues":true}`. Todo lo de prueba queda en la papelera.
- Primer backup real 3/12: 21 planillas copiadas, 0 errores, en 49 segundos.
- Concurrencia en vivo (Estudio Bruma, datos ficticios): 8 reservas al mismo horario a la vez por la página: gana 1 y las otras 7 reciben "Ese horario se acaba de ocupar. Elegí otro." Antes del cambio, el panel daba un turno encimado sin avisar.
