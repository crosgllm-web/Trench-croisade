// ---------------------------------------------------------------------------
// Légions hérétiques, sculptées d'après les photos officielles peintes
// (Factory Fortress / Dungeon Artifacts, références TRC-TCPM1001…1009).
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { v, mat, sph, box, cylY, cone, torus, seg, finish, rng, buildWeapon, sc, look, type V } from './kit';
import { body, hand, puttees, hose, gasMask, stahlhelm, fur, sigilPlate, type Joints } from './rig';
import { pleated } from './heroes';

const J = (o: Record<keyof Joints, [number, number, number]>): Joints =>
  Object.fromEntries(Object.entries(o).map(([k, a]) => [k, v(a[0], a[1], a[2])])) as unknown as Joints;

// Couleurs relevées sur les figurines peintes
const C = {
  uniform: '#4f5a62', uniformDark: '#3a434a', putty: '#6b7378', helm: '#3c3f42', maskLeather: '#2a2420', lens: '#1c2628',
  rust: '#8a3a22', rustDark: '#5e2616', leather: '#4a3222', webbing: '#5a4630', brass: '#9a7a3a', bronze: '#7a5a2e',
  bronzeDark: '#4e3a1e', chain: '#5a554c', claw: '#8a1a14', blood: '#6a0f0c', robeBlue: '#3e4e5c', robeGreen: '#4a5548',
  mitre: '#3a4656', flesh: '#c4a48e', flayed: '#8a2a2a', vein: '#3a4a6a', crest: '#b8b8ae', black: '#1a1716', fire: '#e0582a',
  bone: '#d8cfb4', wolfSkin: '#7a3a2e', wolfFur: '#55606a', wolfMetal: '#7a2a1e',
};
const M = (c: string, r = 0.75, m = 0) => mat(c, r, m);
const metal = (c: string, r = 0.38) => mat(c, r, 0.85);

/** Tenue de base des soldats hérétiques : vareuse gris-bleu, plastron rouille à croix, molletières. */
function trooperKit(g: THREE.Group, j: Joints, seed: string) {
  const U = M(C.uniform), UD = M(C.uniformDark), P = M(C.putty, 0.85), W = M(C.webbing), R = metal(C.rust, 0.55);
  body(g, j, { torso: U, upperArm: U, foreArm: U, hand: M(C.maskLeather, 0.6), thigh: U, shin: P, boot: M(C.black, 0.6) });
  puttees(g, j.lKn, j.lAn, P); puttees(g, j.rKn, j.rAn, P);
  // Pans de vareuse jusqu'à mi-cuisse
  const skirt = pleated([[0.115, j.pelvis.y + 0.04], [0.13, j.pelvis.y - 0.06], [0.15, j.pelvis.y - 0.17]], UD, { folds: 9, depth: 0.05, zScale: 0.85, seg: 40 });
  skirt.position.set(j.pelvis.x, 0, j.pelvis.z); g.add(skirt);
  // Plastron rouille avec croix sombres
  const ch = j.chest;
  const plate = sph(0.13, R, ch.clone().add(v(0, -0.01, -0.03)), 1.0, 1.05, 0.62); g.add(plate);
  for (const s of [-1, 1]) { g.add(box(0.012, 0.06, 0.006, M(C.rustDark), ch.clone().add(v(s * 0.05, 0.0, -0.11)))); g.add(box(0.04, 0.012, 0.006, M(C.rustDark), ch.clone().add(v(s * 0.05, 0.015, -0.11)))); }
  for (let i = 0; i < 3; i++) g.add(sph(0.008, metal(C.brass), ch.clone().add(v(-0.08 + i * 0.08, 0.08, -0.095))));
  // Brelage, ceinturon, cartouchières, gourde
  g.add(sc(torus(0.118, 0.014, W, v(j.pelvis.x, j.pelvis.y + 0.05, j.pelvis.z)).rotateX(Math.PI / 2), 1.05, 0.85, 1));
  for (const s of [-1, 1]) {
    g.add(seg(v(s * 0.07, ch.y + 0.1, ch.z - 0.07), v(s * 0.06, j.pelvis.y + 0.05, j.pelvis.z - 0.1), 0.011, 0.011, W, false));
    g.add(box(0.06, 0.05, 0.035, M(C.leather), v(s * 0.07, j.pelvis.y + 0.04, j.pelvis.z - 0.105)));
  }
  g.add(cylY(0.035, 0.035, 0.07, metal(C.bronzeDark), v(-0.13, j.pelvis.y - 0.02, j.pelvis.z + 0.02), 14));
  g.add(cylY(0.03, 0.03, 0.11, M(C.helm, 0.5), v(0.11, j.pelvis.y + 0.0, j.pelvis.z + 0.1), 14).rotateZ(0.2)); // boîte du masque
  // Tête : masque à gaz + Stahlhelm ; tuyau vers le dos
  const tip = gasMask(g, j.head, { face: M(C.maskLeather, 0.65), lens: mat(C.lens, 0.15, 0.6), rim: metal(C.brass), filter: metal(C.helm, 0.45), r: 0.066 });
  stahlhelm(g, j.head.clone().add(v(0, 0.025, 0)), metal(C.helm, 0.45), 0.083);
  hose(g, tip, v(0.1, j.pelvis.y + 0.05, j.pelvis.z + 0.08), M(C.black, 0.6), 0.011, 0.06);
  void seed;
}

