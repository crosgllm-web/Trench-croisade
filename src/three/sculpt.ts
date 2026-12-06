import * as THREE from 'three';
import type { UnitProfile, Weapon } from '../data/types';

// ---------------------------------------------------------------------------
// Sculpteur de figurines : squelette simple (cinématique inverse à 2 os),
// tenues par faction et armes tirées de la fiche. Unité : le pouce,
// figurine ~1,2” de haut, tournée vers −Z.
// ---------------------------------------------------------------------------

type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mat = (color: THREE.ColorRepresentation, rough = 0.8, metal = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

const M = {
  leather: mat('#3b2a1c'), boots: mat('#1c1611'), skin: mat('#a98468'), dead: mat('#8d9a86'),
  steel: mat('#6f6c66', 0.4, 0.75), gun: mat('#2e2d2b', 0.5, 0.6), brass: mat('#a17d3a', 0.35, 0.85),
  copper: mat('#8a5a35', 0.4, 0.8), wood: mat('#5a3b20'), dark: mat('#22201d'), lens: mat('#3e5c52', 0.15, 0.4),
  glow: new THREE.MeshStandardMaterial({ color: '#c9b46a', emissive: '#6b5a1e', roughness: 0.4 }),
  bone: mat('#d8cfb4', 0.7), white: mat('#d9d4c4'), red: mat('#8a1f1a'), rope: mat('#6d5a3c'),
};

type Style = 'antioche' | 'pilleur' | 'heretique' | 'generique';
type Role = 'chef' | 'tireur' | 'lourd' | 'soigneur' | 'pretre' | 'troupe';

function styleOf(p: UnitProfile): Style {
  const k = (p.keywords ?? []).join(' ');
  if (/NOUVELLE-ANTIOCHE/.test(k)) return 'antioche';
  if (/Pilleur|Capitaine hérétique|Choriste|Harpie|Commando/.test(p.type)) return 'pilleur';
  if (/HÉRÉTIQUE/.test(k)) return 'heretique';
  return 'generique';
}
function roleOf(p: UnitProfile): Role {
  const k = p.keywords ?? [];
  if (k.includes('CHEF') || p.look === 'officier') return 'chef';
  if (/Infirmier|Sœur/.test(p.type)) return 'soigneur';
  if (/Aumônier|Choriste|Prêtre(?! sniper)/.test(p.type) || p.look === 'pretre') return 'pretre';
  if (p.weapons.some(w => /sniper/i.test(w.name)) || p.look === 'tireur') return 'tireur';
  if (k.includes('FORT') || p.armour >= 2 || p.look === 'lourd') return 'lourd';
  return 'troupe';
}

// ------------------------------------------------------------------ primitives
function mesh(geo: THREE.BufferGeometry, m: THREE.Material, p?: V) {
  const o = new THREE.Mesh(geo, m); if (p) o.position.copy(p); return o;
}
const sph = (r: number, m: THREE.Material, p: V, sx = 1, sy = 1, sz = 1) => {
  const o = mesh(new THREE.SphereGeometry(r, 16, 12), m, p); o.scale.set(sx, sy, sz); return o;
};
const box = (w: number, h: number, d: number, m: THREE.Material, p: V) => mesh(new THREE.BoxGeometry(w, h, d), m, p);
const cylY = (rt: number, rb: number, h: number, m: THREE.Material, p: V, seg = 14) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, p);
/** Cylindre orienté entre deux points. */
function seg(a: V, b: V, r0: number, r1: number, m: THREE.Material, caps = true): THREE.Object3D {
  const g = new THREE.Group();
  const len = a.distanceTo(b);
  const c = mesh(new THREE.CylinderGeometry(r1, r0, len, 12), m);
  c.position.copy(a).add(b).multiplyScalar(0.5);
  c.quaternion.setFromUnitVectors(v(0, 1, 0), b.clone().sub(a).normalize());
  g.add(c);
  if (caps) { g.add(sph(r0, m, a)); g.add(sph(r1, m, b)); }
  return g;
}
/** Révolution d'un profil (rayon, hauteur) autour de Y. */
function lathe(pts: [number, number][], m: THREE.Material, y = 0, sx = 1, sz = 1) {
  const o = mesh(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), 20), m);
  o.position.y = y; o.scale.set(sx, 1, sz); return o;
}

