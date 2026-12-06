// Rendu 3D procédural des décors. La géométrie de ligne de vue (game/terrain.ts)
// est calculée à part ; ici on cherche seulement à ce que ce soit lisible et beau.
// Les tranchées et cratères sont creusés dans le sol (voir ground.ts) : ici on
// n'ajoute que leur habillage (coffrage, caillebotis, sacs de sable, flaques…).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TerrainPiece, Vol } from '../game/terrain';
import { TERRAIN, seeded, volumes } from '../game/terrain';
import { TRENCH_DEPTH, trenchHalf, trenchLen, craterProfile } from './ground';
import { loadDecor } from './decorModels';

const mat = (color: string, roughness = 0.9, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const M = {
  stone: mat('#7d7468'), stoneDark: mat('#5a5249'), brick: mat('#8a5440'), plaster: mat('#a39886'),
  mortar: mat('#3b342d', 1), sand: mat('#9a8761'), sandDark: mat('#7b6a4a'), sandLight: mat('#ad9a72'),
  wood: mat('#5a4029'), woodDark: mat('#33251a'), woodGrey: mat('#6b6050'),
  mud: mat('#3e3125'), mudDark: mat('#2a2119'), water: new THREE.MeshStandardMaterial({ color: '#4a4c3c', roughness: 0.05, metalness: 0.25 }),
  iron: mat('#3d3a36', 0.6, 0.6), rust: mat('#6b412a', 0.75, 0.35), roof: mat('#3d2e28'), slate: mat('#46403d', 0.7),
  bone: mat('#c8bba0', 0.7), tile: mat('#6e5d4e'),
};

const Y = new THREE.Vector3(0, 1, 0);
type Rnd = () => number;

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
}
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = h / 2, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);

/** Instances d'une même forme (briques, planches, tuiles…), avec variation de teinte. */
class Inst {
  private items: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  private o = new THREE.Object3D();
  constructor(private geo: THREE.BufferGeometry, private m: THREE.Material) {}
  add(x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, shade = 1) {
    const o = this.o;
    o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.updateMatrix();
    this.items.push({ m: o.matrix.clone(), c: new THREE.Color(shade, shade, shade) });
  }
  build(): THREE.Object3D {
    if (!this.items.length) return new THREE.Group();
    const im = new THREE.InstancedMesh(this.geo, this.m, this.items.length);
    this.items.forEach((it, i) => { im.setMatrixAt(i, it.m); im.setColorAt(i, it.c); });
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    return im;
  }
}
const UNIT = new THREE.BoxGeometry(1, 1, 1);

/** Fusionne des géométries (déjà placées) en un seul maillage. */
function merged(geos: THREE.BufferGeometry[], m: THREE.Material) {
  if (!geos.length) return new THREE.Group();
  const g = mergeGeometries(geos.map(x => x.index ? x.toNonIndexed() : x));
  return mesh(g, m);
}
function placed(geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: [number, number, number] = [1, 1, 1]) {
  const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(...s); o.updateMatrix();
  return geo.clone().applyMatrix4(o.matrix);
}

/** Pierre irrégulière (icosaèdre bosselé). */
function rockGeo(s: number, rnd: Rnd) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(s, 1);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position as THREE.BufferAttribute;
  const k = [rnd() * 6, rnd() * 6, rnd() * 6];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.22 * Math.sin(x * 7 / s + k[0]) * Math.sin(y * 6 / s + k[1]) + 0.12 * Math.sin(z * 9 / s + k[2]);
    p.setXYZ(i, x * n, y * n * 0.7, z * n);
  }
  g.computeVertexNormals();
  return g;
}

