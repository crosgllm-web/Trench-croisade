// ---------------------------------------------------------------------------
// Figurine humanoïde paramétrable : corpulence, tenue, coiffe, accessoires,
// posture et armes. Les fiches de chaque faction (designs.ts) choisissent
// ces paramètres d'après les illustrations officielles.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import {
  v, mat, shade, STD, mesh, sph, box, cylY, cone, torus, seg, lathe, skirt, ik, buildWeapon, finish,
  LONG_GUNS, TWO_HAND_MELEE, type V, type WeaponKind, type Held,
} from './kit';

export interface Palette {
  /** Vêtement principal (manteau, robe). */
  cloth: string;
  /** Vêtement secondaire (pantalon, capuche, cape). */
  cloth2: string;
  leather: string;
  /** Métal de l'armure et des casques. */
  metal: string;
  skin: string;
  /** Couleur d'accent (liserés, croix, symboles). */
  accent: string;
}

export type Head =
  | 'brodie' | 'stahl' | 'adrian' | 'officer' | 'sniper-hood' | 'chaplain' | 'mech-helm' | 'medic'
  | 'pilgrim-hood' | 'iron-mask' | 'bandaged' | 'thorns' | 'nun' | 'great-helm' | 'prophet'
  | 'turban' | 'janissary' | 'assassin' | 'alchemist' | 'sapper'
  | 'heretic-helm' | 'heretic-skull' | 'heretic-priest' | 'commando' | 'witch' | 'wretch'
  | 'diving' | 'captain' | 'drowned'
  | 'plague-knight' | 'tumour' | 'corpse-guard' | 'grail-slave' | 'herald'
  | 'praetor' | 'sorcerer' | 'hunter' | 'infernal-knight' | 'fiend' | 'bare';

export type Extra =
  | 'backpack' | 'cape' | 'long-cape' | 'tabard' | 'banner' | 'tanks' | 'chains' | 'book' | 'medic-bag' | 'wings' | 'bat-wings'
  | 'halo' | 'spikes' | 'barbed' | 'grenades' | 'pouches' | 'candles' | 'seals' | 'tail' | 'pauldrons' | 'shield' | 'bandolier'
  | 'skulls' | 'flies' | 'tumors' | 'armband' | 'hose' | 'cross-back' | 'scarf' | 'gorget' | 'sash' | 'vials' | 'shackles'
  | 'stigmata' | 'censer-belt' | 'horns-back' | 'gas-tank' | 'bell' | 'fur' | 'coins';

export type Pose = 'aim' | 'port' | 'hip' | 'raise' | 'cast' | 'pray' | 'idle' | 'brace' | 'lunge';

export interface HumanSpec {
  /** Taille (1 = humain ~1,25”). */
  size?: number;
  /** Carrure. */
  bulk?: number;
  /** Dos voûté (radians). */
  hunch?: number;
  palette: Palette;
  legs?: 'trousers' | 'puttees' | 'armored' | 'bare' | 'boots' | 'wraps';
  torso?: 'coat' | 'tunic' | 'robe' | 'plate' | 'bare' | 'cuirass' | 'rags' | 'mail' | 'kaftan';
  /** Longueur du bas du manteau ou de la robe (en pouces sous la taille). */
  coat?: number;
  head: Head;
  extras?: Extra[];
  pose?: Pose;
  /** Armes à porter (sinon, déduites de la fiche). */
  weapons?: WeaponKind[];
  /** Peau morte, pâle… */
  flesh?: 'skin' | 'pale' | 'dead' | 'grey' | 'red' | 'dark';
  bayonet?: boolean;
}

const FLESH: Record<NonNullable<HumanSpec['flesh']>, string> = {
  skin: '#b08a6e', pale: '#cdbfa8', dead: '#8d9a86', grey: '#7d7a74', red: '#8e3b2e', dark: '#6a4a36',
};

