// ---------------------------------------------------------------------------
// CATALOGUE — extrait du « Registre des bandes » (artefact Claude du joueur).
// Même structure que DATA.eq et DATA.factions[].unites de cet outil, pour
// pouvoir y recopier d'autres entrées telles quelles.
// Seules les entrées utiles aux bandes de test sont reprises ici.
// ---------------------------------------------------------------------------

export interface CatEq {
  nom: string;
  cat: 'tir' | 'cac' | 'grenade' | 'armure' | 'bouclier' | 'materiel' | 'special' | 'pouvoir';
  mains: number;
  portee: string;
  mots: string;
  regles?: string;
  arm: number;
}

export interface CatUnit {
  nom: string;
  elite: boolean;
  cout: number;
  mvt: string;
  tir: string;
  cac: string;
  armure: string;
  socle: string;
  base?: { eq: string; inclus: boolean }[];
  options?: { id: string; nom: string; texte: string }[];
  capacites: { nom: string; action: boolean; texte: string }[];
  mots: string[];
  page?: number;
}

export interface CatFaction { nom: string; unites: Record<string, CatUnit> }

export const EQ: Record<string, CatEq> = {
  arme_chevrotine: { nom: 'Arme à chevrotine', cat: 'tir', mains: 2, portee: '12”', mots: '+1 DÉ, CHEVROTINE', arm: 0 },
  fusil_verrou: { nom: 'Fusil à verrou', cat: 'tir', mains: 2, portee: '24”', mots: '–', arm: 0 },
  fusil_sniper: { nom: 'Fusil de sniper', cat: 'tir', mains: 2, portee: '48”', mots: '+1 DÉ, CRITIQUE, RISQUÉ', regles: 'Dans le mille : sur une réussite critique, le jet de blessure gagne IGNORE ARMURE.', arm: 0 },
  fusil_semi_auto: { nom: 'Fusil semi-automatique', cat: 'tir', mains: 2, portee: '24”', mots: 'ASSAUT', arm: 0 },
  mitrailleuse: { nom: 'Mitrailleuse', cat: 'tir', mains: 2, portee: '36”', mots: 'AUTOMATIQUE 3, LOURD, RECHARGEMENT', arm: 0 },
  mousquet: { nom: 'Mousquet', cat: 'tir', mains: 2, portee: '18”', mots: '−1 DÉ BLESSURE', arm: 0 },
  pistolet: { nom: 'Pistolet', cat: 'tir', mains: 1, portee: '12”/CàC', mots: 'PISTOLET', arm: 0 },
  pistolet_auto: { nom: 'Pistolet automatique', cat: 'tir', mains: 1, portee: '12”/CàC', mots: 'ASSAUT, AUTOMATIQUE 2, PISTOLET', arm: 0 },
  pistolet_mitrailleur: { nom: 'Pistolet-mitrailleur', cat: 'tir', mains: 2, portee: '16”', mots: 'ASSAUT', regles: 'Rafales rapides : deux ACTIONS de Tir par activation avec cette arme.', arm: 0 },
  tromblon: { nom: 'Tromblon', cat: 'tir', mains: 2, portee: '10”', mots: 'SHRAPNEL', arm: 0 },
  arme_hast: { nom: 'Arme d’hast', cat: 'cac', mains: 2, portee: 'CàC', mots: 'BLOCAGE, ENCOMBRANT', arm: 0 },
  baionnette: { nom: 'Baïonnette', cat: 'cac', mains: 2, portee: 'CàC', mots: 'ENCOMBRANT', regles: 'Se fixe sur une arme à tenon de baïonnette.', arm: 0 },
  couteau_tranchee: { nom: 'Couteau de tranchée', cat: 'cac', mains: 1, portee: 'CàC', mots: '−1 DÉ', arm: 0 },
  epee_hache: { nom: 'Épée/Hache', cat: 'cac', mains: 1, portee: 'CàC', mots: 'CRITIQUE', arm: 0 },
  epee_hache_2m: { nom: 'Épée/Hache à deux mains', cat: 'cac', mains: 2, portee: 'CàC', mots: '+1 DÉ BLESSURE, CRITIQUE, LOURD', arm: 0 },
  gourdin_tranchee: { nom: 'Gourdin de tranchée', cat: 'cac', mains: 1, portee: 'CàC', mots: '–', arm: 0 },
  grand_marteau: { nom: 'Grand marteau/Maillet', cat: 'cac', mains: 2, portee: 'CàC', mots: '+1 MODIFICATEUR BLESSURE, LOURD', arm: 0 },
  misericorde: { nom: 'Miséricorde', cat: 'cac', mains: 1, portee: 'CàC', mots: '–', regles: 'Mise à mort : IGNORE ARMURE contre une cible À terre.', arm: 0 },
  pilleurs_hache_abordage: { nom: 'Hache d’abordage', cat: 'cac', mains: 1, portee: 'CàC', mots: 'CRITIQUE, PERFORANT, RISQUÉ', regles: 'Abordage : +1 DÉ aux jets risqués pour escalader une surface abrupte.', arm: 0 },
  pilleurs_chalumeau: { nom: 'Chalumeau d’épaviste', cat: 'cac', mains: 2, portee: 'CàC', mots: 'PERFORANT, BLOCAGE, ENCOMBRANT, FEU', arm: 0 },
  lame_sacrificielle: { nom: 'Lame sacrificielle', cat: 'cac', mains: 1, portee: 'CàC', mots: '+2 MODIFICATEURS BLESSURE, RISQUÉ', arm: 0 },
  grenades_frag: { nom: 'Grenades à fragmentation', cat: 'grenade', mains: 0, portee: '8”', mots: 'ASSAUT, EXPLOSION 2”, IGNORE COUVERT, IGNORE PORTÉE LONGUE, SHRAPNEL', arm: 0 },
  grenades_gaz: { nom: 'Grenades à gaz', cat: 'grenade', mains: 0, portee: '8”', mots: '−1 DÉ BLESSURE, ASSAUT, EXPLOSION 3”, GAZ, IGNORE ARMURE, IGNORE COUVERT, IGNORE PORTÉE LONGUE', arm: 0 },
  grenades_incendiaires: { nom: 'Grenades incendiaires', cat: 'grenade', mains: 0, portee: '8”', mots: 'ASSAUT, FEU, IGNORE COUVERT, IGNORE PORTÉE LONGUE', regles: 'Feu liquide : critique → IGNORE ARMURE.', arm: 0 },
  bouclier_tranchee: { nom: 'Bouclier de tranchée', cat: 'bouclier', mains: 1, portee: '–', mots: '−1 MODIFICATEUR BLESSURE', arm: -1 },
  armure_renforcee: { nom: 'Armure renforcée', cat: 'armure', mains: 0, portee: '–', mots: '−2 MODIFICATEURS BLESSURE', arm: -2 },
  armure_standard: { nom: 'Armure standard', cat: 'armure', mains: 0, portee: '–', mots: '−1 MODIFICATEUR BLESSURE', arm: -1 },
  armure_mecanisee: { nom: 'Armure mécanisée', cat: 'armure', mains: 0, portee: '–', mots: '−3 MODIFICATEURS BLESSURE', regles: 'Volumineux : pas de bouclier de tranchée, bonus de charge d3”, socle 40 mm. Inamovible : un résultat À terre devient Blessure légère.', arm: -3 },
  cuirasse_genie: { nom: 'Cuirasse du génie', cat: 'armure', mains: 0, portee: '–', mots: '−2 MODIFICATEURS BLESSURE, IMMUNITÉ SHRAPNEL', regles: 'Armure balistique : −1 DÉ BLESSURE contre les attaques SHRAPNEL, même avec IGNORE ARMURE.', arm: -2 },
  babiole_impie: { nom: 'Babiole impie', cat: 'materiel', mains: 0, portee: '–', mots: 'CONSOMMABLE', regles: 'Talisman : une fois par partie, un jet risqué raté ne met pas fin à l’activation.', arm: 0 },
  casque_combat: { nom: 'Casque de combat', cat: 'materiel', mains: 0, portee: '–', mots: 'IMMUNITÉ SHRAPNEL', arm: 0 },
  contrat_ame: { nom: 'Contrat de vente d’âme', cat: 'materiel', mains: 0, portee: '–', mots: '–', regles: 'Exode enflammé : mise Hors de combat, 1 MARQUEUR SANG à chaque ennemi à 1” (sauf IMMUNITÉ FEU).', arm: 0 },
  marque_infernale: { nom: 'Marque infernale', cat: 'materiel', mains: 0, portee: '–', mots: 'IMMUNITÉ FEU', arm: 0 },
  masque_gaz: { nom: 'Masque à gaz', cat: 'materiel', mains: 0, portee: '–', mots: 'IMMUNITÉ GAZ', arm: 0 },
  trousse_soins: { nom: 'Trousse de soins', cat: 'materiel', mains: 0, portee: '–', mots: '–', regles: 'ACTION Soins (jet risqué) : retirer 1 MARQUEUR SANG à elle ou un ami à 1”, ou relever un ami À terre à 1”.', arm: 0 },
  pelle: { nom: 'Pelle', cat: 'materiel', mains: 0, portee: '–', mots: '–', regles: 'Trou de combat : COUVERT en terrain dégagé tant qu’elle ne bouge pas ; peut servir d’arme de corps à corps à 2 mains.', arm: 0 },
  pilleurs_talisman: { nom: 'Talisman en dent de requin', cat: 'materiel', mains: 0, portee: '–', mots: 'CONSOMMABLE, IMMUNITÉ PEUR', regles: 'Frénésie de sang (une fois par partie) : si une figurine à 1” ou moins porte au moins 1 MARQUEUR SANG, +1 DÉ aux attaques au corps à corps du porteur jusqu’à la fin de son activation.', arm: 0 },
  jumelles: { nom: 'Jumelles', cat: 'materiel', mains: 0, portee: '–', mots: '–', regles: 'Étudier le terrain : pas d’INFILTRATEUR ennemi à 16” ou moins (hors sa zone).', arm: 0 },
};

