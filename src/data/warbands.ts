import type { Warband } from './types';
import { fromRegistre, type Registre } from './registre';
import abordage from '../../examples/equipe_abordage_500.json';
import antiocheS1 from '../../examples/scenario1_antioche_500.json';

/** Bandes de la partie test : ta liste du Registre contre l'adversaire du scénario I. */
export const TEST_WARBANDS: Warband[] = [
  ...fromRegistre(abordage as unknown as Registre).bands,
  ...fromRegistre(antiocheS1 as unknown as Registre).bands,
];

// ---------------------------------------------------------------------------
// BANDES D'EXEMPLE
// Ces deux bandes servent à tester le moteur. Les valeurs sont indicatives :
// remplace-les par tes propres bandes (menu « Bandes » → « Importer une bande »,
// format décrit dans docs/FORMAT-BANDES.md).
// ---------------------------------------------------------------------------

export const EXAMPLE_WARBANDS: Warband[] = [
  ...TEST_WARBANDS,
  {
    id: 'exemple-antioche',
    name: 'Compagnie du Lieutenant Varn',
    faction: 'Principauté de Nouvelle-Antioche',
    color: '#6f7d4f',
    notes: 'Bande d’exemple, valeurs indicatives.',
    units: [
      {
        id: 'lieutenant', name: 'Lt. Varn', type: 'Lieutenant', elite: true, cost: 60,
        move: 6, ranged: 1, melee: 1, armour: 1, base: 32, look: 'officier',
        keywords: ['CHEF'],
        weapons: [
          { name: 'Pistolet automatique', kind: 'tir', range: 12, keywords: ['PISTOLET'] },
          { name: 'Sabre de tranchée', kind: 'cac' },
        ],
        equipment: ['Armure standard'],
        abilities: [
          { name: 'En avant !', type: 'action', text: 'Une figurine amie à 6” ou moins, pas encore activée, est activée immédiatement après celle-ci.' },
        ],
      },
      {
        id: 'sniper', name: 'Pvt. Hale', type: 'Tireur d’élite', elite: true, cost: 45,
        move: 6, ranged: 2, melee: -1, armour: 0, base: 32, look: 'tireur',
        weapons: [
          { name: 'Fusil de précision', kind: 'tir', range: 36, hit: 1, keywords: ['CRITIQUE'] },
          { name: 'Baïonnette', kind: 'cac', hit: -1 },
        ],
        abilities: [
          { name: 'Œil de faucon', type: 'passif', text: 'Ignore le malus de portée longue quand il ne s’est pas déplacé pendant cette activation.' },
        ],
      },
      {
        id: 'medic', name: 'Frère Odric', type: 'Infirmier de tranchée', cost: 35,
        move: 6, ranged: -1, melee: 0, armour: 0, base: 32, look: 'pretre',
        weapons: [
          { name: 'Pistolet', kind: 'tir', range: 12, keywords: ['PISTOLET'] },
          { name: 'Couteau', kind: 'cac', hit: -1 },
        ],
        abilities: [
          { name: 'Premiers soins', type: 'action', text: 'Retire jusqu’à 2 MARQUEURS SANG à une figurine amie au contact.' },
          { name: 'Fiole bénie', type: 'unique', text: 'Une fois par partie : donne 1 MARQUEUR BÉNÉDICTION à une figurine amie à 1”.' },
        ],
      },
      {
        id: 'mitrailleur', name: 'Cpl. Dorne', type: 'Mitrailleur', cost: 55,
        move: 5, ranged: 0, melee: -1, armour: 1, base: 32, look: 'lourd',
        weapons: [
          { name: 'Mitrailleuse', kind: 'tir', range: 30, keywords: ['LOURD', 'AUTOMATIQUE (3)'] },
        ],
      },
      {
        id: 'soldat1', name: 'Soldat Brann', type: 'Soldat de tranchée', cost: 30,
        move: 6, ranged: 0, melee: 0, armour: 1, base: 32, look: 'soldat',
        weapons: [
          { name: 'Fusil', kind: 'tir', range: 24 },
          { name: 'Baïonnette', kind: 'cac' },
        ],
        equipment: ['Grenades'],
      },
      {
        id: 'soldat2', name: 'Soldat Mott', type: 'Soldat de tranchée', cost: 30,
        move: 6, ranged: 0, melee: 0, armour: 1, base: 32, look: 'soldat',
        weapons: [
          { name: 'Fusil', kind: 'tir', range: 24 },
          { name: 'Baïonnette', kind: 'cac' },
        ],
      },
      {
        id: 'soldat3', name: 'Soldat Iver', type: 'Soldat de tranchée', cost: 30,
        move: 6, ranged: 0, melee: 0, armour: 1, base: 32, look: 'soldat',
        weapons: [
          { name: 'Fusil', kind: 'tir', range: 24 },
          { name: 'Baïonnette', kind: 'cac' },
        ],
      },
    ],
  },
  {
    id: 'exemple-heretique',
    name: 'Cohorte de la Brèche',
    faction: 'Légion hérétique',
    color: '#7a2222',
    notes: 'Bande d’exemple, valeurs indicatives.',
    units: [
      {
        id: 'diacre', name: 'Diacre Morvax', type: 'Diacre hérétique', elite: true, cost: 70,
        move: 6, ranged: 0, melee: 2, armour: 1, base: 32, look: 'officier',
        keywords: ['CHEF', 'PEUR'],
        weapons: [
          { name: 'Pistolet', kind: 'tir', range: 12, keywords: ['PISTOLET'] },
          { name: 'Hache d’exécution', kind: 'cac', injury: 1, keywords: ['ENCOMBRANT'] },
        ],
        abilities: [
          { name: 'Sermon impie', type: 'action', text: 'Les figurines amies à 6” gagnent +1 DÉ à leur prochaine attaque au corps à corps ce tour.' },
        ],
      },
      {
        id: 'chasseur', name: 'Le Boucher', type: 'Chasseur de mort', elite: true, cost: 55,
        move: 7, ranged: -1, melee: 2, armour: 0, base: 32, look: 'bete',
        keywords: ['PEUR'],
        weapons: [
          { name: 'Paire de coutelas', kind: 'cac', keywords: ['BALAYAGE (2)'] },
        ],
        abilities: [
          { name: 'Soif de sang', type: 'passif', text: 'Après une charge réussie, +1 DÉ BLESSURE à sa première attaque.' },
        ],
      },
      {
        id: 'lanceflamme', name: 'Brûleur Sacc', type: 'Hérétique au lance-flammes', cost: 50,
        move: 6, ranged: 0, melee: 0, armour: 1, base: 32, look: 'lourd',
        weapons: [
          { name: 'Lance-flammes', kind: 'tir', range: 8, keywords: ['LANCE-FLAMMES', 'FEU', 'ASSAUT'] },
          { name: 'Crosse', kind: 'cac', hit: -1 },
        ],
      },
      {
        id: 'troupe1', name: 'Hérétique Vosk', type: 'Troupe hérétique', cost: 25,
        move: 6, ranged: 0, melee: 0, armour: 0, base: 32, look: 'soldat',
        weapons: [
          { name: 'Fusil', kind: 'tir', range: 24 },
          { name: 'Baïonnette', kind: 'cac' },
        ],
      },
      {
        id: 'troupe2', name: 'Hérétique Grell', type: 'Troupe hérétique', cost: 25,
        move: 6, ranged: 0, melee: 0, armour: 0, base: 32, look: 'soldat',
        weapons: [
          { name: 'Fusil', kind: 'tir', range: 24 },
          { name: 'Baïonnette', kind: 'cac' },
        ],
      },
      {
        id: 'esclave', name: 'Esclave de guerre', type: 'Esclave', cost: 15,
        move: 6, ranged: -1, melee: 0, armour: 0, base: 25, look: 'bete',
        weapons: [ { name: 'Gourdin', kind: 'cac' } ],
        abilities: [ { name: 'Chair à canon', type: 'passif', text: 'Ne compte pas pour déclencher un test de Moral.' } ],
      },
    ],
  },
];
