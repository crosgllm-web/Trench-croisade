"""Extrait le catalogue (DATA) du « Registre des bandes » vers src/data/catalogue.json.

Usage : python tools/extraire-catalogue.py "D:/Trench/Registre des bandes.html"

Le Registre est la source de vérité des profils (factions, variantes, mercenaires,
armurerie, équipement) ; relancer ce script après chaque mise à jour du Registre.
"""
import json
import re
import sys
from pathlib import Path

src = Path(sys.argv[1] if len(sys.argv) > 1 else 'D:/Trench/Registre des bandes.html')
html = src.read_text(encoding='utf-8')
m = re.search(r'^const DATA = (\{.*\});?\s*$', html, re.M)
if not m:
    sys.exit('DATA introuvable dans ' + str(src))
data = json.loads(m.group(1))

def by_id(items):
    return {x['id']: x for x in items}

out = {
    'source': src.name,
    'eq': data['eq'],
    'factions': {f['id']: {**f, 'unites': by_id(f['unites'])} for f in data['factions']},
    'mercs': by_id(data['mercs']),
    'mercRegles': data['mercRegles'],
    'og': data['og'],
    'seuils': data['seuils'],
}
dest = Path(__file__).resolve().parent.parent / 'src' / 'data' / 'catalogue.json'
dest.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
n = sum(len(f['unites']) for f in out['factions'].values())
print(f"{dest}: {len(out['factions'])} factions, {n} profils, {len(out['mercs'])} mercenaires, {len(out['eq'])} équipements")