export function buildHuman(spec: HumanSpec): THREE.Group {
  const g = new THREE.Group();
  const P = spec.palette;
  const k = (spec.bulk ?? 1) * 1.12; // proportions héroïques 32 mm
  const cloth = mat(P.cloth, 0.85), cloth2 = mat(P.cloth2, 0.85), clothDark = mat(shade(P.cloth, 0.62), 0.9);
  const leather = mat(P.leather, 0.75), metal = mat(P.metal, 0.38, 0.75), accent = mat(P.accent, 0.5, 0.2);
  const flesh = mat(spec.flesh ? FLESH[spec.flesh] : P.skin, 0.7);
  const ex = new Set(spec.extras ?? []);
  const torsoKind = spec.torso ?? 'coat';
  const robe = torsoKind === 'robe' || torsoKind === 'kaftan';

  // --- Squelette
  const hipY = 0.5 * k ** 0.3, chestY = 0.86 * k ** 0.3 + 0.0, neckY = 0.99 * k ** 0.3;
  const sw = 0.19 * k;
  const head = v(0, neckY + 0.11, -0.01);

  // --- Armes et posture
  const kinds = spec.weapons ?? [];
  const longGun = kinds.find(w => LONG_GUNS.includes(w));
  const twoHand = kinds.find(w => TWO_HAND_MELEE.includes(w));
  const oneHand = kinds.filter(w => !LONG_GUNS.includes(w) && !TWO_HAND_MELEE.includes(w) && w !== 'pistol');
  const pistol = kinds.includes('pistol');
  const pose: Pose = spec.pose ?? (longGun ? 'port' : twoHand ? 'brace' : oneHand.length ? 'raise' : pistol ? 'aim' : 'idle');

  // --- Jambes
  const stance = pose === 'lunge' || pose === 'raise' ? 0.14 : pose === 'aim' ? 0.1 : 0.07;
  const feet = [v(-0.085 * k, 0.04, -stance), v(0.095 * k, 0.04, stance * 0.9)];
  const legMat = spec.legs === 'armored' ? metal : spec.legs === 'bare' ? flesh : cloth2;
  feet.forEach((f, i) => {
    const hip = v((i ? 1 : -1) * 0.085 * k, hipY, 0);
    const { mid: knee, end } = ik(hip, f.clone().setY(0.075), 0.25, 0.235, v(0, 0, -1));
    g.add(seg(hip, knee, 0.064 * k, 0.05 * k, legMat));
    const shin = spec.legs === 'puttees' || spec.legs === 'wraps' ? mat(shade(P.cloth2, 0.8)) : spec.legs === 'boots' ? STD.boots() : legMat;
    g.add(seg(knee, end, 0.05 * k, 0.042 * k, shin));
    if (spec.legs === 'puttees' || spec.legs === 'wraps') for (let j = 1; j < 5; j++) {
      const p = knee.clone().lerp(end, j / 5);
      g.add(torus(0.046 * k, 0.006, shin, p).rotateX(Math.PI / 2 + 0.25));
    }
    if (spec.legs === 'armored') g.add(sph(0.06 * k, metal, knee, 1, 0.8, 1.1));
    const foot = spec.legs === 'bare' ? flesh : STD.boots();
    const boot = box(0.085 * k, 0.07, 0.17, foot, v(end.x, 0.035, end.z - 0.035));
    g.add(boot);
  });

  // --- Torse
  const body = new THREE.Group();
  g.add(body);
  const tMat = torsoKind === 'plate' || torsoKind === 'cuirass' ? metal : torsoKind === 'bare' ? flesh : torsoKind === 'mail' ? mat(P.metal, 0.6, 0.6) : cloth;
  const torsoPts: [number, number][] = [[0.001, 0], [0.13, 0.0], [0.145, 0.1], [0.155, 0.24], [0.17, 0.33], [0.16, 0.38], [0.1, 0.45], [0.05, 0.47]];
  body.add(lathe(torsoPts.map(([r, h]) => [r * k, h * k ** 0.3]), tMat, hipY - 0.02, 1, 0.86));
  if (torsoKind === 'cuirass' || torsoKind === 'plate') {
    body.add(lathe([[0.001, 0.0], [0.16 * k, 0.02], [0.17 * k, 0.2], [0.12 * k, 0.32], [0.001, 0.33]], metal, chestY - 0.22, 1, 0.82));
    for (let i = 0; i < 3; i++) { const t = torus(0.152 * k, 0.012, metal, v(0, hipY + 0.06 + i * 0.05, 0)); t.rotateX(Math.PI / 2); t.scale.set(1, 0.8, 1); body.add(t); }
  }
  if (torsoKind === 'bare' || torsoKind === 'rags') {
    for (const sx of [-1, 1]) body.add(sph(0.075 * k, flesh, v(sx * 0.07 * k, chestY - 0.02, -0.09 * k), 1, 0.8, 0.55));
  }
  // Bas : manteau, robe ou jupe
  const coatLen = spec.coat ?? (robe ? hipY - 0.06 : torsoKind === 'coat' ? 0.3 : torsoKind === 'plate' ? 0.12 : torsoKind === 'bare' ? 0 : 0.18);
  if (coatLen > 0.01) {
    const skirtMat = torsoKind === 'plate' ? metal : torsoKind === 'mail' ? mat(P.metal, 0.6, 0.6) : torsoKind === 'rags' ? mat(shade(P.cloth, 0.8)) : cloth;
    const top = hipY + 0.07, bottom = Math.max(0.03, hipY + 0.07 - coatLen - 0.06);
    body.add(skirt(top, bottom, 0.145 * k, (0.17 + coatLen * 0.35) * k, skirtMat, robe ? 11 : 8, robe ? 0.02 : 0.03, torsoKind === 'coat' ? 0.55 : 0, 0.82));
    if (torsoKind === 'rags') for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      body.add(box(0.05, 0.12, 0.01, skirtMat, v(Math.cos(a) * 0.2 * k, bottom - 0.03, Math.sin(a) * 0.17 * k)).rotateY(-a));
    }
  }
  // Ceinture
  const belt = cylY(0.152 * k, 0.152 * k, robe && torsoKind !== 'kaftan' ? 0.03 : 0.045, torsoKind === 'kaftan' ? accent : robe ? STD.rope() : leather, v(0, hipY + 0.07, 0));
  belt.scale.set(1, 1, 0.78); body.add(belt);
  if (!robe) body.add(box(0.05, 0.045, 0.02, STD.brass(), v(0, hipY + 0.07, -0.12 * k)));

  // Équipement du torse
  if (ex.has('pouches') || ex.has('grenades') || torsoKind === 'coat') for (const sx of [-1, 1]) body.add(box(0.055, 0.05, 0.035, leather, v(sx * 0.075 * k, hipY + 0.07, -0.125 * k)));
  if (ex.has('grenades')) for (const sx of [-1, 1]) body.add(sph(0.026, STD.dark(), v(sx * 0.13 * k, hipY + 0.03, -0.08)));
  if (ex.has('bandolier')) {
    body.add(seg(v(-0.12 * k, chestY + 0.1, -0.1 * k), v(0.12 * k, hipY + 0.08, -0.12 * k), 0.016, 0.016, leather, false));
    for (let i = 0; i < 6; i++) body.add(box(0.012, 0.03, 0.012, STD.brass(), v(-0.09 * k + i * 0.035 * k, chestY + 0.07 - i * 0.045, -0.125 * k)));
  } else if (torsoKind === 'coat' || torsoKind === 'tunic') {
    for (const sx of [-1, 1]) body.add(seg(v(sx * 0.08, chestY + 0.09, -0.11 * k), v(sx * 0.06, hipY + 0.07, -0.12 * k), 0.011, 0.011, leather, false));
  }
  if (torsoKind === 'coat') for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) body.add(sph(0.011, STD.brass(), v(sx * 0.045, chestY + 0.02 - i * 0.08, -0.13 * k)));
  if (ex.has('tabard')) {
    body.add(box(0.2 * k, 0.55, 0.012, accent, v(0, hipY - 0.02, -0.135 * k)));
    body.add(box(0.035, 0.22, 0.014, mat(shade(P.accent, 0.4)), v(0, chestY - 0.06, -0.142 * k)));
    body.add(box(0.13, 0.035, 0.014, mat(shade(P.accent, 0.4)), v(0, chestY - 0.02, -0.142 * k)));
  }
  if (ex.has('sash')) body.add(box(0.06, 0.5, 0.015, accent, v(0.02, chestY - 0.12, -0.13 * k)).rotateZ(0.6));
  if (ex.has('scarf')) body.add(torus(0.085, 0.03, cloth2, v(0, neckY - 0.01, -0.01)).rotateX(Math.PI / 2));
  if (ex.has('gorget')) body.add(lathe([[0.06, 0.06], [0.13 * k, 0.0], [0.14 * k, -0.04]], metal, neckY - 0.02, 1, 0.85));
  if (ex.has('stigmata')) for (const sx of [-0.04, 0.05]) body.add(sph(0.018, STD.blood(), v(sx, chestY - 0.05, -0.13 * k), 1, 1.4, 0.4));
  if (ex.has('seals')) for (let i = 0; i < 3; i++) {
    const p = v(-0.08 + i * 0.08, chestY - 0.02 - (i % 2) * 0.06, -0.13 * k);
    body.add(sph(0.022, STD.red(), p, 1, 1, 0.4)); body.add(box(0.025, 0.08, 0.004, STD.wax(), p.clone().add(v(0, -0.06, 0))));
  }
  if (ex.has('chains')) for (let i = 0; i < 7; i++) body.add(torus(0.017, 0.005, STD.iron(), v(-0.13 + i * 0.043, hipY + 0.02 + Math.abs(i - 3) * 0.02, -0.13 * k)).rotateY(i % 2 ? Math.PI / 2 : 0));
  if (ex.has('skulls')) for (const sx of [-1, 1]) body.add(sph(0.032, STD.bone(), v(sx * 0.12 * k, hipY - 0.02, -0.1)));
  if (ex.has('vials')) for (let i = 0; i < 4; i++) body.add(cylY(0.012, 0.012, 0.05, STD.glowGreen(), v(-0.1 + i * 0.05, hipY + 0.13, -0.13 * k)));
  if (ex.has('coins')) for (let i = 0; i < 5; i++) body.add(cylY(0.018, 0.018, 0.005, STD.gold(), v(-0.08 + i * 0.04, hipY + 0.02, -0.125 * k)).rotateX(Math.PI / 2));
  if (ex.has('tumors')) for (let i = 0; i < 6; i++) {
    const a = i * 2.1;
    body.add(sph(0.04 + (i % 3) * 0.015, mat(shade(FLESH.dead, 0.9)), v(Math.cos(a) * 0.15 * k, hipY + 0.15 + (i % 3) * 0.1, Math.sin(a) * 0.12 * k)));
  }
  if (ex.has('barbed')) for (let i = 0; i < 2; i++) {
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j <= 60; j++) { const a = (j / 60) * Math.PI * 2; pts.push(v(Math.cos(a) * 0.16 * k, chestY - 0.1 - i * 0.2 + Math.sin(a * 12) * 0.012, Math.sin(a) * 0.13 * k)); }
    body.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#77736b' })));
  }
  if (ex.has('shackles')) for (const sx of [-1, 1]) g.add(torus(0.05, 0.012, STD.iron(), v(sx * 0.09, 0.14, 0)).rotateX(Math.PI / 2));
  if (ex.has('fur')) body.add(lathe([[0.09, 0.08], [0.19 * k, 0.0], [0.2 * k, -0.05]], mat('#5b4733', 1), neckY - 0.03, 1, 0.9));

  // --- Bras et armes
  const rS = v(sw, chestY + 0.06, 0), lS = v(-sw, chestY + 0.06, 0);
  let rHand: V | undefined, lHand: V | undefined;
  const place = (h: Held, pos: V, rot: THREE.Euler) => {
    h.obj.scale.setScalar(1.12 * Math.max(1, k * 0.9));
    h.obj.position.copy(pos); h.obj.rotation.copy(rot); g.add(h.obj); h.obj.updateMatrix();
    const toFig = (q: V) => q.clone().applyMatrix4(h.obj.matrix);
    return { grip: toFig(h.grip), support: h.support ? toFig(h.support) : undefined };
  };
  if (longGun) {
    const h = buildWeapon(longGun, { bayonet: spec.bayonet });
    const aim = pose === 'aim';
    const pos = aim ? v(0.09, chestY + 0.07, -0.14) : pose === 'hip' ? v(0.13, hipY + 0.1, -0.12) : v(0.1, hipY + 0.17, -0.17);
    const rot = aim ? new THREE.Euler(0.02, 0.05, 0) : pose === 'hip' ? new THREE.Euler(0.08, 0.15, 0) : new THREE.Euler(0.8, 0.45, -0.2, 'YXZ');
    const r = place(h, pos, rot);
    rHand = r.grip; lHand = r.support!;
    if (aim) head.set(0.045, neckY + 0.1, -0.045);
    if (pistol) body.add(box(0.04, 0.06, 0.1, leather, v(0.16 * k, hipY + 0.0, -0.03)));
    if (oneHand[0]) { const s = buildWeapon(oneHand[0]).obj; s.position.set(-0.16 * k, hipY + 0.02, 0.0); s.rotation.set(-1.45, 0, 0.12); g.add(s); }
  } else if (twoHand) {
    const h = buildWeapon(twoHand);
    const r = pose === 'raise'
      ? place(h, v(0.12, chestY + 0.3, -0.02), new THREE.Euler(-2.5, 0.2, 0.1))
      : place(h, v(0.14, chestY - 0.06, -0.15), new THREE.Euler(-1.05, 0.35, 0.35));
    rHand = r.grip; lHand = r.support!;
  } else {
    const main = oneHand[0] ?? (pistol ? 'pistol' as WeaponKind : undefined);
    if (main) {
      const h = buildWeapon(main);
      const raised = main !== 'pistol' && pose !== 'idle';
      const r = place(h, raised ? v(0.25 * k, chestY + 0.22, -0.04) : main === 'pistol' ? v(0.2, chestY + 0.01, -0.33) : v(0.24 * k, hipY + 0.1, -0.1),
        raised ? new THREE.Euler(-2.3, -0.2, 0.15) : main === 'pistol' ? new THREE.Euler(0, 0, 0) : new THREE.Euler(-0.4, 0, 0));
      rHand = r.grip;
    } else if (pose === 'cast') rHand = v(0.22 * k, chestY + 0.15, -0.25);
    else rHand = v(0.23 * k, hipY + 0.1, -0.07);
    const second = oneHand[1] ?? (pistol && oneHand[0] ? 'pistol' as WeaponKind : undefined);
    if (second) {
      const h = buildWeapon(second);
      const r = place(h, v(-0.19, chestY - 0.02, -0.3), second === 'pistol' ? new THREE.Euler(0, 0.1, 0) : new THREE.Euler(-0.5, 0.2, 0));
      lHand = r.grip;
    } else if (ex.has('shield')) {
      lHand = v(-0.2 * k, chestY - 0.06, -0.16);
      const sh = lathe([[0.001, 0.02], [0.17, 0.0], [0.18, -0.02]], metal); sh.rotation.x = -Math.PI / 2; sh.position.copy(lHand).add(v(-0.02, 0, -0.05)); g.add(sh);
      g.add(cylY(0.03, 0.03, 0.02, accent, lHand.clone().add(v(-0.02, 0, -0.09))).rotateX(Math.PI / 2));
    } else if (ex.has('book')) {
      lHand = v(-0.12, chestY - 0.06, -0.24);
      g.add(box(0.13, 0.035, 0.16, mat(shade(P.accent, 0.7)), lHand.clone().add(v(0, 0.02, 0))));
      g.add(box(0.12, 0.03, 0.15, STD.wax(), lHand.clone().add(v(0, 0.025, 0))));
    } else if (ex.has('medic-bag')) {
      lHand = v(-0.22 * k, hipY + 0.02, -0.06);
      g.add(box(0.14, 0.11, 0.07, STD.white(), lHand.clone().add(v(0, -0.08, 0))));
      g.add(box(0.06, 0.02, 0.075, STD.red(), lHand.clone().add(v(0, -0.07, 0))));
      g.add(box(0.02, 0.06, 0.075, STD.red(), lHand.clone().add(v(0, -0.07, 0))));
    } else if (pose === 'cast' || pose === 'pray') {
      lHand = pose === 'pray' ? v(-0.02, chestY - 0.02, -0.2) : v(-0.24 * k, chestY + 0.2, -0.22);
      if (pose === 'pray') rHand = v(0.02, chestY - 0.02, -0.2);
      if (pose === 'cast') g.add(sph(0.045, STD.glowRed(), lHand.clone().add(v(0, 0.05, -0.02))));
    } else lHand = v(-0.23 * k, hipY + 0.1, -0.05);
  }

  lHand ??= v(-0.23 * k, hipY + 0.1, -0.05); rHand ??= v(0.23 * k, hipY + 0.1, -0.07);
  const armMat = torsoKind === 'bare' ? flesh : torsoKind === 'plate' ? metal : torsoKind === 'mail' ? mat(P.metal, 0.6, 0.6) : cloth;
  for (const [s, t, sx] of [[rS, rHand!, 1], [lS, lHand!, -1]] as [V, V, number][]) {
    const { mid, end } = ik(s, t, 0.22, 0.21, v(sx * 0.9, -0.5, 0.35));
    g.add(sph(0.068 * k, armMat, s));
    g.add(seg(s, mid, 0.06 * k, 0.05 * k, armMat));
    g.add(seg(mid, end, 0.046 * k, 0.036 * k, torsoKind === 'bare' ? flesh : armMat));
    if (torsoKind === 'coat') { const cuff = torus(0.045 * k, 0.01, clothDark, mid.clone().lerp(end, 0.75)); cuff.lookAt(end); g.add(cuff); }
    g.add(sph(0.046, torsoKind === 'bare' ? flesh : leather, end, 1, 0.85, 1.15));
    if (ex.has('pauldrons') || torsoKind === 'plate') g.add(sph(0.095 * k, metal, s.clone().add(v(sx * 0.01, 0.025, 0)), 1.1, 0.7, 1.1));
    if (ex.has('armband') && sx < 0) {
      const band = torus(0.054 * k, 0.018, STD.white(), s.clone().lerp(mid, 0.55)); band.lookAt(mid); g.add(band);
      g.add(box(0.03, 0.03, 0.01, STD.red(), s.clone().lerp(mid, 0.55).add(v(-0.06 * k, 0, 0))));
    }
  }
  if (ex.has('spikes')) for (const s of [rS, lS]) for (let i = 0; i < 3; i++) g.add(cone(0.018, 0.12, STD.iron(), s.clone().add(v(Math.sign(s.x) * (0.03 + i * 0.02), 0.08, -0.04 + i * 0.04))).rotateZ(-Math.sign(s.x) * 0.5));

  // --- Tête
  g.add(cylY(0.045, 0.05, 0.07, flesh, v(head.x, neckY + 0.01, head.z)));
  buildHead(g, head, spec, { cloth, cloth2, clothDark, leather, metal, accent, flesh }, k);

  // --- Dos
  const back = 0.13 * k;
  if (ex.has('backpack')) {
    g.add(box(0.22 * k, 0.24, 0.1, leather, v(0, chestY - 0.03, back + 0.02)));
    g.add(cylY(0.04, 0.04, 0.24, clothDark, v(0, chestY + 0.12, back + 0.03)).rotateZ(Math.PI / 2));
    g.add(box(0.1, 0.12, 0.04, STD.iron(), v(0.08, chestY - 0.17, back + 0.03))); // pelle
  }
  if (ex.has('tanks')) for (const sx of [-1, 1]) {
    g.add(cylY(0.055, 0.055, 0.3, STD.copper(), v(sx * 0.06, chestY - 0.02, back + 0.03)));
    g.add(sph(0.055, STD.copper(), v(sx * 0.06, chestY + 0.13, back + 0.03)));
  }
  if (ex.has('gas-tank')) { g.add(cylY(0.08, 0.08, 0.34, STD.iron(), v(0, chestY - 0.02, back + 0.05))); g.add(sph(0.08, STD.iron(), v(0, chestY + 0.15, back + 0.05))); }
  if (ex.has('hose')) g.add(seg(v(0.05, chestY + 0.13, back + 0.04), head.clone().add(v(0.06, -0.06, -0.06)), 0.014, 0.014, STD.dark(), false));
  if (ex.has('cape') || ex.has('long-cape')) {
    const len = ex.has('long-cape') ? chestY + 0.05 : 0.6;
    const cape = skirt(chestY + 0.1, chestY + 0.1 - len, 0.15 * k, 0.24 * k, cloth2, 7, 0.03, Math.PI * 1.25, 0.8);
    cape.position.z += 0.07 * k;
    g.add(cape);
  }
  if (ex.has('cross-back') || ex.has('banner')) {
    const top = chestY + (ex.has('banner') ? 0.85 : 0.55);
    g.add(seg(v(-0.04, hipY, back + 0.04), v(-0.04, top, back + 0.04), 0.013, 0.013, STD.darkwood(), false));
    if (ex.has('banner')) {
      g.add(seg(v(-0.2, top - 0.02, back + 0.04), v(0.12, top - 0.02, back + 0.04), 0.01, 0.01, STD.darkwood(), false));
      const flag = box(0.3, 0.42, 0.01, accent, v(-0.04, top - 0.24, back + 0.045)); g.add(flag);
      g.add(box(0.03, 0.2, 0.012, mat(shade(P.accent, 0.35)), v(-0.04, top - 0.2, back + 0.035)));
      g.add(box(0.12, 0.03, 0.012, mat(shade(P.accent, 0.35)), v(-0.04, top - 0.15, back + 0.035)));
      for (let i = 0; i < 4; i++) g.add(cone(0.02, 0.06, accent, v(-0.15 + i * 0.075, top - 0.48, back + 0.045)).rotateX(Math.PI));
    } else g.add(box(0.2, 0.035, 0.035, STD.darkwood(), v(-0.04, top - 0.12, back + 0.04)));
  }
  if (ex.has('candles')) for (let i = 0; i < 3; i++) {
    const p = v(-0.08 + i * 0.08, chestY + 0.2 + (i % 2) * 0.06, back);
    g.add(cylY(0.016, 0.018, 0.09, STD.wax(), p)); g.add(cone(0.01, 0.03, STD.flame(), p.clone().add(v(0, 0.06, 0))));
  }
  if (ex.has('wings') || ex.has('bat-wings')) for (const sx of [-1, 1]) {
    const wing = new THREE.Group();
    const wm = ex.has('bat-wings') ? mat(shade(P.cloth2, 0.7), 0.9) : mat('#d9d2c0', 0.9);
    for (let i = 0; i < 4; i++) {
      const f = box(0.08, 0.5 - i * 0.08, 0.012, wm, v(sx * (0.1 + i * 0.09), 0.1 - i * 0.04, 0)); f.rotation.z = -sx * (0.5 + i * 0.25); wing.add(f);
    }
    wing.position.set(sx * 0.08, chestY + 0.1, back + 0.02); wing.rotation.y = sx * 0.35;
    g.add(wing);
  }
  if (ex.has('horns-back')) for (const sx of [-1, 1]) g.add(cone(0.03, 0.3, STD.bone(), v(sx * 0.09, chestY + 0.22, back + 0.04)).rotateZ(-sx * 0.35));
  if (ex.has('tail')) g.add(seg(v(0, hipY, 0.1), v(0.05, 0.12, 0.42), 0.04, 0.012, flesh, false));
  if (ex.has('bell')) { g.add(lathe([[0.001, 0.09], [0.03, 0.085], [0.05, 0.02], [0.06, 0.0]], STD.brass(), hipY - 0.06).translateX(0.16).translateZ(-0.05)); }
  if (ex.has('censer-belt')) g.add(lathe([[0.001, 0.08], [0.04, 0.07], [0.05, 0.0], [0.001, -0.02]], STD.brass(), hipY - 0.12).translateX(-0.17));
  if (ex.has('halo')) { const h = torus(0.17, 0.012, STD.glowGold(), head.clone().add(v(0, 0.1, 0.1))); g.add(h); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.add(cone(0.012, 0.08, STD.glowGold(), head.clone().add(v(Math.cos(a) * 0.21, 0.1 + Math.sin(a) * 0.21, 0.1))).rotateZ(a - Math.PI / 2)); } }
  if (ex.has('flies')) for (let i = 0; i < 10; i++) { const a = i * 2.4; g.add(sph(0.008, STD.dark(), head.clone().add(v(Math.cos(a) * 0.2, (i % 4) * 0.06 - 0.05, Math.sin(a) * 0.2)))); }

  // Voûté
  if (spec.hunch) tilt(g, hipY, spec.hunch);
  g.scale.setScalar(spec.size ?? 1);
  return finish(g) as THREE.Group;
}

