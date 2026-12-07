// ---------------------------------------------------------------------------
// Règles de campagne (livre de règles, p. 87-122) : seuils, scénarios,
// traumatismes, compétences, Mécènes, exploration. Textes résumés.
// ---------------------------------------------------------------------------

/** Table de seuil de bande : partie → [valeur de seuil, force déployée]. */
export const SEUILS: Record<number, [number, number]> = {
  1: [700, 10], 2: [800, 11], 3: [900, 12], 4: [1000, 13], 5: [1100, 14], 6: [1200, 15],
  7: [1300, 16], 8: [1400, 17], 9: [1500, 18], 10: [1600, 19], 11: [1700, 20], 12: [1800, 22],
};
export const seuilOf = (game: number) => SEUILS[Math.min(12, Math.max(1, game))];
export const LAST_GAME = 12;

/** Tables de scénario de campagne (d6 ; 6 = au choix du joueur qui a le moins de parties). */
export function scenarioTable(game: number): { label: string; ids: string[] } {
  if (game >= 12) return { label: 'Ultime bataille (partie 12)', ids: ['s12'] };
  if (game >= 9) return { label: 'Fin de campagne (parties 9-11)', ids: ['s4', 's6', 's8', 's9', 's10'] };
  if (game >= 4) return { label: 'Milieu de campagne (parties 4-8)', ids: ['s2', 's5', 's4', 's1', 's6'] };
  return { label: 'Début de campagne (parties 1-3)', ids: ['s1', 's2', 's11', 's3', 's7'] };
}

/** Points de victoire de campagne. */
export const VPC = { victoire: 15, defaite: 7, egalite: 10 };

/** Cases circulaires de la fiche d'expérience : un jet de progression en les atteignant. */
export const XP_CIRCLES = [2, 4, 6, 10, 14, 18];
export const MAX_ELITES = 6;

/** Dés d'exploration selon le nombre de parties jouées. */
export const exploDice = (played: number) => (played >= 10 ? 6 : played >= 6 ? 5 : played >= 3 ? 4 : 3);
/** Tables d'exploration possibles (on choisit avant le jet quand il y en a deux). */
export function exploTables(played: number): ExploTableId[] {
  if (played >= 10) return ['rares', 'legendaires'];
  if (played >= 6) return ['rares'];
  if (played >= 3) return ['courants', 'rares'];
  return ['courants'];
}

