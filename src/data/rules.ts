import type { Scenario } from './types';

// Mots-clés repris de l'aide de jeu « Le Front sans joueur » (pages des Règles numériques VF).

export const KEYWORDS: Record<string, string> = {
  'ASSAUT': 'Un tir avec cette arme n’empêche pas une Charge ou un Combat dans la même activation.',
  'AUTOMATIQUE': 'X attaques de tir l’une après l’autre ; cibles différentes possibles si elles sont à 6” les unes des autres.',
  'BALAYAGE': 'X attaques au corps à corps, réparties sur les ennemis engagés.',
  'BÉNI': 'X MARQUEURS BÉNÉDICTION au premier déploiement.',
  'BLOCAGE': '−1 DÉ à l’attaque au corps à corps d’un ennemi qui vient de charger cette figurine.',
  'CHEF': '+1 DÉ aux tests de Moral de sa bande s’il est en jeu, ni À terre ni Hors de combat.',
  'CHEVROTINE': 'À portée longue : −1 DÉ BLESSURE au lieu de −1 DÉ.',
  'CRITIQUE': '+2 DÉS BLESSURE au lieu de +1 sur une réussite critique.',
  'DÉVIATION': 'EXPLOSION ratée : le point d’impact dévie de 7 moins le jet (en pouces), direction choisie par l’adversaire.',
  'ENCOMBRANT': 'Arme à deux mains, même pour une figurine FORT.',
  'ÉQUIPE-FEU': 'Deux figurines activées ensemble ; si l’activation de l’une s’arrête, celle de l’autre aussi.',
  'EXPLOSION': 'Jet de blessure pour chaque figurine dont le socle est dans le rayon et qui voit le point d’impact.',
  'FEU': 'Après le jet de blessure, 1 MARQUEUR SANG de plus, même sur Pas d’effet.',
  'GAZ': 'Après le jet de blessure, 1 MARQUEUR SANG de plus, même sur Pas d’effet.',
  'SHRAPNEL': 'Après le jet de blessure, 1 MARQUEUR SANG de plus, même sur Pas d’effet.',
  'FORT': 'IMMUNITÉ LOURD ; manie une arme de corps à corps à deux mains d’une seule main.',
  'GOLEM': 'Hors de combat devient À terre, sauf sur un jet de massacre ; immunité PEUR et GAZ.',
  'IGNORE ARMURE': 'Ignore les malus de blessure dus à l’armure et aux boucliers.',
  'INFILTRATEUR': 'Se déploie n’importe où hors de vue des ennemis et à 8” ou plus, après les autres.',
  'LANCE-FLAMMES': 'Le tir touche automatiquement, sans jet ni critique.',
  'LOURD': 'Pas de bonus de charge. Arme de tir LOURD : pas de tir en plus d’un mouvement.',
  'MINÉ': 'Toucher le marqueur déclenche une mine : jet de blessure SHRAPNEL.',
  'MORTEL': 'Jet de blessure à 3d6 (4d6 en massacre).',
  'PERFORANT': 'Réduit de 1 le malus de blessure dû à l’armure de la cible.',
  'PEUR': '−1 DÉ aux attaques au corps à corps contre elle ; les figurines PEUR s’ignorent entre elles.',
  'PISTOLET': 'Arme de tir ou de corps à corps ; peut être arme secondaire.',
  'RECHARGEMENT': 'L’activation s’arrête dès que l’ACTION d’attaque est finie.',
  'RÉGÉNÉRATION': 'En s’activant, retire X MARQUEURS SANG.',
  'RISQUÉ': 'Les jets de résolution avec cet équipement deviennent risqués.',
  'ROBUSTE': 'Le premier Hors de combat compte comme À terre.',
  'TIRAILLEUR': 'Chargée sans être engagée : peut esquiver de d3”.',
  'VOL': 'Mesure en l’air, doit finir au sol ; pas de blessure de chute.',
};

/** Retrouve la définition d'un mot-clé, même avec un paramètre : « AUTOMATIQUE (3) ». */
export function keywordText(kw: string): string | undefined {
  const k = kw.toUpperCase().replace(/\s*\(.*\)\s*$/, '').replace(/\s*\d+”?$/, '').trim();
  return KEYWORDS[k];
}

