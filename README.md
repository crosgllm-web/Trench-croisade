# Trench Croisade

Simulateur de table en 3D pour jouer à **Trench Crusade**, dans l’esprit de Tabletop Simulator :
table de 36” × 36”, caméra libre, figurines déplaçables librement, règle de mesure, cartes d’unités,
capacités, résolution des tirs et des combats, journal de partie et **sauvegarde automatique**.

![Capture](docs/capture.png)

Tout tourne dans le navigateur, sans serveur. Les parties sont enregistrées en continu dans le navigateur
(localStorage) : on ferme l’onglet quand on veut, on retrouve la partie au même endroit en le rouvrant.

## Lancer

```bash
npm install
npm run dev
```

Puis ouvrir l’adresse affichée (http://localhost:5173). `npm run build` produit un site statique dans `dist/`
(hébergeable tel quel, par exemple sur GitHub Pages).

## Ce que fait la version actuelle

- **Table 3D** en pouces, caméra libre (orbite, zoom, déplacement au clavier), vues prédéfinies, grille de 1” en option.
- **Figurines** générées en 3D, sur socles à la bonne taille (32 mm, 40 mm…), aux couleurs de la bande.
  Chaque profil peut recevoir **son propre modèle 3D** (`.glb`, `.gltf`, `.stl`, `.obj`) depuis sa carte : il est
  mis à l’échelle automatiquement et gardé dans le navigateur.
- **Activation selon les règles** (p. 33 à 37) : on choisit une figurine, puis on déclare ses ACTIONS sur sa carte :
  Déplacement, Course (jet risqué), Charge (d6 + Mouvement, 12” max, sur une cible à 12”) ou Repli, Tir, Combat
  (deux armes au plus, la seconde en arme secondaire), ACTIONS des capacités. Chaque type une fois ; une seule des
  trois actions Déplacement / Charge / Repli ; Tir et Charge/Combat exclusifs sauf ASSAUT ; PISTOLET au contact ;
  LOURD sans mouvement ; RECHARGEMENT et jet risqué raté terminent l’activation ; une figurine À terre se relève
  avec un Mouvement réduit de moitié. Le déplacement déclaré est limité au cercle autorisé, et refusé s’il finit à
  1” d’un ennemi (sauf charge) ou, pour un repli, à 1” ou moins.
- **Placement libre** : Maj + glisser (déploiement, corrections), et un volet « Hors activation » sur la carte pour
  les attaques de réaction. Rotation avec R / Maj+R ou Alt + molette.
- **Dés 3D** à la manière de Dice So Nice : vraie physique, son de roulement, dés gardés mis en évidence, dés aux
  couleurs et au symbole de chaque faction (croix, croissant, ancre, calice…). Désactivables dans l’onglet Dés.
- **Règle** (M) : mesure libre, ou socle à socle en partant/arrivant sur une figurine. Figurine sélectionnée + survol
  d’une autre : distance socle à socle instantanée. Survol d’une arme sur la carte : cercles de portée courte/longue.
- **Liste des unités** des deux bandes ; au survol la carte apparaît, au clic elle s’ouvre à droite avec ses commandes.
- **Cartes** : caractéristiques, armes, mots-clés (définition au survol), équipement, capacités avec bouton « Utiliser »
  (les capacités uniques sont barrées une fois utilisées). Les capacités adverses sont visibles de la même façon.
- **Attaques** : « Tirer » / « Combattre » puis clic sur la cible. Distance, portée longue, couvert, hauteur, charge
  plongeante, arme secondaire, PEUR, BLOCAGE, marqueurs Sang et Bénédiction, massacre, armure et mots-clés
  d’arme sont pris en compte ; le résultat (Sang, À terre, Hors de combat) est appliqué à la cible.
- **Tour de jeu** : phases, Initiative calculée (moins de figurines debout, sinon départage), fin de tour avec tests
  de Moral automatiques (CHEF, Graal noir, Secouée, fuite).
- **Automa** « Le Front sans joueur » : arbres de décision intégrés quand l’adversaire est joué par l’automa.
- **Scénarios** I à XII vérifiés sur le livre : durée, zones de déploiement, objectifs et marqueurs placés comme sur
  les plans (fosses, obus, reliquaires, ouvrages défensifs…), résumé des points de victoire, objectif de l’automa.
- Annuler / rétablir (Ctrl+Z / Ctrl+Y), plusieurs parties sauvegardées, export / import de partie en `.json`,
  capture d’écran.

## Bandes

Le catalogue complet du Registre des bandes est intégré (toutes les factions, variantes et mercenaires) :
un export du Registre s’importe directement. Pour jouer avec d’autres bandes,
importe-les depuis le menu : le format et un message prêt à coller dans ton projet Claude sont dans
[docs/FORMAT-BANDES.md](docs/FORMAT-BANDES.md).

## Commandes

| Action | Commande |
|---|---|
| Déplacer une figurine | ACTION sur sa carte, puis clic gauche + glisser dessus |
| Placement libre | Maj + glisser |
| Tourner la caméra | clic gauche + glisser dans le vide |
| Déplacer la caméra | clic droit + glisser, ou ZQSD / WASD / flèches |
| Zoom | molette |
| Tourner la figurine | R / Maj+R, ou Alt + molette |
| Règle | M |
| Marquer activée | Espace |
| Centrer sur la sélection | F |
| Grille 1” | G |
| Annuler / rétablir | Ctrl+Z / Ctrl+Y |
| Sauvegarder tout de suite | Ctrl+S (la sauvegarde est de toute façon automatique) |

## Organisation du code

```
src/
  data/      types, bandes d’exemple, règles (mots-clés, scénarios, automa)
  game/      état de partie, sauvegarde, annulation, dés et résolution des attaques
  three/     scène 3D (table, caméra, glisser-déposer, mesure) et figurines
  ui/        interface (listes, cartes, menus, panneaux)
```

## Feuille de route

1. Décors : éléments posables (murs, barricades, cratères, bâtiments) et tranchées modulaires 36” (tuiles A à K),
   avec hauteur, couvert et terrain difficile/dangereux.
2. Ligne de vue calculée en 3D et détection automatique du couvert.
3. Mise en place des scénarios du livre (zones de déploiement et objectifs exacts).
4. Phase de campagne (pertes, promotions, progression, trésorerie).

Aide de jeu non officielle. Trench Crusade est une marque de Factory Fortress Inc.