// ------------------------------------------------------------ traumatismes
export type TraumaEffect = 'mort' | 'capture' | 'retire' | 'skip' | 'pillage' | 'lourd' | 'peur' | 'xp' | 'recup' | 'oeil';
export interface Trauma { lo: number; hi: number; nom: string; texte: string; effet?: TraumaEffect; /** Sans Cicatrice de combat. */ sansCicatrice?: boolean }
export const TRAUMAS: Trauma[] = [
  { lo: 11, hi: 11, nom: 'Mort', texte: 'La blessure est fatale : la figurine et son équipement sont retirés.', effet: 'mort' },
  { lo: 12, hi: 12, nom: 'Capturé', texte: 'L’ennemi la capture : payer une rançon (Récupération totale) ou elle est exécutée.', effet: 'capture' },
  { lo: 13, hi: 13, nom: 'Dégâts au système nerveux', texte: 'Tous ses jets de résolution sont risqués.' },
  { lo: 14, hi: 14, nom: 'Blessure à la main', texte: '−1 DÉ aux attaques au corps à corps avec la main blessée (au hasard) ou une arme à 2 mains.' },
  { lo: 15, hi: 15, nom: 'Œil crevé', texte: '−1 DÉ aux attaques de tir. Une seconde fois : aveugle, retirée. Prêtre sniper : Récupération totale.', effet: 'oeil' },
  { lo: 16, hi: 16, nom: 'Blessure à la poitrine', texte: '+1 DÉ BLESSURE aux attaques qui la prennent pour cible.' },
  { lo: 21, hi: 21, nom: 'Insomniaque', texte: 'Toujours déployée en premier ; perd INFILTRATION.' },
  { lo: 22, hi: 22, nom: 'Blessure à la tête', texte: 'Ne gagne plus d’expérience ; reçoit des dés de promotion comme une troupe (un 6 lève la Séquelle).' },
  { lo: 23, hi: 23, nom: 'Stress post-traumatique', texte: 'Au premier déploiement de la partie, d6 : 1-2 → −1 DÉ à ses jets pour la partie.' },
  { lo: 24, hi: 24, nom: 'Sombre souvenir', texte: '−1 DÉ au corps à corps contre la bande qui l’a blessée.' },
  { lo: 25, hi: 25, nom: 'Paranoïa', texte: 'Déployée à plus de 8” de toute figurine amie, et inversement.' },
  { lo: 26, hi: 26, nom: 'Bras perdu', texte: 'Aucun équipement à 2 mains ; une seule pièce à 1 main.' },
  { lo: 31, hi: 31, nom: 'Blessure à la jambe', texte: '−2” de Mouvement ; −1 DÉ au jet risqué de Course.' },
  { lo: 32, hi: 32, nom: 'Traitement coûteux', texte: 'Avant chaque déploiement, 10 ducats sont retirés du Coffre-fort.' },
  { lo: 33, hi: 33, nom: 'Possession', texte: 'À plus de 1” de tout ennemi, commence son activation par une Course (3” en ligne droite).' },
  { lo: 34, hi: 34, nom: 'Dégâts musculaires', texte: 'Plus d’équipement LOURD ; celui qu’elle portait est perdu.', effet: 'lourd' },
  { lo: 35, hi: 35, nom: 'Blessure mineure', texte: 'Ne peut pas servir à la prochaine partie.', effet: 'skip' },
  { lo: 36, hi: 36, nom: 'Dévalisé', texte: 'Tout son équipement est perdu (sauf ce qui ne peut pas l’être).', effet: 'pillage' },
  { lo: 41, hi: 63, nom: 'Récupération totale', texte: 'Aucune conséquence : ni Séquelle ni Cicatrice.', effet: 'recup', sansCicatrice: true },
  { lo: 64, hi: 64, nom: 'Endurci', texte: 'Gagne IMMUNITÉ PEUR. Ni Séquelle ni Cicatrice.', effet: 'peur', sansCicatrice: true },
  { lo: 65, hi: 65, nom: 'Amères leçons', texte: 'Gagne d3 points d’expérience. Ni Séquelle ni Cicatrice.', effet: 'xp', sansCicatrice: true },
  { lo: 66, hi: 66, nom: 'Cicatrice importante', texte: '+1 DÉ au corps à corps contre la bande qui l’a blessée. Ni Séquelle ni Cicatrice.', sansCicatrice: true },
];
export const traumaOf = (d66: number) => TRAUMAS.find(t => d66 >= t.lo && d66 <= t.hi)!;
/** Cicatrices de combat avant d'être inapte au service. */
export const SCARS_MAX = 3;

