// ---------------------------------------------------------------------------
// Squelette posé à la main : chaque figurine « héros » place ses articulations
// comme sur la sculpture de référence ; ce module habille ce squelette
// (membres lisses, mains, bottes, torse) et fournit les pièces récurrentes
// (masque à gaz détaillé, casque allemand, tuyaux, fourrure…).
// Unités : pouces, figurine tournée vers −Z, +X = sa gauche à l'écran.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { v, mat, sph, cylY, torus, seg, rng, look, type V } from './kit';

export interface Joints {
  pelvis: V; chest: V; neck: V; head: V;
  lSh: V; rSh: V; lEl: V; rEl: V; lHa: V; rHa: V;
  lHip: V; rHip: V; lKn: V; rKn: V; lAn: V; rAn: V;
}
export interface RigMats { torso: THREE.Material; upperArm: THREE.Material; foreArm: THREE.Material; hand: THREE.Material; thigh: THREE.Material; shin: THREE.Material; boot: THREE.Material; neck?: THREE.Material }

/** Membres, torse, mains et bottes. `bulk` élargit tout. */
export function body(g: THREE.Group, j: Joints, m: RigMats, bulk = 1, o: { hands?: 'fist' | 'open' | 'none'; feet?: 'boot' | 'bare' | 'none'; torso?: boolean } = {}) {
  const k = bulk;
  // Torse : bassin + thorax + ventre, lissés
  if (o.torso !== false) {
    g.add(sph(0.105 * k, m.torso, j.pelvis, 1.18, 0.8, 0.85));
    g.add(sph(0.125 * k, m.torso, j.chest, 1.12, 1.05, 0.78));
    g.add(seg(j.pelvis, j.chest, 0.1 * k, 0.115 * k, m.torso, false));
    g.add(seg(j.chest, j.neck, 0.08 * k, 0.04, m.torso, false));
  }
  if (m.neck) g.add(seg(j.neck, j.head.clone().add(v(0, -0.04, 0)), 0.035, 0.032, m.neck, false));
  // Bras
  for (const [s, e, h] of [[j.lSh, j.lEl, j.lHa], [j.rSh, j.rEl, j.rHa]] as [V, V, V][]) {
    g.add(sph(0.05 * k, m.upperArm, s));
    g.add(seg(s, e, 0.043 * k, 0.034 * k, m.upperArm));
    g.add(seg(e, h, 0.034 * k, 0.026 * k, m.foreArm));
    if (o.hands !== 'none') hand(g, h, e, m.hand, o.hands ?? 'fist', k);
  }
  // Jambes
  for (const [hp, kn, an] of [[j.lHip, j.lKn, j.lAn], [j.rHip, j.rKn, j.rAn]] as [V, V, V][]) {
    g.add(seg(hp, kn, 0.058 * k, 0.044 * k, m.thigh));
    g.add(seg(kn, an, 0.044 * k, 0.032 * k, m.shin));
    if (o.feet !== 'none') foot(g, an, m.boot, o.feet ?? 'boot', k);
  }
}

/** Main : poing (sphère aplatie + pouce) ou main ouverte (doigts). */
export function hand(g: THREE.Group, h: V, from: V, m: THREE.Material, kind: 'fist' | 'open', k = 1) {
  const dir = h.clone().sub(from).normalize();
  if (kind === 'fist') {
    const f = sph(0.03 * k, m, h.clone().add(dir.clone().multiplyScalar(0.015)), 1, 0.85, 1.15); g.add(f);
  } else {
    g.add(sph(0.026 * k, m, h, 1.1, 0.6, 1.1));
    const side = new THREE.Vector3().crossVectors(dir, v(0, 1, 0)).normalize();
    for (let i = 0; i < 4; i++) {
      const b = h.clone().add(side.clone().multiplyScalar((i - 1.5) * 0.013)).add(dir.clone().multiplyScalar(0.02));
      g.add(seg(b, b.clone().add(dir.clone().multiplyScalar(0.04)), 0.0065, 0.005, m, false));
    }
  }
}

export function foot(g: THREE.Group, an: V, m: THREE.Material, kind: 'boot' | 'bare', k = 1) {
  const ground = Math.max(0.03, an.y - 0.04);
  g.add(sph(0.042 * k, m, v(an.x, ground, an.z - 0.045), 0.9, 0.62, 1.7));
  if (kind === 'boot') {
    g.add(cylY(0.04 * k, 0.044 * k, an.y - ground + 0.03, m, v(an.x, (an.y + ground) / 2, an.z), 14));
    g.add(mesh0(new THREE.BoxGeometry(0.075 * k, 0.014, 0.15 * k), mat('#141210', 0.9), v(an.x, 0.007, an.z - 0.04)));
  }
}
const mesh0 = (geo: THREE.BufferGeometry, m: THREE.Material, p: V) => { const o = new THREE.Mesh(geo, m); o.position.copy(p); return o; };

/** Bandes molletières : spirales de tissu autour d'un tibia. */
export function puttees(g: THREE.Group, kn: V, an: V, m: THREE.Material, r = 0.046) {
  for (let i = 0; i < 7; i++) {
    const t = torus(r - i * 0.0015, 0.008, m, kn.clone().lerp(an, 0.12 + i * 0.12));
    t.lookAt(t.position.clone().add(an.clone().sub(kn))); t.rotateX(0.35); g.add(t);
  }
}

