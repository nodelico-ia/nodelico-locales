#!/usr/bin/env python3
"""Actualiza la copia del proyecto de Apps Script Nodelico_Setup_Fase1 en esta carpeta.

1. Con la sesión de nodelico.ia abierta en Chrome, abrí:
   https://script.google.com/feeds/download/export?id=13ZuGoqHSiZcFXDOTe-QSPENVcsnj-6eUjCQMrvJ0WssGZl1VlSjX3ATC&format=json
   (se descarga Nodelico_Setup_Fase1.json)
2. python3 apps-script/_vivo/actualizar.py ~/Downloads/Nodelico_Setup_Fase1.json
3. Commit de apps-script/_vivo/.
"""
import json, os, sys
AQUI = os.path.dirname(os.path.abspath(__file__))
EXT = {'server_js': '.gs', 'html': '.html', 'json': '.json'}
datos = json.load(open(sys.argv[1], encoding='utf-8'))
vivos = set()
for f in datos['files']:
    nombre = f['name'] + EXT.get(f['type'], '.txt')
    vivos.add(nombre)
    with open(os.path.join(AQUI, nombre), 'w', encoding='utf-8') as s:
        s.write(f['source'] if f['source'].endswith('\n') else f['source'] + '\n')
for n in os.listdir(AQUI):
    if n not in vivos and os.path.splitext(n)[1] in ('.gs', '.html', '.json'):
        os.remove(os.path.join(AQUI, n))
        print('borrado (ya no está en Apps Script):', n)
print(len(vivos), 'archivos copiados')