// -------------------------------------------------------------- compétences
export interface Skill { nom: string; texte: string }
export type SkillTableId = 'force' | 'tir' | 'discretion' | 'diverses';
export const SKILL_TABLES: Record<SkillTableId, { nom: string; skills: Record<number, Skill> }> = {
  force: { nom: 'Force et corps à corps', skills: {
    3: { nom: 'Tenir bon', texte: 'Son premier résultat À terre sur la table de blessure devient Blessure légère.' },
    4: { nom: 'Parade', texte: '−1 DÉ aux attaques au corps à corps qui la prennent pour cible.' },
    5: { nom: 'Combat rapproché', texte: '+1 DÉ et +1 DÉ BLESSURE au corps à corps si elle est au contact d’un décor.' },
    6: { nom: 'Charge implacable', texte: '+1 DÉ au corps à corps si elle a chargé plus tôt dans l’activation.' },
    7: { nom: 'Maîtrise du corps à corps', texte: '+1 DÉ à sa caractéristique de Corps à corps.' },
    8: { nom: 'Force de Samson', texte: '+1 DÉ BLESSURE avec une arme de corps à corps ; gagne FORT.' },
    9: { nom: 'Dur à cuire', texte: 'Son premier résultat À terre sur la table de blessure devient Pas d’effet.' },
    10: { nom: 'Frappe chirurgicale', texte: 'Une fois par activation, un jet de blessure au corps à corps gagne IGNORE ARMURE.' },
    11: { nom: 'Champion', texte: 'Ses armes de corps à corps sans BALAYAGE gagnent BALAYAGE 2 (−1 DÉ à la seconde attaque).' },
  } },
  tir: { nom: 'Tir', skills: {
    3: { nom: 'Chasseur', texte: 'Ses tirs ont IGNORE COUVERT.' },
    4: { nom: 'Pistolero', texte: 'Deux PISTOLETS : deux ACTIONS de Tir ; ses PISTOLETS gagnent ASSAUT et IGNORE ARME SECONDAIRE.' },
    5: { nom: 'Tir de loin', texte: '+6” de portée aux PISTOLETS, fusils, djézaïls et arquebuses.' },
    6: { nom: 'Regard d’aigle', texte: 'Ses tirs ont IGNORE PORTÉE LONGUE.' },
    7: { nom: 'Maîtrise du tir', texte: '+1 DÉ à sa caractéristique de Tir.' },
    8: { nom: 'Nid de sniper', texte: '+2 DÉS au lieu de +1 en Position surélevée.' },
    9: { nom: 'Bout portant', texte: 'Peut combattre avec une arme de tir et sa caractéristique de Tir à 1”.' },
    10: { nom: 'Tir en mouvement', texte: 'Ses armes de tir gagnent ASSAUT.' },
    11: { nom: 'Tir dans la tête', texte: 'Ses tirs ont IGNORE ARMURE sur une réussite critique.' },
  } },
  discretion: { nom: 'Discrétion et vitesse', skills: {
    3: { nom: 'Sixième sens', texte: 'Sans MARQUEUR SANG, À terre devient Blessure légère (avec ROBUSTE, une fois : Hors de combat → Pas d’effet).' },
    4: { nom: 'Assassinat', texte: '+1 DÉ contre une cible pas encore activée ce tour.' },
    5: { nom: 'Arpenteur des ombres', texte: '−2 DÉS au lieu de −1 aux tirs à portée longue contre elle.' },
    6: { nom: 'Athlétique', texte: '+1 DÉ pour escalader et sauter ; −1 DÉ BLESSURE quand elle chute.' },
    7: { nom: 'Sprinteur', texte: '+1 DÉ au jet risqué de Course.' },
    8: { nom: 'Désengagement', texte: 'Pas d’attaque au corps à corps contre elle quand elle se replie.' },
    9: { nom: 'Aux abris !', texte: 'Bonus de charge : un d6 de plus, garder le meilleur.' },
    10: { nom: 'Agile', texte: 'Ne divise pas son Mouvement par 2 en se relevant.' },
    11: { nom: 'Esquive', texte: '−1 DÉ aux tirs qui la prennent pour cible.' },
  } },
  diverses: { nom: 'Diverses', skills: {
    3: { nom: 'Chance guerrière', texte: 'Peut subir 1 Cicatrice de combat de plus avant d’être inapte.' },
    4: { nom: 'C’est juste une égratignure', texte: 'Peut relancer son résultat sur la table des traumatismes.' },
    5: { nom: 'Mauvaise compagnie', texte: 'Ne compte pas parmi les ÉLITES au début de l’étape de promotion.' },
    6: { nom: 'Récupérateur', texte: 'Compétence d’exploration Dés supplémentaires.' },
    7: { nom: 'Compétence et expertise', texte: '+1 DÉ aux jets d’une ACTION choisie (hors Combat et Tir).' },
    8: { nom: 'Poseur', texte: '+1 dé au groupement de promotion.' },
    9: { nom: 'Amis haut placés', texte: 'Compétence d’exploration Relance.' },
    10: { nom: 'Avide de gloire', texte: '+1 gloire à la fin de chaque partie où elle est sur la table.' },
    11: { nom: 'Récits de guerre', texte: 'Les autres ÉLITES gagnent +1 point d’expérience à chaque phase de Campagne (une seule par bande).' },
  } },
};