// Vérifiés sur les plans et le texte des Règles numériques VF v5 (p. 146 à 191).
// Repère : x le long des bords de déploiement, z de l'un à l'autre (zones en z < deploy et z > 36 − deploy).
// deploy = (36 − largeur du No Man's Land indiquée sur le plan) / 2.
const C = 18;
export const SCENARIOS: Scenario[] = [
  { id: 'libre', num: '—', name: 'Partie libre', deploy: 6, summary: 'Table vide, place les objectifs toi-même.' },
  { id: 's1', num: 'I', name: 'Revendiquer le No Man’s Land', page: 146, turns: 4, deploy: 6,
    automaTarget: 'L’objectif non contrôlé le plus proche.',
    summary: '4 tours. Fin de chaque tour : 2 PV par objectif contrôlé. Objectifs sur des ruines si possible.',
    objectives: [{ x: 6, z: 12 }, { x: 30, z: 12 }, { x: 6, z: 24 }, { x: 30, z: 24 }] },
  { id: 's2', num: 'II', name: 'Chasse aux héros', page: 149, turns: 5, deploy: 4,
    automaTarget: 'Les objectifs ; cibles prioritaires : tes 3 ÉLITES les plus chers.',
    summary: '5 tours, autant d’ÉLITES que possible. Après le déploiement, chacun note en secret jusqu’à 3 figurines. Événements météo à partir du tour 2. Fin de tour : 1 PV par objectif à 1” d’une de ses figurines + 1 PV par objectif contrôlé.',
    objectives: [{ x: C - 10, z: C }, { x: C + 10, z: C },
      { x: C - 5, z: C - 7, label: 'Mitrailleuse' }, { x: C + 5, z: C - 7, label: 'Batterie de canons' },
      { x: C - 5, z: C + 7, label: 'Mitrailleuse' }, { x: C + 5, z: C + 7, label: 'Batterie de canons' }] },
  { id: 's3', num: 'III', name: 'En quête de reliques', page: 153, turns: 4, deploy: 6,
    automaTarget: 'Le reliquaire libre le plus proche ; le porteur reste à couvert.',
    summary: '4 tours, renforts d3 par tour. Reliquaires 1 et 2 retirés à la fin du tour 1, 3 et 4 à la fin du tour 2. Tours 1–3 : 1 PV par Reliquaire saisi (4 max) ; tour 4 : 2 PV.',
    objectives: [{ x: 6, z: 12, label: 'Reliquaire 1' }, { x: 30, z: 24, label: 'Reliquaire 2' },
      { x: 6, z: 24, label: 'Reliquaire 3' }, { x: 30, z: 12, label: 'Reliquaire 4' },
      { x: C - 6, z: C, label: 'Reliquaire 5' }, { x: C + 6, z: C, label: 'Reliquaire 6' }] },
  { id: 's4', num: 'IV', name: 'Guerre de tranchées', page: 156, turns: 4, deploy: 6,
    automaTarget: 'Attaquant : la tranchée la moins défendue. Défenseur : reste dans ses tranchées.',
    summary: '4 tours, puis d6 : 1–2 fin, sinon 5e tour. Attaquant = plus de figurines ; le défenseur divise sa force par 2. 3 sections de tranchée de 8” dans la zone du défenseur, champ de mines de 12” devant. Fin de tour : défenseur 1 PV, attaquant 2 PV par section de 6”+ tenue.' },
  { id: 's5', num: 'V', name: 'Train blindé', page: 159, turns: 5, deploy: 6,
    automaTarget: 'La porte la plus proche, puis les caisses.',
    summary: 'Livre : table de 48” × 48” (ici 36”). 5 tours. Trois wagons sur talus de 12” × 19” reliés par un pont ; batterie de canons sur le wagon central. Portes à déverrouiller, caisses à ouvrir.' },
  { id: 's6', num: 'VI', name: 'Chasse au dragon', page: 163, turns: 4, deploy: 4,
    automaTarget: 'Les paysans, puis le dragon.',
    summary: '4 tours, puis d6 : 1–2 fin, sinon 5e tour. Dragon au centre, 6 Paysans à plus de 8” du Dragon, 6” les uns des autres et des zones.',
    objectives: [{ x: C, z: C, label: 'Dragon' }] },
  { id: 's7', num: 'VII', name: 'Raid de réapprovisionnement', page: 170, turns: 4, deploy: 6,
    automaTarget: 'Attaquant : la cache la plus proche. Défenseur : reste à 3” de ses caches.',
    summary: '4 tours, renforts d3 par tour. 6 caches posées à tour de rôle (6” des bords et entre elles, 1 max dans la zone du défenseur, aucune à 12” de l’attaquant). Attaquant : 1 PV par cache détruite ; défenseur : 2 PV par cache intacte.' },
  { id: 's8', num: 'VIII', name: 'D’en dessous', page: 173, turns: 4, deploy: 4,
    automaTarget: 'La fosse la plus proche ; avec 2 fioles, file vers son bord.',
    summary: '4 tours, puis d6 : 1–2 fin, sinon 5e tour ; fin immédiate si la Bête s’éveille. 3 fioles par figurine ; 1 PV par fiole extraite.',
    objectives: [{ x: C - 9, z: C, label: 'Fosse' }, { x: C, z: C, label: 'Fosse' }, { x: C + 9, z: C, label: 'Fosse' },
      { x: C - 7, z: 10, label: 'Obus' }, { x: C + 7, z: 10, label: 'Obus' }, { x: C - 7, z: 26, label: 'Obus' }, { x: C + 7, z: 26, label: 'Obus' }] },
  { id: 's9', num: 'IX', name: 'Champs de gloire', page: 180, turns: 4, deploy: 6,
    automaTarget: 'Pas d’objectif : tes ÉLITES.',
    summary: '4 tours, archétype Lignes de tranchées. Points de victoire uniquement par Exploits glorieux.' },
  { id: 's10', num: 'X', name: 'Retenez votre souffle', page: 182, turns: 5, deploy: 6,
    automaTarget: 'Attaquant : le bunker le plus proche. Défenseur : à 1” des bunkers.',
    summary: 'Livre : table de 48” × 48”, attaquant 10”, champ de mines de 12”, défenseur 18” (ici 36”). 5 tours, puis d6 : 1–2 fin, sinon 6e tour. 6 sections de tranchée et 4 bunkers chez le défenseur ; nuages de gaz.' },
  { id: 's11', num: 'XI', name: 'Dominer les hauteurs', page: 187, turns: 5, deploy: 6,
    automaTarget: 'L’objectif le plus haut non contrôlé.',
    summary: '5 tours. Objectifs sur des décors de plus de 6”, le central le plus haut. Objectif prioritaire secret (+3 PV chacun). Fin de tour : 2 PV par objectif contrôlé.',
    objectives: [{ x: C, z: C, label: 'Objectif (le plus haut)' },
      { x: C - 8, z: C - 8 }, { x: C + 8, z: C - 8 }, { x: C - 8, z: C + 8 }, { x: C + 8, z: C + 8 }] },
  { id: 's12', num: 'XII', name: 'La Grande Guerre', page: 190, turns: 4, deploy: 6,
    automaTarget: 'Pas d’objectif : ta figurine la plus chère en vue.',
    summary: '4 tours. Pas d’Exploits glorieux : la victoire ou la mort.' },
];