/** Soldat hérétique (TRC-1007) : fusil à baïonnette épaulé, en marche. */
export function buildHereticTrooper(): THREE.Group {
  const g = new THREE.Group();
  const j = J({
    pelvis: [0, 0.56, 0], chest: [0, 0.84, -0.01], neck: [0, 0.97, -0.02], head: [0.0, 1.06, -0.04],
    lSh: [-0.14, 0.93, 0], rSh: [0.14, 0.93, 0], lEl: [-0.12, 0.8, -0.16], rEl: [0.17, 0.77, 0.05], lHa: [-0.03, 0.86, -0.3], rHa: [0.08, 0.84, -0.06],
    lHip: [-0.07, 0.55, 0], rHip: [0.07, 0.55, 0], lKn: [-0.08, 0.32, -0.1], rKn: [0.08, 0.3, 0.06], lAn: [-0.08, 0.07, -0.12], rAn: [0.09, 0.08, 0.13],
  });
  trooperKit(g, j, 'trooper');
  const gun = buildWeapon('rifle', { bayonet: true }).obj;
  gun.scale.setScalar(1.1); gun.position.copy(j.rHa).add(v(-0.02, 0.03, 0)); gun.rotation.set(0.05, 0.12, 0); g.add(gun);
  return finish(g) as THREE.Group;
}

/** Commando de la Mort (TRC-1003) : armure de bronze articulée, griffes rouges du Tartare, cotte de mailles, voûté. */
export function buildDeathCommando(): THREE.Group {
  const g = new THREE.Group();
  const B = metal(C.bronze, 0.42), BD = metal(C.bronzeDark, 0.5), U = M(C.uniformDark), CH = metal(C.chain, 0.6);
  const j = J({
    pelvis: [0, 0.6, 0.02], chest: [0, 0.86, -0.08], neck: [0, 0.98, -0.14], head: [0.0, 1.04, -0.2],
    lSh: [-0.17, 0.95, -0.07], rSh: [0.17, 0.95, -0.07], lEl: [-0.26, 0.74, -0.14], rEl: [0.24, 0.72, -0.02], lHa: [-0.24, 0.52, -0.3], rHa: [0.27, 0.5, -0.12],
    lHip: [-0.08, 0.58, 0.02], rHip: [0.08, 0.58, 0.02], lKn: [-0.11, 0.33, -0.14], rKn: [0.1, 0.32, 0.1], lAn: [-0.11, 0.07, -0.1], rAn: [0.11, 0.08, 0.2],
  });
  body(g, j, { torso: B, upperArm: U, foreArm: B, hand: BD, thigh: U, shin: B, boot: BD }, 1.12, { hands: 'none' });
  // Plaques segmentées : épaulières empilées, cuissots, genouillères
  for (const s of [j.lSh, j.rSh]) for (let i = 0; i < 3; i++) g.add(sph(0.075 - i * 0.008, B, s.clone().add(v(Math.sign(s.x) * 0.01, 0.03 - i * 0.045, 0)), 1.15, 0.55, 1.1));
  for (const [e, h] of [[j.lEl, j.lHa], [j.rEl, j.rHa]] as [V, V][]) for (let i = 0; i < 3; i++) g.add(look(torus(0.04, 0.012, B, e.clone().lerp(h, 0.2 + i * 0.25)), h));
  for (const k of [j.lKn, j.rKn]) g.add(sph(0.05, B, k.clone().add(v(0, 0.01, -0.03)), 1, 0.9, 0.8));
  for (const [hp, kn] of [[j.lHip, j.lKn], [j.rHip, j.rKn]] as [V, V][]) for (let i = 0; i < 3; i++) g.add(sph(0.065, B, hp.clone().lerp(kn, 0.15 + i * 0.25).add(v(0, 0, -0.02)), 1.05, 0.5, 0.95));
  // Plastron à écailles rivetées
  for (let r = 0; r < 4; r++) for (let c = -2; c <= 2; c++) g.add(sph(0.032, B, j.chest.clone().add(v(c * 0.045, 0.06 - r * 0.055, -0.1 - Math.abs(c) * -0.01 - r * 0.01)), 1, 0.8, 0.45));
  // Cotte de mailles : jupe tombant sous la taille
  const mail = pleated([[0.12, 0.62], [0.15, 0.48], [0.17, 0.3]], CH, { folds: 18, depth: 0.03, zScale: 0.9, seg: 48 });
  mail.position.set(0, 0, 0.0); g.add(mail);
  for (let i = 0; i < 4; i++) g.add(torus(0.155 + i * 0.006, 0.004, BD, v(0, 0.5 - i * 0.05, 0)).rotateX(Math.PI / 2));
  // Heaume en bombe avec grille faciale
  const H = j.head;
  g.add(sph(0.085, B, H, 1, 1.05, 1.1));
  g.add(torus(0.088, 0.01, BD, H.clone().add(v(0, -0.01, 0))).rotateX(Math.PI / 2));
  for (let i = -2; i <= 2; i++) g.add(box(0.008, 0.075, 0.01, M(C.black), H.clone().add(v(i * 0.018, -0.02, -0.088))));
  g.add(box(0.1, 0.01, 0.012, BD, H.clone().add(v(0, 0.022, -0.09))));
  // Tube dorsal (lance-grappin / tuyère)
  g.add(seg(v(-0.04, 0.78, 0.1), v(-0.12, 1.12, 0.14), 0.035, 0.035, BD, false));
  g.add(torus(0.037, 0.008, B, v(-0.08, 0.95, 0.12)).rotateX(Math.PI / 2));
  // Griffes du Tartare : quatre longues lames rouges par main
  for (const [e, h] of [[j.lEl, j.lHa], [j.rEl, j.rHa]] as [V, V][]) {
    const dir = h.clone().sub(e).normalize();
    g.add(sph(0.04, BD, h, 1.1, 0.8, 1.2));
    const side = new THREE.Vector3().crossVectors(dir, v(0, 1, 0)).normalize();
    for (let i = 0; i < 4; i++) {
      const b = h.clone().add(side.clone().multiplyScalar((i - 1.5) * 0.02));
      const mid = b.clone().add(dir.clone().multiplyScalar(0.12)).add(v(0, -0.02, 0));
      const tip = mid.clone().add(dir.clone().multiplyScalar(0.08)).add(v(0, 0.035, -0.02));
      g.add(seg(b, mid, 0.008, 0.006, mat(C.claw, 0.35, 0.6), false));
      g.add(seg(mid, tip, 0.006, 0.0015, mat(C.claw, 0.35, 0.6), false));
    }
  }
  return finish(g) as THREE.Group;
}