/** Cinématique inverse à deux os : renvoie la position du coude/genou. */
function ik(s: V, t: V, a: number, b: number, pole: V): { mid: V; end: V } {
  const d = t.clone().sub(s);
  const L = Math.min(d.length(), a + b - 1e-3);
  const dn = d.normalize();
  const end = s.clone().add(dn.clone().multiplyScalar(L));
  const x = (a * a - b * b + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, a * a - x * x));
  const perp = pole.clone().sub(dn.clone().multiplyScalar(pole.dot(dn))).normalize();
  return { mid: s.clone().add(dn.multiplyScalar(x)).add(perp.multiplyScalar(h)), end };
}

// --------------------------------------------------------------------- armes
interface Held { obj: THREE.Group; grip: V; support?: V; twoHanded: boolean }

function weaponKind(w: Weapon): string {
  const n = w.name.toLowerCase();
  if (/sniper/.test(n)) return 'sniper';
  if (/mitrailleuse|canon mitr/.test(n)) return 'mg';
  if (/pistolet-mitrailleur|fusil-mitrailleur/.test(n)) return 'smg';
  if (/lance-flammes/.test(n)) return 'flamer';
  if (/chevrotine|tromblon|canardière/.test(n)) return 'shotgun';
  if (/fusil|mousquet|arquebuse|djézaïl/.test(n)) return 'rifle';
  if (/pistolet/.test(n)) return 'pistol';
  if (/marteau|maillet|masse/.test(n)) return 'hammer';
  if (/deux mains|claymore|lochaber/.test(n)) return 'greatsword';
  if (/hast|lance|hallebarde/.test(n)) return 'polearm';
  if (/hache/.test(n)) return 'axe';
  if (/couteau|miséricorde|dague|lame sacrific/.test(n)) return 'knife';
  if (/épée|sabre|lame/.test(n)) return 'sword';
  if (/gourdin|fléau|fouet/.test(n)) return 'club';
  return w.kind === 'cac' ? 'sword' : 'rifle';
}

