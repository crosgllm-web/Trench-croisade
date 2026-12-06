// ---------------------------------------------------------------------------
// Fiches de design : pour chaque unité du catalogue, la silhouette inspirée
// des illustrations officielles (tenue, coiffe, accessoires, palette).
// Clé : « faction/unité » (UnitProfile.model). Repli sur le nom de l'unité.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import type { UnitProfile } from '../../data/types';
import { FACTIONS, MERCS } from '../../data/catalogue';
import { weaponKind, finish, type WeaponKind } from './kit';
import { buildArtilleryWitch } from './heroes';
import { buildHuman, type HumanSpec, type Palette } from './humanoid';
import { buildBeast, buildLocust, buildShrine, buildAmalgam, buildDesecratedSaint, buildTumourLord, type BeastSpec } from './beasts';

// ----------------------------------------------------------------- palettes
export const PAL: Record<string, Palette> = {
  // Nouvelle-Antioche : capotes kaki-olive, cuir brun, casques acier, croix rouge.
  antioche: { cloth: '#4f5a3e', cloth2: '#4a3a2a', leather: '#5a3d24', metal: '#55585a', skin: '#b08a6e', accent: '#8e1b1b' },
  antiocheOff: { cloth: '#4b5a3c', cloth2: '#2f8a91', leather: '#4a3020', metal: '#5c5f60', skin: '#b08a6e', accent: '#d8a230' },
  antiochePriest: { cloth: '#1f1d1c', cloth2: '#d9cfb4', leather: '#3a2818', metal: '#5c5f60', skin: '#b08a6e', accent: '#a01818' },
  // Pèlerins : toile écrue, bure brune, fer rouillé, sang.
  pilgrim: { cloth: '#a89470', cloth2: '#7a1d18', leather: '#4a3522', metal: '#4a4846', skin: '#c9a58c', accent: '#7d0f0f' },
  nun: { cloth: '#d7cfbd', cloth2: '#2a2522', leather: '#3a2818', metal: '#6a6258', skin: '#cdbfa8', accent: '#8a1f1a' },
  leper: { cloth: '#c9b05a', cloth2: '#6d7a82', leather: '#5e4a36', metal: '#5d6b62', skin: '#c8a88f', accent: '#9a1f22' },
  // Sultanat de fer : cuivre et laiton, kaftans carmin et sarcelle.
  sultanate: { cloth: '#d8d0bd', cloth2: '#8e1b1b', leather: '#4a3020', metal: '#b89140', skin: '#9a7458', accent: '#a0261f' },
  janissary: { cloth: '#8e1b1b', cloth2: '#d8d0bd', leather: '#4a3020', metal: '#7c7e80', skin: '#9a7458', accent: '#b89140' },
  assassin: { cloth: '#1e1e22', cloth2: '#3a2c2c', leather: '#2a1e16', metal: '#8a8a86', skin: '#9a7458', accent: '#8a1f1a' },
  // Légion hérétique : noir, rouge sang, fer bruni, barbelé.
  heretic: { cloth: '#2a2826', cloth2: '#7a7060', leather: '#5a3d24', metal: '#7a3f22', skin: '#9a8676', accent: '#7d0f0f' },
  hereticPriest: { cloth: '#3a2540', cloth2: '#2a2826', leather: '#2a1d14', metal: '#8a6a3a', skin: '#a8927e', accent: '#b08a3a' },
  // Pilleurs : toile cirée, rouille, vert d'algue.
  raider: { cloth: '#3f6b5b', cloth2: '#2f4a3a', leather: '#2e241a', metal: '#8a3f22', skin: '#8f9a8c', accent: '#4f7a5e' },
  // Graal noir : vert pourri, bronze terni, mouches.
  grail: { cloth: '#2e2620', cloth2: '#5a3d24', leather: '#5a3d24', metal: '#2a2a2a', skin: '#d9c8c0', accent: '#b03a6a' },
  grailKnight: { cloth: '#2a2a2a', cloth2: '#5a3d24', leather: '#5a3d24', metal: '#8a4a2a', skin: '#c9aaa8', accent: '#6fae3a' },
  // Cour du Serpent à sept têtes : carmin, or, peau rouge.
  court: { cloth: '#6e2a2e', cloth2: '#1e2640', leather: '#2a1612', metal: '#3a3c40', skin: '#8a5a6a', accent: '#ff6a1a' },
  courtDark: { cloth: '#1e2640', cloth2: '#6e2a2e', leather: '#2a1612', metal: '#3a3c40', skin: '#8a5a6a', accent: '#d0c8b0' },
};