/** Fantassin lourd oint (TRC-1005/1006) : armure rouillée, crête de pointes, corne frontale, bras écorchés, mitrailleuse lourde à la hanche, cape noire. */
export function buildAnointed(weapon: 'gun' | 'glaive' = 'gun'): THREE.Group {
  const g = new THREE.Group();
  const A = metal(C.rust, 0.5), AD = metal(C.rustDark, 0.55), FL = M(C.flayed, 0.45), BK = M(C.black, 0.85);
  const gun = weapon === 'gun';
  const j = J({
    pelvis: [0, 0.6, 0], chest: [0, 0.9, -0.01], neck: [0, 1.04, -0.02], head: [0, 1.13, -0.04],
    lSh: [-0.2, 1.0, 0], rSh: [0.2, 1.0, 0],
    lEl: gun ? [-0.25, 0.8, -0.08] : [-0.24, 0.86, -0.12], rEl: gun ? [0.26, 0.78, 0.02] : [0.24, 0.94, -0.06],
    lHa: gun ? [-0.1, 0.68, -0.22] : [-0.1, 0.96, -0.24], rHa: gun ? [0.14, 0.62, -0.04] : [0.12, 1.1, -0.18],
    lHip: [-0.1, 0.58, 0], rHip: [0.1, 0.58, 0], lKn: [-0.13, 0.33, -0.08], rKn: [0.13, 0.33, 0.04], lAn: [-0.14, 0.08, -0.06], rAn: [0.14, 0.08, 0.1],
  });
  body(g, j, { torso: A, upperArm: FL, foreArm: FL, hand: FL, thigh: A, shin: A, boot: AD }, 1.35);
  // Veines bleues sur les bras écorchés
  const r = rng('veins');
  for (const [s, e, h] of [[j.lSh, j.lEl, j.lHa], [j.rSh, j.rEl, j.rHa]] as [V, V, V][]) for (let i = 0; i < 5; i++) {
    const a = s.clone().lerp(e, r()), b = e.clone().lerp(h, r());
    g.add(seg(a.add(v((r() - 0.5) * 0.05, 0, -0.04)), b.add(v((r() - 0.5) * 0.04, 0, -0.035)), 0.006, 0.004, M(C.vein, 0.5), false));
  }
  // Plastron sculpté (seins de bronze, taille de guêpe) et épaulières
  g.add(sph(0.17, A, j.chest.clone().add(v(0, 0, -0.02)), 1.1, 1.0, 0.75));
  for (const s of [-1, 1]) g.add(sph(0.06, A, j.chest.clone().add(v(s * 0.065, 0.02, -0.12)), 1, 0.9, 0.5));
  for (const s of [j.lSh, j.rSh]) { g.add(sph(0.1, A, s.clone().add(v(Math.sign(s.x) * 0.02, 0.04, 0)), 1.1, 0.75, 1.1)); g.add(torus(0.095, 0.01, AD, s.clone().add(v(Math.sign(s.x) * 0.02, 0.0, 0))).rotateX(Math.PI / 2)); }
  for (const k of [j.lKn, j.rKn]) g.add(sph(0.065, A, k.clone().add(v(0, 0.01, -0.035)), 1, 0.9, 0.8));
  // Tabard à symbole et cape noire
  const tab = box(0.2, 0.36, 0.014, AD, v(0, 0.42, -0.12)); tab.rotation.x = 0.06; g.add(tab);
  g.add(box(0.016, 0.14, 0.006, M(C.black), v(0, 0.45, -0.13)));
  g.add(seg(v(-0.05, 0.4, -0.13), v(0.05, 0.4, -0.13), 0.006, 0.006, M(C.black), false));
  const cape = pleated([[0.17, 1.0], [0.22, 0.6], [0.3, 0.06]], BK, { folds: 9, depth: 0.06, zScale: 0.9, seg: 40, phiStart: -1.25, phiLen: 2.5, backFlare: 0.3 });
  g.add(cape);
  // Heaume : bec à corne recourbée, yeux rouges, crête en éventail
  const H = j.head;
  g.add(sph(0.095, A, H, 1, 1.05, 1.15));
  const snout = H.clone().add(v(0, -0.03, -0.1));
  g.add(seg(H.clone().add(v(0, -0.01, -0.06)), snout, 0.05, 0.035, A, false));
  const hornBase = H.clone().add(v(0, 0.03, -0.1));
  const hornTip = hornBase.clone().add(v(0, 0.13, -0.08));
  g.add(seg(hornBase, hornBase.clone().lerp(hornTip, 0.6).add(v(0, 0, -0.02)), 0.028, 0.016, M(C.bone, 0.5), false));
  g.add(seg(hornBase.clone().lerp(hornTip, 0.6).add(v(0, 0, -0.02)), hornTip, 0.016, 0.002, M(C.bone, 0.5), false));
  for (const s of [-1, 1]) g.add(sph(0.012, mat('#ff3a1a', 0.4, 0, '#d01a0a'), H.clone().add(v(s * 0.038, 0.015, -0.098))));
  for (let i = 0; i < 13; i++) {
    const a = -1.3 + (i / 12) * 2.6;           // éventail d'avant en arrière
    const base = H.clone().add(v(0, 0.075, Math.sin(a) * 0.06 + 0.01));
    const tip = base.clone().add(v(0, Math.cos(a) * 0.16 + 0.04, Math.sin(a) * 0.14));
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.014, 1, 6), M(C.crest, 0.6));
    sp.position.copy(base.clone().lerp(tip, 0.5)); sp.scale.set(1, base.distanceTo(tip), 0.35);
    sp.quaternion.setFromUnitVectors(v(0, 1, 0), tip.clone().sub(base).normalize()); g.add(sp);
  }
  // Arme
  if (gun) {
    // Mitrailleuse à canons multiples tenue à la hanche
    const w = new THREE.Group();
    w.add(box(0.1, 0.11, 0.3, metal(C.helm, 0.45), v(0, 0, 0)));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; w.add(seg(v(Math.cos(a) * 0.035, Math.sin(a) * 0.035, -0.12), v(Math.cos(a) * 0.035, Math.sin(a) * 0.035, -0.58), 0.011, 0.011, metal('#3a3836', 0.4), false)); }
    for (const z of [-0.24, -0.42, -0.56]) w.add(torus(0.05, 0.01, metal(C.brass), v(0, 0, z)));
    w.add(box(0.035, 0.12, 0.05, metal(C.brass), v(0.07, -0.05, 0.02)));
    w.add(seg(v(-0.06, 0.04, 0.1), v(-0.13, 0.16, 0.22), 0.02, 0.02, M(C.black, 0.6), false));
    w.position.copy(j.rHa).add(v(-0.07, 0.03, -0.04)); w.rotation.set(-0.08, 0.15, 0); g.add(w);
  } else {
    const w = buildWeapon('polearm').obj; w.scale.setScalar(1.3); w.position.copy(j.rHa); w.lookAt(j.lHa.clone().add(j.lHa.clone().sub(j.rHa))); g.add(w);
  }
  return finish(g) as THREE.Group;
}