/** Arme modélisée le long de −Z, poignée à l'origine. */
function buildWeapon(kind: string, opts: { bayonet?: boolean } = {}): Held {
  const g = new THREE.Group();
  const add = (o: THREE.Object3D) => { g.add(o); return o; };
  switch (kind) {
    case 'rifle': case 'sniper': case 'shotgun': {
      const len = kind === 'sniper' ? 0.95 : kind === 'shotgun' ? 0.7 : 0.85;
      add(box(0.045, 0.08, 0.26, M.wood, v(0, -0.02, 0.12)));              // crosse
      add(box(0.04, 0.05, len * 0.55, M.wood, v(0, 0.01, -len * 0.2)));    // fût
      add(seg(v(0, 0.03, -0.05), v(0, 0.03, -len * 0.72), 0.014, 0.012, M.gun, false));
      add(box(0.03, 0.04, 0.08, M.gun, v(0, 0.04, -0.02)));                 // culasse
      if (kind === 'sniper') add(seg(v(0, 0.09, 0.02), v(0, 0.09, -0.24), 0.024, 0.02, M.dark));
      if (kind === 'shotgun') add(seg(v(0, -0.0, -0.08), v(0, -0.0, -len * 0.6), 0.016, 0.016, M.gun, false));
      if (opts.bayonet) add(box(0.01, 0.025, 0.2, M.steel, v(0, 0.01, -len * 0.72 - 0.08)));
      return { obj: g, grip: v(0, -0.03, 0), support: v(0, -0.02, -len * 0.38), twoHanded: true };
    }
    case 'smg': {
      add(box(0.05, 0.08, 0.32, M.gun, v(0, 0.02, -0.1)));
      add(seg(v(0, 0.03, -0.25), v(0, 0.03, -0.42), 0.016, 0.014, M.gun, false));
      const drum = add(cylY(0.06, 0.06, 0.04, M.gun, v(0, -0.06, -0.12))); drum.rotation.z = Math.PI / 2;
      add(box(0.04, 0.09, 0.14, M.wood, v(0, -0.02, 0.12)));
      return { obj: g, grip: v(0, -0.04, 0), support: v(0, -0.04, -0.25), twoHanded: true };
    }
    case 'mg': case 'flamer': {
      add(box(0.08, 0.11, 0.45, M.gun, v(0, 0.02, -0.12)));
      add(seg(v(0, 0.03, -0.3), v(0, 0.03, -0.62), 0.03, 0.025, kind === 'flamer' ? M.copper : M.gun, false));
      if (kind === 'flamer') add(sph(0.03, M.glow, v(0, 0.03, -0.64)));
      else add(box(0.1, 0.06, 0.08, M.brass, v(0.07, -0.02, -0.08)));
      return { obj: g, grip: v(0, -0.05, 0.02), support: v(0, -0.04, -0.3), twoHanded: true };
    }
    case 'pistol': {
      add(box(0.03, 0.08, 0.04, M.wood, v(0, -0.03, 0.01)));
      add(box(0.03, 0.04, 0.15, M.gun, v(0, 0.02, -0.05)));
      return { obj: g, grip: v(0, -0.02, 0), twoHanded: false };
    }
    case 'hammer': {
      add(seg(v(0, 0, 0.18), v(0, 0, -0.62), 0.016, 0.016, M.wood, false));
      add(box(0.12, 0.13, 0.24, M.steel, v(0, 0, -0.66)));
      add(box(0.13, 0.14, 0.03, M.brass, v(0, 0, -0.66)));
      return { obj: g, grip: v(0, 0, 0.12), support: v(0, 0, -0.18), twoHanded: true };
    }
    case 'greatsword': {
      add(seg(v(0, 0, 0.14), v(0, 0, -0.02), 0.015, 0.015, M.leather, false));
      add(box(0.18, 0.025, 0.03, M.brass, v(0, 0, -0.03)));
      add(box(0.06, 0.012, 0.62, M.steel, v(0, 0, -0.35)));
      return { obj: g, grip: v(0, 0, 0.1), support: v(0, 0, 0.0), twoHanded: true };
    }
    case 'polearm': {
      add(seg(v(0, 0, 0.35), v(0, 0, -0.75), 0.014, 0.014, M.wood, false));
      add(box(0.02, 0.12, 0.2, M.steel, v(0, 0.03, -0.75)));
      return { obj: g, grip: v(0, 0, 0.2), support: v(0, 0, -0.2), twoHanded: true };
    }
    case 'axe': {
      add(seg(v(0, 0, 0.06), v(0, 0, -0.36), 0.013, 0.013, M.wood, false));
      const blade = add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.012, 3, 1, false, 0, Math.PI), M.steel, v(0, 0.02, -0.33)));
      blade.rotation.set(0, 0, Math.PI / 2); blade.rotateY(-Math.PI / 2);
      add(box(0.02, 0.06, 0.05, M.steel, v(0, -0.04, -0.33)));            // pointe d'abordage
      return { obj: g, grip: v(0, 0, 0.02), twoHanded: false };
    }
    case 'knife': {
      add(box(0.02, 0.03, 0.07, M.leather, v(0, 0, 0.0)));
      add(box(0.01, 0.025, 0.14, M.steel, v(0, 0, -0.1)));
      return { obj: g, grip: v(0, 0, 0), twoHanded: false };
    }
    case 'club': {
      add(seg(v(0, 0, 0.05), v(0, 0, -0.4), 0.014, 0.03, M.wood, false));
      for (let i = 0; i < 4; i++) add(box(0.01, 0.07, 0.01, M.steel, v(Math.cos(i * 1.6) * 0.03, Math.sin(i * 1.6) * 0.03, -0.32)));
      return { obj: g, grip: v(0, 0, 0.02), twoHanded: false };
    }
    default: { // sword
      add(seg(v(0, 0, 0.07), v(0, 0, -0.02), 0.013, 0.013, M.leather, false));
      add(box(0.11, 0.02, 0.025, M.brass, v(0, 0, -0.03)));
      const b = add(box(0.04, 0.01, 0.46, M.steel, v(0, 0, -0.27))); b.rotation.z = 0;
      return { obj: g, grip: v(0, 0, 0.03), twoHanded: false };
    }
  }
}