type Design =
  | { kind: 'human'; spec: Omit<HumanSpec, 'weapons'> & { weapons?: WeaponKind[] } }
  | { kind: 'beast'; spec: BeastSpec; height?: number }
  | { kind: 'locust'; length: number }
  | { kind: 'hero'; build: () => THREE.Group }
  | { kind: 'shrine' } | { kind: 'amalgam' } | { kind: 'saint' } | { kind: 'tumour' };

const H = (spec: Omit<HumanSpec, 'weapons'> & { weapons?: WeaponKind[] }): Design => ({ kind: 'human', spec });

/** Fiches par « faction/unité ». */
export const DESIGNS: Record<string, Design> = {
  // ---- Nouvelle-Antioche
  'antioche/lieutenant': H({ palette: PAL.antiocheOff, torso: 'coat', coat: 0.32, head: 'officer', legs: 'boots', extras: ['pouches', 'sash', 'cape'], pose: 'aim' }),
  'antioche/pretre_sniper': H({ palette: PAL.antiochePriest, torso: 'robe', coat: 0.4, head: 'sniper-hood', legs: 'boots', extras: ['cross-back', 'bandolier', 'seals'], pose: 'aim' }),
  'antioche/aumonier': H({ palette: PAL.antiochePriest, torso: 'robe', coat: 0.42, head: 'chaplain', legs: 'boots', extras: ['book', 'seals', 'censer-belt', 'gorget'], pose: 'raise' }),
  'antioche/yeoman': H({ palette: PAL.antioche, torso: 'coat', coat: 0.36, head: 'great-helm', legs: 'puttees', extras: ['backpack', 'pouches', 'armband', 'gas-tank'] }),
  'antioche/soldat_choc': H({ palette: PAL.antioche, torso: 'coat', coat: 0.24, head: 'stahl', legs: 'puttees', extras: ['grenades', 'pouches', 'gorget'], pose: 'lunge' }),
  'antioche/genie': H({ palette: PAL.antioche, torso: 'coat', coat: 0.22, head: 'sapper', legs: 'puttees', extras: ['backpack', 'pouches', 'tanks'] }),
  'antioche/fantassin_lourd': H({ size: 1.2, bulk: 1.4, palette: { ...PAL.antioche, metal: '#6a675e' }, torso: 'plate', head: 'mech-helm', legs: 'armored', extras: ['pauldrons', 'gas-tank', 'hose'], pose: 'brace' }),
  'antioche/infirmier': H({ palette: { ...PAL.antioche, cloth: '#8a8264' }, torso: 'coat', coat: 0.3, head: 'medic', legs: 'puttees', extras: ['medic-bag', 'armband', 'vials'], pose: 'idle' }),
  'antioche/guerrier_sacre': H({ palette: { ...PAL.antioche, cloth: '#d8ccb0', cloth2: '#7a2420' }, torso: 'tunic', coat: 0.3, head: 'adrian', legs: 'boots', extras: ['shield', 'scarf', 'cross-back'] }),

  // ---- Pèlerins de la Tranchée
  'pelerins/prophete': H({ palette: PAL.pilgrim, torso: 'robe', coat: 0.45, head: 'prophet', legs: 'wraps', extras: ['banner', 'chains', 'book', 'candles'], pose: 'raise' }),
  'pelerins/communiant': H({ size: 1.3, bulk: 1.45, palette: PAL.pilgrim, torso: 'plate', head: 'great-helm', legs: 'armored', extras: ['tabard', 'chains', 'candles', 'seals', 'spikes'], pose: 'brace' }),
  'pelerins/castigateur': H({ palette: PAL.pilgrim, torso: 'rags', coat: 0.3, head: 'iron-mask', legs: 'wraps', extras: ['chains', 'censer-belt', 'seals'] }),
  'pelerins/pelerin': H({ palette: PAL.pilgrim, torso: 'rags', coat: 0.3, head: 'pilgrim-hood', legs: 'wraps', extras: ['cross-back', 'pouches', 'seals'], hunch: 0.1 }),
  'pelerins/nonne': H({ palette: PAL.nun, torso: 'robe', coat: 0.48, head: 'nun', legs: 'bare', extras: ['stigmata', 'chains', 'seals'] }),
  'pelerins/prisonnier': H({ palette: { ...PAL.pilgrim, cloth: '#8a7a5c' }, torso: 'rags', coat: 0.2, head: 'bandaged', legs: 'bare', flesh: 'pale', extras: ['shackles', 'chains', 'barbed'], hunch: 0.2 }),
  'pelerins/anachorete': { kind: 'shrine' },

  // ---- Église des Afflictions (Lazaristes)
  'affliction/prophete': H({ palette: PAL.leper, torso: 'robe', coat: 0.45, head: 'prophet', legs: 'wraps', flesh: 'dead', extras: ['banner', 'chains', 'tumors'], pose: 'raise' }),
  'affliction/communiant': H({ size: 1.3, bulk: 1.45, palette: PAL.leper, torso: 'plate', head: 'great-helm', legs: 'armored', extras: ['tabard', 'chains', 'tumors', 'spikes'], pose: 'brace' }),
  'affliction/castigateur': H({ palette: PAL.leper, torso: 'rags', coat: 0.3, head: 'iron-mask', legs: 'wraps', flesh: 'dead', extras: ['chains', 'tumors'] }),
  'affliction/lepreux': H({ palette: PAL.leper, torso: 'rags', coat: 0.32, head: 'bandaged', legs: 'wraps', flesh: 'dead', extras: ['bell', 'tumors', 'flies'], hunch: 0.25 }),
  'affliction/martyr': H({ palette: PAL.leper, torso: 'bare', coat: 0.25, head: 'thorns', legs: 'wraps', flesh: 'dead', extras: ['stigmata', 'barbed', 'tumors'] }),
  'affliction/nonne': H({ palette: { ...PAL.nun, cloth: '#bdb49a' }, torso: 'robe', coat: 0.48, head: 'nun', legs: 'bare', extras: ['stigmata', 'chains'] }),
  'affliction/prisonnier': H({ palette: PAL.leper, torso: 'rags', coat: 0.2, head: 'bandaged', legs: 'bare', flesh: 'dead', extras: ['shackles', 'chains'], hunch: 0.2 }),
  'affliction/chevalier_lepreux': H({ size: 1.1, bulk: 1.25, palette: PAL.leper, torso: 'plate', head: 'great-helm', legs: 'armored', extras: ['tabard', 'shield', 'bell', 'tumors'] }),
  'affliction/sanctuaire': { kind: 'shrine' },

  // ---- Sultanat de fer
  'sultanat/yuzbasi': H({ size: 1.08, bulk: 1.25, palette: { ...PAL.sultanate, cloth: '#b89140', cloth2: '#7e1d1a', metal: '#b89140' }, torso: 'mail', coat: 0.36, head: 'janissary', legs: 'boots', extras: ['long-cape', 'fur', 'pauldrons'], pose: 'brace' }),
  'sultanat/silahdar': H({ palette: PAL.sultanate, torso: 'mail', coat: 0.38, head: 'turban', legs: 'boots', extras: ['sash', 'shield', 'cape'] }),
  'sultanat/alchimiste': H({ palette: { ...PAL.sultanate, cloth: '#3a2a4a' }, torso: 'kaftan', coat: 0.44, head: 'alchemist', legs: 'boots', extras: ['vials', 'tanks', 'hose', 'sash'], pose: 'cast' }),
  'sultanat/assassin': H({ palette: PAL.assassin, torso: 'tunic', coat: 0.3, head: 'assassin', legs: 'wraps', extras: ['scarf', 'sash', 'cape'], pose: 'lunge' }),
  'sultanat/maitre_assassin': H({ palette: PAL.assassin, torso: 'tunic', coat: 0.34, head: 'assassin', legs: 'wraps', extras: ['scarf', 'sash', 'long-cape'], pose: 'lunge' }),
  'sultanat/azab': H({ palette: PAL.sultanate, torso: 'kaftan', coat: 0.4, head: 'turban', legs: 'boots', extras: ['sash', 'pouches', 'bandolier', 'pauldrons'] }),
  'sultanat/sapeur': H({ palette: { ...PAL.sultanate, cloth: '#c2401f', metal: '#7c7e80' }, torso: 'cuirass', coat: 0.26, head: 'sapper', legs: 'boots', extras: ['backpack', 'pouches', 'pauldrons'] }),
  'sultanat/janissaire': H({ size: 1.08, bulk: 1.15, palette: PAL.janissary, torso: 'mail', coat: 0.4, head: 'janissary', legs: 'boots', extras: ['shield', 'cape', 'pauldrons', 'gorget'], pose: 'raise' }),
  'sultanat/derviche': H({ palette: { ...PAL.sultanate, cloth: '#d6c9a8' }, torso: 'robe', coat: 0.48, head: 'turban', legs: 'bare', extras: ['sash', 'bandolier'], pose: 'lunge' }),
  'sultanat/mamelouk': H({ palette: PAL.sultanate, torso: 'mail', coat: 0.38, head: 'janissary', legs: 'boots', extras: ['shield', 'sash', 'cape'] }),
  'sultanat/homoncule': H({ size: 0.75, palette: { ...PAL.sultanate, metal: '#a8813c' }, torso: 'cuirass', head: 'mech-helm', legs: 'armored', extras: ['gas-tank'], flesh: 'grey' }),
  'sultanat/lion_jabir': { kind: 'beast', spec: { kind: 'lion', length: 1.35, palette: { hide: '#b89140', hide2: '#c9a24a', metal: '#b89140', accent: '#d0a84a' }, mech: true, armored: true } },
  'sultanat/taureau_airain': { kind: 'beast', spec: { kind: 'bull', length: 1.8, palette: { hide: '#9a6a35', hide2: '#4f8c74', metal: '#9a6a35', accent: '#b89140' }, mech: true, armored: true } },

  // ---- Légion hérétique
  'heretiques/pretre': H({ palette: PAL.hereticPriest, torso: 'robe', coat: 0.46, head: 'heretic-priest', legs: 'boots', extras: ['book', 'chains', 'skulls', 'candles'], pose: 'cast' }),
  'heretiques/commando': H({ palette: PAL.heretic, torso: 'tunic', coat: 0.26, head: 'commando', legs: 'wraps', extras: ['grenades', 'pouches', 'barbed'], pose: 'lunge' }),
  'heretiques/choriste': H({ palette: PAL.hereticPriest, torso: 'robe', coat: 0.42, head: 'heretic-skull', legs: 'boots', extras: ['book', 'bell', 'chains'], pose: 'raise' }),
  'heretiques/soldat': H({ palette: PAL.heretic, torso: 'coat', coat: 0.26, head: 'heretic-helm', legs: 'puttees', extras: ['pouches', 'barbed', 'gorget'] }),
  'heretiques/miserable': H({ palette: { ...PAL.heretic, cloth: '#5a4a3e' }, torso: 'rags', coat: 0.18, head: 'wretch', legs: 'bare', flesh: 'pale', extras: ['shackles', 'barbed'], hunch: 0.3 }),
  'heretiques/oint': H({ size: 1.15, bulk: 1.35, palette: { ...PAL.heretic, metal: '#6e4a30', cloth2: '#1c1a18' }, torso: 'plate', head: 'heretic-helm', legs: 'armored', extras: ['pauldrons', 'spikes', 'long-cape', 'chains'], pose: 'hip' }),
  'heretiques/sorciere': { kind: 'hero', build: buildArtilleryWitch },
  'heretiques/loup': { kind: 'beast', spec: { kind: 'wolf', length: 1.3, palette: { hide: '#3a3230', hide2: '#5a2a24', metal: '#7a3f22', accent: '#a0201a' }, armored: true } },

  // ---- Pilleurs hérétiques
  'pilleurs/capitaine': H({ palette: { ...PAL.raider, cloth: '#2a2a30' }, torso: 'coat', coat: 0.38, head: 'captain', legs: 'boots', extras: ['sash', 'long-cape', 'coins', 'skulls'], pose: 'raise' }),
  'pilleurs/commando_abime': H({ palette: PAL.raider, torso: 'tunic', coat: 0.24, head: 'diving', legs: 'boots', extras: ['tanks', 'hose', 'grenades'], pose: 'lunge' }),
  'pilleurs/choriste_noye': H({ palette: PAL.raider, torso: 'robe', coat: 0.42, head: 'drowned', legs: 'bare', flesh: 'dead', extras: ['chains', 'bell', 'book'], pose: 'raise' }),
  'pilleurs/pilleur': H({ palette: PAL.raider, torso: 'coat', coat: 0.26, head: 'heretic-helm', legs: 'boots', extras: ['scarf', 'pouches', 'coins'] }),
  'pilleurs/miserable': H({ palette: { ...PAL.raider, cloth: '#5a4a3e' }, torso: 'rags', coat: 0.18, head: 'wretch', legs: 'bare', flesh: 'pale', extras: ['shackles'], hunch: 0.3 }),
  'pilleurs/oint_pilleur': H({ size: 1.12, bulk: 1.35, palette: PAL.raider, torso: 'plate', head: 'diving', legs: 'armored', extras: ['pauldrons', 'chains', 'spikes'], pose: 'brace' }),
  'pilleurs/harpie': H({ palette: { ...PAL.raider, cloth: '#2e3a3a' }, torso: 'bare', coat: 0.2, head: 'fiend', legs: 'bare', flesh: 'grey', extras: ['bat-wings', 'tail'], pose: 'lunge' }),

  // ---- Graal noir
  'graal/seigneur_tumeurs': { kind: 'tumour' },
  'graal/chevalier_peste': H({ size: 1.08, bulk: 1.25, palette: PAL.grailKnight, torso: 'plate', head: 'plague-knight', legs: 'armored', extras: ['tabard', 'flies', 'shield', 'tumors'] }),
  'graal/garde_cadaverique': H({ palette: PAL.grail, torso: 'mail', coat: 0.32, head: 'corpse-guard', legs: 'armored', flesh: 'dead', extras: ['flies', 'tabard'], pose: 'brace' }),
  'graal/executeur': H({ size: 1.1, bulk: 1.3, palette: PAL.grailKnight, torso: 'plate', head: 'corpse-guard', legs: 'armored', extras: ['flies', 'chains', 'tumors'], pose: 'brace' }),
  'graal/esclave': H({ palette: PAL.grail, torso: 'rags', coat: 0.22, head: 'grail-slave', legs: 'bare', flesh: 'dead', extras: ['flies', 'tumors', 'shackles'], hunch: 0.25 }),
  'graal/endeuille': H({ palette: { ...PAL.grail, cloth: '#1e1e1a' }, torso: 'robe', coat: 0.44, head: 'nun', legs: 'bare', flesh: 'dead', extras: ['flies', 'candles'], hunch: 0.15 }),
  'graal/heraut': H({ size: 1.25, bulk: 1.3, palette: PAL.grailKnight, torso: 'robe', coat: 0.5, head: 'herald', legs: 'armored', flesh: 'dead', extras: ['wings', 'flies', 'banner', 'tumors'], pose: 'raise' }),
  'graal/molosse': { kind: 'beast', spec: { kind: 'hound', length: 1.6, palette: { hide: '#d9c8c0', hide2: '#b03a6a', metal: '#5a5a3e', accent: '#9a8a3a' }, sores: true } },
  'graal/amalgame': { kind: 'amalgam' },

  // ---- Cour du Serpent à sept têtes
  'cour/preteur': H({ size: 1.4, bulk: 1.35, palette: PAL.court, torso: 'plate', head: 'praetor', legs: 'armored', flesh: 'red', extras: ['long-cape', 'pauldrons', 'tail', 'horns-back'], pose: 'raise' }),
  'cour/sorcier': H({ size: 1.4, bulk: 1.2, palette: PAL.court, torso: 'robe', coat: 0.55, head: 'sorcerer', legs: 'bare', flesh: 'red', extras: ['halo', 'book', 'tail', 'skulls'], pose: 'cast' }),
  'cour/chasseur_main_gauche': H({ palette: PAL.courtDark, torso: 'coat', coat: 0.34, head: 'hunter', legs: 'boots', extras: ['long-cape', 'bandolier', 'skulls'], pose: 'aim' }),
  'cour/chevalier_infernal': H({ size: 1.25, bulk: 1.35, palette: PAL.courtDark, torso: 'plate', head: 'infernal-knight', legs: 'armored', flesh: 'red', extras: ['pauldrons', 'horns-back', 'spikes', 'tail'], pose: 'brace' }),
  'cour/miserable': H({ palette: { ...PAL.courtDark, cloth: '#4a3a34' }, torso: 'rags', coat: 0.18, head: 'wretch', legs: 'bare', flesh: 'pale', extras: ['shackles', 'chains'], hunch: 0.3 }),
  'cour/fielon_marque': H({ size: 1.05, palette: PAL.court, torso: 'bare', coat: 0.22, head: 'fiend', legs: 'bare', flesh: 'red', extras: ['tail', 'chains', 'barbed'], pose: 'lunge' }),
  'cour/sauterelle': { kind: 'locust', length: 2.1 },
  'cour/saint_profane': { kind: 'saint' },

  // ---- Mercenaires
  'merc/soeur_cosmas': H({ palette: PAL.nun, torso: 'robe', coat: 0.46, head: 'nun', legs: 'boots', extras: ['medic-bag', 'vials', 'armband'] }),
  'merc/biologiste_combat': H({ palette: { ...PAL.antioche, cloth: '#8a8264' }, torso: 'coat', coat: 0.34, head: 'medic', legs: 'boots', extras: ['tanks', 'vials', 'hose'] }),
  'merc/bruleur_sorcieres': H({ palette: PAL.antiochePriest, torso: 'coat', coat: 0.4, head: 'officer', legs: 'boots', extras: ['tanks', 'hose', 'seals', 'cross-back'] }),
  'merc/moine_munitions': H({ palette: PAL.pilgrim, torso: 'robe', coat: 0.44, head: 'pilgrim-hood', legs: 'boots', extras: ['backpack', 'bandolier', 'grenades'] }),
  'merc/communiant_chars': H({ size: 1.3, bulk: 1.45, palette: PAL.pilgrim, torso: 'plate', head: 'great-helm', legs: 'armored', extras: ['tabard', 'chains', 'candles'] }),
  'merc/devoreur_peche': H({ palette: PAL.heretic, torso: 'robe', coat: 0.44, head: 'iron-mask', legs: 'boots', extras: ['chains', 'skulls', 'candles'] }),
  'merc/sorcier_goetique': H({ palette: PAL.hereticPriest, torso: 'robe', coat: 0.48, head: 'heretic-priest', legs: 'boots', extras: ['book', 'skulls', 'candles'], pose: 'cast' }),
  'merc/observateur': H({ palette: PAL.antioche, torso: 'coat', coat: 0.3, head: 'sniper-hood', legs: 'puttees', extras: ['backpack', 'pouches'] }),
  'merc/gardien_ecritures': H({ palette: PAL.antiochePriest, torso: 'robe', coat: 0.46, head: 'chaplain', legs: 'boots', extras: ['book', 'seals', 'backpack'] }),
  'merc/mamelouk_faris': H({ palette: PAL.sultanate, torso: 'mail', coat: 0.38, head: 'janissary', legs: 'boots', extras: ['shield', 'sash', 'cape'] }),
};
// Les sous-factions qui reprennent les unités de leur faction mère.
DESIGNS['sultanat/sipahi'] = DESIGNS['sultanat/mamelouk'];