/** Prêtre hérétique (TRC-1002) : mitre-heaume pointue, grandes cornes annelées, cuirasse de bronze, longue robe bleu-gris, bâton au pentacle inversé. */
export function buildHereticPriest(): THREE.Group {
  const g = new THREE.Group();
  const RB = M(C.robeBlue, 0.8), BZ = metal(C.bronze, 0.4), BZD = metal(C.bronzeDark, 0.5), MI = metal(C.mitre, 0.4);
  const j = J({
    pelvis: [0, 0.6, 0], chest: [0, 0.9, -0.01], neck: [0, 1.03, -0.02], head: [0, 1.12, -0.03],
    lSh: [-0.16, 0.99, 0], rSh: [0.16, 0.99, 0], lEl: [-0.27, 0.86, -0.08], rEl: [0.24, 0.94, -0.06], lHa: [-0.3, 0.78, -0.22], rHa: [0.22, 1.08, -0.12],
    lHip: [-0.08, 0.58, 0], rHip: [0.08, 0.58, 0], lKn: [-0.09, 0.34, -0.06], rKn: [0.1, 0.32, 0.06], lAn: [-0.1, 0.07, -0.08], rAn: [0.12, 0.07, 0.1],
  });
  body(g, j, { torso: BZ, upperArm: RB, foreArm: BZ, hand: M(C.flesh, 0.6), thigh: RB, shin: BZ, boot: BZD }, 1.12, { hands: 'none' });
  hand(g, j.lHa, j.lEl, M(C.flesh, 0.6), 'open', 1.1);
  hand(g, j.rHa, j.rEl, BZD, 'fist', 1.1);
  // Longue robe fendue devant
  g.add(pleated([[0.13, 0.7], [0.17, 0.5], [0.24, 0.2], [0.3, 0.04]], RB, { folds: 11, depth: 0.06, zScale: 0.9, seg: 56, phiStart: Math.PI + 0.32, phiLen: Math.PI * 2 - 0.64, backFlare: 0.15 }));
  // Bordure claire des pans
  for (const s of [-1, 1]) g.add(seg(v(s * 0.04, 0.68, -0.13), v(s * 0.1, 0.05, -0.29), 0.007, 0.007, M('#6a7a88', 0.7), false));
  // Cuirasse et grosses épaulières rondes
  g.add(sph(0.15, BZ, j.chest.clone().add(v(0, 0, -0.02)), 1.12, 1.0, 0.78));
  for (const s of [j.lSh, j.rSh]) { g.add(sph(0.085, BZ, s.clone().add(v(Math.sign(s.x) * 0.02, 0.03, 0)), 1.1, 0.8, 1.1)); g.add(sph(0.02, BZD, s.clone().add(v(Math.sign(s.x) * 0.05, 0.08, -0.04)))); }
  g.add(sph(0.035, BZD, j.chest.clone().add(v(0, 0.0, -0.13)), 1, 1, 0.5));                      // bossette centrale
  g.add(box(0.07, 0.05, 0.02, metal(C.brass), v(0, 0.7, -0.14)));                                  // médaillon à l'œil
  g.add(sph(0.014, mat('#c03018', 0.4), v(0, 0.7, -0.152)));                                    // œil rouge du médaillon
  // Chaînes en travers de la taille et cadenas
  for (let i = 0; i < 12; i++) g.add(torus(0.016, 0.004, metal(C.chain), v(-0.15 + i * 0.027, 0.66 - Math.sin(i / 11 * Math.PI) * 0.05, -0.13)).rotateY(i % 2 ? Math.PI / 2 : 0));
  g.add(box(0.03, 0.035, 0.015, metal(C.brass), v(0.02, 0.6, -0.14)));
  // Mitre-heaume : visière fermée, pointe haute, deux cornes annelées vers l'arrière
  const H = j.head;
  g.add(sph(0.08, MI, H, 1, 1.05, 1.05));
  const mit = new THREE.Mesh(new THREE.LatheGeometry([[0.08, 0], [0.085, 0.06], [0.06, 0.16], [0.001, 0.26]].map(([a, b]) => new THREE.Vector2(a, b)), 4), MI);
  mit.position.copy(H).add(v(0, 0.02, 0)); mit.rotation.y = Math.PI / 4; mit.scale.set(1, 1, 0.55); g.add(mit);
  g.add(box(0.1, 0.012, 0.012, M(C.black), H.clone().add(v(0, 0.0, -0.083))));
  g.add(box(0.012, 0.06, 0.012, M(C.black), H.clone().add(v(0, -0.03, -0.083))));
  for (const s of [-1, 1]) {
    const pts = [H.clone().add(v(s * 0.07, 0.02, 0.0)), H.clone().add(v(s * 0.16, 0.06, 0.06)), H.clone().add(v(s * 0.24, 0.13, 0.16)), H.clone().add(v(s * 0.28, 0.22, 0.26))];
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 24, 0.03, 10, false);
    const pos = geo.attributes.position, cen = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { const t = Math.floor(i / 11) / 24; const c = curve.getPointAt(Math.min(1, t)); cen.set(pos.getX(i), pos.getY(i), pos.getZ(i)).sub(c).multiplyScalar(1 - t * 0.92); pos.setXYZ(i, c.x + cen.x, c.y + cen.y, c.z + cen.z); }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, M(C.bone, 0.55)));
    for (let i = 1; i < 7; i++) { const t = i / 8; const rg = torus(0.03 * (1 - t * 0.9) + 0.003, 0.004, M('#a89c80', 0.6), curve.getPointAt(t)); rg.lookAt(curve.getPointAt(t).add(curve.getTangentAt(t))); g.add(rg); }
  }
  // Bâton surmonté du pentacle inversé (main droite à l'écran gauche)
  const top = j.rHa.clone().add(v(0.02, 0.5, -0.02)), bot = v(j.rHa.x + 0.0, 0.03, j.rHa.z + 0.04);
  g.add(seg(bot, top, 0.014, 0.014, metal('#2c2a28', 0.5), false));
  for (const y of [0.25, 0.55, 0.85]) g.add(torus(0.017, 0.005, metal(C.brass), bot.clone().lerp(top, y)).rotateX(Math.PI / 2));
  const star = new THREE.Group(); star.position.copy(top).add(v(0, 0.12, 0));
  const SR = 0.11, fireM = mat(C.fire, 0.4, 0.3, '#a02a08');
  const pts: V[] = []; for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + Math.PI + (i * 2 * Math.PI) / 5; pts.push(v(Math.cos(a) * SR, Math.sin(a) * SR, 0)); }
  for (let i = 0; i < 5; i++) star.add(seg(pts[i], pts[(i + 2) % 5], 0.011, 0.011, fireM, true));
  star.add(seg(v(0, -SR * 1.2, 0), v(0, -SR, 0), 0.014, 0.014, fireM, false));
  g.add(star);
  return finish(g) as THREE.Group;
}