// Arbres de décision de l'automa (« Le Front sans joueur »).
export interface TreeNode { q?: string; aide?: string; oui?: TreeNode; non?: TreeNode; a?: string; cible?: 'tir' | 'cac' | null; note?: string }

export const AUTOMA = {
  ACTIVATION: { q: 'Une de ses figurines non activées peut-elle Combattre ou Charger ?', aide: 'Après chacune de tes activations.',
    oui: { a: 'Active-la. S’il y en a plusieurs : celle qui fera le plus mal (meilleure arme, cible la plus fragile).' },
    non: { q: 'Une peut-elle Tirer sur une cible en vue et à portée ?',
      oui: { a: 'Active-la. Plusieurs : la meilleure arme, puis celle qui a la cible la plus exposée.' },
      non: { q: 'Une figurine est-elle hors couvert face à tes figurines ?',
        oui: { a: 'Active-la (elle va chercher un couvert ou foncer).' },
        non: { a: 'Active la plus proche de tes figurines.' } } } } as TreeNode,
  PROFILS: {
    assaut: { nom: 'Assaut', arbre: { q: 'Engagée (à 1” d’un ennemi) ?',
      oui: { a: 'Combat avec toutes ses armes de corps à corps.', cible: 'cac' },
      non: { q: 'Un ennemi en vue à 12” ou moins ?',
        oui: { q: 'Peut-elle l’atteindre en charge ?', aide: 'Mouvement + 3” en moyenne ; équipement LOURD : Mouvement seul.',
          oui: { a: 'Charge le plus proche, puis Combat. Saut d’au moins 3” possible au contact : charge plongeante.', cible: 'cac' },
          non: { a: 'Déplacement puis Course vers lui, en finissant à couvert si possible.' } },
        non: { q: 'Objectif du scénario plus proche que tout ennemi ?',
          oui: { a: 'Déplacement puis Course vers l’objectif. À 1” : ACTION du scénario.' },
          non: { a: 'Déplacement puis Course vers l’ennemi le plus proche, de couvert en couvert.' } } } } as TreeNode },
    tir: { nom: 'Tir', arbre: { q: 'Engagée (à 1” d’un ennemi) ?',
      oui: { q: 'L’ennemi est-il plus fort qu’elle au corps à corps ?',
        oui: { a: 'Repli vers un couvert, puis Tir si son arme le permet (pas d’arme LOURD).', cible: 'tir' },
        non: { a: 'Combat.', cible: 'cac' } },
      non: { q: 'Une cible en vue et à portée ?',
        oui: { q: 'Est-elle à couvert ou en hauteur ?',
          oui: { a: 'Tir sans bouger.', cible: 'tir', note: 'RECHARGEMENT : l’activation s’arrête après le tir.' },
          non: { q: 'Son arme est-elle LOURD ?', oui: { a: 'Tir sans bouger.', cible: 'tir' },
            non: { a: 'Déplacement vers un couvert d’où elle garde sa cible, puis Tir.', cible: 'tir' } } },
        non: { q: 'Un couvert d’où elle verrait une cible est-il à portée de Déplacement ?',
          oui: { a: 'Déplacement jusqu’à ce couvert (en hauteur si possible), puis Tir.', cible: 'tir' },
          non: { q: 'Objectif du scénario plus proche que tout ennemi ?',
            oui: { a: 'Déplacement (et Course) vers un couvert d’où elle voit l’objectif ; à 1” : ACTION du scénario.' },
            non: { a: 'Déplacement puis Course vers l’ennemi le plus proche, en finissant à couvert.' } } } } } as TreeNode },
    hybride: { nom: 'Hybride', arbre: { q: 'Engagée (à 1” d’un ennemi) ?',
      oui: { a: 'Combat (un pistolet peut servir d’arme secondaire).', cible: 'cac' },
      non: { q: 'Un ennemi en vue à 6” ou moins ?',
        oui: { q: 'A-t-elle une arme de tir ASSAUT ?',
          oui: { a: 'Tir avec elle sur cet ennemi, puis Charge et Combat.', cible: 'cac' },
          non: { a: 'Charge puis Combat.', cible: 'cac' } },
        non: { q: 'Une cible en vue et à portée ?',
          oui: { a: 'Tir, puis Déplacement vers l’ennemi le plus proche en finissant à couvert (sauf arme LOURD ou RECHARGEMENT).', cible: 'tir' },
          non: { q: 'Objectif du scénario plus proche que tout ennemi ?',
            oui: { a: 'Déplacement puis Course vers l’objectif. À 1” : ACTION du scénario.' },
            non: { a: 'Déplacement puis Course vers l’ennemi le plus proche, en finissant à couvert.' } } } } } as TreeNode },
  },
  CIBLE_TIR: ['hors couvert', 'la plus proche', 'À terre, puis le plus de MARQUEURS SANG', 'pas encore activée'],
  CIBLE_CAC: ['À terre', 'le plus de MARQUEURS SANG', 'la plus dangereuse', 'pas encore activée'],
};

export type AutomaProfile = keyof typeof AUTOMA.PROFILS;

/** Devine le profil automa d'une figurine à partir de ses armes. */
export function guessProfile(weapons: { kind: string; range?: number; keywords?: string[] }[]): AutomaProfile {
  const shooting = weapons.filter(w => w.kind === 'tir');
  if (shooting.some(w => (w.range ?? 0) >= 18 && !(w.keywords ?? []).some(k => /ASSAUT|PISTOLET/.test(k)))) return 'tir';
  if (shooting.length === 0) return 'assaut';
  return 'hybride';
}

export const INJURY_TABLE = [
  { max: 1, label: 'Pas d’effet' },
  { max: 6, label: 'Blessure légère : 1 MARQUEUR SANG' },
  { max: 8, label: 'À terre + 1 MARQUEUR SANG (2 si déjà À terre)' },
  { max: 99, label: 'Hors de combat' },
];