/** Rangée de sacs de sable le long de l'axe x, sur `layers` couches. */
function sandbags(len: number, layers: number, depth = 0.9, rnd: Rnd = Math.random) {
  const g = new THREE.Group();
  const bag = new THREE.CapsuleGeometry(0.22, 0.45, 4, 12);
  bag.rotateZ(Math.PI / 2);
  bag.scale(1, 0.72, depth / 0.5 > 2 ? 1 : depth / 0.5);
  // Léger tassement : le dessous du sac est aplati
  const p = bag.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.08) p.setY(i, -0.08 - (p.getY(i) + 0.08) * 0.25);
  bag.computeVertexNormals();
  const lists: THREE.BufferGeometry[][] = [[], [], []];
  const per = Math.max(1, Math.floor(len / 0.82));
  for (let l = 0; l < layers; l++) {
    const off = l % 2 ? 0.41 : 0;
    for (let i = 0; i < per - (l % 2); i++) {
      for (const dz of depth > 0.6 ? [-0.2, 0.2] : [0]) {
        const s = 0.92 + rnd() * 0.16;
        lists[Math.floor(rnd() * 3)].push(placed(bag, -len / 2 + 0.41 + off + i * 0.82 + (rnd() - 0.5) * 0.05, 0.12 + l * 0.27, dz + (rnd() - 0.5) * 0.06,
          (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.08, [s, 0.9 + rnd() * 0.2, s]));
      }
    }
  }
  [M.sand, M.sandDark, M.sandLight].forEach((m, i) => g.add(merged(lists[i], m)));
  return g;
}

/**
 * Maçonnerie : briques (ou moellons) pleine épaisseur posées le long du grand axe
 * d'un volume, avec un cœur en mortier et un sommet éventuellement déchiqueté.
 */
function masonry(v: Vol, rnd: Rnd, o: { m: THREE.Material; bw: number; bh: number; jag?: number; missing?: number; irregular?: boolean }) {
  const g = new THREE.Group();
  const alongX = v.hx >= v.hz;
  const L = 2 * (alongX ? v.hx : v.hz), T = 2 * (alongX ? v.hz : v.hx), H = v.y1 - v.y0;
  const jag = o.jag ?? 0, ph = rnd() * 10, gap = 0.028;
  const top = (s: number) => v.y1 - jag * Math.min(1, Math.max(0, 0.45 + 0.35 * Math.sin(s * 1.3 + ph) + 0.3 * Math.sin(s * 3.7 + ph * 1.7)));
  const core = Math.max(0.05, H - jag * 0.9);
  g.add(box(alongX ? L - 0.05 : T - 0.06, core, alongX ? T - 0.06 : L - 0.05, M.mortar, v.cx, v.y0 + core / 2, v.cz));
  const inst = new Inst(UNIT, o.m);
  const rows = Math.ceil(H / o.bh - 0.01);
  for (let r = 0; r < rows; r++) {
    const y0 = v.y0 + r * o.bh, bh = Math.min(o.bh, v.y1 - y0);
    if (bh < 0.04) continue;
    let s = -L / 2 - (r % 2 ? o.bw / 2 : 0);
    while (s < L / 2) {
      const w = o.irregular ? o.bw * (0.6 + rnd() * 0.8) : o.bw;
      const a = Math.max(s, -L / 2), b = Math.min(s + w, L / 2);
      s += w;
      const len = b - a - gap; if (len < 0.06) continue;
      const c = (a + b) / 2;
      if (y0 + bh * 0.6 > top(c)) continue;
      if (o.missing && r > 0 && rnd() < o.missing && Math.abs(c) < L / 2 - o.bw) continue;
      const dz = (rnd() - 0.5) * 0.02, th = T + (rnd() - 0.3) * 0.03, shade = 0.78 + rnd() * 0.4;
      const ry = (rnd() - 0.5) * 0.04;
      if (alongX) inst.add(v.cx + c, y0 + bh / 2, v.cz + dz, len, bh - gap, th, 0, ry, 0, shade);
      else inst.add(v.cx + dz, y0 + bh / 2, v.cz + c, th, bh - gap, len, 0, ry, 0, shade);
    }
  }
  g.add(inst.build());
  return g;
}

