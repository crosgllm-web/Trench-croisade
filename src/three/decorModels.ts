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
    const paint = new THREE.MeshStandardMaterial({ color: m.tint ?? '#7d7468', roughness: 0.85, metalness: 0.05 });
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
    return outer;
  })().catch(e => { console.error(e); return null; }));
  const o = await cache.get(key)!;
  return o ? o.clone(true) : null;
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