/** Choriste (TRC-1004) : décapité ; du cou jaillit un candélabre de sang torsadé ; robe gris-vert, camail, croix, corde à nœud coulant ; tient une tête tranchée et un couteau. */
export function buildChorister(): THREE.Group {
  const g = new THREE.Group();
  const RG = M(C.robeGreen, 0.85), RGD = M('#3a4438', 0.85), SK = M(C.flesh, 0.6), BL = mat(C.blood, 0.3, 0.1), ROPE = M('#8a7450', 0.9);
  const j = J({
    pelvis: [0, 0.6, 0], chest: [0, 0.88, 0], neck: [0, 1.0, -0.01], head: [0, 1.06, -0.02],
    lSh: [-0.14, 0.96, 0], rSh: [0.14, 0.96, 0], lEl: [-0.17, 0.78, -0.06], rEl: [0.28, 0.98, -0.04], lHa: [-0.18, 0.6, -0.12], rHa: [0.42, 1.02, -0.06],
    lHip: [-0.07, 0.58, 0], rHip: [0.07, 0.58, 0], lKn: [-0.07, 0.33, -0.03], rKn: [0.07, 0.33, 0.02], lAn: [-0.07, 0.07, -0.04], rAn: [0.08, 0.07, 0.04],
  });
  body(g, j, { torso: RG, upperArm: RG, foreArm: RG, hand: SK, thigh: RG, shin: RG, boot: M(C.black, 0.7) }, 1.05, { feet: 'boot' });
  // Robe longue et camail à capuche rabattue
  g.add(pleated([[0.12, 0.72], [0.15, 0.5], [0.2, 0.2], [0.24, 0.03]], RG, { folds: 12, depth: 0.05, zScale: 0.85, seg: 56 }));
  g.add(pleated([[0.07, 1.0], [0.17, 0.92], [0.2, 0.8], [0.19, 0.74]], RGD, { folds: 10, depth: 0.06, zScale: 0.85, seg: 48 }));
  g.add(sph(0.08, RGD, v(0, 0.97, 0.08), 1.3, 0.7, 0.9)); // capuche rabattue dans le dos
  // Croix pectorale et cordelière à nœud coulant
  g.add(box(0.018, 0.07, 0.01, metal(C.brass), v(0, 0.86, -0.13))); g.add(box(0.05, 0.016, 0.01, metal(C.brass), v(0, 0.875, -0.13)));
  g.add(sph(0.012, metal(C.brass), v(0, 0.92, -0.125)));
  g.add(sc(torus(0.12, 0.011, ROPE, v(0, 0.66, 0)).rotateX(Math.PI / 2), 1, 0.8, 1));
  g.add(seg(v(0.03, 0.65, -0.1), v(0.05, 0.42, -0.13), 0.008, 0.008, ROPE, false));
  g.add(torus(0.03, 0.008, ROPE, v(0.05, 0.38, -0.13)));
  for (let i = 0; i < 3; i++) g.add(sph(0.012, ROPE, v(0.05, 0.43 - i * 0.012, -0.13)));
  // Bourses à la ceinture
  g.add(sph(0.035, M(C.leather), v(-0.1, 0.62, -0.1), 1, 1.2, 0.7));
  // Cou tranché : chandelier de sang torsadé (trois branches qui se recourbent)
  g.add(cylY(0.045, 0.04, 0.03, BL, v(0, 1.01, -0.01)));
  const branch = (pts: V[], r: number) => { const c = new THREE.CatmullRomCurve3(pts); g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 40, r, 8, false), BL)); for (let i = 0; i < 6; i++) g.add(sph(r * 1.15, BL, c.getPointAt(0.1 + i * 0.15))); g.add(sph(r * 1.3, BL, pts[pts.length - 1])); };
  branch([v(0, 1.01, -0.01), v(0.01, 1.08, -0.02), v(-0.02, 1.14, 0), v(0.015, 1.21, -0.01), v(0, 1.28, 0)], 0.018);
  branch([v(0, 1.06, -0.01), v(-0.05, 1.1, 0), v(-0.08, 1.17, -0.01), v(-0.06, 1.22, 0.0), v(-0.075, 1.25, 0)], 0.012);
  branch([v(0, 1.07, -0.01), v(0.05, 1.11, 0), v(0.08, 1.16, 0.0), v(0.07, 1.21, -0.01), v(0.09, 1.24, 0)], 0.012);
  for (const p of [v(-0.04, 1.12, 0), v(0.045, 1.13, 0)]) g.add(cone(0.008, 0.04, BL, p).rotateZ(p.x > 0 ? -0.8 : 0.8));
  // Tête tranchée tenue par les cheveux, bras tendu
  const hd = j.rHa.clone().add(v(0.0, -0.11, 0));
  g.add(seg(j.rHa, hd.clone().add(v(0, 0.05, 0)), 0.012, 0.02, M('#2a2018', 0.9), false));
  g.add(sph(0.055, SK, hd, 0.9, 1.15, 1));
  for (const s of [-1, 1]) g.add(sph(0.01, M('#2a1a18'), hd.clone().add(v(s * 0.02, 0.01, -0.05))));
  g.add(box(0.02, 0.02, 0.01, M('#3a1010'), hd.clone().add(v(0, -0.025, -0.052))));
  g.add(cone(0.035, 0.06, M('#2a2018', 0.9), hd.clone().add(v(0, 0.05, 0.0))));
  for (let i = 0; i < 3; i++) g.add(cone(0.008, 0.04 + i * 0.015, BL, hd.clone().add(v(-0.01 + i * 0.01, -0.07, 0))).rotateX(Math.PI));
  // Couteau sacrificiel dans l'autre main, lame vers le bas
  const knife = buildWeapon('knife').obj; knife.scale.setScalar(1.2); knife.position.copy(j.lHa); knife.rotation.set(Math.PI / 2 + 0.2, 0, 0); g.add(knife);
  return finish(g) as THREE.Group;
}