/** Penche vers l'avant tout ce qui est au-dessus des hanches (approximation de posture voûtée). */
function tilt(g: THREE.Group, pivotY: number, a: number) {
  const q = new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), -a);
  const pivot = v(0, pivotY, 0);
  const box3 = new THREE.Box3(), c3 = new THREE.Vector3();
  for (const c of [...g.children]) {
    box3.setFromObject(c); box3.getCenter(c3);
    if (c3.y < pivotY) continue;
    c.position.sub(pivot).applyQuaternion(q).add(pivot);
    c.quaternion.premultiply(q);
  }
}

interface Mats { cloth: THREE.Material; cloth2: THREE.Material; clothDark: THREE.Material; leather: THREE.Material; metal: THREE.Material; accent: THREE.Material; flesh: THREE.Material }

/** Masque à gaz à deux oculaires ronds et cartouche filtrante. */
function gasMask(g: THREE.Group, h: V, m: Mats, opts: { filter?: 'front' | 'side' | 'none'; lens?: THREE.Material; face?: THREE.Material } = {}) {
  g.add(sph(0.08, opts.face ?? m.leather, h.clone().add(v(0, -0.01, -0.03)), 1.05, 1.02, 1));
  for (const sx of [-1, 1]) {
    g.add(cylY(0.029, 0.029, 0.02, opts.lens ?? STD.lens(), h.clone().add(v(sx * 0.038, 0.02, -0.098))).rotateX(Math.PI / 2));
    g.add(torus(0.03, 0.007, STD.brass(), h.clone().add(v(sx * 0.038, 0.02, -0.106))));
  }
  if (opts.filter !== 'none') {
    const f = cylY(0.032, 0.036, 0.085, STD.gun(), h.clone().add(v(opts.filter === 'side' ? 0.05 : 0, -0.075, -0.1)));
    f.rotation.x = Math.PI / 2 - 0.5; if (opts.filter === 'side') f.rotation.z = 0.5; g.add(f);
    g.add(torus(0.034, 0.006, STD.brass(), h.clone().add(v(opts.filter === 'side' ? 0.05 : 0, -0.08, -0.12))).rotateX(0.5));
  }
}

