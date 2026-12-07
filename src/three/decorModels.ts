// Décors importés (modèles 3D d'impression) : chargement, mise à l'échelle et
// calcul de leur forme pour les règles (volumes de ligne de vue, emprise).
// Les fichiers restent locaux (bibliothèque public/modeles, clés « decor:… »).
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getModel, listModelKeys } from './figures';
import type { Vol } from '../game/terrain';

const MM = 1 / 25.4;
const cache = new Map<string, Promise<THREE.Object3D | null>>();

export interface DecorInfo { key: string; label: string }

/** Décors importés disponibles sur cet appareil. */
export async function listDecors(): Promise<DecorInfo[]> {
  const keys = (await listModelKeys().catch(() => [] as string[])).filter(k => k.startsWith('decor:'));
  const out: DecorInfo[] = [];
  for (const key of keys) {
    const m = await getModel(key).catch(() => undefined);
    out.push({ key, label: m?.label ?? key.slice(6) });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label));
}

/** Modèle en pouces, centré en x/z, posé sur y = 0 (clone à chaque appel). */
export async function loadDecor(key: string): Promise<THREE.Object3D | null> {
  if (!cache.has(key)) cache.set(key, (async () => {
    const m = await getModel(key);
    if (!m) return null;
    let obj: THREE.Object3D;
    const paint = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.88, metalness: 0.04 });
    if (m.ext === 'stl') {
      const geo = new STLLoader().parse(m.data);
      geo.computeVertexNormals();
      obj = new THREE.Mesh(geo, paint);
      obj.rotation.x = -Math.PI / 2;
    } else {
      obj = (await new GLTFLoader().parseAsync(m.data, '')).scene;
      obj.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = paint; });
    }
    const wrap = new THREE.Group(); wrap.add(obj);
    wrap.rotation.y = m.rotY ?? 0;
    wrap.scale.setScalar(MM);              // fichiers d'impression en millimètres
    wrap.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(wrap), c = b.getCenter(new THREE.Vector3());
    wrap.position.set(-c.x, -b.min.y, -c.z);
    const outer = new THREE.Group(); outer.add(wrap);
    outer.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = o.receiveShadow = true; } });
    outer.updateMatrixWorld(true);
    paintDecor(key, outer, m.tint ?? '#7d7468');
    return outer;
  })().catch(e => { console.error(e); return null; }));
  const o = await cache.get(key)!;
  return o ? o.clone(true) : null;
}

// ------------------------------------------------------------- peinture
// Les modèles d'impression n'ont pas de couleurs : on les peint par sommet,
// selon la hauteur, l'orientation des faces, les pièces détachées du modèle
// et un bruit (usure, rouille, boue au pied). Un schéma par décor connu,
// sinon la teinte de la bibliothèque salie de la même façon.