/** Misérable : esclave décharné, cagoule de toile, barbelés, gourdin de fortune. */
export function buildWretch(seed = 'wretch'): THREE.Group {
  const g = new THREE.Group();
  const SK = M('#b8a28c', 0.65), RAG = M('#5a4a3a', 0.9), SACK = M('#8a7658', 0.95), IRON = metal('#4a4741', 0.6);
  const j = J({
    pelvis: [0, 0.52, 0.02], chest: [0, 0.76, -0.05], neck: [0, 0.88, -0.1], head: [0, 0.95, -0.14],
    lSh: [-0.12, 0.84, -0.04], rSh: [0.12, 0.84, -0.04], lEl: [-0.17, 0.66, -0.1], rEl: [0.18, 0.86, 0.02], lHa: [-0.13, 0.52, -0.2], rHa: [0.14, 1.04, -0.04],
    lHip: [-0.06, 0.5, 0.02], rHip: [0.06, 0.5, 0.02], lKn: [-0.08, 0.28, -0.08], rKn: [0.08, 0.28, 0.06], lAn: [-0.08, 0.06, -0.06], rAn: [0.09, 0.06, 0.1],
  });
  body(g, j, { torso: SK, upperArm: SK, foreArm: SK, hand: SK, thigh: SK, shin: SK, boot: SK }, 0.82, { feet: 'bare' });
  // Côtes saillantes
  for (let i = 0; i < 4; i++) g.add(sc(torus(0.085 - i * 0.004, 0.005, SK, j.chest.clone().add(v(0, 0.04 - i * 0.03, 0))).rotateX(Math.PI / 2 - 0.3), 1, 0.7, 1));
  // Pagne en lambeaux
  g.add(pleated([[0.09, 0.56], [0.11, 0.46], [0.12, 0.36]], RAG, { folds: 7, depth: 0.08, zScale: 0.85, seg: 28 }));
  // Cagoule de toile serrée par une corde, trous pour les yeux
  g.add(sph(0.07, SACK, j.head, 1, 1.15, 1));
  g.add(cone(0.035, 0.06, SACK, j.head.clone().add(v(0.01, 0.09, 0.01))).rotateZ(-0.4));
  g.add(torus(0.05, 0.007, M('#6d5a3c'), j.head.clone().add(v(0, -0.055, 0))).rotateX(Math.PI / 2));
  for (const s of [-1, 1]) g.add(sph(0.013, M(C.black), j.head.clone().add(v(s * 0.025, 0.01, -0.066))));
  // Barbelé autour du torse et du bras, collier de fer
  const r = rng(seed);
  for (const [c, rad] of [[j.chest, 0.1], [j.lEl.clone().lerp(j.lHa, 0.4), 0.04]] as [V, number][]) {
    const pts: V[] = []; for (let i = 0; i <= 50; i++) { const a = (i / 50) * Math.PI * 4; pts.push(c.clone().add(v(Math.cos(a) * rad, (i / 50 - 0.5) * 0.1, Math.sin(a) * rad * 0.8))); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 100, 0.004, 4, false), IRON));
    for (let i = 0; i < 10; i++) { const p = pts[Math.floor(r() * pts.length)]; g.add(cone(0.004, 0.025, IRON, p).rotateZ(r() * 3)); }
  }
  g.add(torus(0.045, 0.012, IRON, j.neck.clone().add(v(0, 0, 0))).rotateX(Math.PI / 2));
  // Gourdin clouté levé
  const club = buildWeapon('club').obj; club.scale.setScalar(1.15); club.position.copy(j.rHa); club.rotation.set(-2.4, 0, 0.2); g.add(club);
  return finish(g) as THREE.Group;
}

