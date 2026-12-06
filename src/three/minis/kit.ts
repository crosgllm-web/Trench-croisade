// ---------------------------------------------------------------------------
// Boîte à outils des figurines : matériaux, primitives, cinématique inverse,
// armes. Unité : le pouce ; une figurine humaine fait ~1,25” ; elle regarde
// vers −Z.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import type { Weapon } from '../../data/types';

export type V = THREE.Vector3;
export const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** Matériau partagé (même couleur et finition = même matériau). */
export function mat(color: THREE.ColorRepresentation, rough = 0.8, metal = 0, emissive?: string): THREE.MeshStandardMaterial {
  const key = `${new THREE.Color(color).getHexString()}|${rough}|${metal}|${emissive ?? ''}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = 0.9; }
    matCache.set(key, m);
  }
  return m;
}
export const shade = (c: string, k: number) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
export const mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

export const STD = {
  leather: () => mat('#3b2a1c'), boots: () => mat('#1c1611', 0.7), skin: () => mat('#b08a6e'), pale: () => mat('#cdbfa8'),
  dead: () => mat('#8d9a86'), steel: () => mat('#77736b', 0.38, 0.8), iron: () => mat('#4a4741', 0.55, 0.7),
  gun: () => mat('#2c2b29', 0.5, 0.6), brass: () => mat('#a8813c', 0.35, 0.85), gold: () => mat('#c9a24a', 0.3, 0.9),
  copper: () => mat('#8a5a35', 0.4, 0.8), wood: () => mat('#5a3b20'), darkwood: () => mat('#3a2716'), dark: () => mat('#22201d'),
  lens: () => mat('#3c5a50', 0.12, 0.5), glowRed: () => mat('#ff4a2a', 0.4, 0, '#c41e0a'), glowGold: () => mat('#f0d070', 0.4, 0, '#8b6a14'),
  glowGreen: () => mat('#9be05a', 0.4, 0, '#3f7a12'), bone: () => mat('#d8cfb4', 0.7), white: () => mat('#ddd6c4'),
  red: () => mat('#8a1f1a'), blood: () => mat('#5e0d0a', 0.4), rope: () => mat('#6d5a3c'), wax: () => mat('#e8dcb8', 0.6),
  flame: () => mat('#ffb347', 0.5, 0, '#ff7a00'),
};

// ------------------------------------------------------------------ primitives
export function mesh(geo: THREE.BufferGeometry, m: THREE.Material, p?: V) {
  const o = new THREE.Mesh(geo, m); if (p) o.position.copy(p); return o;
}
export const sph = (r: number, m: THREE.Material, p: V, sx = 1, sy = 1, sz = 1) => {
  const o = mesh(new THREE.SphereGeometry(r, 18, 14), m, p); o.scale.set(sx, sy, sz); return o;
};
export const box = (w: number, h: number, d: number, m: THREE.Material, p: V) => mesh(new THREE.BoxGeometry(w, h, d), m, p);
export const cylY = (rt: number, rb: number, h: number, m: THREE.Material, p: V, seg = 16) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, p);
export const cone = (r: number, h: number, m: THREE.Material, p: V, seg = 10) => mesh(new THREE.ConeGeometry(r, h, seg), m, p);
export const torus = (r: number, t: number, m: THREE.Material, p: V, arc = Math.PI * 2) => mesh(new THREE.TorusGeometry(r, t, 8, 24, arc), m, p);

/** Cylindre orienté entre deux points (avec rotules sphériques). */
export function seg(a: V, b: V, r0: number, r1: number, m: THREE.Material, caps = true): THREE.Object3D {
  const g = new THREE.Group();
  const len = a.distanceTo(b);
  const c = mesh(new THREE.CylinderGeometry(r1, r0, Math.max(1e-4, len), 14), m);
  c.position.copy(a).add(b).multiplyScalar(0.5);
  c.quaternion.setFromUnitVectors(v(0, 1, 0), b.clone().sub(a).normalize());
  g.add(c);
  if (caps) { g.add(sph(r0, m, a)); g.add(sph(r1, m, b)); }
  return g;
}
/** Révolution d'un profil (rayon, hauteur) autour de Y. */
export function lathe(pts: [number, number][], m: THREE.Material, y = 0, sx = 1, sz = 1, seg = 24, phiStart = 0, phiLen = Math.PI * 2) {
  const o = mesh(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg, phiStart, phiLen), m);
  o.position.y = y; o.scale.set(sx, 1, sz); return o;
}
/** Jupe de tissu ondulée (bas de manteau, robe) : profil de révolution déformé en plis. */
export function skirt(top: number, bottom: number, rTop: number, rBot: number, m: THREE.Material, folds = 9, depth = 0.025, openFront = 0, sz = 0.85): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(rTop, rBot, top - bottom, 36, 6, true, Math.PI + openFront / 2, Math.PI * 2 - openFront); // ouverture centrée sur −Z (devant)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = (0.5 - y / (top - bottom)); // 0 en haut, 1 en bas
    const a = Math.atan2(z, x);
    const f = 1 + Math.sin(a * folds) * depth * k * 4;
    pos.setXYZ(i, x * f, y, z * f);
  }
  geo.computeVertexNormals();
  const o = mesh(geo, m); o.position.y = (top + bottom) / 2; o.scale.z = sz;
  (m as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  return o;
}

/** Cinématique inverse à deux os : renvoie la position du coude/genou. */
export function ik(s: V, t: V, a: number, b: number, pole: V): { mid: V; end: V } {
  const d = t.clone().sub(s);
  const L = Math.min(d.length(), a + b - 1e-3);
  const dn = d.normalize();
  const end = s.clone().add(dn.clone().multiplyScalar(L));
  const x = (a * a - b * b + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, a * a - x * x));
  const perp = pole.clone().sub(dn.clone().multiplyScalar(pole.dot(dn))).normalize();
  return { mid: s.clone().add(dn.multiplyScalar(x)).add(perp.multiplyScalar(h)), end };
}

/** Pseudo-aléatoire stable (pour varier les figurines d'un même profil). */
export function rng(seed: string) {
  let s = 0; for (const c of seed) s = (s * 31 + c.charCodeAt(0)) >>> 0; s = s || 7;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// --------------------------------------------------------------------- armes
export interface Held { obj: THREE.Group; grip: V; support?: V; twoHanded: boolean; long?: boolean }

export type WeaponKind = 'rifle' | 'sniper' | 'musket' | 'jezzail' | 'shotgun' | 'blunderbuss' | 'smg' | 'automatic' | 'mg' | 'flamer' | 'grenadelauncher'
  | 'pistol' | 'hammer' | 'greatsword' | 'polearm' | 'axe' | 'boardingaxe' | 'knife' | 'sword' | 'scimitar' | 'club' | 'flail' | 'wheel' | 'censer'
  | 'staff' | 'bow' | 'cannon' | 'chainsaw' | 'drill' | 'claws';

export function weaponKind(w: Weapon): WeaponKind {
  const n = w.name.toLowerCase();
  if (/sniper|antimatériel/.test(n)) return 'sniper';
  if (/djézaïl|djezail/.test(n)) return 'jezzail';
  if (/mousquet|arquebuse|ophidien|infecté/.test(n)) return 'musket';
  if (/canon d|bombarde|grand canon|canon mitrailleur|canon à|alaybozan|mortier/.test(n)) return 'cannon';
  if (/mitrailleuse/.test(n)) return 'mg';
  if (/pistolet-mitrailleur|fusil-mitrailleur/.test(n)) return 'smg';
  if (/lance-flammes|vomisseur|canon à flammes/.test(n)) return 'flamer';
  if (/lance-grenades/.test(n)) return 'grenadelauncher';
  if (/tromblon|canardière/.test(n)) return 'blunderbuss';
  if (/chevrotine/.test(n)) return 'shotgun';
  if (/semi-auto|fusil|arc/.test(n)) return /arc/.test(n) ? 'bow' : 'rifle';
  if (/pistolet/.test(n)) return 'pistol';
  if (/tronçonneuse/.test(n)) return 'chainsaw';
  if (/foreuse|chalumeau/.test(n)) return 'drill';
  if (/griffe/.test(n)) return 'claws';
  if (/roue/.test(n)) return 'wheel';
  if (/encensoir/.test(n)) return 'censer';
  if (/marteau|maillet|broyeuse|attendrisseur/.test(n)) return 'hammer';
  if (/deux mains|claymore|lochaber|zulfiqar|fendeuse|bourreau|malebranche/.test(n)) return 'greatsword';
  if (/hast|hallebarde|emporte-tête/.test(n)) return 'polearm';
  if (/hache d.abordage/.test(n)) return 'boardingaxe';
  if (/hache/.test(n)) return 'axe';
  if (/shotel|kilij/.test(n)) return 'scimitar';
  if (/couteau|miséricorde|dague|khanjar|lame sacrific|baïonnette/.test(n)) return 'knife';
  if (/bâton/.test(n)) return 'staff';
  if (/fouet|fléau|chaîne/.test(n)) return 'flail';
  if (/gourdin|mâchoire/.test(n)) return 'club';
  if (/épée|sabre|lame/.test(n)) return 'sword';
  return w.kind === 'cac' ? 'sword' : 'rifle';
}
export const LONG_GUNS: WeaponKind[] = ['rifle', 'sniper', 'musket', 'jezzail', 'shotgun', 'blunderbuss', 'smg', 'mg', 'flamer', 'grenadelauncher', 'cannon', 'bow'];
export const TWO_HAND_MELEE: WeaponKind[] = ['hammer', 'greatsword', 'polearm', 'chainsaw', 'drill', 'wheel'];

/** Arme modélisée le long de −Z, poignée à l'origine. */
export function buildWeapon(kind: WeaponKind, opts: { bayonet?: boolean; metal?: THREE.Material; wood?: THREE.Material } = {}): Held {
  const g = new THREE.Group();
  const add = <T extends THREE.Object3D>(o: T) => { g.add(o); return o; };
  const W = opts.wood ?? STD.wood(), G = STD.gun(), S = opts.metal ?? STD.steel(), B = STD.brass(), L = STD.leather();
  switch (kind) {
    case 'rifle': case 'sniper': case 'musket': case 'jezzail': case 'shotgun': {
      const len = kind === 'jezzail' ? 1.15 : kind === 'sniper' ? 1.0 : kind === 'musket' ? 0.95 : kind === 'shotgun' ? 0.72 : 0.86;
      // crosse profilée
      const stock = add(box(0.045, 0.085, 0.24, W, v(0, -0.03, 0.13))); stock.rotation.x = 0.12;
      add(box(0.042, 0.05, len * 0.55, W, v(0, 0.005, -len * 0.22)));
      add(seg(v(0, 0.03, -0.04), v(0, 0.03, -len * 0.74), 0.014, 0.012, G, false));
      add(box(0.032, 0.045, 0.1, G, v(0, 0.04, -0.02)));
      add(seg(v(0.02, 0.045, -0.01), v(0.05, 0.03, 0.01), 0.006, 0.008, G, false)); // levier
      for (const z of [-0.18, -len * 0.45]) add(torus(0.024, 0.005, B, v(0, 0.015, z)));
      if (kind === 'sniper') { add(seg(v(0, 0.1, 0.03), v(0, 0.1, -0.26), 0.024, 0.021, STD.dark())); add(box(0.015, 0.05, 0.02, G, v(0, 0.07, -0.08))); }
      if (kind === 'jezzail') { for (let i = 0; i < 4; i++) add(torus(0.02, 0.006, B, v(0, 0.025, -0.3 - i * 0.18))); add(box(0.05, 0.11, 0.08, B, v(0, -0.03, 0.22))); }
      if (kind === 'musket') add(cone(0.025, 0.05, B, v(0, 0.03, -len * 0.76)).rotateX(-Math.PI / 2));
      if (kind === 'shotgun') add(seg(v(0, 0.0, -0.08), v(0, 0.0, -len * 0.6), 0.016, 0.016, G, false));
      if (opts.bayonet) add(box(0.01, 0.026, 0.24, S, v(0, 0.012, -len * 0.74 - 0.11)));
      return { obj: g, grip: v(0, -0.03, 0), support: v(0, -0.02, -len * 0.36), twoHanded: true, long: true };
    }
    case 'blunderbuss': {
      add(box(0.045, 0.08, 0.22, W, v(0, -0.02, 0.12)));
      add(lathe([[0.016, 0], [0.018, 0.4], [0.05, 0.52], [0.045, 0.53]], B).rotateX(-Math.PI / 2).translateY(0));
      return { obj: g, grip: v(0, -0.03, 0), support: v(0, -0.02, -0.25), twoHanded: true, long: true };
    }
    case 'smg': case 'automatic': {
      add(box(0.05, 0.08, 0.34, G, v(0, 0.02, -0.1)));
      add(seg(v(0, 0.03, -0.26), v(0, 0.03, -0.46), 0.022, 0.02, G, false));
      for (let i = 0; i < 5; i++) add(torus(0.024, 0.004, G, v(0, 0.03, -0.28 - i * 0.035)));
      const drum = add(cylY(0.065, 0.065, 0.045, G, v(0, -0.07, -0.12))); drum.rotation.z = Math.PI / 2;
      add(box(0.04, 0.09, 0.15, W, v(0, -0.02, 0.12)));
      return { obj: g, grip: v(0, -0.04, 0), support: v(0, -0.04, -0.26), twoHanded: true, long: true };
    }
    case 'mg': case 'cannon': case 'grenadelauncher': {
      const big = kind === 'cannon' ? 1.35 : 1;
      add(box(0.09 * big, 0.12 * big, 0.45, G, v(0, 0.02, -0.12)));
      add(seg(v(0, 0.03, -0.3), v(0, 0.03, -0.66), 0.032 * big, 0.028 * big, kind === 'cannon' ? B : G, false));
      if (kind === 'mg') { add(box(0.11, 0.07, 0.09, B, v(0.08, -0.02, -0.08))); for (let i = 0; i < 6; i++) add(box(0.04, 0.012, 0.01, B, v(0.13, -0.05 - i * 0.02, -0.08))); }
      if (kind === 'cannon') add(torus(0.045, 0.012, B, v(0, 0.03, -0.66)));
      add(box(0.03, 0.08, 0.05, G, v(0, 0.1, -0.05)));
      return { obj: g, grip: v(0, -0.05, 0.02), support: v(0, -0.04, -0.3), twoHanded: true, long: true };
    }
    case 'flamer': {
      add(box(0.07, 0.09, 0.32, G, v(0, 0.02, -0.1)));
      add(seg(v(0, 0.03, -0.25), v(0, 0.03, -0.6), 0.024, 0.03, STD.copper(), false));
      add(sph(0.028, STD.flame(), v(0, 0.03, -0.63)));
      return { obj: g, grip: v(0, -0.04, 0.02), support: v(0, -0.03, -0.26), twoHanded: true, long: true };
    }
    case 'bow': {
      const arc = add(torus(0.42, 0.012, W, v(0, 0, 0), Math.PI * 0.8)); arc.rotation.set(0, Math.PI / 2, Math.PI * 0.6);
      return { obj: g, grip: v(0, 0, 0), twoHanded: false, long: true };
    }
    case 'pistol': {
      add(box(0.032, 0.085, 0.045, W, v(0, -0.035, 0.012))).rotation.x = -0.25;
      add(box(0.032, 0.045, 0.17, G, v(0, 0.02, -0.06)));
      add(cylY(0.022, 0.022, 0.04, G, v(0, 0.02, -0.01)).rotateX(Math.PI / 2));
      return { obj: g, grip: v(0, -0.03, 0), twoHanded: false };
    }
    case 'hammer': {
      add(seg(v(0, 0, 0.2), v(0, 0, -0.62), 0.017, 0.017, W, false));
      add(box(0.13, 0.13, 0.25, S, v(0, 0, -0.67)));
      add(box(0.14, 0.15, 0.035, B, v(0, 0, -0.67)));
      add(cone(0.04, 0.1, S, v(0, 0, -0.84)).rotateX(-Math.PI / 2));
      return { obj: g, grip: v(0, 0, 0.12), support: v(0, 0, -0.2), twoHanded: true };
    }
    case 'greatsword': {
      add(seg(v(0, 0, 0.16), v(0, 0, -0.02), 0.016, 0.016, L, false));
      add(sph(0.025, B, v(0, 0, 0.17)));
      add(box(0.22, 0.03, 0.035, B, v(0, 0, -0.03)));
      add(box(0.075, 0.014, 0.66, S, v(0, 0, -0.37)));
      const tip = add(cone(0.038, 0.09, S, v(0, 0, -0.74))); tip.rotateX(-Math.PI / 2); tip.scale.set(1, 1, 0.2);
      return { obj: g, grip: v(0, 0, 0.11), support: v(0, 0, 0.01), twoHanded: true };
    }
    case 'polearm': {
      add(seg(v(0, 0, 0.4), v(0, 0, -0.8), 0.014, 0.014, W, false));
      add(box(0.018, 0.16, 0.22, S, v(0, 0.04, -0.78)));
      add(cone(0.025, 0.16, S, v(0, 0, -0.96)).rotateX(-Math.PI / 2));
      return { obj: g, grip: v(0, 0, 0.24), support: v(0, 0, -0.2), twoHanded: true };
    }
    case 'axe': case 'boardingaxe': {
      add(seg(v(0, 0, 0.06), v(0, 0, -0.38), 0.014, 0.014, W, false));
      const blade = add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.014, 16, 1, false, 0, Math.PI * 0.7), S, v(0, 0.02, -0.34)));
      blade.rotation.set(0, 0, Math.PI / 2); blade.rotateY(-Math.PI / 2 - 0.3);
      if (kind === 'boardingaxe') add(cone(0.02, 0.1, S, v(0, -0.07, -0.34)).rotateX(Math.PI));
      return { obj: g, grip: v(0, 0, 0.02), twoHanded: false };
    }
    case 'scimitar': {
      add(seg(v(0, 0, 0.07), v(0, 0, -0.02), 0.013, 0.013, L, false));
      add(box(0.1, 0.02, 0.025, B, v(0, 0, -0.03)));
      const curve = add(torus(0.4, 0.012, S, v(0, -0.4, -0.04), Math.PI * 0.32)); curve.rotation.set(0, Math.PI / 2, Math.PI / 2 + 0.05);
      curve.scale.set(1, 1, 2.2);
      return { obj: g, grip: v(0, 0, 0.03), twoHanded: false };
    }
    case 'knife': {
      add(box(0.022, 0.032, 0.08, L, v(0, 0, 0.0)));
      add(box(0.04, 0.012, 0.02, B, v(0, 0, -0.045)));
      add(box(0.011, 0.028, 0.16, S, v(0, 0, -0.13)));
      return { obj: g, grip: v(0, 0, 0), twoHanded: false };
    }
    case 'club': {
      add(seg(v(0, 0, 0.05), v(0, 0, -0.42), 0.014, 0.034, W, false));
      for (let i = 0; i < 6; i++) add(box(0.012, 0.08, 0.012, S, v(Math.cos(i * 1.05) * 0.034, Math.sin(i * 1.05) * 0.034, -0.35)));
      return { obj: g, grip: v(0, 0, 0.02), twoHanded: false };
    }
    case 'flail': {
      add(seg(v(0, 0, 0.06), v(0, 0, -0.2), 0.013, 0.013, W, false));
      for (let i = 0; i < 3; i++) add(seg(v(0, 0, -0.2), v(-0.06 + i * 0.06, -0.2, -0.3), 0.006, 0.006, STD.iron(), false));
      for (let i = 0; i < 3; i++) add(sph(0.03, STD.iron(), v(-0.06 + i * 0.06, -0.2, -0.3)));
      return { obj: g, grip: v(0, 0, 0.02), twoHanded: false };
    }
    case 'censer': {
      add(seg(v(0, 0, 0.3), v(0, 0, -0.5), 0.012, 0.012, W, false));
      add(seg(v(0, 0, -0.5), v(0, -0.18, -0.55), 0.005, 0.005, STD.iron(), false));
      add(lathe([[0.001, 0.1], [0.045, 0.08], [0.06, 0.0], [0.001, -0.02]], B, 0).translateY(-0.25).translateZ(-0.56));
      return { obj: g, grip: v(0, 0, 0.2), support: v(0, 0, -0.2), twoHanded: true };
    }
    case 'wheel': {
      add(seg(v(0, 0, 0.3), v(0, 0, -0.55), 0.016, 0.016, W, false));
      const wh = add(torus(0.17, 0.025, STD.iron(), v(0, 0, -0.68))); wh.rotation.y = Math.PI / 2;
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; add(cone(0.015, 0.06, S, v(0, Math.cos(a) * 0.2, -0.68 + Math.sin(a) * 0.2)).rotateX(-a)); }
      return { obj: g, grip: v(0, 0, 0.2), support: v(0, 0, -0.2), twoHanded: true };
    }
    case 'staff': {
      add(seg(v(0, 0, 0.45), v(0, 0, -0.75), 0.014, 0.018, STD.darkwood(), false));
      add(sph(0.05, STD.bone(), v(0, 0, -0.8)));
      return { obj: g, grip: v(0, 0, 0.2), twoHanded: false };
    }
    case 'chainsaw': case 'drill': {
      add(box(0.09, 0.12, 0.26, STD.iron(), v(0, 0, -0.05)));
      if (kind === 'chainsaw') { add(box(0.025, 0.1, 0.5, S, v(0, 0, -0.42))); for (let i = 0; i < 12; i++) add(box(0.03, 0.02, 0.02, STD.dark(), v(0, 0.06, -0.2 - i * 0.04))); }
      else add(cone(0.06, 0.36, S, v(0, 0, -0.36)).rotateX(-Math.PI / 2));
      return { obj: g, grip: v(0, -0.04, 0.06), support: v(0, 0.06, -0.08), twoHanded: true };
    }
    case 'claws': {
      for (let i = -1; i <= 1; i++) add(cone(0.012, 0.18, S, v(i * 0.025, 0, -0.1)).rotateX(-Math.PI / 2));
      return { obj: g, grip: v(0, 0, 0), twoHanded: false };
    }
    default: { // sword
      add(seg(v(0, 0, 0.07), v(0, 0, -0.02), 0.013, 0.013, L, false));
      add(sph(0.02, B, v(0, 0, 0.08)));
      add(box(0.12, 0.022, 0.026, B, v(0, 0, -0.03)));
      add(box(0.042, 0.011, 0.48, S, v(0, 0, -0.28)));
      return { obj: g, grip: v(0, 0, 0.03), twoHanded: false };
    }
  }
}

export function finish(g: THREE.Object3D) {
  g.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/** Échelle non uniforme, renvoie l'objet (chaînable dans g.add). */
export function sc<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T { o.scale.set(x, y, z); return o; }
/** Oriente l'objet vers un point, renvoie l'objet. */
export function look<T extends THREE.Object3D>(o: T, p: THREE.Vector3): T { o.lookAt(p); return o; }
