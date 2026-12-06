// ---------------------------------------------------------------------------
// Figurines « héros » sculptées individuellement, d'après les sculptures
// officielles (photos de référence). Géométries lissées sur mesure : jupes
// plissées, capes déchirées, collerettes, etc.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { v, mat, STD, sph, box, cylY, cone, torus, seg, finish, rng, type V } from './kit';

// ------------------------------------------------------------ géométries
/**
 * Révolution lissée avec plis : profil [rayon, hauteur] de haut en bas,
 * plis qui s'accentuent vers le bas, évasement vers l'arrière (+Z) et sur un côté.
 */
export function pleated(profile: [number, number][], m: THREE.Material, o: { folds?: number; depth?: number; backFlare?: number; sideFlare?: number; zScale?: number; seg?: number; phiStart?: number; phiLen?: number } = {}) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, o.seg ?? 72, o.phiStart ?? 0, o.phiLen ?? Math.PI * 2);
  const pos = geo.attributes.position;
  const yTop = Math.max(...profile.map(p => p[1])), yBot = Math.min(...profile.map(p => p[1]));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = (yTop - y) / Math.max(1e-6, yTop - yBot); // 0 en haut, 1 en bas
    const a = Math.atan2(x, z);                       // 0 = arrière (+Z), ±π = devant
    let f = 1 + Math.sin(a * (o.folds ?? 14)) * (o.depth ?? 0.04) * t * t;
    f *= 1 + (o.backFlare ?? 0) * Math.max(0, Math.cos(a)) * t;
    const side = (o.sideFlare ?? 0) * Math.sin(a) * t * t;
    pos.setXYZ(i, x * f + side * 0.6, y, z * f * (o.zScale ?? 1));
  }
  geo.computeVertexNormals();
  const me = new THREE.Mesh(geo, m);
  (m as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  return me;
}

/** Collerette plissée (fraise) : anneau épais ondulé. */
function ruff(r: number, h: number, m: THREE.Material, p: V) {
  const geo = new THREE.CylinderGeometry(r, r * 0.9, h, 96, 3, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), a = Math.atan2(x, z);
    const f = 1 + Math.abs(Math.sin(a * 22)) * 0.16;
    pos.setX(i, x * f); pos.setZ(i, z * f);
  }
  geo.computeVertexNormals();
  const me = new THREE.Mesh(geo, m); me.position.copy(p); return me;
}

/**
 * Cape déchirée : nappe accrochée aux épaules (arc derrière le cou), qui
 * tombe en s'évasant et vole vers un côté ; bord bas en dents de scie.
 */
function tatteredCape(o: { top: number; bottom: number; rTop: number; rBot: number; arc: number; sweepX: number; sweepZ: number; seed: string }, m: THREE.Material) {
  const W = 40, H = 26;
  const geo = new THREE.PlaneGeometry(1, 1, W, H);
  const pos = geo.attributes.position;
  const r = rng(o.seed);
  const jag: number[] = []; for (let i = 0; i <= W; i++) jag.push(i % 2 ? 0.06 + r() * 0.18 : r() * 0.04);
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5, vv = 0.5 - pos.getY(i);       // u 0..1 en travers, v 0..1 de haut en bas
    const col = Math.round(u * W);
    const t = vv;
    const a = (u - 0.5) * o.arc * (1 + t * 0.5);               // autour du dos
    const rad = o.rTop + (o.rBot - o.rTop) * Math.pow(t, 0.8);
    const wave = Math.sin(u * Math.PI * 7 + t * 2) * 0.03 * t;
    let x = Math.sin(a) * (rad + wave), z = Math.cos(a) * (rad + wave);
    let y = o.top + (o.bottom - o.top) * t;
    // Vole vers le côté et l'arrière, surtout en bas et du côté u→1
    const lift = t * t * (0.35 + 0.65 * u);
    x += o.sweepX * lift; z += o.sweepZ * lift;
    y += lift * 0.3;
    // Dents de scie en bas
    if (vv > 0.97) y += jag[col] * (0.6 + t);
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  (m as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  return new THREE.Mesh(geo, m);
}

/** Bande de cartouches le long d'une courbe. */
function ammoBelt(pts: V[], g: THREE.Group, belt: THREE.Material, brass: THREE.Material, n: number) {
  const curve = new THREE.CatmullRomCurve3(pts);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.012, 6, false), belt));
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = curve.getPointAt(t), tan = curve.getTangentAt(t);
    const out = new THREE.Vector3(0, 0, -1).cross(tan).normalize(); // perpendiculaire, dans le plan du torse
    const c = cylY(0.008, 0.009, 0.05, brass, p.clone().add(out.clone().multiplyScalar(0.012)), 8);
    c.quaternion.setFromUnitVectors(v(0, 1, 0), out.lengthSq() > 0.1 ? out : v(1, 0, 0));
    g.add(c);
    g.add(sph(0.007, brass, p.clone().add(out.clone().multiplyScalar(0.04))));
  }
}