/** Tuyau souple entre deux points (courbe qui pend). */
export function hose(g: THREE.Group, a: V, b: V, m: THREE.Material, r = 0.012, sag = 0.08) {
  const mid = a.clone().lerp(b, 0.5).add(v(0, -sag, 0));
  const c = new THREE.CatmullRomCurve3([a, a.clone().lerp(mid, 0.6), mid, b.clone().lerp(mid, 0.6), b]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 24, r, 8, false), m));
  for (let i = 1; i < 10; i++) g.add(look(torus(r * 1.15, r * 0.3, m, c.getPointAt(i / 10)), c.getPointAt(i / 10).add(c.getTangentAt(i / 10))));
}

/** Masque à gaz détaillé : visage-cagoule, deux oculaires cerclés, groin annelé, cartouche. */
export function gasMask(g: THREE.Group, h: V, o: { face: THREE.Material; lens: THREE.Material; rim: THREE.Material; filter: THREE.Material; r?: number; snout?: number }) {
  const r = o.r ?? 0.068;
  g.add(sph(r, o.face, h, 0.95, 1.05, 1));
  for (const s of [-1, 1]) {
    const p = h.clone().add(v(s * r * 0.42, r * 0.22, -r * 0.86));
    g.add(cylY(r * 0.3, r * 0.3, r * 0.22, o.lens, p, 16).rotateX(Math.PI / 2).rotateZ(s * 0.25));
    g.add(torus(r * 0.32, r * 0.07, o.rim, p.clone().add(v(0, 0, -r * 0.08))).rotateY(s * 0.25));
  }
  const len = o.snout ?? 1;
  const nb = h.clone().add(v(0, -r * 0.4, -r * 0.8));
  const tip = nb.clone().add(v(0, -r * 0.45 * len, -r * 0.55 * len));
  g.add(seg(nb, tip, r * 0.38, r * 0.3, o.face, false));
  for (let i = 1; i <= 3; i++) { const t = torus(r * 0.36 - i * 0.002, r * 0.06, o.face, nb.clone().lerp(tip, i / 4)); t.lookAt(t.position.clone().add(tip.clone().sub(nb))); g.add(t); }
  const f = cylY(r * 0.42, r * 0.42, r * 0.5, o.filter, tip.clone().add(tip.clone().sub(nb).normalize().multiplyScalar(r * 0.2)), 16);
  f.quaternion.setFromUnitVectors(v(0, 1, 0), tip.clone().sub(nb).normalize()); g.add(f);
  return tip;
}

/** Casque allemand (Stahlhelm) : bombe + couvre-nuque évasé, rivets latéraux. */
export function stahlhelm(g: THREE.Group, h: V, m: THREE.Material, r = 0.085) {
  const prof: [number, number][] = [[0.001, r * 1.18], [r * 0.6, r * 1.1], [r * 0.95, r * 0.75], [r * 1.05, r * 0.25], [r * 1.07, -r * 0.05], [r * 1.22, -r * 0.35], [r * 1.3, -r * 0.42]];
  const o = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), 40), m);
  o.position.copy(h).add(v(0, r * 0.05, r * 0.08)); o.scale.set(1, 1, 1.12); o.rotation.x = -0.12;
  (m as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  g.add(o);
  for (const s of [-1, 1]) g.add(cylY(r * 0.16, r * 0.16, r * 0.12, m, h.clone().add(v(s * r * 1.06, r * 0.2, r * 0.05)), 12).rotateZ(Math.PI / 2));
}

/** Touffe de fourrure : cônes fins orientés. */
export function fur(g: THREE.Group, center: V, radius: number, n: number, m: THREE.Material, dir: V, len = 0.12, seed = 'fur') {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const p = center.clone().add(v((r() - 0.5) * radius * 2, (r() - 0.5) * radius, (r() - 0.5) * radius * 2));
    const d = dir.clone().add(v((r() - 0.5) * 0.6, (r() - 0.5) * 0.4, (r() - 0.5) * 0.6)).normalize();
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.018 + r() * 0.012, len * (0.6 + r() * 0.7), 5), m);
    c.position.copy(p).add(d.clone().multiplyScalar(len * 0.3));
    c.quaternion.setFromUnitVectors(v(0, 1, 0), d); g.add(c);
  }
}

/** Plaque gravée d'un pentacle (doré ou sombre). */
export function sigilPlate(g: THREE.Group, p: V, w: number, h: number, plate: THREE.Material, ink: THREE.Material, rotY = 0, rotX = 0) {
  const grp = new THREE.Group(); grp.position.copy(p); grp.rotation.set(rotX, rotY, 0);
  grp.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.014), plate));
  const R = Math.min(w, h) * 0.32;
  const pts: V[] = []; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5 + Math.PI; pts.push(v(Math.cos(a) * R, Math.sin(a) * R, -0.009)); }
  for (let i = 0; i < 5; i++) grp.add(seg(pts[i], pts[(i + 1) % 5], 0.0035, 0.0035, ink, false));
  g.add(grp);
  return grp;
}

export { mat };