/** Parement de pierres taillées sur les quatre faces d'un bloc (bâtiments). */
function facade(w: number, h: number, d: number, rnd: Rnd, m: THREE.Material, bw = 0.55, bh = 0.32) {
  const inst = new Inst(UNIT, m);
  const faces: [number, number, number, boolean][] = [[0, d / 2, w, true], [0, -d / 2, w, true], [w / 2, 0, d, false], [-w / 2, 0, d, false]];
  for (const [fx, fz, len, alongX] of faces) {
    for (let r = 0; r * bh < h - 0.02; r++) {
      let s = -len / 2 - (r % 2 ? bw / 2 : 0);
      while (s < len / 2) {
        const ww = bw * (0.7 + rnd() * 0.6), a = Math.max(s, -len / 2), b = Math.min(s + ww, len / 2); s += ww;
        if (b - a < 0.1) continue;
        const c = (a + b) / 2, t = 0.05 + rnd() * 0.03, shade = 0.8 + rnd() * 0.35, hh = Math.min(bh, h - r * bh) - 0.03;
        if (alongX) inst.add(fx + c, r * bh + hh / 2 + 0.015, fz + Math.sign(fz) * t / 2, b - a - 0.03, hh, t, 0, 0, 0, shade);
        else inst.add(fx + Math.sign(fx) * t / 2, r * bh + hh / 2 + 0.015, fz + c, t, hh, b - a - 0.03, 0, 0, 0, shade);
      }
    }
  }
  return inst.build();
}

function rubble(rnd: Rnd, w: number, d: number, n: number, mats = [M.stone, M.stoneDark, M.brick], y = (_x: number, _z: number) => 0, maxS = 0.55) {
  const lists: THREE.BufferGeometry[][] = mats.map(() => []);
  for (let i = 0; i < n; i++) {
    const s = 0.1 + rnd() * rnd() * maxS;
    const x = (rnd() - 0.5) * w, z = (rnd() - 0.5) * d;
    lists[Math.floor(rnd() * mats.length)].push(placed(rockGeo(s, rnd), x, y(x, z) + s * 0.3, z, rnd() * 3, rnd() * 3, rnd() * 3));
  }
  const g = new THREE.Group();
  mats.forEach((m, i) => g.add(merged(lists[i], m)));
  return g;
}

/** Briques éparses au sol. */
function looseBricks(rnd: Rnd, w: number, d: number, n: number, m = M.brick) {
  const inst = new Inst(UNIT, m);
  for (let i = 0; i < n; i++) inst.add((rnd() - 0.5) * w, 0.06 + rnd() * 0.05, (rnd() - 0.5) * d, 0.34, 0.13, 0.17, rnd() * 0.5, rnd() * 3, rnd() * 0.5, 0.7 + rnd() * 0.4);
  return inst.build();
}

/** Planche ou poutre brisée posée en biais. */
function plank(rnd: Rnd, len: number, m: THREE.Material, x: number, y: number, z: number) {
  const b = box(len, 0.08, 0.2 + rnd() * 0.1, m, x, y, z);
  b.rotation.set((rnd() - 0.5) * 0.3, rnd() * 3, (rnd() - 0.5) * 0.5);
  return b;
}

function disc(r: number, m: THREE.Material, y = 0.01, rnd?: Rnd) {
  const geo = new THREE.CircleGeometry(r, 40);
  if (rnd) {
    const p = geo.attributes.position as THREE.BufferAttribute, k = rnd() * 6;
    for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), f = 1 + 0.18 * Math.sin(a * 3 + k) + 0.1 * Math.sin(a * 7 + k * 2); p.setXY(i, p.getX(i) * f, p.getY(i) * f); }
  }
  const o = new THREE.Mesh(geo, m);
  o.rotation.x = -Math.PI / 2; o.position.y = y; o.receiveShadow = true;
  return o;
}