/** Options d'unité qui donnent un mot-clé. */
export const OPTION_KEYWORDS: Record<string, string> = {
  progression_invisible: 'INFILTRATEUR',
  taupe: 'INFILTRATEUR',
};

export const FACTIONS: Record<string, CatFaction> = {
  pilleurs: {
    nom: 'Pilleurs hérétiques',
    unites: {
      capitaine: {
        nom: 'Capitaine hérétique', elite: true, cout: 80, mvt: '6”/Infanterie', tir: '+2 DÉS', cac: '+2 DÉS', armure: '0', socle: '32 mm', page: 51,
        capacites: [{ nom: 'Marionnettiste', action: true, texte: 'Jet risqué (échec : fin d’activation). Réussite : une figurine amie ou ennemie (pas lui) à 12” ou moins et en ligne de vue se déplace de d6” en ligne droite. Elle peut arriver à 1” d’un ennemi, se replier, escalader, sauter, sauter en contrebas ; pas de charge plongeante, et elle ne compte pas comme ayant chargé.' }],
        mots: ['HÉRÉTIQUE', 'ÉLITE', 'CHEF', 'ROBUSTE'],
      },
      choriste_noye: {
        nom: 'Choriste noyé', elite: true, cout: 65, mvt: '6”/Infanterie', tir: '−2 DÉS', cac: '+2 DÉS', armure: '0', socle: '32 mm', page: 52,
        capacites: [{ nom: 'Hymnes impies', action: false, texte: '−1 DÉ aux jets de résolution des figurines ennemies à 8” ou moins.' }],
        mots: ['HÉRÉTIQUE', 'ÉLITE', 'PEUR'],
      },
      pilleur: {
        nom: 'Pilleur hérétique', elite: false, cout: 30, mvt: '6”/Infanterie', tir: '+0 DÉ', cac: '+0 DÉ', armure: '0', socle: '25 mm', page: 53,
        options: [
          { id: 'legionnaire', nom: 'Légionnaire des Pilleurs', texte: 'Tir OU Corps à corps passe à +1 DÉ.' },
          { id: 'progression_invisible', nom: 'Progression invisible', texte: 'Mot-clé INFILTRATEUR.' },
        ],
        capacites: [], mots: ['HÉRÉTIQUE'],
      },
      oint_pilleur: {
        nom: 'Pilleur hérétique oint', elite: false, cout: 95, mvt: '6”/Infanterie', tir: '+1 DÉ', cac: '+1 DÉ', armure: '−2', socle: '32 mm', page: 54,
        base: [{ eq: 'armure_renforcee', inclus: true }, { eq: 'marque_infernale', inclus: true }],
        capacites: [], mots: ['HÉRÉTIQUE', 'FORT'],
      },
    },
  },
  antioche: {
    nom: 'Principauté de Nouvelle-Antioche',
    unites: {
      lieutenant: {
        nom: 'Lieutenant', elite: true, cout: 70, mvt: '6”/Infanterie', tir: '+2 DÉS', cac: '+2 DÉS', armure: '0', socle: '32 mm', page: 26,
        capacites: [{ nom: 'Cessez le feu !', action: true, texte: 'Choisir une figurine ennemie en ligne de vue que l’adversaire peut activer : l’activation du Lieutenant s’arrête et l’adversaire doit activer cette figurine.' }],
        mots: ['NOUVELLE-ANTIOCHE', 'ÉLITE', 'CHEF', 'ROBUSTE'],
      },
      pretre_sniper: {
        nom: 'Prêtre sniper', elite: true, cout: 50, mvt: '6”/Infanterie', tir: '+2 DÉS', cac: '−1 DÉ', armure: '0', socle: '25 mm', page: 27,
        capacites: [
          { nom: 'Visée', action: true, texte: 'Jet risqué avec +2 DÉS. Réussite : +2 DÉS aux jets de résolution de ses tirs pour le reste de l’activation. Échec : fin d’activation.' },
          { nom: 'Foi absolue', action: false, texte: 'L’adversaire ne peut pas dépenser de MARQUEURS SANG pour donner −DÉ à ses tirs.' },
        ],
        mots: ['NOUVELLE-ANTIOCHE', 'ÉLITE'],
      },
      aumonier: {
        nom: 'Aumônier de tranchée', elite: true, cout: 60, mvt: '6”/Infanterie', tir: '+1 DÉ', cac: '+1 DÉ', armure: '0', socle: '32 mm', page: 28,
        capacites: [
          { nom: 'Dieu nous accompagne !', action: true, texte: 'Jet risqué. Réussite : 1 MARQUEUR BÉNÉDICTION sur lui ou sur un ami à 6” ou moins. Échec : fin d’activation.' },
          { nom: 'En avant, soldats du Christ', action: false, texte: 'Les amis de la Nouvelle-Antioche à 8” ou moins ont IMMUNITÉ PEUR.' },
        ],
        mots: ['NOUVELLE-ANTIOCHE', 'ÉLITE', 'IMMUNITÉ PEUR'],
      },
      yeoman: {
        nom: 'Yeoman', elite: false, cout: 30, mvt: '6”/Infanterie', tir: '+0 DÉ', cac: '+0 DÉ', armure: '0', socle: '25 mm', page: 29,
        options: [{ id: 'taupe', nom: 'Taupe de tranchée', texte: 'Gagne INFILTRATEUR.' }],
        capacites: [], mots: ['NOUVELLE-ANTIOCHE'],
      },
      soldat_choc: {
        nom: 'Soldat de choc', elite: false, cout: 45, mvt: '6”/Infanterie', tir: '+0 DÉ', cac: '+1 DÉ', armure: '0', socle: '25 mm', page: 30,
        capacites: [
          { nom: 'Charge de choc', action: false, texte: 'Bonus de charge : 2d6, garder le meilleur.' },
          { nom: 'Manœuvre d’assaut', action: false, texte: 'Ignore LOURD pour une de ses armes de corps à corps ; une seule arme LOURD au maximum.' },
        ],
        mots: ['NOUVELLE-ANTIOCHE'],
      },
      fantassin_lourd: {
        nom: 'Fantassin lourd mécanisé', elite: false, cout: 85, mvt: '6”/Infanterie', tir: '+1 DÉ', cac: '+0 DÉ', armure: '−2', socle: '40 mm', page: 32,
        base: [{ eq: 'armure_renforcee', inclus: true }], capacites: [], mots: ['NOUVELLE-ANTIOCHE', 'FORT'],
      },
      infirmier: {
        nom: 'Infirmier militaire', elite: false, cout: 65, mvt: '6”/Infanterie', tir: '+0 DÉ', cac: '+0 DÉ', armure: '−1', socle: '25 mm', page: 33,
        base: [{ eq: 'armure_standard', inclus: true }, { eq: 'masque_gaz', inclus: false }, { eq: 'trousse_soins', inclus: false }, { eq: 'misericorde', inclus: false }],
        capacites: [
          { nom: 'Achever les blessés', action: false, texte: '+1 DÉ BLESSURE au corps à corps contre une cible À terre sans GRAAL NOIR ni DÉMONIAQUE.' },
          { nom: 'Infirmier expert', action: false, texte: '+2 DÉS au jet risqué de l’ACTION Soins.' },
        ],
        mots: ['NOUVELLE-ANTIOCHE', 'IMMUNITÉ PEUR'],
      },
    },
  },
};