type RGB = [number, number, number];
const hex = (h: string): RGB => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const mix = (a: RGB, b: RGB, t: number): RGB => { t = Math.max(0, Math.min(1, t)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
const mul = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
const smooth = (e0: number, e1: number, x: number) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/** Bruit de valeur 3D (déterministe). */
function hash3(x: number, y: number, z: number) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const fbm = (x: number, y: number, z: number) => noise(x, y, z) * 0.55 + noise(x * 2.3, y * 2.3, z * 2.3) * 0.3 + noise(x * 5.1, y * 5.1, z * 5.1) * 0.15;

/** Ce que le schéma sait d'un sommet : position (pouces, sol à y = 0), normale, hauteur relative, pièce. */
interface Px { x: number; y: number; z: number; nx: number; ny: number; nz: number; h: number; H: number; part: number; parts: number; partTris: number; partY0: number; partY1: number; n1: number; n2: number }
type Scheme = (p: Px) => RGB;

const MUD = hex('#4a3c2c'), DUST = hex('#9a8b72'), RUST = hex('#6e3b1e'), SOOT = hex('#26221e');
/** Salissures communes : boue au pied, poussière sur le dessus, crasse dans les creux. */
function weather(c: RGB, p: Px, mud = 1): RGB {
  c = mix(c, MUD, (1 - smooth(0.05, 0.45 + p.n2 * 0.25, p.y)) * 0.75 * mud);
  c = mix(c, DUST, Math.max(0, p.ny) ** 3 * 0.25 * p.n1);
  return mul(c, 0.78 + 0.32 * p.n2 - (p.ny < -0.5 ? 0.15 : 0));
}

const SCHEMES: Record<string, Scheme> = {
  // Caisses de munitions : bois peint vert-de-gris, ferrures, bâche.
  'decor:caisses': p => {
    const wood = mix(hex('#6b5236'), hex('#8a6c45'), noise(p.x * 0.8, p.y * 6, p.z * 0.8));
    const painted = mix(hex('#4d5638'), hex('#5f6a45'), p.n1);
    let c = mix(wood, painted, smooth(0.35, 0.65, noise(p.x * 0.6 + 3, p.y * 0.6, p.z * 0.6)));
    if (Math.abs(p.ny) < 0.25 && fbm(p.x * 3, p.y * 3, p.z * 3) > 0.68) c = hex('#3a3530'); // ferrures
    return weather(c, p);
  },
  // Tour de l'Ange : pierre, pointes de fer rouillé, ange de bronze en haut.
  'decor:tour-ange': p => {
    const stone = mix(hex('#6f6a60'), hex('#8e877a'), fbm(p.x * 1.2, p.y * 1.2, p.z * 1.2));
    const metal = mix(hex('#3b3631'), RUST, fbm(p.x * 2, p.y * 2, p.z * 2) * 1.2);
    const bronze = mix(hex('#6d5a32'), hex('#4f7a68'), smooth(0.4, 0.8, fbm(p.x * 2, p.y * 2, p.z * 2))); // vert-de-gris
    const spiky = Math.abs(p.ny) > 0.2 && Math.abs(p.ny) < 0.85 && p.h > 0.15;
    const mound = mix(hex('#5a4a37'), hex('#74624b'), fbm(p.x * 1.5, p.y * 1.5, p.z * 1.5)); // butte de terre et gravats
    let c = p.h > 0.82 ? bronze : spiky && p.n1 > 0.45 ? metal : p.y < 1.1 && p.ny > 0.25 ? mound : stone;
    c = mix(c, SOOT, smooth(0.6, 0.9, noise(p.x * 0.7, p.y * 0.3, p.z * 0.7)) * 0.4);
    return weather(c, p);
  },
  // Casemate : béton, sacs de sable au pied, acier peint et rouillé.
  'decor:casemate': p => {
    const concrete = mix(hex('#77736a'), hex('#948f83'), fbm(p.x, p.y, p.z));
    const sand = mix(hex('#6f6548'), hex('#857a5a'), noise(p.x * 3, p.y * 3, p.z * 3));
    const steel = mix(hex('#3f4433'), RUST, fbm(p.x * 2.5, p.y * 2.5, p.z * 2.5));
    let c = p.part === 0 ? concrete : p.partY1 < p.H * 0.45 ? sand : steel;
    c = mix(c, SOOT, smooth(0.62, 0.85, noise(p.x * 0.5, p.y * 0.5, p.z * 0.5)) * 0.45);
    return weather(c, p);
  },
  // Char FT-17 : acier vert olive écaillé et rouillé, chenilles sombres, boue.
  'decor:char-ft17': p => {
    const olive = mix(hex('#4a4d30'), hex('#5d6140'), p.n1);
    let c = mix(olive, RUST, smooth(0.62, 0.8, fbm(p.x * 2.2, p.y * 2.2, p.z * 2.2)));
    const track = p.y < p.H * 0.45 && (p.partTris < 12000) && p.parts > 1 && p.partY0 < 0.2;
    if (track) c = mix(hex('#2b2824'), hex('#4a3526'), fbm(p.x * 4, p.y * 4, p.z * 4));
    return weather(c, p, 1.6);
  },
  // Statue : pierre claire sur un socle plus sombre, auréole dorée.
  'decor:statue-catherine': p => {
    const marble = mix(hex('#a39d90'), hex('#c4bdae'), fbm(p.x * 1.5, p.y * 1.5, p.z * 1.5));
    const base = mix(hex('#5f5a52'), hex('#77716a'), fbm(p.x, p.y, p.z));
    let c = p.part !== 0 && p.partY0 > p.H * 0.6 ? mix(hex('#9c7a32'), hex('#c49a45'), p.n1) : p.h < 0.22 ? base : marble;
    c = mix(c, hex('#4d5a3a'), smooth(0.6, 0.85, fbm(p.x * 0.8, p.y * 0.8, p.z * 0.8)) * (1 - p.h) * 0.6); // mousse
    return weather(c, p, 0.7);
  },
  // Cabane en ruine : sol de terre, soubassement de pierre, planches grises.
  'decor:cabane-ruinee': p => {
    const earth = mix(hex('#4f4030'), hex('#6a5640'), fbm(p.x * 0.8, 0, p.z * 0.8));
    // Pierres : chaque bloc (bruit à grosse maille) a sa nuance.
    const blk = noise(Math.floor(p.x * 2.2) * 1.7, Math.floor(p.y * 3) * 1.3, Math.floor(p.z * 2.2) * 1.9);
    const stone = mix(mix(hex('#5d5a55'), hex('#8a857b'), blk), hex('#7a6a55'), fbm(p.x * 3, p.y * 3, p.z * 3) * 0.35);
    const plank = mix(hex('#5c4632'), hex('#7d6a55'), noise(p.x * 0.5, p.y * 7, p.z * 0.5)); // veinage
    const grey = mix(plank, hex('#7a7468'), 0.35 * p.n1);
    const wood = p.h > 0.62 || (Math.abs(p.ny) < 0.3 && noise(p.x * 0.9 + 5, p.y * 0.4, p.z * 0.9) > 0.62);
    let c = p.y < 0.3 && p.ny > 0.5 ? earth : p.h > 0.62 ? mix(hex('#3a2f25'), hex('#54463a'), p.n1) : wood ? grey : stone;
    c = mix(c, SOOT, smooth(0.55, 0.8, noise(p.x * 0.6, p.y * 0.6, p.z * 0.6)) * 0.5); // traces d'incendie
    return weather(c, p, 0.8);
  },
};

/** Pièces détachées d'un maillage (sommets confondus regroupés), triées de la plus grosse à la plus petite. */
function partsOf(pos: THREE.BufferAttribute, idx: ArrayLike<number>) {
  const n = pos.count, canon = new Int32Array(n), seen = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let c = seen.get(k); if (c == null) { c = i; seen.set(k, i); } canon[i] = c;
  }
  const par = new Int32Array(n).map((_, i) => i);
  const find = (x: number) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = find(canon[idx[t]]); par[find(canon[idx[t + 1]])] = a; par[find(canon[idx[t + 2]])] = a;
  }
  const tris = new Map<number, number>();
  for (let t = 0; t + 2 < idx.length; t += 3) { const r = find(canon[idx[t]]); tris.set(r, (tris.get(r) ?? 0) + 1); }
  const order = [...tris.entries()].sort((a, b) => b[1] - a[1]);
  const rank = new Map(order.map(([r], i) => [r, i]));
  const vert = new Int32Array(n);
  for (let i = 0; i < n; i++) vert[i] = rank.get(find(canon[i])) ?? 0;
  return { vert, tris: order.map(o => o[1]), count: order.length };
}