/** Repli pour les bandes sans clé (bandes d'exemple) : d'après le nom de l'unité. */
const BY_TYPE: [RegExp, string][] = [
  [/Lieutenant/, 'antioche/lieutenant'], [/Tireur d.élite|sniper/i, 'antioche/pretre_sniper'], [/Infirmier/, 'antioche/infirmier'],
  [/Mitrailleur/, 'antioche/soldat_choc'], [/Soldat de tranchée|Yeoman/, 'antioche/yeoman'], [/Diacre|Prêtre hérétique/, 'heretiques/pretre'],
  [/Chasseur de mort|Commando/, 'heretiques/commando'], [/lance-flammes/, 'heretiques/soldat'], [/Troupe hérétique|Soldat hérétique/, 'heretiques/soldat'],
  [/Esclave/, 'heretiques/miserable'], [/Loup/, 'heretiques/loup'],
];

let nameIndex: Map<string, string> | null = null;
const NAME_INDEX = () => {
  if (nameIndex) return nameIndex;
  nameIndex = new Map();
  for (const [fk, f] of Object.entries(FACTIONS)) for (const [uk, u] of Object.entries(f.unites)) if (!nameIndex.has(u.nom)) nameIndex.set(u.nom, `${f.parent ?? fk}/${uk}`);
  for (const [uk, u] of Object.entries(MERCS)) nameIndex.set(u.nom, `merc/${uk}`);
  return nameIndex;
};

