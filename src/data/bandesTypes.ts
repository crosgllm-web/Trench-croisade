// ---------------------------------------------------------------------------
// BANDES TYPES ÉCRITES — les listes du guide personnel du joueur « Mes quatre
// bandes à 500 et 700 ducats » (Pilleurs navals, Procession de l'Affliction
// sacrée, Légions hérétiques, Culte du Graal noir). Deux listes par budget :
// « Tenir le terrain » (scénarios d'objectifs, ceux du début de campagne) et
// « Frapper fort » (scénarios où l'on gagne en tuant).
//
// Adaptations au catalogue du jeu : les Pilleurs n'ont pas d'instrument de
// musique dans leur armurerie (le musicien prend un gourdin à la place) ; la
// Harpie des mers remplace le proxy « Sorcière des mers ».
// Les autres factions utilisent le générateur (builder.ts), qui suit les
// principes du guide « Créer sa bande : comprendre les chiffres ».
// ---------------------------------------------------------------------------

export interface ListeFig {
  /** Id de l'unité dans le catalogue. */
  u: string;
  /** Équipement acheté (ids du catalogue). */
  e?: string[];
  /** Options de l'unité (Légionnaire, Force du fanatique…). */
  o?: string[];
  /** Nombre d'exemplaires identiques. */
  x?: number;
  /** Rôle affiché à la place du nom d'unité. */
  nom?: string;
}
export interface ListeType {
  faction: string;
  budget: 500 | 700;
  style: 'tenir' | 'frapper';
  /** Scénarios où elle brille. */
  pour: string;
  /** Comment la jouer. */
  jeu: string[];
  figs: ListeFig[];
}

export const STYLE_LABEL = { tenir: 'Tenir le terrain', frapper: 'Frapper fort' } as const;