// -------------------------------------------------------------------- figure
export function sculptFigure(p: UnitProfile, color: string): THREE.Group {
  const g = new THREE.Group();
  const style = styleOf(p), role = roleOf(p);
  const coat = mat(color, 0.85);
  const coatDark = mat(new THREE.Color(color).multiplyScalar(0.6), 0.9);
  const cloth = style === 'antioche' ? coat : coatDark;
  const big = role === 'lourd' ? 1.18 : 1;

  // --- Choix des armes et de la posture
  const kinds = p.weapons.map(w => ({ w, k: weaponKind(w) })).filter(x => !/\(CàC\)$/.test(x.w.name));
  const longGun = kinds.find(x => ['rifle', 'sniper', 'smg', 'mg', 'flamer', 'shotgun'].includes(x.k));
  const twoHandMelee = kinds.find(x => ['hammer', 'greatsword', 'polearm'].includes(x.k));
  const oneHand = kinds.filter(x => ['axe', 'sword', 'knife', 'club'].includes(x.k));
  const pistol = kinds.find(x => x.k === 'pistol');
  const bayonet = kinds.some(x => /baïonnette/i.test(x.w.name));
  const grenades = kinds.some(x => x.w.kind === 'grenade');

  // --- Squelette (positions clés)
  const hipY = 0.5 * big, chestY = 0.86 * big, neckY = 0.98 * big;
  const shoulderW = 0.17 * big;
  const head = v(0, neckY + 0.1, -0.01);

  // Jambes : pied gauche en avant
  const feet = [v(-0.08 * big, 0.04, -0.09), v(0.09 * big, 0.04, 0.08)];
  feet.forEach((f, i) => {
    const hip = v((i ? 1 : -1) * 0.08 * big, hipY, 0);
    const { mid: knee, end } = ik(hip, f.clone().setY(0.07), 0.24 * big, 0.23 * big, v(0, 0, -1));
    g.add(seg(hip, knee, 0.06 * big, 0.05 * big, cloth));
    g.add(seg(knee, end, 0.05 * big, 0.04 * big, M.leather)); // bandes molletières / bottes
    g.add(box(0.09 * big, 0.07, 0.17, M.boots, v(end.x, 0.035, end.z - 0.03)));
  });

  // Torse et manteau
  const torsoPts: [number, number][] = [[0.001, 0], [0.13, 0.0], [0.15, 0.12], [0.16, 0.28], [0.17, 0.36], [0.1, 0.44], [0.05, 0.46]];
  g.add(lathe(torsoPts.map(([r, h]) => [r * big, h * big]), coat, hipY - 0.02, 1, 0.78));
  const skirtLen = role === 'pretre' || role === 'chef' ? 0.42 : style === 'antioche' ? 0.3 : 0.24;
  g.add(lathe([[0.13 * big, 0.05], [0.16 * big, 0], [0.2 * big + skirtLen * 0.15, -skirtLen], [0.001, -skirtLen]], coat, hipY + 0.06, 1, 0.82));
  const belt = cylY(0.145 * big, 0.145 * big, 0.045, M.leather, v(0, hipY + 0.05, 0)); belt.scale.set(1, 1, 0.8); g.add(belt);
  g.add(box(0.05, 0.05, 0.02, M.brass, v(0, hipY + 0.05, -0.12 * big)));
  // Bretelles de brêlage
  for (const sx of [-1, 1]) g.add(seg(v(sx * 0.08, chestY + 0.08, -0.11 * big), v(sx * 0.06, hipY + 0.06, -0.12 * big), 0.012, 0.012, M.leather, false));
  // Cartouchières
  for (const sx of [-1, 1]) g.add(box(0.06, 0.05, 0.04, M.leather, v(sx * 0.07, hipY + 0.05, -0.13 * big)));
  if (grenades) for (const sx of [-1, 1]) g.add(sph(0.025, M.dark, v(sx * 0.12 * big, hipY + 0.02, -0.08)));

  // --- Arme principale et positions des mains
  const rS = v(shoulderW, chestY + 0.05, 0), lS = v(-shoulderW, chestY + 0.05, 0);
  let rHand: V, lHand: V;
  const place = (h: Held, pos: V, rot: THREE.Euler) => {
    h.obj.scale.setScalar(1.15 * big);
    h.obj.position.copy(pos); h.obj.rotation.copy(rot); g.add(h.obj); h.obj.updateMatrix();
    const toFig = (q: V) => q.clone().applyMatrix4(h.obj.matrix);
    return { grip: toFig(h.grip), support: h.support ? toFig(h.support) : undefined };
  };
  if (longGun) {
    const aiming = longGun.k === 'sniper' || longGun.k === 'rifle' && role !== 'troupe';
    const h = buildWeapon(longGun.k, { bayonet });
    const pos = aiming ? v(0.1, chestY + 0.06, -0.14) : v(0.1, hipY + 0.16, -0.17);
    const rot = aiming ? new THREE.Euler(0.02, 0.05, 0) : new THREE.Euler(0.75, 0.45, -0.2, 'YXZ');
    const r = place(h, pos, rot);
    rHand = r.grip; lHand = r.support!;
    if (aiming) head.set(0.04, neckY + 0.09, -0.04);
    if (pistol) g.add(box(0.04, 0.06, 0.1, M.leather, v(0.15 * big, hipY + 0.0, -0.03)));
    if (oneHand[0]) { const s = buildWeapon(oneHand[0].k).obj; s.position.set(-0.15 * big, hipY, 0.0); s.rotation.set(-1.4, 0, 0.15); g.add(s); }
  } else if (twoHandMelee) {
    const h = buildWeapon(twoHandMelee.k);
    const r = place(h, v(0.14, chestY - 0.06, -0.14), new THREE.Euler(-1.05, 0.35, 0.35));
    rHand = r.grip; lHand = r.support!;
  } else {
    // Arme à une main brandie à droite, pistolet ou main libre à gauche
    const main = oneHand[0] ?? (pistol ? { k: 'pistol' } : undefined);
    if (main) {
      const h = buildWeapon(main.k);
      const raised = main.k !== 'pistol';
      const r = place(h, raised ? v(0.25 * big, chestY + 0.2, -0.05) : v(0.2, chestY, -0.32),
        raised ? new THREE.Euler(-2.3, -0.2, 0.15) : new THREE.Euler(0, 0, 0));
      rHand = r.grip;
    } else rHand = v(0.24 * big, hipY + 0.1, -0.08);
    if (pistol && oneHand[0]) {
      const h = buildWeapon('pistol');
      const r = place(h, v(-0.18, chestY - 0.02, -0.3), new THREE.Euler(0, 0.1, 0));
      lHand = r.grip;
    } else if (role === 'pretre' || role === 'soigneur') {
      lHand = v(-0.12, chestY - 0.08, -0.22);
      if (role === 'pretre') {
        // Livre / cloche / encensoir
        if (style === 'pilleur') { g.add(seg(lHand, lHand.clone().add(v(0, -0.18, 0)), 0.006, 0.006, M.steel, false)); g.add(lathe([[0.001, 0.08], [0.03, 0.07], [0.05, 0.0], [0.001, 0]], M.brass, lHand.y - 0.27).translateX(lHand.x).translateZ(lHand.z)); }
        else g.add(box(0.12, 0.03, 0.15, M.red, lHand.clone().add(v(0, 0.02, 0))));
      } else g.add(box(0.12, 0.09, 0.07, M.white, lHand.clone().add(v(0, -0.06, 0.02))));
    } else lHand = v(-0.22 * big, hipY + 0.1, -0.06);
  }

  // Bras
  const arms: [V, V, number][] = [[rS, rHand, 1], [lS, lHand, -1]];
  for (const [s, t, sx] of arms) {
    const { mid, end } = ik(s, t, 0.19 * big, 0.19 * big, v(sx * 0.6, -0.7, 0.4));
    g.add(sph(0.07 * big, coat, s));
    g.add(seg(s, mid, 0.055 * big, 0.045 * big, coat));
    g.add(seg(mid, end, 0.045 * big, 0.035 * big, coat));
    g.add(sph(0.036, M.leather, end)); // gant
  }
  if (role === 'soigneur') g.add(cylY(0.05 * big, 0.05 * big, 0.04, M.white, lS.clone().add(v(0, -0.06, 0))));

  // --- Tête et coiffe selon la faction
  g.add(cylY(0.045, 0.05, 0.06, M.skin, v(head.x, neckY + 0.01, head.z)));
  buildHead(g, head, style, role, coat, coatDark, big);

  // --- Dos : sac, réservoir, cape
  if (style === 'pilleur' && role !== 'pretre') {
    for (const sx of [-1, 1]) g.add(cylY(0.05, 0.05, 0.28, M.copper, v(sx * 0.055, chestY - 0.02, 0.13 * big)));
    g.add(seg(v(0.05, chestY + 0.12, 0.13 * big), head.clone().add(v(0.07, -0.05, 0.05)), 0.014, 0.014, M.dark, false));
  } else if (role === 'troupe' || role === 'tireur') {
    g.add(box(0.22 * big, 0.22, 0.09, M.leather, v(0, chestY - 0.02, 0.14 * big)));
    g.add(cylY(0.04, 0.04, 0.22, coatDark, v(0, chestY + 0.11, 0.15 * big)).rotateZ(Math.PI / 2));
  }
  if (role === 'chef' || role === 'tireur') {
    const capeGeo = new THREE.LatheGeometry([new THREE.Vector2(0.18 * big, 0), new THREE.Vector2(0.23 * big, -0.3), new THREE.Vector2(0.27 * big, -0.62)], 20, -Math.PI * 0.65, Math.PI * 1.3);
    const c = mesh(capeGeo, coatDark); c.position.y = chestY + 0.12; c.scale.set(1, 1, 0.8);
    (c.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    g.add(c);
  }
  // --- Armure lourde
  if (role === 'lourd') {
    g.add(box(0.3 * big, 0.26, 0.06, M.steel, v(0, chestY - 0.02, -0.12 * big)));
    for (const [s] of arms) g.add(sph(0.095 * big, M.steel, s.clone().add(v(0, 0.02, 0)), 1, 0.7, 1));
    for (let i = 0; i < 4; i++) g.add(box(0.025, 0.025, 0.02, M.brass, v(-0.11 + i * 0.075, chestY + 0.09, -0.155 * big)));
  }

  g.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function buildHead(g: THREE.Group, h: V, style: Style, role: Role, coat: THREE.Material, coatDark: THREE.Material, big: number) {
  if (style === 'pilleur') {
    if (role === 'pretre') {
      // Choriste noyé : capuche détrempée, visage cadavérique, chaînes
      g.add(sph(0.095, M.dead, h));
      const hood = lathe([[0.001, 0.22], [0.09, 0.16], [0.13, 0.04], [0.13, -0.08], [0.11, -0.12]], coatDark, h.y, 1, 1);
      hood.position.set(h.x, h.y, h.z + 0.02); (hood.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; g.add(hood);
      for (const sx of [-1, 1]) g.add(sph(0.016, M.glow, h.clone().add(v(sx * 0.035, 0.02, -0.085))));
      for (let i = 0; i < 5; i++) g.add(mesh(new THREE.TorusGeometry(0.02, 0.006, 6, 10), M.steel, v(-0.1 + i * 0.05, h.y - 0.2 - (i % 2) * 0.02, -0.12)));
      return;
    }
    if (role === 'chef') {
      // Capitaine : bicorne et masque à gaz de marine
      g.add(sph(0.095, M.skin, h));
      g.add(sph(0.06, M.dark, h.clone().add(v(0, -0.03, -0.06)), 1, 0.9, 1));
      for (const sx of [-1, 1]) g.add(cylY(0.026, 0.026, 0.02, M.lens, h.clone().add(v(sx * 0.04, 0.02, -0.085))).rotateX(Math.PI / 2));
      const hat = box(0.34, 0.09, 0.12, M.dark, h.clone().add(v(0, 0.1, 0))); hat.scale.set(1, 1, 1); g.add(hat);
      for (const sx of [-1, 1]) g.add(mesh(new THREE.ConeGeometry(0.03, 0.12, 8), M.bone, h.clone().add(v(sx * 0.06, 0.2, 0))).rotateZ(-sx * 0.4));
      g.add(box(0.36, 0.02, 0.02, M.brass, h.clone().add(v(0, 0.06, -0.06))));
      return;
    }
    // Scaphandre en laiton
    const r = 0.13 * (role === 'lourd' ? 1.1 : 1);
    g.add(sph(r, M.brass, h.clone().add(v(0, 0.01, 0))));
    g.add(cylY(r * 0.95, r * 1.05, 0.05, M.copper, v(h.x, h.y - r * 0.75, h.z)));                 // collerette
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.add(sph(0.012, M.steel, v(h.x + Math.cos(a) * r, h.y - r * 0.73, h.z + Math.sin(a) * r))); }
    const port = cylY(0.06, 0.06, 0.03, M.lens, h.clone().add(v(0, 0.01, -r + 0.005))); port.rotation.x = Math.PI / 2; g.add(port);
    g.add(mesh(new THREE.TorusGeometry(0.062, 0.012, 8, 20), M.brass, h.clone().add(v(0, 0.01, -r + 0.005))));
    for (const sx of [-1, 1]) { const sp = cylY(0.035, 0.035, 0.02, M.lens, h.clone().add(v(sx * (r - 0.005), 0.01, -0.02))); sp.rotation.z = Math.PI / 2; g.add(sp); }
    for (let i = -1; i <= 1; i++) g.add(box(0.006, 0.1, 0.006, M.steel, h.clone().add(v(i * 0.03, 0.01, -r - 0.01))));
    return;
  }
  g.add(sph(0.095, M.skin, h));
  if (style === 'heretique') {
    g.add(sph(0.105, M.dark, h.clone().add(v(0, 0.02, 0)), 1, 1.05, 1));
    for (const sx of [-1, 1]) g.add(mesh(new THREE.ConeGeometry(0.028, 0.18, 8), M.bone, h.clone().add(v(sx * 0.08, 0.12, 0))).rotateZ(-sx * 0.55));
    for (const sx of [-1, 1]) g.add(sph(0.018, M.glow, h.clone().add(v(sx * 0.035, 0.02, -0.09))));
    return;
  }
  // Nouvelle-Antioche / générique : masque à gaz, oculaires ronds, cartouche filtrante
  g.add(sph(0.075, M.leather, h.clone().add(v(0, -0.01, -0.03)), 1.05, 1, 1));
  for (const sx of [-1, 1]) {
    const lens = cylY(0.028, 0.028, 0.02, M.lens, h.clone().add(v(sx * 0.038, 0.02, -0.095))); lens.rotation.x = Math.PI / 2; g.add(lens);
    g.add(mesh(new THREE.TorusGeometry(0.029, 0.007, 6, 14), M.brass, h.clone().add(v(sx * 0.038, 0.02, -0.103))));
  }
  const filt = cylY(0.032, 0.036, 0.08, M.gun, h.clone().add(v(0, -0.07, -0.1))); filt.rotation.x = Math.PI / 2 - 0.5; g.add(filt);
  if (role === 'chef') {
    g.add(cylY(0.105, 0.1, 0.07, coatDark, h.clone().add(v(0, 0.08, 0))));
    g.add(cylY(0.11, 0.11, 0.012, M.dark, h.clone().add(v(0, 0.05, -0.04))).rotateX(-0.25));
    g.add(box(0.03, 0.03, 0.01, M.brass, h.clone().add(v(0, 0.09, -0.1))));
  } else if (role === 'tireur') {
    const hood = lathe([[0.001, 0.2], [0.09, 0.15], [0.125, 0.03], [0.12, -0.08]], coat, h.y); hood.position.set(h.x, h.y, h.z + 0.02);
    (hood.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; g.add(hood);
  } else if (role === 'pretre') {
    g.add(cylY(0.09, 0.1, 0.12, M.dark, h.clone().add(v(0, 0.1, 0))));
    g.add(box(0.015, 0.07, 0.01, M.brass, h.clone().add(v(0, 0.12, -0.1))));
    g.add(box(0.045, 0.015, 0.01, M.brass, h.clone().add(v(0, 0.135, -0.1))));
  } else {
    // Casque plat à large bord
    const dome = mesh(new THREE.SphereGeometry(0.105, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), M.steel, h.clone().add(v(0, 0.035, 0)));
    g.add(dome);
    g.add(cylY(0.165 * big, 0.165 * big, 0.012, M.steel, h.clone().add(v(0, 0.04, 0)), 20));
  }
}