export function designKey(p: UnitProfile): string | undefined {
  if (p.model) {
    if (DESIGNS[p.model]) return p.model;
    const unit = p.model.split('/')[1];
    const hit = Object.keys(DESIGNS).find(k => k.endsWith('/' + unit));
    if (hit) return hit;
  }
  // Bandes sauvegardées avant l'ajout de la clé : retrouver l'unité par son nom au catalogue.
  const byName = NAME_INDEX().get(p.type);
  if (byName && DESIGNS[byName]) return byName;
  return BY_TYPE.find(([re]) => re.test(p.type))?.[1];
}

/** Armes iconiques de chaque unité, d'après les illustrations (indépendantes de l'équipement choisi). */
const DEFAULT_W: Record<string, WeaponKind[]> = {
  'antioche/lieutenant': ['pistol', 'sword'], 'antioche/pretre_sniper': ['sniper'], 'antioche/aumonier': ['pistol', 'club'], 'antioche/yeoman': ['rifle'],
  'antioche/soldat_choc': ['club', 'pistol'], 'antioche/genie': ['shotgun'], 'antioche/fantassin_lourd': ['mg'], 'antioche/infirmier': ['knife'], 'antioche/guerrier_sacre': ['polearm'],
  'pelerins/prophete': ['censer'], 'pelerins/communiant': ['hammer'], 'pelerins/castigateur': ['flail', 'knife'], 'pelerins/pelerin': ['rifle'], 'pelerins/nonne': ['pistol', 'sword'], 'pelerins/prisonnier': ['club'],
  'affliction/prophete': ['censer'], 'affliction/communiant': ['hammer'], 'affliction/castigateur': ['flail', 'club'], 'affliction/lepreux': ['club'], 'affliction/martyr': ['knife'], 'affliction/nonne': ['pistol', 'sword'],
  'affliction/prisonnier': ['club'], 'affliction/chevalier_lepreux': ['sword'],
  'sultanat/yuzbasi': ['hammer'], 'sultanat/silahdar': ['scimitar', 'pistol'], 'sultanat/alchimiste': ['blunderbuss'], 'sultanat/assassin': ['knife', 'knife'], 'sultanat/maitre_assassin': ['scimitar', 'knife'],
  'sultanat/azab': ['jezzail'], 'sultanat/sapeur': ['blunderbuss'], 'sultanat/janissaire': ['scimitar'], 'sultanat/derviche': ['scimitar', 'scimitar'], 'sultanat/mamelouk': ['scimitar'], 'sultanat/homoncule': ['knife'],
  'heretiques/pretre': ['staff'], 'heretiques/commando': ['knife', 'pistol'], 'heretiques/choriste': ['flail'], 'heretiques/soldat': ['rifle'], 'heretiques/miserable': ['club'], 'heretiques/oint': ['flamer'],
  'heretiques/sorciere': [],
  'pilleurs/capitaine': ['pistol', 'sword'], 'pilleurs/commando_abime': ['knife', 'pistol'], 'pilleurs/choriste_noye': ['polearm'], 'pilleurs/pilleur': ['boardingaxe'], 'pilleurs/miserable': ['club'],
  'pilleurs/oint_pilleur': ['boardingaxe'], 'pilleurs/harpie': ['claws'],
  'graal/seigneur_tumeurs': ['greatsword'], 'graal/chevalier_peste': ['greatsword'], 'graal/garde_cadaverique': ['polearm'], 'graal/executeur': ['greatsword'], 'graal/esclave': ['claws'], 'graal/endeuille': ['knife'], 'graal/heraut': ['staff'],
  'cour/preteur': ['polearm'], 'cour/sorcier': ['sword'], 'cour/chasseur_main_gauche': ['bow'], 'cour/chevalier_infernal': ['greatsword'], 'cour/miserable': ['club'], 'cour/fielon_marque': ['axe', 'pistol'],
  'merc/soeur_cosmas': ['pistol'], 'merc/biologiste_combat': ['shotgun'], 'merc/bruleur_sorcieres': ['flamer'], 'merc/moine_munitions': ['rifle'], 'merc/communiant_chars': ['hammer'], 'merc/devoreur_peche': ['club'],
  'merc/sorcier_goetique': ['staff'], 'merc/observateur': ['sniper'], 'merc/gardien_ecritures': ['pistol'], 'merc/mamelouk_faris': ['scimitar'],
};