// ------------------------------------------------------------------ Mécènes
export interface Mecene { id: string; nom: string; factions: string[]; skills: Skill[] }
export const MECENES: Mecene[] = [
  { id: 'temporel', nom: 'Seigneur temporel', factions: ['antioche'], skills: [
    { nom: 'Dotation d’armes de corps à corps', texte: 'Armes de corps à corps de 10 ducats ou plus : −5 ducats (une par bande).' },
    { nom: 'Dotation d’armes de tir', texte: 'Armes de tir de 20 ducats ou plus : −5 ducats (une par bande).' },
    { nom: 'Dotation d’armures et de matériel', texte: 'Armures, boucliers et matériel de 15 ducats ou plus : −5 ducats (une par bande).' },
    { nom: 'École de snipers', texte: 'Ses tirs demandent 1 MARQUEUR SANG de moins pour le jet de massacre.' },
    { nom: 'Entraînement d’assaut spécialisé', texte: 'Ses attaques au corps à corps demandent 1 MARQUEUR SANG de moins pour le jet de massacre.' },
    { nom: 'Produits chimiques mendélistes', texte: 'L’adversaire ne peut pas dépenser ses MARQUEURS SANG pour +1 DÉ BLESSURE.' } ] },
  { id: 'guerrier', nom: 'Saint guerrier', factions: ['pelerins', 'antioche', 'affliction'], skills: [
    { nom: 'À genoux !', texte: 'Les ennemis À terre à 1” ne peuvent pas se relever.' },
    { nom: 'Prière du guerrier', texte: 'ACTION, jet risqué : gagne PEUR jusqu’à la fin du tour et retire 1 MARQUEUR SANG.' },
    { nom: 'Bénédictions du saint guerrier', texte: 'Gagne BÉNI D3.' },
    { nom: 'David et Goliath', texte: '+1 DÉ au corps à corps contre un socle de 40 mm ou plus.' },
    { nom: 'Endurer la souffrance', texte: 'Peut subir 1 Cicatrice de combat de plus.' },
    { nom: 'Tueur de dragons', texte: 'Au corps à corps, peut changer un d6 du jet de blessure en 6.' } ] },
  { id: 'erudit', nom: 'Saint érudit', factions: ['pelerins', 'antioche', 'affliction'], skills: [
    { nom: 'Arts de la guérison', texte: 'Peut relancer son résultat sur la table des traumatismes.' },
    { nom: 'Compétences logistiques', texte: '+1 à la limite d’effectif des troupes (hors ÉLITES, socles de 50 mm et Mercenaires).' },
    { nom: 'Connaissances scientifiques', texte: '+1 à la Limite d’une pièce d’équipement choisie.' },
    { nom: 'Dieu à nos côtés', texte: 'Choisir une compétence de n’importe quelle table accessible.' },
    { nom: 'Favoris de Dieu', texte: '+1 gloire à la fin de chaque partie où elle est sur la table.' },
    { nom: 'Pièces du Paradis', texte: '+d6 × 5 ducats à la fin de chaque partie où elle est sur la table.' } ] },
  { id: 'infernal', nom: 'Noble infernal', factions: ['heretiques', 'cour', 'pilleurs'], skills: [
    { nom: 'Feu de l’Enfer', texte: 'ACTION, jet risqué : ligne de feu jusqu’à un ami à 18” ; jet de blessure FEU pour chaque figurine touchée.' },
    { nom: 'Fouet de l’Achéron', texte: 'ACTION, jet risqué : jet de blessure IGNORE ARMURE sur un ennemi à 6” en vue.' },
    { nom: 'Sacrifice de sang', texte: 'ACTION : déplace un de ses MARQUEURS SANG sur une figurine à 6” en vue.' },
    { nom: 'Meurtre béni', texte: 'Met Hors de combat au corps à corps : gagne 1 MARQUEUR BÉNÉDICTION.' },
    { nom: 'Sadique', texte: '+1 DÉ et +1 DÉ BLESSURE au corps à corps contre une figurine À terre.' },
    { nom: 'Trente pièces d’argent', texte: '+d6 × 5 ducats à la fin de chaque partie où elle est sur la table.' } ] },
  { id: 'porte', nom: 'Sublime Porte', factions: ['sultanat'], skills: [
    { nom: 'Articles importés', texte: 'Peut acheter une arme ou une armure de la Nouvelle-Antioche.' },
    { nom: 'Correctement guidé', texte: 'Ne peut pas être visée par une ACTION ennemie choisie après le déploiement.' },
    { nom: 'Entraînement de janissaire', texte: 'Si sa première ACTION est une charge : +1 DÉ au corps à corps ; IGNORE ARME SECONDAIRE.' },
    { nom: 'Faveur du sultan', texte: '+1 à la limite d’effectif des troupes (une par bande).' },
    { nom: 'Güre', texte: '+1 DÉ et +1 DÉ BLESSURE au corps à corps contre une figurine À terre ; ignore le −1 DÉ quand elle est À terre.' },
    { nom: 'Sabre d’Allah', texte: 'Choisir une compétence de Force et corps à corps.' } ] },
  { id: 'mouche', nom: 'L’Ordre de la Mouche', factions: ['graal'], skills: [
    { nom: 'Duperie de Belzébuth', texte: 'ACTION, jet risqué : échange sa place avec un ennemi à 8”.' },
    { nom: 'Ailes de la Mouche', texte: 'Gagne VOL.' },
    { nom: 'Chevalier des Mouches', texte: '−1 DÉ aux tirs qui la prennent pour cible.' },
    { nom: 'Peste du Graal', texte: 'Après le déploiement : 1 MARQUEUR INFECTION sur un ennemi sans GRAAL NOIR.' },
    { nom: 'Vitalité du cafard', texte: 'L’adversaire ne peut pas dépenser ses MARQUEURS SANG pour +1 DÉ BLESSURE.' },
    { nom: 'Yeux de la Mouche', texte: 'Gagne IGNORE COUVERT et IGNORE PORTÉE LONGUE.' } ] },
  { id: 'mammon', nom: 'Mammon', factions: ['heretiques', 'cour', 'pilleurs'], skills: [
    { nom: 'Dés pipés', texte: 'Une fois par partie, relancer tous les dés d’un jet de résolution ou de blessure.' },
    { nom: 'Dette éternelle', texte: 'Les Misérables mis Hors de combat récupèrent toujours.' },
    { nom: 'L’argent achète tout', texte: '+1 à la Limite d’une pièce d’équipement choisie.' },
    { nom: 'Peau dorée', texte: '+5 ducats au Coffre-fort par MARQUEUR SANG reçu.' },
    { nom: 'Ploutocratie', texte: 'Forme une ÉQUIPE-FEU avec une troupe ; jets risqués standards à l’activation commune.' },
    { nom: 'Prêt sans garantie', texte: '+100 ducats au Coffre-fort, une fois.' } ] },
  { id: 'antipape', nom: 'L’Antipape d’Avignon', factions: ['graal'], skills: [
    { nom: 'Langue bien pendue', texte: 'ACTION : un ennemi à 1” s’attaque lui-même au corps à corps.' },
    { nom: 'Œil de Belzébuth', texte: 'ACTION : force un ennemi à couvert à 24” à sortir de 1”.' },
    { nom: 'Festin de maladies', texte: 'Contre une cible infectée : jet de massacre à 1 marqueur de moins.' },
    { nom: 'Hybride de pourceau', texte: '+2” de Mouvement.' },
    { nom: 'Infection de l’esprit', texte: 'Après le déploiement : déplace un ennemi de 6”.' },
    { nom: 'Sagesse de Belzébuth', texte: 'Qui la charge n’a aucun bonus de charge.' } ] },
];
export const mecenesFor = (rootFaction: string) => MECENES.filter(m => m.factions.includes(rootFaction));