/** Arbre mort : tronc et branches récursives, fusionnés. */
function deadTree(rnd: Rnd, x: number, z: number, h: number) {
  const geos: THREE.BufferGeometry[] = [];
  const q = new THREE.Quaternion();
  const seg = (a: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
    const geo = new THREE.CylinderGeometry(r * 0.55, r, len, depth > 1 ? 8 : 5, 2);
    q.setFromUnitVectors(Y, dir);
    const m = new THREE.Matrix4().compose(a.clone().addScaledVector(dir, len / 2), q, new THREE.Vector3(1, 1, 1));
    geos.push(geo.applyMatrix4(m));
    if (depth <= 0) return;
    const n = depth > 1 ? 3 + Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 2);
    for (let i = 0; i < n; i++) {
      const at = a.clone().addScaledVector(dir, len * (0.45 + rnd() * 0.5));
      const nd = dir.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.6, 0.35 + rnd() * 0.4, (rnd() - 0.5) * 1.6)).normalize();
      seg(at, nd, len * (0.45 + rnd() * 0.2), r * 0.5, depth - 1);
    }
  };
  seg(new THREE.Vector3(x, -0.1, z), new THREE.Vector3((rnd() - 0.5) * 0.25, 1, (rnd() - 0.5) * 0.25).normalize(), h * 0.75, 0.26, 2);
  // Racines
  for (let i = 0; i < 4; i++) {
    const a = rnd() * Math.PI * 2;
    const d = new THREE.Vector3(Math.cos(a), -0.35, Math.sin(a)).normalize();
    const geo = new THREE.CylinderGeometry(0.03, 0.12, 0.8, 5);
    q.setFromUnitVectors(Y, d);
    geos.push(geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.15, z).addScaledVector(d, 0.35), q, new THREE.Vector3(1, 1, 1))));
  }
  return merged(geos, M.woodDark);
}

/** Fil barbelé en accordéon : hélice tubulaire le long de x. */
function concertina(len: number, y: number, z: number, r: number, turns: number) {
  const pts: THREE.Vector3[] = [];
  const n = Math.max(60, Math.round(turns * 24));
  for (let i = 0; i <= n; i++) {
    const k = i / n, a = k * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(-len / 2 + k * len, y + Math.sin(a) * r, z + Math.cos(a) * r));
  }
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 0.014, 4, false);
  const o = new THREE.Mesh(tube, M.rust); o.castShadow = true;
  return o;
}