export const LISTES: ListeType[] = [
  // ======================================================= Pilleurs navals
  {
    faction: 'pilleurs', budget: 500, style: 'tenir', pour: 'Revendiquer le No Man’s Land, Les Hauteurs, Chasse aux reliques',
    jeu: [
      '8 figurines pour contester 3 ou 4 objectifs : les Misérables sont là pour être comptés, pas pour tuer.',
      'Tour 1 : tout le monde court vers les objectifs (bonus naval à la course).',
      'Le Choriste noyé sur l’objectif central : −1 dé à tous les ennemis à 8”.',
      'Garder Marionnettiste du Capitaine pour le dernier tour, pour sortir un ennemi d’un objectif.',
    ],
    figs: [
      { u: 'capitaine', e: ['pistolet_mitrailleur', 'epee_hache', 'bouclier_tranchee'] },
      { u: 'choriste_noye', e: ['epee_hache', 'bouclier_tranchee', 'casque_combat'] },
      { u: 'pilleur', o: ['legionnaire'], e: ['pistolet_mitrailleur', 'baionnette'], nom: 'Légionnaire (tir)' },
      { u: 'pilleur', o: ['legionnaire'], e: ['arme_chevrotine', 'baionnette', 'grenades_gaz'], nom: 'Légionnaire (pompe)' },
      { u: 'pilleur', e: ['pistolet', 'gourdin_tranchee', 'grenades_frag'], nom: 'Pilleur' },
      { u: 'pilleur', e: ['fusil_verrou', 'baionnette', 'armure_standard'], nom: 'Pilleur (fusil)' },
      { u: 'miserable', e: ['gourdin_tranchee'], x: 2 },
    ],
  },
  {
    faction: 'pilleurs', budget: 500, style: 'frapper', pour: 'Champs de gloire, Raid de ravitaillement (attaque), Chasse au dragon',
    jeu: [
      '6 figurines seulement : le moral tombe dès la 3e à terre ou hors de combat.',
      'Le Pilleur oint (armure −2) avance en premier et attire les tirs ; la grande hache donne +1 dé de blessure.',
      'La lame sacrificielle du Choriste : +2 au résultat de blessure, mais RISQUÉE.',
      'Le Légionnaire de mêlée lance ses grenades à gaz (ignorent armure et couvert) puis charge à la hache d’abordage.',
    ],
    figs: [
      { u: 'capitaine', e: ['pistolet_mitrailleur', 'epee_hache', 'bouclier_tranchee'] },
      { u: 'choriste_noye', e: ['lame_sacrificielle', 'epee_hache'] },
      { u: 'oint_pilleur', e: ['epee_hache_2m', 'pistolet'] },
      { u: 'pilleur', o: ['legionnaire'], e: ['pilleurs_hache_abordage', 'epee_hache', 'grenades_gaz'], nom: 'Légionnaire (mêlée)' },
      { u: 'pilleur', o: ['legionnaire'], e: ['pistolet_mitrailleur', 'baionnette'], nom: 'Légionnaire (tir)' },
      { u: 'pilleur', e: ['fusil_verrou', 'baionnette'], nom: 'Pilleur (fusil)' },
    ],
  },
  {
    faction: 'pilleurs', budget: 700, style: 'tenir', pour: 'Revendiquer le No Man’s Land, Les Hauteurs, Chasse aux héros',
    jeu: [
      'Le Pilleur oint à la mitrailleuse se poste sur l’objectif central : 3 tirs à 36”, et FORT lui permet de bouger puis tirer.',
      'Armure renforcée du Capitaine (−2) : c’est lui l’Atout en Chasse aux héros.',
      '9 figurines : les deux Pilleurs et les Misérables vont sur les objectifs latéraux, les Légionnaires couvrent.',
    ],
    figs: [
      { u: 'capitaine', e: ['pistolet_mitrailleur', 'epee_hache', 'armure_renforcee', 'casque_combat'] },
      { u: 'choriste_noye', e: ['epee_hache', 'bouclier_tranchee', 'casque_combat'] },
      { u: 'oint_pilleur', e: ['mitrailleuse', 'epee_hache'] },
      { u: 'pilleur', o: ['legionnaire'], e: ['pistolet_mitrailleur', 'baionnette'], nom: 'Légionnaire (tir)' },
      { u: 'pilleur', o: ['legionnaire'], e: ['arme_chevrotine', 'baionnette', 'grenades_gaz'], nom: 'Légionnaire (pompe)' },
      { u: 'pilleur', e: ['pistolet', 'gourdin_tranchee', 'armure_standard', 'grenades_frag'], nom: 'Pilleur' },
      { u: 'pilleur', e: ['fusil_verrou', 'baionnette', 'armure_standard'], nom: 'Pilleur (fusil)' },
      { u: 'miserable', e: ['gourdin_tranchee'], x: 2 },
    ],
  },
  {
    faction: 'pilleurs', budget: 700, style: 'frapper', pour: 'Champs de gloire, La Grande Guerre, Chasse au dragon',
    jeu: [
      'La Harpie des mers bombarde dès le tour 1 sans se soucier du couvert.',
      'Le Pilleur oint porte mitrailleuse et grande hache : il tire en avançant, puis termine au contact.',
      'En Grande Guerre, le Capitaine et l’Oint valent beaucoup de PV : à couvert jusqu’au moment de frapper.',
    ],
    figs: [
      { u: 'capitaine', e: ['pistolet_mitrailleur', 'epee_hache', 'bouclier_tranchee'] },
      { u: 'choriste_noye', e: ['lame_sacrificielle', 'epee_hache'] },
      { u: 'oint_pilleur', e: ['mitrailleuse', 'epee_hache_2m'] },
      { u: 'harpie' },
      { u: 'pilleur', o: ['legionnaire'], e: ['pilleurs_hache_abordage', 'epee_hache', 'grenades_gaz'], nom: 'Légionnaire (mêlée)' },
      { u: 'pilleur', o: ['legionnaire'], e: ['pistolet_mitrailleur', 'baionnette'], nom: 'Légionnaire (tir)' },
      { u: 'pilleur', e: ['fusil_verrou', 'baionnette', 'armure_standard'], nom: 'Pilleur (fusil)' },
      { u: 'pilleur', e: ['fusil_verrou', 'baionnette'], nom: 'Pilleur (fusil)' },
    ],
  },

  // ============================================ Procession de l'Affliction
  {
    faction: 'affliction', budget: 500, style: 'tenir', pour: 'Revendiquer le No Man’s Land, Les Hauteurs, Chasse aux reliques',
    jeu: [
      '9 figurines : avancer en paquets de 2 ou 3, jamais seul.',
      'Haut-parleurs du Prophète au tour 2 ou 3 : toute la bande avance de 3” gratuitement.',
      'Le Castigateur reste derrière : Orthodoxie imposée relève tous les Pèlerins à terre.',
      'Les Molotov ignorent le couvert et posent toujours un marqueur de sang (FEU).',
      'Le Prisonnier vise l’objectif où l’adversaire s’est groupé.',
    ],
    figs: [
      { u: 'prophete', e: ['epee_hache', 'armure_standard'] },
      { u: 'castigateur', e: ['fouet_fleau'] },
      { u: 'lepreux', e: ['lance_flammes', 'baionnette'], nom: 'Pèlerin (lance-flammes)' },
      { u: 'lepreux', e: ['epee_hache', 'bouclier_tranchee'], nom: 'Pèlerin (bouclier)' },
      { u: 'lepreux', e: ['fouet_fleau', 'cocktail_molotov'], nom: 'Pèlerin (fléau)' },
      { u: 'lepreux', e: ['gourdin_tranchee', 'cocktail_molotov'], x: 2, nom: 'Pèlerin (Molotov)' },
      { u: 'nonne', e: ['epee_hache', 'epee_hache'] },
      { u: 'prisonnier', o: ['engin_martyre'] },
    ],
  },
  {
    faction: 'affliction', budget: 500, style: 'frapper', pour: 'Champs de gloire, Raid de ravitaillement (attaque), La Grande Guerre',
    jeu: [
      'Deux armes partout : si la 1re attaque met à terre, la 2e gagne +2 dés de blessure (à terre + Pierres de meule).',
      'Le Pèlerin au grand fléau est le marteau de la bande : envoie-le sur les élites.',
      'Le fléau ne donne +1 dé qu’en arme principale : frapper toujours d’abord au fléau.',
    ],
    figs: [
      { u: 'prophete', e: ['fouet_fleau', 'epee_hache'] },
      { u: 'castigateur', e: ['fouet_fleau', 'gourdin_tranchee'] },
      { u: 'lepreux', o: ['force_fanatique'], e: ['affliction_grand_fleau'], nom: 'Pèlerin (grand fléau)' },
      { u: 'lepreux', e: ['lance_flammes', 'baionnette'], nom: 'Pèlerin (lance-flammes)' },
      { u: 'lepreux', e: ['fouet_fleau', 'epee_hache'], x: 2, nom: 'Pèlerin (deux armes)' },
      { u: 'lepreux', e: ['epee_hache', 'gourdin_tranchee'], nom: 'Pèlerin (deux armes)' },
      { u: 'nonne', e: ['epee_hache', 'epee_hache'] },
      { u: 'prisonnier', o: ['engin_martyre'] },
    ],
  },
  {
    faction: 'affliction', budget: 700, style: 'tenir', pour: 'Objectifs (liste officielle « God’s Chosen Proclamation »)',
    jeu: [
      'L’armure d’icônes saintes du Prophète est IMPÉNÉTRABLE : elle résiste même aux armes qui ignorent l’armure.',
      'Le Pèlerin à Colère de Dieu ignore les marqueurs de sang et la peur : il tient un objectif jusqu’au bout.',
      'Le musicien (instrument) fiabilise les courses vers les objectifs.',
    ],
    figs: [
      { u: 'prophete', e: ['arme_chevrotine', 'fouet_fleau', 'epee_hache', 'armure_sainte_icone'] },
      { u: 'castigateur', o: ['castigateur_fort'], e: ['canardiere', 'fouet_fleau', 'gourdin_tranchee', 'armure_standard', 'masque_gaz'] },
      { u: 'lepreux', o: ['colere_dieu'], e: ['fouet_fleau', 'bouclier_sainte_icone', 'affliction_meule'], nom: 'Pèlerin « Aphrah »' },
      { u: 'lepreux', e: ['lance_flammes', 'baionnette'], nom: 'Pèlerin « Praise-Him »' },
      { u: 'lepreux', e: ['epee_hache', 'cocktail_molotov', 'masque_gaz', 'instrument'], nom: 'Pèlerin « Joachim »' },
      { u: 'lepreux', o: ['force_fanatique'], e: ['arme_chevrotine', 'affliction_grand_fleau', 'armure_standard'], nom: 'Pèlerin « Tekle »' },
      { u: 'lepreux', e: ['epee_hache', 'bouclier_tranchee', 'masque_gaz'], nom: 'Pèlerin « Abraham »' },
      { u: 'nonne', e: ['epee_hache', 'epee_hache', 'croix_guerre', 'armure_standard', 'trousse_soins'] },
      { u: 'prisonnier', o: ['engin_martyre'] },
    ],
  },
  {
    faction: 'affliction', budget: 700, style: 'frapper', pour: 'Combat (liste officielle « Purge it with Fire »)',
    jeu: [
      'Deux marteaux antichars : ignorent l’armure, +1 dé de blessure, mais blessent leur porteur.',
      'Du FEU partout (Molotov, lance-flammes) : marqueurs de sang en plus, et la Robustesse des morts-vivants ne joue plus.',
      'Liste à jouer vite, avant de fondre sous les tirs.',
    ],
    figs: [
      { u: 'prophete', e: ['fusil_semi_auto', 'marteau_antichar', 'cocktail_molotov', 'armure_standard'] },
      { u: 'castigateur', o: ['castigateur_fort'], e: ['epee_hache_2m', 'gourdin_tranchee', 'cocktail_molotov', 'armure_standard'] },
      { u: 'lepreux', o: ['colere_dieu'], e: ['epee_hache', 'cocktail_molotov', 'bouclier_tranchee'], nom: 'Pèlerin « Aphrah »' },
      { u: 'lepreux', e: ['lance_flammes', 'baionnette'], nom: 'Pèlerin « Praise-Him »' },
      { u: 'lepreux', e: ['epee_hache', 'cocktail_molotov', 'instrument'], nom: 'Pèlerin « Joachim »' },
      { u: 'lepreux', o: ['force_fanatique'], e: ['arme_chevrotine', 'epee_hache_2m', 'cocktail_molotov'], nom: 'Pèlerin « Tekle »' },
      { u: 'lepreux', e: ['lance_flammes', 'gourdin_tranchee'], nom: 'Pèlerin « Abraham »' },
      { u: 'nonne', e: ['marteau_antichar', 'croix_guerre'] },
      { u: 'prisonnier', o: ['engin_martyre'] },
    ],
  },

  // ===================================================== Légions hérétiques
  {
    faction: 'heretiques', budget: 500, style: 'tenir', pour: 'Revendiquer le No Man’s Land, Les Hauteurs, Chasse aux reliques',
    jeu: [
      'Les deux soldats épée + bouclier sont les ancres des objectifs (bouclier : −1 en blessure).',
      'Le Choriste au centre ; le Prêtre tire au fusil et garde Marionnettiste pour le dernier tour.',
      'Les Misérables servent de corps sur les objectifs et donnent une bénédiction en tombant.',
      'Le musicien porte un pistolet : l’instrument occupe une main.',
    ],
    figs: [
      { u: 'pretre', e: ['fusil_verrou', 'epee_hache', 'armure_standard'] },
      { u: 'choriste', e: ['epee_hache', 'bouclier_tranchee'] },
      { u: 'soldat', o: ['legionnaire_tir'], e: ['fusil_verrou', 'baionnette'], nom: 'Légionnaire (tir)' },
      { u: 'soldat', o: ['legionnaire_cac'], e: ['epee_hache', 'bouclier_tranchee'], nom: 'Légionnaire (mêlée)' },
      { u: 'soldat', e: ['epee_hache', 'bouclier_tranchee'], nom: 'Soldat (bouclier)' },
      { u: 'soldat', e: ['fusil_verrou', 'baionnette', 'grenades_frag'], nom: 'Soldat (fusil)' },
      { u: 'soldat', e: ['pistolet', 'instrument'], nom: 'Soldat musicien' },
      { u: 'miserable', e: ['gourdin_tranchee'], x: 2 },
    ],
  },
  {
    faction: 'heretiques', budget: 500, style: 'frapper', pour: 'Champs de gloire, La Grande Guerre, Raid de ravitaillement',
    jeu: [
      'Le Commando de la Mort se cache contre un décor puis surgit sur un élite ennemi.',
      'Le Fantassin oint à la grande hache porte aussi une épée : avec FORT, il frappe deux fois.',
      'Le Prêtre au contact avec la lame sacrificielle (+2 au résultat de blessure, RISQUÉE).',
    ],
    figs: [
      { u: 'pretre', e: ['lame_sacrificielle', 'epee_hache', 'armure_standard'] },
      { u: 'commando', e: ['griffes_tartare', 'pistolet_silencieux'] },
      { u: 'oint', e: ['epee_hache_2m', 'epee_hache'] },
      { u: 'soldat', o: ['legionnaire_cac'], e: ['epee_hache', 'bouclier_tranchee'], nom: 'Légionnaire (mêlée)' },
      { u: 'soldat', e: ['epee_hache', 'bouclier_tranchee'], nom: 'Soldat (bouclier)' },
      { u: 'soldat', e: ['fusil_verrou', 'baionnette'], nom: 'Soldat (fusil)' },
    ],
  },
  {
    faction: 'heretiques', budget: 700, style: 'tenir', pour: 'Revendiquer le No Man’s Land, Les Hauteurs, Chasse aux héros',
    jeu: [
      'L’Oint à la mitrailleuse et la Sorcière artilleuse forment une batterie qui interdit l’approche des objectifs.',
      'Les soldats tiennent les objectifs ; le Choriste affaiblit tout ce qui vient les contester.',
    ],
    figs: [
      { u: 'pretre', e: ['fusil_verrou', 'epee_hache', 'armure_standard'] },
      { u: 'choriste', e: ['epee_hache', 'bouclier_tranchee', 'casque_combat'] },
      { u: 'sorciere' },
      { u: 'oint', e: ['mitrailleuse', 'epee_hache'] },
      { u: 'soldat', o: ['legionnaire_tir'], e: ['fusil_verrou', 'baionnette'], nom: 'Légionnaire (tir)' },
      { u: 'soldat', o: ['legionnaire_cac'], e: ['epee_hache', 'bouclier_tranchee'], nom: 'Légionnaire (mêlée)' },
      { u: 'soldat', e: ['epee_hache', 'bouclier_tranchee'], nom: 'Soldat (bouclier)' },
      { u: 'soldat', e: ['fusil_verrou', 'baionnette', 'grenades_frag'], nom: 'Soldat (fusil)' },
      { u: 'soldat', e: ['pistolet', 'instrument'], nom: 'Soldat musicien' },
    ],
  },
  {
    faction: 'heretiques', budget: 700, style: 'frapper', pour: 'Champs de gloire, La Grande Guerre, Chasse au dragon',
    jeu: [
      'Le Loup de guerre court et percute les lignes dès le tour 2 ; ROBUSTE et armure −3.',
      'Le Commando et l’Oint suivent pour achever ; Marionnettiste du Prêtre peut pousser le Loup de D6” de plus.',
      'En Grande Guerre, le Loup vaut beaucoup de PV : ne pas le lancer seul au milieu de la bande adverse.',
    ],
    figs: [
      { u: 'pretre', e: ['lame_sacrificielle', 'epee_hache', 'armure_standard'] },
      { u: 'commando', e: ['griffes_tartare', 'pistolet_silencieux'] },
      { u: 'loup' },
      { u: 'oint', e: ['epee_hache_2m', 'epee_hache'] },
      { u: 'soldat', o: ['legionnaire_cac'], e: ['epee_hache', 'bouclier_tranchee'], nom: 'Légionnaire (mêlée)' },
      { u: 'soldat', e: ['epee_hache', 'bouclier_tranchee'], nom: 'Soldat (bouclier)' },
      { u: 'soldat', e: ['fusil_verrou', 'baionnette'], nom: 'Soldat (fusil)' },
      { u: 'miserable', e: ['gourdin_tranchee'], x: 2 },
    ],
  },

  // ======================================================= Culte du Graal noir
  {
    faction: 'graal', budget: 500, style: 'tenir', pour: 'Revendiquer le No Man’s Land, Les Hauteurs, Chasse aux reliques',
    jeu: [
      '11 figurines : personne n’aura plus de corps que toi sur les objectifs.',
      'Les Esclaves avancent en paquet : +1 dé en mêlée par ami à 3”.',
      'Le Molosse et le Héraut partent devant pour infecter ; les Chevaliers ancrent les objectifs centraux.',
      'Le Garde cadavérique reste collé à un Chevalier et prend les touches à sa place.',
    ],
    figs: [
      { u: 'chevalier_peste', e: ['armure_standard', 'lame_peste'] },
      { u: 'chevalier_peste', e: ['armure_standard', 'epee_hache_2m'] },
      { u: 'garde_cadaverique', e: ['fusil_infecte', 'baionnette'] },
      { u: 'molosse' },
      { u: 'heraut' },
      { u: 'esclave', x: 6 },
    ],
  },
  {
    faction: 'graal', budget: 500, style: 'frapper', pour: 'Champs de gloire, La Grande Guerre, Chasse au dragon',
    jeu: [
      'Le Seigneur des Tumeurs avance derrière son bouclier du Graal et frappe à Mêlée +4.',
      'Les deux Molosses à carcasse infestée arrivent au contact dès le tour 2 ; l’infection grossit ensuite toute seule.',
      'Le Chevalier Compagnon de la Mouche achève à la lame de peste.',
    ],
    figs: [
      { u: 'seigneur_tumeurs', e: ['bouclier_graal_noir'] },
      { u: 'chevalier_peste', o: ['compagnon_mouche'], e: ['armure_standard', 'lame_peste', 'epee_hache'] },
      { u: 'garde_cadaverique', e: ['arme_hast'] },
      { u: 'molosse', o: ['carcasse_infestee'], x: 2 },
      { u: 'esclave', x: 3 },
    ],
  },
  {
    faction: 'graal', budget: 700, style: 'tenir', pour: 'Revendiquer le No Man’s Land, Les Hauteurs, Chasse aux héros',
    jeu: [
      '12 figurines, dont un Héraut à Bourdonnement exaspérant : tous les jets ennemis à 8” deviennent RISQUÉS.',
      'Le Seigneur des Tumeurs (CHEF) au centre donne le +1 dé au moral qui manque aux listes à 500.',
    ],
    figs: [
      { u: 'seigneur_tumeurs', e: ['bouclier_graal_noir'] },
      { u: 'chevalier_peste', e: ['armure_standard', 'lame_peste', 'epee_hache', 'grenades_gaz'] },
      { u: 'chevalier_peste', e: ['armure_standard', 'epee_hache_2m'] },
      { u: 'garde_cadaverique', e: ['chevrotine_putride', 'baionnette'] },
      { u: 'heraut', o: ['bourdonnement'], e: ['fusil_infecte', 'casque_yeux_facettes'] },
      { u: 'molosse' },
      { u: 'esclave', x: 6 },
    ],
  },
  {
    faction: 'graal', budget: 700, style: 'frapper', pour: 'Champs de gloire, La Grande Guerre, Chasse au dragon',
    jeu: [
      'L’Amalgame tire à la chevrotine putride puis frappe trois fois, sans malus d’arme secondaire.',
      'Le Dévot du Graal ajoute +1 au résultat de blessure du Seigneur en mêlée.',
      'L’Amalgame et le Seigneur valent beaucoup de PV : les faire avancer derrière les Esclaves.',
    ],
    figs: [
      { u: 'seigneur_tumeurs', e: ['devot_graal'] },
      { u: 'amalgame', e: ['chevrotine_putride', 'epee_hache_2m', 'epee_hache', 'epee_hache'] },
      { u: 'chevalier_peste', e: ['armure_standard', 'lame_peste', 'epee_hache'] },
      { u: 'molosse', o: ['carcasse_infestee'], x: 2 },
      { u: 'heraut', e: ['fusil_infecte'] },
      { u: 'esclave', x: 4 },
    ],
  },
];

export const listesOf = (fid: string) => LISTES.filter(l => l.faction === fid);