/** Troupes qui ne peuvent jamais être promues ÉLITES (par nom d'unité). */
export const NO_PROMOTION = /Prisonnier ecclésiastique|Sanctuaire d’anachorète|Loup de guerre|Misérable|Amalgame|Esclave|Molosse|Fiélon marqué/i;

// -------------------------------------------------------------- exploration
export type ExploTableId = 'courants' | 'rares' | 'legendaires';
/** Effet d'une option : appliqué automatiquement quand c'est possible, sinon noté au Journal de guerre. */
export interface ExploOption { nom: string; texte: string; ducats?: number; gloire?: number | 'd4' | '3+d3' | '6d6x10'; armurerie?: number; competence?: string; recrue?: boolean; pot?: boolean }
export interface Lieu { res: number; nom: string; texte: string; options: ExploOption[] }
export const EXPLORATION: Record<ExploTableId, { nom: string; lieux: Lieu[] }> = {
  courants: { nom: 'Lieux courants', lieux: [
    { res: 4, nom: 'Cache d’alcool de contrebande', texte: 'Une réserve d’alcool fort d’origine douteuse.', options: [
      { nom: 'Distribution', texte: '+2 DÉS aux tests de Moral de la prochaine partie (Nouvelle-Antioche, Pèlerins).' },
      { nom: 'Destruction', texte: 'Jusqu’à 2 ÉLITES gagnent 1 point d’expérience (Nouvelle-Antioche, Pèlerins, Sultanat).' },
      { nom: 'Vente', texte: '+30 ducats.', ducats: 30 } ] },
    { res: 5, nom: 'Cache d’armes lourdes', texte: 'Une cache d’armes secrète.', options: [
      { nom: 'Surplus', texte: 'Une pièce LOURD de ton armurerie, gratuite.' },
      { nom: 'Spécialisation', texte: 'Un Objet de gloire de 5 gloire ou moins.' } ] },
    { res: 6, nom: 'Sanctuaire de tranchée', texte: 'Un sanctuaire sommaire de la Grande Guerre.', options: [
      { nom: 'Étendard', texte: 'Un drapeau dans ton armurerie.' },
      { nom: 'Sanctuaire', texte: 'Un sanctuaire de terrain dans ton armurerie.' },
      { nom: 'Retour', texte: '+2 gloire.', gloire: 2 } ] },
    { res: 8, nom: 'Maison en ruine', texte: 'Une maison oblitérée par les tirs lourds.', options: [
      { nom: 'Fouille', texte: 'Des pièces de ton armurerie pour 30 ducats au total, gratuites.', armurerie: 30 },
      { nom: 'Relique', texte: 'Un Objet de gloire de 7 gloire ou moins.' } ] },
    { res: 9, nom: 'Survivant', texte: 'Un soldat titubant dans le No Man’s Land : une recrue de base sans équipement (Yeoman, Prisonnier, Azab, Misérable, Esclave…).', options: [
      { nom: 'L’enrôler', texte: 'Ajoute la recrue de base de ta faction, sans équipement.', recrue: true } ] },
    { res: 10, nom: 'Soldat tué', texte: 'La dépouille d’un soldat.', options: [
      { nom: 'Récupérer', texte: 'Une arme de tir de 15 ducats ou moins, un casque et une armure standard (d6 4+ : trousse de soins, alpinisme ou pelle).', armurerie: 35 } ] },
    { res: 11, nom: 'Marchand de tranchée', texte: 'Un contact avec un marchand.', options: [
      { nom: 'Rapport', texte: '+2 gloire.', gloire: 2 },
      { nom: 'Négoce', texte: 'Tu peux désormais acheter des Objets de gloire de 5 gloire ou moins.' } ] },
    { res: 14, nom: 'Carte et serviette de documents', texte: 'Des cartes et des renseignements cachés.', options: [
      { nom: 'Les étudier', texte: 'Compétence d’exploration Relance.', competence: 'Relance' } ] },
    { res: 15, nom: 'Repaire de sniper', texte: 'La position camouflée d’un sniper.', options: [
      { nom: 'Le piller', texte: 'L’arme de sniper de ta faction (Fusil de sniper, djézaïl de siège, fusil-mitrailleur, vomisseur de corruption, fusil ophidien…).' } ] },
    { res: 18, nom: 'Dépouille de chevalier', texte: 'Un héros des temps passés.', options: [
      { nom: 'Butin', texte: 'Armure renforcée, bouclier de tranchée, casque et une épée ou une arme d’hast.' },
      { nom: 'Mémorial', texte: '+2 gloire.', gloire: 2 } ] },
    { res: 20, nom: 'Coffre-fort de bande', texte: 'Le coffre caché d’une bande perdue.', options: [
      { nom: 'Trésor', texte: 'Des pièces de ton armurerie pour 120 ducats au total, gratuites.', armurerie: 120 },
      { nom: 'Panoplie', texte: 'Des Objets de gloire pour 9 gloire au total.' } ] },
  ] },
  rares: { nom: 'Lieux rares', lieux: [
    { res: 5, nom: 'Instrument angélique', texte: 'Un instrument surnaturel près des restes d’un ange.', options: [
      { nom: 'Le prendre', texte: 'Instrument de musique dont l’effet porte à 8”.' } ] },
    { res: 9, nom: 'Poste de radio prophétique abandonné', texte: 'Une station du Synode de la Prophétie stratégique.', options: [
      { nom: 'L’étudier', texte: 'Compétence d’exploration Dés supplémentaires.', competence: 'Dés supplémentaires' } ] },
    { res: 11, nom: 'Pot de manne', texte: 'Une coupe bénie à la nourriture infinie.', options: [
      { nom: 'Le garder', texte: '+10 ducats de butin à chaque exploration (dès maintenant).', pot: true } ] },
    { res: 12, nom: 'Atelier d’alchimiste pillé', texte: 'Des potions de vie intactes.', options: [
      { nom: 'Fluides curatifs', texte: 'Une fois, à l’Intendance : retire 1 Cicatrice de combat.' } ] },
    { res: 15, nom: 'Marché noir', texte: 'Un comptoir clandestin.', options: [
      { nom: 'Contact', texte: 'Tu peux désormais acheter des Objets de gloire de 8 gloire ou moins.' } ] },
    { res: 17, nom: 'Livre des Golems', texte: 'Un manuel rabbinique sur la création des golems.', options: [
      { nom: 'Créer un Golem', texte: 'Ajoute un Homoncule du Takwin (Golem), allié, avec 50 ducats de formules.' } ] },
    { res: 19, nom: 'Église, masjid ou synagogue en ruine', texte: 'Un sanctuaire et un objet puissant sur l’autel.', options: [
      { nom: 'Retour', texte: '+d4 gloire.', gloire: 'd4' },
      { nom: 'Conservation', texte: 'Un Objet de gloire de 10 gloire ou moins.' } ] },
    { res: 21, nom: 'Cache de drogues et d’art érotique', texte: 'Des produits interdits très recherchés.', options: [
      { nom: 'Petits plaisirs', texte: '+1 DÉ aux tests de Moral pour le reste de la campagne.' },
      { nom: 'Vente', texte: '+120 ducats.', ducats: 120 },
      { nom: 'Confiscation', texte: '+4 gloire (obligatoire pour les Pèlerins).', gloire: 4 } ] },
    { res: 23, nom: 'Reliquaire de saint', texte: 'Le reliquaire caché d’un saint mort.', options: [
      { nom: 'Relique de saint', texte: 'Pour une ÉLITE : ROBUSTE, perd INFILTRATEUR ; l’ennemi ignore son couvert.' } ] },
    { res: 25, nom: 'Captif de haut rang', texte: 'Un ennemi haut gradé capturé.', options: [
      { nom: 'Rançon', texte: '+100 ducats.', ducats: 100 },
      { nom: 'Exécution', texte: '+4 gloire.', gloire: 4 },
      { nom: 'Détention', texte: 'Un Objet de gloire de 8 gloire ou moins.' },
      { nom: 'Esclavage', texte: 'Compétence d’exploration Résultat choisi.', competence: 'Résultat choisi' } ] },
    { res: 32, nom: 'Machines de résurrection abandonnées', texte: 'Les restes du programme Méta-Christ.', options: [
      { nom: 'Machine de résurrection', texte: 'Une fois, à l’Intendance : retire 1 Cicatrice de combat et son traumatisme.' } ] },
  ] },
  legendaires: { nom: 'Lieux légendaires', lieux: [
    { res: 6, nom: 'Champ de bataille noyé sous les cadavres', texte: 'La scène d’un massacre de huit siècles.', options: [
      { nom: 'Fouiller', texte: 'Jusqu’à 2 pièces de ton armurerie pour 100 ducats au total.', armurerie: 100 } ] },
    { res: 8, nom: 'Bibliothèque occulte', texte: 'Grimoires goétiques et rites sanglants.', options: [
      { nom: 'Bûcher', texte: '+3+d3 gloire (Nouvelle-Antioche, Pèlerins, Sultanat).', gloire: '3+d3' },
      { nom: 'Libérer la peste', texte: 'Graal noir : 1 MARQUEUR INFECTION après chaque déploiement.' },
      { nom: 'Vente', texte: '+6d6 × 10 ducats.', gloire: '6d6x10' },
      { nom: 'Étude', texte: 'Cour ou Hérétiques : 1 MARQUEUR SANG après chaque déploiement.' } ] },
    { res: 10, nom: 'Passages secrets', texte: 'Un vaste réseau souterrain.', options: [
      { nom: 'Les explorer', texte: 'Compétence d’exploration Copie.', competence: 'Copie' } ] },
    { res: 12, nom: 'Livre d’alchimie jabiréenne', texte: 'Un livre du Corpus jabiréen.', options: [
      { nom: 'Conservation', texte: 'Tu peux acheter des boucliers ignifugés.' },
      { nom: 'Vente (ducats)', texte: '+150 ducats.', ducats: 150 },
      { nom: 'Vente (gloire)', texte: '+5 gloire.', gloire: 5 } ] },
    { res: 14, nom: 'Contact du Réseau noir', texte: 'Un prince-marchand du Réseau noir.', options: [
      { nom: 'Contact', texte: 'Tu peux désormais acheter des Objets de gloire de 12 gloire ou moins.' } ] },
    { res: 16, nom: 'Trésor des Saints', texte: 'Un reliquaire légendaire.', options: [
      { nom: 'Le trésor', texte: 'd3 points de victoire de campagne et un Objet de gloire gratuit.' } ] },
    { res: 18, nom: 'Crâne de saint', texte: 'Le crâne d’un saint martyr.', options: [
      { nom: 'Crâne relique / hurlant', texte: 'Fidèles : INFILTRATEUR. Hérétiques, Graal, Cour : +2 DÉS au Moral et +1 gloire par partie.' } ] },
    { res: 20, nom: 'Mèche de Samson', texte: 'Une mèche de la chevelure de Samson.', options: [
      { nom: 'La prendre', texte: 'Une figurine gagne FORT et +1 DÉ BLESSURE au corps à corps.' } ] },
    { res: 23, nom: 'Visite du mécène', texte: 'Ton Mécène te rend visite.', options: [
      { nom: 'Échange', texte: 'Jusqu’à 10 gloire contre autant de points de victoire de campagne.' } ] },
    { res: 26, nom: 'Échantillon d’ADN saint', texte: 'Un traitement à l’ADN saint.', options: [
      { nom: 'Traitement', texte: 'Une figurine peut changer 1 MARQUEUR SANG ou INFECTION en BÉNÉDICTION à son activation.' } ] },
    { res: 30, nom: 'Tectites du Golgotha', texte: 'Le métal des armures des paladins.', options: [
      { nom: 'Traiter deux armures', texte: 'IMMUNITÉ FEU, GAZ et SHRAPNEL.' },
      { nom: 'Remettre à l’Église', texte: 'Nouvelle-Antioche : +15 gloire.', gloire: 15 } ] },
    { res: 36, nom: 'Fruit de l’Arbre de la connaissance', texte: 'Un fruit doré parmi des os de géants.', options: [
      { nom: 'Le manger', texte: 'Une figurine devient DÉMONIAQUE et choisit une compétence de n’importe quelle table.' } ] },
  ] },
};
export const lieuOf = (table: ExploTableId, res: number) => EXPLORATION[table].lieux.find(l => l.res === res);

/** Recrue de base offerte par le Survivant, par faction mère. */
export const SURVIVANT: Record<string, string> = { antioche: 'yeoman', pelerins: 'prisonnier', affliction: 'prisonnier', sultanat: 'azab', heretiques: 'miserable', pilleurs: 'miserable', graal: 'esclave', cour: 'miserable' };
