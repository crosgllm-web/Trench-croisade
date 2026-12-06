# Format des bandes (JSON)

Une bande est un fichier `.json` qu’on importe depuis le menu (☰ → « Importer une bande »).
Un fichier peut contenir une bande, ou une liste de bandes `[ {...}, {...} ]`.
Exemples complets dans [`examples/`](../examples).

```json
{
  "id": "compagnie-varn",
  "name": "Compagnie du Lieutenant Varn",
  "faction": "Principauté de Nouvelle-Antioche",
  "color": "#6f7d4f",
  "notes": "Texte libre affiché sous la liste",
  "units": [
    {
      "id": "lieutenant",
      "name": "Lt. Varn",
      "type": "Lieutenant",
      "elite": true,
      "cost": 60,
      "costGlory": 0,
      "move": 6,
      "ranged": 1,
      "melee": 1,
      "armour": 1,
      "base": 32,
      "look": "officier",
      "keywords": ["CHEF"],
      "weapons": [
        { "name": "Pistolet automatique", "kind": "tir", "range": 12, "keywords": ["PISTOLET"] },
        { "name": "Sabre de tranchée", "kind": "cac", "hit": 0, "injury": 0 }
      ],
      "equipment": ["Armure standard"],
      "abilities": [
        { "name": "En avant !", "type": "action", "text": "Description de la capacité." }
      ]
    }
  ]
}
```

## Champs

| Champ | Obligatoire | Sens |
|---|---|---|
| `name` | oui | Nom de la bande |
| `faction` | non | Nom de la faction (si elle contient « Graal », l’adversaire a −1 DÉ au Moral) |
| `color` | non | Couleur hexadécimale des socles et de l’interface |
| `units[]` | oui | **Une entrée par figurine** (deux soldats identiques = deux entrées) |

### Figurine (`units[]`)

| Champ | Sens |
|---|---|
| `name` | Nom affiché (obligatoire) |
| `type` | Type de troupe tel qu’écrit dans la liste |
| `elite` | `true` pour une ÉLITE |
| `cost`, `costGlory` | Coût en ducats et en points de gloire |
| `move` | Mouvement en pouces (obligatoire) |
| `ranged`, `melee` | Tir et Corps à corps en DÉS : `1` = +1 DÉ, `-1` = −1 DÉ |
| `armour` | Armure en valeur positive : `1` = −1 au jet de blessure |
| `base` | Diamètre du socle en mm (25, 32, 40, 50…) |
| `look` | Silhouette générée si aucun modèle 3D n’est importé : `soldat`, `officier`, `lourd`, `bete`, `pretre`, `tireur` |
| `keywords[]` | Mots-clés de la figurine : `CHEF`, `PEUR`, `FORT`, `ROBUSTE`, `BÉNI (2)`… |
| `weapons[]` | Armes (voir ci-dessous) |
| `equipment[]` | Équipement, texte libre |
| `abilities[]` | Capacités : `name`, `text`, `type` = `action`, `passif` ou `unique` (une fois par partie) |

### Arme (`weapons[]`)

| Champ | Sens |
|---|---|
| `name` | Nom |
| `kind` | `tir`, `cac` ou `grenade` |
| `range` | Portée en pouces (tir, grenade) |
| `hit` | Modificateur au jet de résolution, en DÉS |
| `injury` | Modificateur au jet de blessure (+1, +2…) |
| `keywords[]` | `ASSAUT`, `LOURD`, `CRITIQUE`, `MORTEL`, `PERFORANT`, `IGNORE ARMURE`, `FEU`, `GAZ`, `SHRAPNEL`, `LANCE-FLAMMES`, `CHEVROTINE`, `AUTOMATIQUE (3)`, `BALAYAGE (2)`, `PISTOLET`… |

Ces mots-clés sont **calculés automatiquement** pendant les attaques :
CRITIQUE, MORTEL, PERFORANT, IGNORE ARMURE, FEU/GAZ/SHRAPNEL, LANCE-FLAMMES, CHEVROTINE, PEUR, BLOCAGE, ROBUSTE.
Les autres s’affichent sur la carte avec leur définition au survol.

## Récupérer les bandes depuis ton projet Claude

Colle ce message dans le projet Claude où tu as construit tes bandes :

> Pour chacune de mes bandes, donne-moi un fichier JSON au format suivant, sans commentaire autour :
> `{ "name", "faction", "color", "units": [ { "id", "name", "type", "elite", "cost", "costGlory", "move", "ranged", "melee", "armour", "base", "look", "keywords": [], "weapons": [ { "name", "kind": "tir"|"cac"|"grenade", "range", "hit", "injury", "keywords": [] } ], "equipment": [], "abilities": [ { "name", "type": "action"|"passif"|"unique", "text" } ] } ] }`.
> Une entrée par figurine. `ranged` et `melee` en nombre de DÉS (+1 → 1, −1 → −1). `armour` en positif (armure −1 → 1). `base` en mm.
> `look` parmi soldat, officier, lourd, bete, pretre, tireur.

Enregistre chaque réponse dans un fichier `.json` puis importe-le.

## Import direct du Registre des bandes

Le menu « Importer une bande » accepte aussi le fichier exporté par l'outil **Registre des bandes**
(`"format": "registre-trench-crusade"`). Les profils et l'équipement sont recalculés à partir du
catalogue `src/data/catalogue.json` (extrait de `DATA` du Registre) : options (et les mots-clés
qu'elles donnent), ajustements (`adj`), armure incluse, mercenaires (`"merc": true`), coût total.

Le catalogue contient tout le Registre : les 8 factions, leurs 17 variantes (173 profils),
les 10 mercenaires et les 237 pièces d'équipement. Après une mise à jour du Registre, régénère-le :

```bash
python tools/extraire-catalogue.py "D:/Trench/Registre des bandes.html"
```