/** Peint les sommets du décor (attribut color) ; `root` est déjà en pouces, posé sur y = 0. */
function paintDecor(key: string, root: THREE.Object3D, tint: string) {
  root.updateMatrixWorld(true);
  const H = Math.max(0.01, new THREE.Box3().setFromObject(root).max.y);
  const base = hex(tint);
  const scheme: Scheme = SCHEMES[key] ?? (p => weather(mix(base, mul(base, 1.25), p.n1), p));
  const v = new THREE.Vector3(), nv = new THREE.Vector3(), nm = new THREE.Matrix3();
  root.traverse(o => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
    const g = mesh.geometry;
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position as THREE.BufferAttribute, nor = g.attributes.normal as THREE.BufferAttribute;
    const idx = g.index ? g.index.array : Array.from({ length: pos.count }, (_, i) => i);
    const parts = partsOf(pos, idx);
    // Étendue verticale de chaque pièce.
    const y0 = new Float32Array(parts.count).fill(Infinity), y1 = new Float32Array(parts.count).fill(-Infinity);
    const wy = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      wy[i] = v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).y;
      const k = parts.vert[i]; if (wy[i] < y0[k]) y0[k] = wy[i]; if (wy[i] > y1[k]) y1[k] = wy[i];
    }
    nm.getNormalMatrix(mesh.matrixWorld);
    const col = new Float32Array(pos.count * 3);
    const px = {} as Px;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      nv.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      const k = parts.vert[i];
      Object.assign(px, { x: v.x, y: v.y, z: v.z, nx: nv.x, ny: nv.y, nz: nv.z, h: v.y / H, H, part: k, parts: parts.count, partTris: parts.tris[k], partY0: y0[k], partY1: y1[k],
        n1: noise(v.x * 1.7 + 11, v.y * 1.7, v.z * 1.7), n2: fbm(v.x * 4.3, v.y * 4.3 + 7, v.z * 4.3) });
      const c = scheme(px);
      col[i * 3] = Math.min(1, c[0]); col[i * 3 + 1] = Math.min(1, c[1]); col[i * 3 + 2] = Math.min(1, c[2]);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  });
}