// ------------------------------------------------------------ sorcière
/**
 * Sorcière artilleuse (Légions hérétiques) : silhouette haute, robe longue
 * plissée, corset ouvragé, fraise, masque à deux longues cornes, bande de
 * cartouches ; bras droit levé portant une bombe aérienne à ailettes nimbée
 * de feu vert ; cape déchirée qui vole vers la gauche.
 */
export function buildArtilleryWitch(): THREE.Group {
  const g = new THREE.Group();
  const robe = mat('#2a2230', 0.78), robeDark = mat('#1a1520', 0.85), lining = mat('#3a1a22', 0.8);
  const gold = mat('#b08a3a', 0.32, 0.9), steel = mat('#55524e', 0.4, 0.8), skin = mat('#c9b8a6', 0.6);
  const brass = mat('#a8813c', 0.35, 0.85), leather = mat('#2a1e16', 0.7);
  const fire = new THREE.MeshStandardMaterial({ color: '#7dff6a', emissive: '#3fd13a', emissiveIntensity: 1.6, transparent: true, opacity: 0.55, depthWrite: false, roughness: 0.5 });

  // --- Robe longue : bas plissé évasé vers l'arrière
  g.add(pleated([[0.1, 0.66], [0.12, 0.58], [0.16, 0.42], [0.22, 0.22], [0.28, 0.06], [0.3, 0.01]], robe, { folds: 13, depth: 0.07, backFlare: 0.35, sideFlare: -0.04, zScale: 0.9 }));
  // Tablier frontal ouvragé (panneau devant), bordé d'or
  const apron = pleated([[0.122, 0.62], [0.14, 0.45], [0.19, 0.24], [0.235, 0.07]], robeDark, { folds: 6, depth: 0.02, seg: 24, phiStart: Math.PI - 0.42, phiLen: 0.84, zScale: 0.92 });
  apron.position.z = -0.012; g.add(apron);
  for (const s of [-1, 1]) g.add(seg(v(s * 0.05, 0.62, -0.115), v(s * 0.095, 0.07, -0.225), 0.006, 0.006, gold, false));
  for (let i = 0; i < 4; i++) { const y = 0.5 - i * 0.12, z = -0.135 - i * 0.026, w = 0.03 + i * 0.012; for (const sx of [-1, 1]) g.add(seg(v(0, y - 0.03, z), v(sx * w, y + 0.02, z + 0.004), 0.004, 0.004, gold, false)); g.add(sph(0.01, gold, v(0, y - 0.035, z - 0.002), 1, 1.4, 0.5)); }
  // Bottes pointues sous l'ourlet
  for (const s of [-1, 1]) { const b = cone(0.03, 0.11, leather, v(s * 0.06, 0.025, -0.2), 8); b.rotation.x = -Math.PI / 2; b.scale.set(1, 1, 0.6); g.add(b); }

  // --- Corset ouvragé et ceinture
  g.add(pleated([[0.001, 0.62], [0.1, 0.62], [0.088, 0.7], [0.102, 0.82], [0.118, 0.9], [0.12, 0.95], [0.09, 1.0], [0.04, 1.03]], robeDark, { folds: 0, depth: 0, zScale: 0.74, seg: 48 }));
  const beltRing = torus(0.101, 0.013, gold, v(0, 0.645, 0)); beltRing.rotation.x = Math.PI / 2; beltRing.scale.set(1, 0.78, 1); g.add(beltRing);
  g.add(box(0.05, 0.05, 0.015, gold, v(0, 0.645, -0.08)));
  // Plastron : pointe en V et filigrane d'or
  g.add(seg(v(-0.085, 0.93, -0.075), v(0, 0.66, -0.085), 0.006, 0.006, gold, false));
  g.add(seg(v(0.085, 0.93, -0.075), v(0, 0.66, -0.085), 0.006, 0.006, gold, false));
  for (let i = 0; i < 4; i++) g.add(sph(0.011, gold, v(0, 0.88 - i * 0.055, -0.088 + i * 0.002), 1, 1, 0.5));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.add(seg(v(s * 0.02, 0.86 - i * 0.06, -0.088), v(s * 0.06, 0.82 - i * 0.06, -0.083), 0.004, 0.003, gold, false));
  // Basques ouvragées sur les hanches
  for (const s of [-1, 1]) { const t = box(0.07, 0.12, 0.012, robeDark, v(s * 0.1, 0.57, -0.06)); t.rotation.set(0.15, s * 0.6, s * 0.1); g.add(t); g.add(box(0.072, 0.008, 0.014, gold, v(s * 0.1, 0.51, -0.068)).rotateY(s * 0.6)); }

  // --- Bande de cartouches : épaule gauche → hanche droite, puis pend le long de la jambe
  ammoBelt([v(-0.095, 0.99, -0.02), v(-0.06, 0.92, -0.09), v(0.03, 0.8, -0.095), v(0.1, 0.68, -0.085), v(0.135, 0.6, -0.05), v(0.15, 0.48, -0.06), v(0.17, 0.34, -0.08)], g, leather, brass, 26);

  // --- Fraise et tête
  g.add(ruff(0.1, 0.07, mat('#4a4450', 0.75), v(0, 1.035, 0)));
  g.add(torus(0.1, 0.006, gold, v(0, 1.0, 0)).rotateX(Math.PI / 2));
  g.add(cylY(0.03, 0.035, 0.06, skin, v(0, 1.07, 0)));
  const head = v(0, 1.14, -0.005);
  // Masque lisse doré, allongé, avec deux fentes
  g.add(sph(0.05, mat('#8a6a2a', 0.35, 0.85), head.clone().add(v(0, -0.005, -0.012)), 0.9, 1.25, 1));
  for (const s of [-1, 1]) g.add(box(0.026, 0.008, 0.01, STD.dark(), head.clone().add(v(s * 0.022, 0.012, -0.055))).rotateZ(s * 0.25));
  g.add(box(0.004, 0.05, 0.008, STD.dark(), head.clone().add(v(0, -0.03, -0.057))));
  // Coiffe-capuche et deux grandes cornes en V
  g.add(pleated([[0.001, 0.12], [0.055, 0.11], [0.075, 0.06], [0.078, -0.02], [0.07, -0.09]], robeDark, { folds: 0, depth: 0, seg: 32, phiStart: Math.PI + 0.6, phiLen: Math.PI * 2 - 1.2 }).translateX(head.x).translateY(head.y).translateZ(head.z + 0.008));
  for (const s of [-1, 1]) {
    const base = head.clone().add(v(s * 0.035, 0.07, 0.01));
    const tip = base.clone().add(v(s * 0.11, 0.26, 0.03));
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.036, 1, 20), robeDark);
    horn.position.copy(base.clone().lerp(tip, 0.5)); horn.scale.set(1, base.distanceTo(tip), 0.7);
    horn.quaternion.setFromUnitVectors(v(0, 1, 0), tip.clone().sub(base).normalize()); g.add(horn);
    g.add(torus(0.026, 0.004, gold, base.clone().lerp(tip, 0.12)).rotateX(Math.PI / 2).rotateY(s * 0.4));
  }

  // --- Bras
  const rS = v(0.115, 0.965, 0.0), lS = v(-0.115, 0.965, 0.0);
  const rE = v(0.135, 1.16, -0.015), rH = v(0.12, 1.36, -0.02);           // bras droit levé
  const lE = v(-0.2, 0.8, -0.02), lH = v(-0.24, 0.64, -0.06);             // bras gauche tient la cape
  for (const [s, e, h] of [[rS, rE, rH], [lS, lE, lH]] as [V, V, V][]) {
    g.add(sph(0.042, robeDark, s, 1, 0.9, 1));
    g.add(seg(s, e, 0.032, 0.027, robe));
    g.add(seg(e, h, 0.027, 0.02, robe));
    const cuff = torus(0.026, 0.006, gold, e.clone().lerp(h, 0.85)); cuff.lookAt(h); g.add(cuff);
  }
  // Mains
  g.add(sph(0.025, skin, rH.clone().add(v(0, 0.012, 0)), 1.1, 0.7, 1.1));
  for (let i = 0; i < 4; i++) g.add(seg(rH.clone().add(v(-0.02 + i * 0.013, 0.015, -0.012)), rH.clone().add(v(-0.024 + i * 0.016, 0.05, -0.022)), 0.006, 0.005, skin, false));
  g.add(sph(0.022, skin, lH));

  // --- Bombe aérienne posée sur la paume, nez en bas
  const bombY = rH.y + 0.05;
  const bomb = new THREE.Group();
  bomb.add(new THREE.Mesh(new THREE.LatheGeometry([[0.001, 0], [0.04, 0.025], [0.08, 0.09], [0.1, 0.17], [0.102, 0.36], [0.09, 0.47], [0.055, 0.56], [0.035, 0.6]].map(([r, y]) => new THREE.Vector2(r, y)), 40), steel));
  bomb.add(torus(0.1, 0.009, gold, v(0, 0.18, 0)).rotateX(Math.PI / 2));
  bomb.add(torus(0.1, 0.009, gold, v(0, 0.35, 0)).rotateX(Math.PI / 2));
  // Ailettes en croix et cadre carré
  for (let i = 0; i < 4; i++) { const f = box(0.005, 0.18, 0.13, steel, v(0, 0.66, 0)); f.rotation.y = (i * Math.PI) / 2; f.translateZ(0.06); bomb.add(f); }
  for (let i = 0; i < 4; i++) { const f = box(0.2, 0.06, 0.007, steel, v(0, 0.72, 0)); f.rotation.y = (i * Math.PI) / 2; f.translateZ(0.1); bomb.add(f); }
  // Sigle doré (flèche inversée) gravé sur le corps
  bomb.add(box(0.009, 0.11, 0.006, gold, v(0, 0.27, -0.102)));
  bomb.add(seg(v(0, 0.215, -0.102), v(-0.035, 0.26, -0.1), 0.005, 0.005, gold, false));
  bomb.add(seg(v(0, 0.215, -0.102), v(0.035, 0.26, -0.1), 0.005, 0.005, gold, false));
  bomb.add(box(0.06, 0.007, 0.006, gold, v(0, 0.31, -0.101)));
  bomb.position.set(rH.x - 0.005, bombY, rH.z);
  bomb.rotation.z = -0.04;
  g.add(bomb);
  // Feu ensorcelé vert qui lèche la bombe
  const fr = rng('witchfire');
  fire.opacity = 0.32;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, rr = 0.075;
    const f = cone(0.05 + fr() * 0.02, 0.22 + fr() * 0.18, fire, v(bomb.position.x + Math.cos(a) * rr, bombY + 0.12 + fr() * 0.1, rH.z + Math.sin(a) * rr), 14);
    f.rotation.z = -Math.cos(a) * 0.15; f.rotation.x = Math.sin(a) * 0.15; g.add(f);
  }
  const aura = sph(0.125, fire, v(bomb.position.x, bombY + 0.2, rH.z), 1, 1.7, 1); g.add(aura);
  const glow = new THREE.PointLight('#5fe04a', 0.6, 1.2); glow.position.set(rH.x, bombY + 0.15, rH.z - 0.1); g.add(glow);

  // --- Cape déchirée : accrochée aux épaules, vole du côté du bras levé (+X) et vers l'arrière
  g.add(tatteredCape({ top: 1.0, bottom: 0.08, rTop: 0.12, rBot: 0.4, arc: Math.PI * 1.2, sweepX: 0.55, sweepZ: 0.32, seed: 'witch' }, robe));
  const inner = tatteredCape({ top: 0.99, bottom: 0.1, rTop: 0.112, rBot: 0.385, arc: Math.PI * 1.17, sweepX: 0.53, sweepZ: 0.3, seed: 'witch' }, lining);
  g.add(inner);
  // Le pan gauche de la cape, retenu par la main
  g.add(seg(lH, lH.clone().add(v(-0.06, -0.12, 0.08)), 0.02, 0.035, robe, false));

  // --- Socle de gravats
  const rubble = mat('#6a655c', 0.95), rr = rng('rubble');
  for (let i = 0; i < 9; i++) {
    const a = rr() * Math.PI * 2, d = 0.15 + rr() * 0.28;
    const s = 0.04 + rr() * 0.07;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rubble);
    st.position.set(Math.cos(a) * d, s * 0.35, Math.sin(a) * d); st.rotation.set(rr() * 3, rr() * 3, rr() * 3); st.scale.y = 0.55; g.add(st);
  }
  g.add(box(0.16, 0.03, 0.08, rubble, v(0.18, 0.02, 0.1)).rotateY(0.6));

  return finish(g) as THREE.Group;
}