export function buildTerrain(t: TerrainPiece): THREE.Group {
  const g = new THREE.Group();
  const rnd = seeded(t.id);
  const W = t.w, D = t.d, def = TERRAIN[t.kind];
  switch (t.kind) {
    case 'mur': {
      for (const v of volumes(t)) g.add(masonry(v, rnd, { m: M.brick, bw: 0.4, bh: 0.17, jag: 0.7, missing: 0.03 }));
      g.add(rubble(rnd, W, D + 1.4, 14, [M.brick, M.stoneDark, M.mortar]));
      g.add(looseBricks(rnd, W, D + 1.6, 14));
      break;
    }
    case 'muret': {
      g.add(masonry({ cx: 0, cz: 0, hx: W / 2, hz: D / 2, y0: 0, y1: def.h - 0.1 }, rnd, { m: M.stone, bw: 0.5, bh: 0.26, irregular: true }));
      // Chaperon de pierres plates
      const cap = new Inst(UNIT, M.stoneDark);
      for (let x = -W / 2; x < W / 2 - 0.05; x += 0.55) cap.add(x + 0.27, def.h - 0.05, 0, 0.52, 0.1, D + 0.1, 0, 0, (rnd() - 0.5) * 0.04, 0.85 + rnd() * 0.3);
      g.add(cap.build());
      g.add(rubble(rnd, W, D + 0.8, 5, [M.stone, M.stoneDark]));
      break;
    }
    case 'sacs': {
      g.add(sandbags(W, 3, D, rnd));
      for (let i = 0; i < 2; i++) g.add(plank(rnd, 1.2, M.wood, (rnd() - 0.5) * W, 0.05, D / 2 + 0.3));
      break;
    }
    case 'barbeles': {
      const posts = Math.max(3, Math.round(W / 1.5));
      const stakes: THREE.BufferGeometry[] = [];
      const stake = new THREE.CylinderGeometry(0.035, 0.05, 1.35, 6);
      for (let i = 0; i < posts; i++) {
        const x = -W / 2 + 0.15 + (i / (posts - 1)) * (W - 0.3);
        // Chevaux de frise : piquets croisés en X et traverse
        for (const s of [-1, 1]) stakes.push(placed(stake, x, 0.5, 0, s * 0.62, (rnd() - 0.5) * 0.15, 0));
      }
      stakes.push(placed(new THREE.CylinderGeometry(0.04, 0.04, W, 6), 0, 0.5, 0, 0, 0, Math.PI / 2));
      g.add(merged(stakes, M.woodDark));
      const turns = W * 2.2;
      g.add(concertina(W, 0.26, -0.3, 0.24, turns), concertina(W, 0.26, 0.3, 0.24, turns), concertina(W, 0.68, 0, 0.24, turns));
      // Ardillons
      const barbs = new Inst(new THREE.BoxGeometry(0.1, 0.012, 0.012), M.rust);
      for (let i = 0; i < W * 14; i++) {
        const k = rnd(), a = rnd() * Math.PI * 2, row = Math.floor(rnd() * 3);
        const [cy, cz] = [[0.26, -0.3], [0.26, 0.3], [0.68, 0]][row];
        barbs.add(-W / 2 + k * W, cy + Math.sin(a) * 0.24, cz + Math.cos(a) * 0.24, 1, 1, 1, rnd() * 3, rnd() * 3, rnd() * 3);
      }
      g.add(barbs.build());
      break;
    }
    case 'cratere': {
      // Le cratère est creusé dans le sol ; on y ajoute flaque, mottes et éclats.
      const bottom = craterProfile(0) + 0.06;
      g.add(disc(W * 0.17, M.water, bottom, rnd));
      const seed = seeded(t.id)() * 100;
      const yAt = (x: number, z: number) => craterProfile(Math.hypot(x / (W / 2), z / (D / 2)), Math.atan2(z, x), seed);
      const clods: THREE.BufferGeometry[] = [], stones: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 16; i++) {
        const a = rnd() * Math.PI * 2, q = 0.7 + rnd() * 0.35, x = Math.cos(a) * q * W / 2, z = Math.sin(a) * q * D / 2, s = 0.1 + rnd() * 0.22;
        (i % 3 ? clods : stones).push(placed(rockGeo(s, rnd), x, yAt(x, z) + s * 0.2, z, rnd() * 3, rnd() * 3, rnd() * 3));
      }
      g.add(merged(clods, M.mud), merged(stones, M.stoneDark));
      for (let i = 0; i < 3; i++) {
        const a = rnd() * Math.PI * 2, q = 0.5 + rnd() * 0.25, x = Math.cos(a) * q * W / 2, z = Math.sin(a) * q * D / 2;
        const s = mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.9 + rnd() * 0.5, 5), M.woodDark, x, yAt(x, z) + 0.3, z);
        s.rotation.set((rnd() - 0.5) * 0.9, 0, (rnd() - 0.5) * 0.9); g.add(s);
      }
      break;
    }
    case 'decombres': {
      // Terrain difficile où l'on peut s'arrêter : des gravats bas et épars, pas de gros bloc.
      g.add(rubble(rnd, W * 0.9, D * 0.85, 34, undefined, undefined, 0.3));
      g.add(looseBricks(rnd, W * 0.9, D * 0.9, 24));
      for (let i = 0; i < 4; i++) g.add(plank(rnd, 1.2 + rnd() * 0.8, i % 2 ? M.woodDark : M.woodGrey, (rnd() - 0.5) * W * 0.7, 0.3 + rnd() * 0.2, (rnd() - 0.5) * D * 0.7));
      // Roue de chariot brisée
      const wheel = mesh(new THREE.TorusGeometry(0.45, 0.05, 6, 20, Math.PI * 1.5), M.woodDark, (rnd() - 0.5) * W * 0.5, 0.08, (rnd() - 0.5) * D * 0.5);
      wheel.rotation.x = Math.PI / 2 + 0.15; g.add(wheel);
      break;
    }
    case 'bois': {
      g.add(disc(1, M.mudDark, 0.008, rnd)).children.at(-1)!.scale.set(W / 2, D / 2, 1);
      for (const v of volumes(t)) g.add(deadTree(rnd, v.cx, v.cz, v.y1));
      g.add(rubble(rnd, W * 0.8, D * 0.8, 10, [M.woodDark, M.mud]));
      // Tronc abattu
      const log = mesh(new THREE.CylinderGeometry(0.16, 0.2, W * 0.4, 8), M.woodDark, (rnd() - 0.5) * W * 0.4, 0.18, (rnd() - 0.5) * D * 0.4);
      log.rotation.set(0, rnd() * 3, Math.PI / 2); g.add(log);
      break;
    }
    case 'ruine':
    case 'ruine-angle': {
      for (const v of volumes(t)) {
        const topWall = v.y0 === 0 && v.y1 >= def.h * 0.7;
        g.add(masonry(v, rnd, { m: M.brick, bw: 0.4, bh: 0.17, jag: topWall ? 0.9 : 0, missing: 0.04 }));
        // Enduit écaillé sur une partie des murs
        const alongX = v.hx >= v.hz;
        for (let i = 0; i < 2 && topWall; i++) {
          const L = 2 * (alongX ? v.hx : v.hz), pw = L * (0.25 + rnd() * 0.3), ph = 0.6 + rnd() * 0.9, c = (rnd() - 0.5) * (L - pw);
          for (const s of [-1, 1]) {
            const off = (alongX ? v.hz : v.hx) + 0.012;
            g.add(alongX ? box(pw, ph, 0.025, M.plaster, v.cx + c, 0.3 + rnd() * 0.5 + ph / 2, v.cz + s * off)
                         : box(0.025, ph, pw, M.plaster, v.cx + s * off, 0.3 + rnd() * 0.5 + ph / 2, v.cz + c));
          }
        }
      }
      // Sol carrelé, quelques dalles manquantes ou soulevées
      const tiles = new Inst(UNIT, M.tile);
      for (let x = -W / 2 + 0.45; x < W / 2 - 0.3; x += 0.5) for (let z = -D / 2 + 0.45; z < D / 2 - 0.3; z += 0.5) {
        if (rnd() < 0.12) continue;
        const lift = rnd() < 0.1;
        tiles.add(x, lift ? 0.07 : 0.03, z, 0.46, 0.06, 0.46, lift ? (rnd() - 0.5) * 0.4 : 0, (rnd() - 0.5) * 0.06, lift ? (rnd() - 0.5) * 0.4 : 0, 0.75 + rnd() * 0.4);
      }
      g.add(tiles.build());
      g.add(rubble(rnd, W * 0.8, D * 0.8, t.kind === 'ruine' ? 26 : 14, [M.brick, M.stoneDark, M.mortar]));
      g.add(looseBricks(rnd, W * 0.9, D * 0.9, t.kind === 'ruine' ? 20 : 10));
      // Poutres effondrées
      // (couchée au sol : un décor qui ne compte pas dans la ligne de vue ne doit pas la masquer)
      const beam = box(W * 0.7, 0.22, 0.22, M.wood, 0, 0.2, 0);
      beam.rotation.set(0, rnd() * 0.8, 0.06);
      g.add(beam);
      g.add(plank(rnd, 1.5, M.woodGrey, (rnd() - 0.5) * W * 0.5, 0.15, (rnd() - 0.5) * D * 0.5));
      break;
    }
    case 'batiment': {
      const h = def.h;
      g.add(box(W - 0.08, h, D - 0.08, M.mortar));
      g.add(facade(W - 0.08, h, D - 0.08, rnd, M.stone));
      // Chaînages d'angle
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (let y = 0; y < h - 0.1; y += 0.5) g.add(box(0.3, 0.24, 0.3, M.stoneDark, x * (W / 2 - 0.08), y + 0.12, z * (D / 2 - 0.08)));
      // Toit à deux pans couvert d'ardoises
      const pitch = Math.atan2(D * 0.45, D / 2 + 0.2), slope = Math.hypot(D * 0.45, D / 2 + 0.2);
      for (const s of [-1, 1]) {
        const deck = box(W + 0.4, 0.08, slope, M.roof, 0, h + D * 0.225, s * (D / 4 + 0.1));
        deck.rotation.x = s * pitch; g.add(deck);
        const sl = new Inst(UNIT, M.slate);
        for (let r = 0; r < slope / 0.28 - 0.5; r++) for (let x = -W / 2 - 0.15 + (r % 2) * 0.17; x < W / 2 + 0.2; x += 0.34) {
          if (rnd() < 0.05) continue;
          const k = (r + 0.5) * 0.28, yy = h + D * 0.45 + 0.07 - Math.sin(pitch) * k, zz = s * Math.cos(pitch) * k;
          sl.add(x, yy, zz, 0.32, 0.03, 0.3, s * pitch, 0, (rnd() - 0.5) * 0.06, 0.8 + rnd() * 0.35);
        }
        g.add(sl.build());
      }
      g.add(box(W + 0.5, 0.12, 0.16, M.woodDark, 0, h + D * 0.45 + 0.02, 0));
      g.add(box(0.5, 1.2, 0.5, M.brick, W * 0.3, h + D * 0.45, -D * 0.1));
      // Fenêtres à meneaux et porte en planches
      for (const s of [-1, 1]) for (const x of [-W * 0.28, W * 0.28]) {
        const z = s * (D / 2 + 0.03);
        g.add(box(0.7, 0.9, 0.04, M.mudDark, x, h * 0.62, z));
        g.add(box(0.06, 0.9, 0.06, M.woodDark, x, h * 0.62, z + s * 0.02), box(0.7, 0.06, 0.06, M.woodDark, x, h * 0.62, z + s * 0.02));
        g.add(box(0.86, 0.1, 0.16, M.stoneDark, x, h * 0.62 - 0.5, z + s * 0.05));
      }
      for (let i = 0; i < 5; i++) g.add(box(0.17, 1.6, 0.05, i % 2 ? M.wood : M.woodDark, -0.36 + i * 0.18, 0.8, D / 2 + 0.05));
      g.add(box(1.1, 0.14, 0.12, M.stoneDark, 0, 1.67, D / 2 + 0.06));
      g.add(rubble(rnd, W + 1, D + 1, 10, [M.stone, M.stoneDark]));
      break;
    }
    case 'monument': {
      // Socle à degrés, calvaire et ossements
      g.add(box(W, 0.25, D, M.stoneDark), box(W * 0.82, 0.25, D * 0.82, M.stone, 0, 0.375), box(W * 0.62, 0.3, D * 0.62, M.stoneDark, 0, 0.65));
      const shape = new THREE.Shape();
      const a = 0.17, arm = 0.75, top = def.h - 0.8, cross = top - 0.6;
      shape.moveTo(-a, 0); shape.lineTo(a, 0); shape.lineTo(a, cross - a); shape.lineTo(arm, cross - a); shape.lineTo(arm, cross + a);
      shape.lineTo(a, cross + a); shape.lineTo(a, top); shape.lineTo(-a, top); shape.lineTo(-a, cross + a); shape.lineTo(-arm, cross + a);
      shape.lineTo(-arm, cross - a); shape.lineTo(-a, cross - a); shape.closePath();
      const cg = new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 });
      cg.translate(0, 0, -0.12);
      g.add(mesh(cg, M.stone, 0, 0.8, 0));
      const bones: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) {
        const sk = new THREE.SphereGeometry(0.13, 10, 8); sk.scale(1, 0.9, 1.15);
        bones.push(placed(sk, (rnd() - 0.5) * W * 0.6, 0.92, (rnd() - 0.5) * D * 0.6, 0, rnd() * 3, 0));
        bones.push(placed(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 5), (rnd() - 0.5) * W * 0.6, 0.83, (rnd() - 0.5) * D * 0.6, Math.PI / 2, rnd() * 3, 0));
      }
      g.add(merged(bones, M.bone));
      break;
    }
    case 'modele': {
      // Modèle importé, chargé en arrière-plan ; en attendant (ou s'il manque sur cet appareil) : un bloc.
      const ph = box(W, t.h ?? def.h, D, M.stoneDark);
      (ph.material as THREE.MeshStandardMaterial) = new THREE.MeshStandardMaterial({ color: '#5a5249', transparent: true, opacity: 0.45 });
      g.add(ph);
      if (t.model) void loadDecor(t.model).then(o => {
        if (!o) return;
        g.remove(ph);
        o.traverse(c => { c.userData.terrain = t.id; if ((c as THREE.Mesh).isMesh) c.layers.enable(2); });
        g.add(o);
      });
      break;
    }
    case 'tranchee': {
      // Tranchée creusée : coffrage de planches, étais, caillebotis au fond,
      // parapets de sacs de sable sur les deux lèvres, échelle et flaques.
      const a = trenchLen(t), b = trenchHalf(t), dep = TRENCH_DEPTH;
      const planks = new Inst(UNIT, M.wood), dark = new Inst(UNIT, M.woodDark);
      const ph = 0.17;
      for (const s of [-1, 1]) {
        for (let y = -dep; y < -0.02; y += ph) {
          for (let x = -a; x < a - 0.05;) {
            const len = Math.min(0.9 + rnd() * 0.9, a - x);
            planks.add(x + len / 2, y + ph / 2, s * (b + 0.03), len - 0.02, ph - 0.02, 0.05, (rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.02, 0.7 + rnd() * 0.5);
            x += len;
          }
        }
        for (let x = -a + 0.1; x <= a; x += 1.1 + rnd() * 0.3) dark.add(x, -dep / 2 + 0.12, s * (b - 0.02), 0.11, dep + 0.3, 0.11, 0, 0, (rnd() - 0.5) * 0.08, 0.8 + rnd() * 0.3);
        // Extrémités
        for (let y = -dep; y < -0.02; y += ph) planks.add(s * (a + 0.03), y + ph / 2, 0, 0.05, ph - 0.02, 2 * b, 0, 0, 0, 0.7 + rnd() * 0.5);
        // Étrésillons d'une paroi à l'autre
        for (let x = -a + 0.8; x < a - 0.5; x += 2.4 + rnd()) dark.add(x, -0.35, 0, 0.09, 0.09, 2 * b, 0, 0, 0, 0.9);
      }
      // Caillebotis
      for (const z of [-0.28, 0.28]) dark.add(0, -dep + 0.08, z * Math.min(1, b / 0.8), 2 * a - 0.2, 0.06, 0.07, 0, 0, 0, 0.8);
      for (let x = -a + 0.15; x < a - 0.1; x += 0.24) {
        if (rnd() < 0.06) continue;
        planks.add(x, -dep + 0.14, (rnd() - 0.5) * 0.04, 0.16, 0.035, Math.min(0.95, 2 * b - 0.3), 0, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.05, 0.6 + rnd() * 0.5);
      }
      g.add(planks.build(), dark.build());
      // Flaques au fond
      for (let i = 0; i < 3; i++) { const p = disc(0.25 + rnd() * 0.3, M.water, -dep + 0.07, rnd); p.position.x = (rnd() - 0.5) * 2 * a * 0.8; p.position.z = (rnd() - 0.5) * b; g.add(p); }
      // Parapets de sacs de sable sur les lèvres
      for (const s of [-1, 1]) {
        const bags = sandbags(2 * a + 0.3, 1, 0.5, rnd);
        bags.position.z = s * (b + 0.42);
        g.add(bags);
      }
      // Échelle de sortie
      const lx = (rnd() - 0.5) * a, side = rnd() < 0.5 ? -1 : 1;
      const lad = new THREE.Group();
      for (const x of [-0.18, 0.18]) lad.add(box(0.05, dep + 0.5, 0.05, M.woodGrey, x, (dep + 0.5) / 2, 0));
      for (let y = 0.15; y < dep + 0.4; y += 0.22) lad.add(box(0.36, 0.035, 0.035, M.woodGrey, 0, y, 0));
      lad.position.set(lx, -dep, side * (b - 0.2)); lad.rotation.x = side * 0.2;
      g.add(lad);
      break;
    }
  }
  g.traverse(o => { o.userData.terrain = t.id; });
  return g;
}

/** Contour au sol (pour la sélection et la mise en évidence). */
export function outline(t: TerrainPiece, color: string) {
  const pts: THREE.Vector3[] = [];
  if (TERRAIN[t.kind].round) {
    for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * t.w / 2, 0.05, Math.sin(a) * t.d / 2)); }
  } else {
    const W = t.w / 2, D = t.d / 2;
    for (const [x, z] of [[-W, -D], [W, -D], [W, D], [-W, D], [-W, -D]]) pts.push(new THREE.Vector3(x, 0.05, z));
  }
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, depthTest: false }));
  l.renderOrder = 8;
  return l;
}