/**
 * Forme du décor pour les règles : on découpe l'emprise en cases de 0,5” et l'on
 * relève, pour chaque case, la matière la plus basse et la plus haute (surface
 * des triangles échantillonnée). Les cases voisines de même hauteur sont fusionnées.
 */
export function decorShape(obj: THREE.Object3D) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const cell = 0.5;
  const nx = Math.max(1, Math.ceil(size.x / cell)), nz = Math.max(1, Math.ceil(size.z / cell));
  const lo = new Float32Array(nx * nz).fill(Infinity), hi = new Float32Array(nx * nz).fill(-Infinity);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3();
  const mark = (v: THREE.Vector3) => {
    const i = Math.min(nx - 1, Math.max(0, Math.floor((v.x - box.min.x) / cell)));
    const j = Math.min(nz - 1, Math.max(0, Math.floor((v.z - box.min.z) / cell)));
    const k = j * nx + i;
    if (v.y < lo[k]) lo[k] = v.y;
    if (v.y > hi[k]) hi[k] = v.y;
  };
  obj.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute, idx = mesh.geometry.index;
    const n = idx ? idx.count : pos.count;
    for (let t = 0; t + 2 < n; t += 3) {
      const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);
      const e = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
      const s = Math.max(1, Math.ceil(e / (cell * 0.4)));
      for (let u = 0; u <= s; u++) for (let v = 0; v <= s - u; v++) {
        const w = s - u - v;
        p.set(0, 0, 0).addScaledVector(a, u / s).addScaledVector(b, v / s).addScaledVector(c, w / s);
        mark(p);
      }
    }
  });
  // Volumes : cases de plus de 0,25” de haut, fusionnées par rangée quand la hauteur est voisine.
  const vols: Vol[] = [];
  for (let j = 0; j < nz; j++) {
    let run: { i0: number; i1: number; y0: number; y1: number } | null = null;
    const flush = () => {
      if (!run) return;
      const x0 = box.min.x + run.i0 * cell, x1 = Math.min(box.max.x, box.min.x + (run.i1 + 1) * cell);
      const z0 = box.min.z + j * cell, z1 = Math.min(box.max.z, z0 + cell);
      vols.push({ cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, y0: run.y0, y1: run.y1 });
      run = null;
    };
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const top = hi[k], bot = lo[k] < 0.3 ? 0 : lo[k];
      if (!(top > 0.25)) { flush(); continue; }
      if (run && Math.abs(top - run.y1) < 0.3 && Math.abs(bot - run.y0) < 0.3) { run.i1 = i; run.y1 = Math.max(run.y1, top); run.y0 = Math.min(run.y0, bot); }
      else { flush(); run = { i0: i, i1: i, y0: bot, y1: top }; }
    }
    flush();
  }
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return {
    w: r2(size.x), d: r2(size.z), h: r2(size.y),
    vols: vols.map(v => ({ cx: r2(v.cx), cz: r2(v.cz), hx: r2(v.hx), hz: r2(v.hz), y0: r2(v.y0), y1: r2(v.y1) })),
  };
}