/** Armes à modéliser : déduites de la fiche, en gardant au plus deux. */
function weaponsOf(p: UnitProfile): WeaponKind[] {
  const ks = p.weapons.filter(w => !/\(CàC\)$/.test(w.name) && w.kind !== 'grenade').map(weaponKind);
  const uniq = [...new Set(ks)];
  return uniq.slice(0, 2);
}

/**
 * Construit la figurine d'une unité ; null si aucune fiche ne lui correspond.
 * Hauteur en pouces, à l'échelle du socle ; le socle n'est pas inclus.
 */
export function designFigure(p: UnitProfile, seed = p.id): THREE.Group | null {
  const key = designKey(p);
  if (!key) return null;
  // Silhouette iconique (illustrations) : l'équipement réellement choisi n'est pas représenté.
  const w = DEFAULT_W[key] ?? DEFAULT_W[p.model ?? ''];
  return buildDesign(DESIGNS[key], w ?? weaponsOf(p), seed, key);
}

export function buildDesign(d: Design, weapons: WeaponKind[], seed: string, key = ''): THREE.Group {
  const fac = key.split('/')[0];
  switch (d.kind) {
    case 'human': return buildHuman({ ...d.spec, weapons: d.spec.weapons ?? weapons, bayonet: d.spec.bayonet ?? fac === 'antioche' });
    case 'beast': return buildBeast({ ...d.spec, seed });
    case 'locust': return buildLocust(d.length, { shell: '#2a2b2e', flesh: '#6e2a2e', accent: '#ff6a1a' });
    case 'hero': return d.build();
    case 'shrine': return buildShrine(fac === 'affliction' ? PAL.leper : PAL.pilgrim);
    case 'amalgam': return buildAmalgam(seed);
    case 'saint': return buildDesecratedSaint(PAL.court);
    case 'tumour': return buildTumourLord(PAL.grail, weapons.length ? weapons : ['hammer']);
  }
  return finish(new THREE.Group()) as THREE.Group;
}