/** Loup de guerre (TRC-1008) : bête rampante aux membres écorchés, crinière gris-bleu, tête-cisaille de métal rouge reliée par des tuyaux, plaques au pentacle. */
export function buildWarWolf(): THREE.Group {
  const g = new THREE.Group();
  const SK = M(C.wolfSkin, 0.55), FU = M(C.wolfFur, 0.95), WM = metal(C.wolfMetal, 0.45), PL = metal('#5a4a3e', 0.5), CL = mat(C.claw, 0.35, 0.4), HO = M('#1e2226', 0.5);
  // Corps : épaules hautes et massives, croupe basse, posture d'affût
  const shoulder = v(0, 0.78, -0.25), mid = v(0, 0.66, 0.15), hips = v(0, 0.58, 0.5);
  g.add(sph(0.26, SK, shoulder, 1.05, 0.9, 1.1));
  g.add(sph(0.22, SK, mid, 1.0, 0.85, 1.2));
  g.add(sph(0.2, SK, hips, 1.05, 0.9, 1.0));
  // Muscles dorsaux et côtes
  for (let i = 0; i < 5; i++) g.add(torus(0.21 - i * 0.004, 0.012, M('#6a3026', 0.6), mid.clone().add(v(0, -0.02, -0.18 + i * 0.08))));
  // Crinière ébouriffée sur les épaules et l'échine
  fur(g, shoulder.clone().add(v(0, 0.18, 0.02)), 0.22, 70, FU, v(0, 0.6, 0.8), 0.17, 'mane');
  fur(g, mid.clone().add(v(0, 0.15, 0)), 0.16, 40, FU, v(0, 0.5, 1), 0.13, 'back');
  fur(g, hips.clone().add(v(0, 0.12, 0.08)), 0.14, 30, FU, v(0, 0.2, 1), 0.12, 'rump');
  // Plaques d'armure gravées du pentacle sur l'épaule et la cuisse
  sigilPlate(g, shoulder.clone().add(v(0.24, 0.02, 0.0)), 0.16, 0.2, PL, M(C.black), Math.PI / 2, 0.15);
  sigilPlate(g, shoulder.clone().add(v(-0.24, 0.02, 0.0)), 0.16, 0.2, PL, M(C.black), -Math.PI / 2, 0.15);
  sigilPlate(g, hips.clone().add(v(0.2, -0.04, 0.05)), 0.15, 0.18, PL, M(C.black), Math.PI / 2, -0.1);
  sigilPlate(g, hips.clone().add(v(-0.2, -0.04, 0.05)), 0.15, 0.18, PL, M(C.black), -Math.PI / 2, -0.1);
  // Brassards de cuir sur les avant-bras
  // Pattes avant : longues, tendues vers l'avant, griffes rouges
  const legs: [V, V, V, number][] = [
    [shoulder.clone().add(v(-0.2, -0.08, -0.05)), v(-0.27, 0.42, -0.45), v(-0.25, 0.06, -0.62), 1],
    [shoulder.clone().add(v(0.2, -0.08, -0.05)), v(0.3, 0.5, -0.36), v(0.26, 0.24, -0.58), 1],
    [hips.clone().add(v(-0.16, -0.08, 0.02)), v(-0.24, 0.24, 0.3), v(-0.22, 0.06, 0.62), 0],
    [hips.clone().add(v(0.16, -0.08, 0.02)), v(0.24, 0.26, 0.36), v(0.22, 0.06, 0.66), 0],
  ];
  for (const [a, k, f, front] of legs) {
    g.add(seg(a, k, 0.1, 0.07, SK)); g.add(seg(k, f, 0.065, 0.045, SK));
    if (front) { g.add(look(cylY(0.075, 0.07, 0.12, M(C.leather, 0.7), k.clone().lerp(f, 0.35), 14), f)); }
    // Main griffue : quatre doigts aux griffes rouges
    for (let i = 0; i < 4; i++) {
      const b = f.clone().add(v((i - 1.5) * 0.04, 0, -0.02));
      const t = b.clone().add(v((i - 1.5) * 0.02, -0.04, -0.09));
      g.add(seg(b, t, 0.018, 0.012, SK, false));
      g.add(seg(t, t.clone().add(v(0, -0.03, -0.05)), 0.012, 0.002, CL, false));
    }
    if (!front) g.add(cone(0.03, 0.12, CL, f.clone().add(v(0, 0.12, 0.08))).rotateX(0.8)); // ergot
  }
  // Cou et tête-cisaille : long bec de métal rouge, mâchoire dentée, crochet au bout
  const neckB = shoulder.clone().add(v(0, 0.04, -0.2)), headB = v(0, 0.86, -0.62);
  g.add(seg(neckB, headB, 0.16, 0.12, SK, false));
  const beak = new THREE.Group(); beak.position.copy(headB); beak.rotation.x = 0.08;
  // Mâchoire supérieure : lame effilée
  const up = new THREE.Mesh(new THREE.LatheGeometry([[0.001, 0], [0.13, 0.05], [0.13, 0.25], [0.09, 0.5], [0.04, 0.75], [0.001, 0.9]].map(([a, b]) => new THREE.Vector2(a, b)), 16), WM);
  up.rotation.x = -Math.PI / 2; up.scale.set(1, 1, 0.55); up.position.set(0, 0.04, 0); beak.add(up);
  const lo = new THREE.Mesh(new THREE.LatheGeometry([[0.001, 0], [0.1, 0.05], [0.1, 0.25], [0.06, 0.5], [0.001, 0.68]].map(([a, b]) => new THREE.Vector2(a, b)), 14), WM);
  lo.rotation.x = -Math.PI / 2 + 0.28; lo.scale.set(1, 1, 0.45); lo.position.set(0, -0.06, 0.02); beak.add(lo);
  // Crochets aux pointes
  beak.add(cone(0.03, 0.12, WM, v(0, -0.02, -0.92)).rotateX(-Math.PI / 2 - 0.9));
  beak.add(cone(0.025, 0.1, WM, v(0, -0.2, -0.64)).rotateX(-Math.PI / 2 + 1.1));
  // Dents
  for (let i = 0; i < 9; i++) { beak.add(cone(0.012, 0.05, M(C.bone, 0.5), v(0, -0.02, -0.12 - i * 0.07)).rotateX(Math.PI)); beak.add(cone(0.01, 0.04, M(C.bone, 0.5), v(0, -0.07 - i * 0.012, -0.14 - i * 0.055))); }
  // Plaques rivetées à l'arrière du crâne, pentacle
  sigilPlate(beak, v(0.135, 0.02, 0.06), 0.12, 0.16, PL, M(C.black), Math.PI / 2);
  sigilPlate(beak, v(-0.135, 0.02, 0.06), 0.12, 0.16, PL, M(C.black), -Math.PI / 2);
  for (let i = 0; i < 6; i++) beak.add(sph(0.012, metal(C.brass), v(0.13 * (i % 2 ? 1 : -1), 0.08, -0.05 - Math.floor(i / 2) * 0.08)));
  g.add(beak);
  // Tuyaux noirs du crâne vers le poitrail
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) hose(g, headB.clone().add(v(s * (0.07 + i * 0.03), -0.08, -0.05)), shoulder.clone().add(v(s * (0.1 + i * 0.04), -0.1, -0.2)), HO, 0.018, 0.16 + i * 0.05);
  // Corne / pointe dorsale à l'arrière
  g.add(cone(0.04, 0.16, M(C.bone, 0.5), hips.clone().add(v(0, 0.2, 0.18))).rotateX(0.9));
  // Planche sous les pattes avant (comme sur le socle officiel)
  const plank = box(0.18, 0.05, 0.75, M('#6a5038', 0.95), v(-0.12, 0.08, -0.3)); plank.rotation.set(0.12, 0.25, 0.05); g.add(plank);
  g.scale.setScalar(0.9);
  return finish(g) as THREE.Group;
}