function hood(g: THREE.Group, h: V, m: THREE.Material, peak = 0.22, open = 0.9) {
  const o = lathe([[0.001, peak], [0.09, peak * 0.72], [0.125, 0.05], [0.13, -0.07], [0.12, -0.12]], m, 0, 1, 1, 24, Math.PI + open / 2, Math.PI * 2 - open);
  o.position.set(h.x, h.y, h.z + 0.015);
  (m as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  g.add(o);
}

function buildHead(g: THREE.Group, h: V, spec: HumanSpec, m: Mats, k: number) {
  const P = spec.palette;
  const skull = () => g.add(sph(0.098, m.flesh, h));
  switch (spec.head) {
    case 'brodie': { skull(); gasMask(g, h, m); const d = mesh(new THREE.SphereGeometry(0.1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), m.metal, h.clone().add(v(0, 0.035, 0))); g.add(d); g.add(cylY(0.16, 0.165, 0.012, m.metal, h.clone().add(v(0, 0.04, 0)), 24)); return; }
    case 'adrian': { skull(); gasMask(g, h, m); g.add(sph(0.104, m.metal, h.clone().add(v(0, 0.03, 0)), 1, 0.9, 1.05)); g.add(box(0.02, 0.04, 0.2, m.metal, h.clone().add(v(0, 0.12, 0)))); g.add(cylY(0.13, 0.135, 0.01, m.metal, h.clone().add(v(0, 0.02, -0.01)), 24)); return; }
    case 'stahl': { skull(); gasMask(g, h, m); g.add(lathe([[0.001, 0.13], [0.07, 0.12], [0.105, 0.06], [0.11, 0.0], [0.125, -0.05], [0.13, -0.07]], m.metal, h.y, 1, 1.05).translateX(h.x).translateZ(h.z)); for (const sx of [-1, 1]) g.add(sph(0.012, m.metal, h.clone().add(v(sx * 0.105, 0.04, 0)))); return; }
    case 'officer': {
      skull(); g.add(sph(0.05, m.leather, h.clone().add(v(0, -0.04, -0.06)), 1.2, 0.9, 0.9));
      for (const sx of [-1, 1]) g.add(cylY(0.024, 0.024, 0.02, STD.lens(), h.clone().add(v(sx * 0.036, 0.02, -0.09))).rotateX(Math.PI / 2));
      g.add(cylY(0.105, 0.098, 0.07, m.cloth, h.clone().add(v(0, 0.085, 0))));
      g.add(cylY(0.11, 0.11, 0.012, STD.dark(), h.clone().add(v(0, 0.055, -0.04))).rotateX(-0.25));
      g.add(cylY(0.1, 0.1, 0.02, m.accent, h.clone().add(v(0, 0.07, 0))));
      g.add(box(0.03, 0.03, 0.01, STD.gold(), h.clone().add(v(0, 0.095, -0.1))));
      return;
    }
    case 'sniper-hood': { skull(); gasMask(g, h, m, { filter: 'side' }); hood(g, h, m.cloth, 0.14, 1.2); g.add(cylY(0.2, 0.2, 0.014, STD.dark(), h.clone().add(v(0, 0.07, 0)), 28)); g.add(cylY(0.095, 0.1, 0.08, STD.dark(), h.clone().add(v(0, 0.11, 0)))); g.add(cylY(0.1, 0.1, 0.018, m.accent, h.clone().add(v(0, 0.085, 0)))); return; }
    case 'chaplain': {
      skull(); gasMask(g, h, m, { filter: 'none', face: STD.bone() });
      g.add(lathe([[0.001, 0.0], [0.1, 0.0], [0.095, 0.12], [0.05, 0.2], [0.001, 0.22]], m.cloth2, h.y + 0.05).translateX(h.x).translateZ(h.z));
      g.add(box(0.016, 0.09, 0.01, STD.gold(), h.clone().add(v(0, 0.15, -0.09)))); g.add(box(0.05, 0.016, 0.01, STD.gold(), h.clone().add(v(0, 0.165, -0.09))));
      return;
    }
    case 'mech-helm': {
      g.add(lathe([[0.001, 0.2], [0.08, 0.19], [0.13, 0.12], [0.14, 0.0], [0.13, -0.08], [0.09, -0.1]], m.metal, h.y, 1, 1.05).translateX(h.x).translateZ(h.z));
      g.add(box(0.14, 0.018, 0.02, STD.glowGold(), h.clone().add(v(0, 0.03, -0.135))));
      for (let i = -2; i <= 2; i++) g.add(box(0.006, 0.08, 0.008, STD.dark(), h.clone().add(v(i * 0.025, -0.04, -0.135))));
      return;
    }
    case 'medic': { skull(); gasMask(g, h, m); g.add(lathe([[0.001, 0.13], [0.09, 0.1], [0.11, 0.02], [0.112, -0.02]], STD.white(), h.y).translateX(h.x).translateZ(h.z)); g.add(box(0.06, 0.02, 0.01, STD.red(), h.clone().add(v(0, 0.08, -0.105)))); g.add(box(0.02, 0.06, 0.01, STD.red(), h.clone().add(v(0, 0.08, -0.105)))); return; }
    case 'pilgrim-hood': { skull(); g.add(sph(0.083, mat('#8f8a80', 0.45, 0.6), h.clone().add(v(0, 0, -0.025)), 1, 1.05, 1)); for (const sx of [-1, 1]) g.add(box(0.03, 0.01, 0.01, STD.dark(), h.clone().add(v(sx * 0.035, 0.02, -0.105)))); g.add(box(0.008, 0.09, 0.01, STD.dark(), h.clone().add(v(0, -0.02, -0.107)))); hood(g, h, m.cloth, 0.26); return; }
    case 'iron-mask': { skull(); g.add(sph(0.09, m.metal, h.clone().add(v(0, 0, -0.02)), 1, 1.1, 1)); g.add(box(0.1, 0.015, 0.01, STD.dark(), h.clone().add(v(0, 0.02, -0.11)))); g.add(box(0.015, 0.11, 0.012, STD.brass(), h.clone().add(v(0, 0.0, -0.11)))); g.add(box(0.07, 0.015, 0.012, STD.brass(), h.clone().add(v(0, 0.04, -0.11)))); return; }
    case 'bandaged': { skull(); for (let i = 0; i < 6; i++) g.add(torus(0.088, 0.012, mat('#cfc3a2'), h.clone().add(v(0, -0.06 + i * 0.028, 0))).rotateX(Math.PI / 2 + (i % 2 ? 0.2 : -0.15))); g.add(sph(0.012, STD.blood(), h.clone().add(v(0.03, 0.02, -0.09)))); hood(g, h, m.cloth2, 0.18, 1.2); return; }
    case 'thorns': { skull(); g.add(sph(0.02, STD.dark(), h.clone().add(v(-0.035, 0.02, -0.08)))); g.add(sph(0.02, STD.dark(), h.clone().add(v(0.035, 0.02, -0.08)))); g.add(torus(0.095, 0.012, mat('#4a3a24'), h.clone().add(v(0, 0.06, 0))).rotateX(Math.PI / 2)); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.add(cone(0.008, 0.05, mat('#4a3a24'), h.clone().add(v(Math.cos(a) * 0.1, 0.08, Math.sin(a) * 0.1)))); } return; }
    case 'nun': { skull(); g.add(box(0.1, 0.03, 0.01, STD.blood(), h.clone().add(v(0, 0.02, -0.088)))); hood(g, h, m.cloth, 0.14, 1.1); g.add(lathe([[0.13, 0.12], [0.135, 0.06], [0.14, -0.2]], STD.white(), h.y - 0.05, 1, 0.9, 24, Math.PI * 1.5, Math.PI).translateX(h.x).translateZ(h.z)); return; }
    case 'great-helm': {
      g.add(lathe([[0.001, 0.16], [0.07, 0.155], [0.105, 0.12], [0.11, -0.04], [0.1, -0.1]], m.metal, h.y, 1, 1.05).translateX(h.x).translateZ(h.z));
      g.add(box(0.12, 0.016, 0.02, STD.dark(), h.clone().add(v(0, 0.03, -0.108)))); g.add(box(0.016, 0.1, 0.02, STD.dark(), h.clone().add(v(0, 0.0, -0.108))));
      g.add(box(0.012, 0.06, 0.02, m.accent, h.clone().add(v(0, 0.17, 0)))); return;
    }
    case 'prophet': { skull(); g.add(cone(0.06, 0.1, mat('#d8d2c4'), h.clone().add(v(0, -0.08, -0.07))).rotateX(Math.PI)); hood(g, h, m.cloth2, 0.2); g.add(sph(0.018, STD.glowGold(), h.clone().add(v(0, 0.06, -0.095)))); return; }
    case 'turban': case 'alchemist': {
      skull(); g.add(box(0.1, 0.05, 0.02, mat('#2b2520'), h.clone().add(v(0, -0.04, -0.085))));
      for (let i = 0; i < 4; i++) g.add(torus(0.085 - i * 0.012, 0.03, m.cloth2, h.clone().add(v(0, 0.06 + i * 0.03, 0))).rotateX(Math.PI / 2 + (i % 2 ? 0.15 : -0.1)));
      g.add(sph(0.02, m.accent, h.clone().add(v(0, 0.08, -0.1))));
      if (spec.head === 'alchemist') for (const sx of [-1, 1]) { g.add(cylY(0.026, 0.026, 0.03, STD.glowGreen(), h.clone().add(v(sx * 0.037, 0.015, -0.09))).rotateX(Math.PI / 2)); g.add(torus(0.028, 0.008, STD.brass(), h.clone().add(v(sx * 0.037, 0.015, -0.105)))); }
      return;
    }
    case 'janissary': {
      skull(); g.add(sph(0.04, mat('#2b2520'), h.clone().add(v(0, -0.045, -0.07)), 1.4, 1, 1));
      g.add(lathe([[0.1, 0.0], [0.095, 0.08], [0.07, 0.16], [0.02, 0.2]], m.metal, h.y + 0.02).translateX(h.x).translateZ(h.z));
      g.add(cone(0.012, 0.12, m.metal, h.clone().add(v(0, 0.28, 0))));
      g.add(box(0.012, 0.1, 0.01, m.metal, h.clone().add(v(0, -0.01, -0.1)))); // nasal
      g.add(skirt(h.y + 0.02, h.y - 0.12, 0.1, 0.13, mat(P.metal, 0.6, 0.6), 14, 0.01, 1.6, 1).translateX(h.x).translateZ(h.z)); // camail
      return;
    }
    case 'assassin': { skull(); for (let i = 0; i < 5; i++) g.add(torus(0.088, 0.026, m.cloth2, h.clone().add(v(0, -0.07 + i * 0.04, 0))).rotateX(Math.PI / 2)); g.add(box(0.11, 0.02, 0.02, STD.dark(), h.clone().add(v(0, 0.025, -0.092)))); for (const sx of [-1, 1]) g.add(sph(0.01, STD.glowGold(), h.clone().add(v(sx * 0.03, 0.025, -0.1)))); hood(g, h, m.cloth, 0.22, 1.0); return; }
    case 'sapper': { skull(); gasMask(g, h, m, { lens: STD.glowGreen() }); g.add(lathe([[0.001, 0.12], [0.1, 0.08], [0.115, 0.0]], m.metal, h.y + 0.02).translateX(h.x).translateZ(h.z)); g.add(skirt(h.y + 0.02, h.y - 0.1, 0.11, 0.13, mat(P.metal, 0.6, 0.6), 14, 0.01, 1.8, 1).translateX(h.x).translateZ(h.z)); return; }
    case 'heretic-helm': {
      skull(); gasMask(g, h, m, { lens: STD.glowRed(), face: STD.dark() });
      g.add(mesh(new THREE.SphereGeometry(0.108, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), m.metal, h.clone().add(v(0, 0.02, 0))));
      for (const sx of [-1, 1]) g.add(cone(0.026, 0.18, STD.bone(), h.clone().add(v(sx * 0.09, 0.13, 0))).rotateZ(-sx * 0.6));
      g.add(box(0.016, 0.12, 0.01, m.accent, h.clone().add(v(0, 0.08, -0.105)))); g.add(box(0.06, 0.016, 0.01, m.accent, h.clone().add(v(0, 0.06, -0.105))));
      return;
    }
    case 'heretic-skull': { g.add(sph(0.092, STD.bone(), h)); for (const sx of [-1, 1]) g.add(sph(0.024, STD.glowRed(), h.clone().add(v(sx * 0.035, 0.01, -0.075)))); g.add(box(0.06, 0.02, 0.02, STD.dark(), h.clone().add(v(0, -0.05, -0.08)))); for (let i = 0; i < 5; i++) g.add(cone(0.015, 0.12, STD.iron(), h.clone().add(v(-0.08 + i * 0.04, 0.1, 0.02))).rotateX(-0.3)); return; }
    case 'heretic-priest': { skull(); g.add(sph(0.085, mat('#3a1a16'), h.clone().add(v(0, 0, -0.02)))); for (const sx of [-1, 1]) g.add(sph(0.018, STD.glowRed(), h.clone().add(v(sx * 0.033, 0.02, -0.095)))); hood(g, h, m.cloth2, 0.34, 0.9); for (const sx of [-1, 1]) g.add(cone(0.03, 0.22, STD.bone(), h.clone().add(v(sx * 0.1, 0.18, 0.02))).rotateZ(-sx * 0.35)); return; }
    case 'commando': { skull(); g.add(box(0.19, 0.035, 0.03, m.cloth2, h.clone().add(v(0, 0.02, -0.075)))); g.add(sph(0.06, STD.dark(), h.clone().add(v(0, -0.04, -0.055)), 1.2, 0.8, 1)); for (let i = 0; i < 4; i++) g.add(cone(0.01, 0.08, STD.iron(), h.clone().add(v(-0.05 + i * 0.035, 0.09, 0))).rotateX(-0.2)); hood(g, h, m.cloth2, 0.16, 1.3); return; }
    case 'witch': { skull(); g.add(box(0.12, 0.03, 0.01, STD.dark(), h.clone().add(v(0, 0.02, -0.09)))); hood(g, h, m.cloth2, 0.3, 1.0); g.add(lathe([[0.18, 0.0], [0.07, 0.03], [0.04, 0.22], [0.001, 0.32]], m.cloth2, h.y + 0.08).translateX(h.x).translateZ(h.z)); return; }
    case 'wretch': { g.add(sph(0.088, mat(FLESH.grey), h, 1, 1.05, 1)); for (const sx of [-1, 1]) g.add(sph(0.016, STD.dark(), h.clone().add(v(sx * 0.03, 0.01, -0.082)))); g.add(box(0.07, 0.03, 0.02, STD.dark(), h.clone().add(v(0, -0.045, -0.08)))); for (let i = 0; i < 4; i++) g.add(seg(h.clone().add(v(-0.06 + i * 0.04, 0.08, 0)), h.clone().add(v(-0.06 + i * 0.04, -0.05, -0.1)), 0.004, 0.004, STD.iron(), false)); return; }
    case 'diving': {
      const r = 0.135;
      g.add(sph(r, STD.brass(), h.clone().add(v(0, 0.01, 0))));
      g.add(cylY(r * 0.95, r * 1.08, 0.06, STD.copper(), v(h.x, h.y - r * 0.75, h.z)));
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.add(sph(0.012, STD.steel(), v(h.x + Math.cos(a) * r * 1.05, h.y - r * 0.73, h.z + Math.sin(a) * r * 1.05))); }
      g.add(cylY(0.065, 0.065, 0.03, STD.lens(), h.clone().add(v(0, 0.01, -r + 0.005))).rotateX(Math.PI / 2));
      g.add(torus(0.066, 0.013, STD.brass(), h.clone().add(v(0, 0.01, -r + 0.005))));
      for (const sx of [-1, 1]) g.add(cylY(0.038, 0.038, 0.02, STD.lens(), h.clone().add(v(sx * (r - 0.005), 0.01, -0.02))).rotateZ(Math.PI / 2));
      for (let i = -1; i <= 1; i++) g.add(box(0.006, 0.11, 0.006, STD.steel(), h.clone().add(v(i * 0.03, 0.01, -r - 0.012))));
      return;
    }
    case 'captain': {
      skull(); g.add(sph(0.06, STD.dark(), h.clone().add(v(0, -0.03, -0.06)), 1, 0.9, 1));
      for (const sx of [-1, 1]) g.add(cylY(0.026, 0.026, 0.02, STD.lens(), h.clone().add(v(sx * 0.04, 0.02, -0.085))).rotateX(Math.PI / 2));
      const hat = box(0.36, 0.09, 0.12, STD.dark(), h.clone().add(v(0, 0.1, 0))); g.add(hat);
      g.add(box(0.38, 0.02, 0.02, STD.gold(), h.clone().add(v(0, 0.06, -0.06))));
      for (const sx of [-1, 1]) g.add(cone(0.03, 0.12, STD.bone(), h.clone().add(v(sx * 0.06, 0.2, 0))).rotateZ(-sx * 0.4));
      return;
    }
    case 'drowned': { g.add(sph(0.095, mat(FLESH.dead), h)); hood(g, h, m.clothDark, 0.22); for (const sx of [-1, 1]) g.add(sph(0.016, STD.glowGreen(), h.clone().add(v(sx * 0.035, 0.02, -0.085)))); for (let i = 0; i < 5; i++) g.add(seg(h.clone().add(v(-0.06 + i * 0.03, -0.06, -0.07)), h.clone().add(v(-0.06 + i * 0.03, -0.2, -0.09)), 0.008, 0.003, mat('#3f5a3a'), false)); return; }
    case 'plague-knight': {
      g.add(lathe([[0.001, 0.17], [0.08, 0.16], [0.115, 0.08], [0.12, -0.02], [0.14, -0.08], [0.15, -0.1]], m.metal, h.y, 1, 1.1).translateX(h.x).translateZ(h.z));
      g.add(box(0.13, 0.014, 0.02, STD.dark(), h.clone().add(v(0, 0.03, -0.125))));
      for (let i = 0; i < 4; i++) g.add(sph(0.03 + (i % 2) * 0.012, mat('#6f7a52'), h.clone().add(v(-0.07 + i * 0.05, 0.12 + (i % 2) * 0.03, 0.02))));
      g.add(cone(0.02, 0.1, STD.bone(), h.clone().add(v(0.06, 0.2, 0))).rotateZ(-0.5));
      return;
    }
    case 'tumour': { g.add(sph(0.11, mat('#8b9a6a'), h, 1.1, 1, 1.05)); for (let i = 0; i < 6; i++) { const a = i * 1.7; g.add(sph(0.035 + (i % 3) * 0.012, mat('#6f7a52'), h.clone().add(v(Math.cos(a) * 0.09, 0.04 + (i % 2) * 0.05, Math.sin(a) * 0.09)))); } g.add(sph(0.03, STD.glowGreen(), h.clone().add(v(0, 0.02, -0.1)))); return; }
    case 'corpse-guard': { g.add(sph(0.09, STD.bone(), h)); for (const sx of [-1, 1]) g.add(sph(0.02, STD.dark(), h.clone().add(v(sx * 0.033, 0.01, -0.078)))); g.add(lathe([[0.001, 0.14], [0.09, 0.12], [0.112, 0.02], [0.118, -0.06]], m.metal, h.y).translateX(h.x).translateZ(h.z)); return; }
    case 'grail-slave': { g.add(sph(0.09, mat('#8b9a6a'), h)); g.add(box(0.12, 0.05, 0.02, STD.iron(), h.clone().add(v(0, 0.01, -0.085)))); for (let i = 0; i < 3; i++) g.add(sph(0.025, mat('#6f7a52'), h.clone().add(v(-0.05 + i * 0.05, 0.08, 0.02)))); return; }
    case 'herald': { g.add(sph(0.1, mat('#6f7a52'), h)); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.add(cone(0.02, 0.16, STD.bone(), h.clone().add(v(Math.cos(a) * 0.08, 0.1, Math.sin(a) * 0.08))).rotateZ(Math.cos(a) * -0.5).rotateX(Math.sin(a) * 0.5)); } g.add(sph(0.03, STD.glowGreen(), h.clone().add(v(0, 0.02, -0.09)))); return; }
    case 'praetor': { g.add(sph(0.095, mat('#e8e0d0', 0.3), h)); g.add(box(0.1, 0.012, 0.01, STD.dark(), h.clone().add(v(0, 0.02, -0.093)))); g.add(lathe([[0.08, 0.0], [0.09, 0.06], [0.06, 0.24], [0.08, 0.26]], STD.dark(), h.y + 0.06).translateX(h.x).translateZ(h.z)); for (const sx of [-1, 1]) g.add(cone(0.025, 0.22, STD.dark(), h.clone().add(v(sx * 0.1, 0.14, 0))).rotateZ(-sx * 0.3)); return; }
    case 'sorcerer': { g.add(sph(0.095, mat(FLESH.red), h)); for (const sx of [-1, 1]) { g.add(sph(0.016, STD.glowGold(), h.clone().add(v(sx * 0.035, 0.02, -0.088)))); g.add(cone(0.03, 0.26, STD.dark(), h.clone().add(v(sx * 0.08, 0.15, 0.02))).rotateZ(-sx * 0.25).rotateX(0.3)); } g.add(lathe([[0.1, 0.0], [0.11, 0.04], [0.09, 0.08]], STD.gold(), h.y + 0.06).translateX(h.x).translateZ(h.z)); return; }
    case 'hunter': { g.add(sph(0.092, mat(FLESH.red), h)); g.add(sph(0.07, mat('#e8e0d0', 0.3), h.clone().add(v(0, 0, -0.03)))); for (const sx of [-1, 1]) g.add(sph(0.012, STD.dark(), h.clone().add(v(sx * 0.03, 0.02, -0.098)))); hood(g, h, m.cloth2, 0.2); for (const sx of [-1, 1]) g.add(cone(0.02, 0.14, STD.dark(), h.clone().add(v(sx * 0.07, 0.16, 0.02))).rotateZ(-sx * 0.4)); return; }
    case 'infernal-knight': { g.add(lathe([[0.001, 0.16], [0.08, 0.15], [0.115, 0.06], [0.12, -0.06], [0.1, -0.1]], m.metal, h.y, 1, 1.05).translateX(h.x).translateZ(h.z)); g.add(box(0.12, 0.016, 0.02, STD.glowRed(), h.clone().add(v(0, 0.03, -0.112)))); for (const sx of [-1, 1]) g.add(cone(0.03, 0.26, STD.dark(), h.clone().add(v(sx * 0.1, 0.2, 0))).rotateZ(-sx * 0.55)); return; }
    case 'fiend': { g.add(sph(0.1, mat(FLESH.red), h, 1, 1, 1.1)); g.add(box(0.08, 0.035, 0.03, STD.bone(), h.clone().add(v(0, -0.05, -0.09)))); for (const sx of [-1, 1]) { g.add(sph(0.016, STD.glowGold(), h.clone().add(v(sx * 0.038, 0.02, -0.09)))); g.add(cone(0.03, 0.2, STD.bone(), h.clone().add(v(sx * 0.08, 0.14, -0.02))).rotateZ(-sx * 0.6).rotateX(-0.3)); } g.add(box(0.12, 0.02, 0.01, STD.glowRed(), h.clone().add(v(0, 0.1, -0.095)))); return; }
    default: { skull(); g.add(sph(0.095, mat('#2b2520'), h.clone().add(v(0, 0.03, 0.01)), 1, 0.9, 1)); }
  }
  void k;
}

export { cone, torus };
