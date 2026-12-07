import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import type { UnitProfile } from '../data/types';
import { MM } from '../game/state';
import { sculptFigure } from './sculpt';
import { designFigure } from './minis/designs';

// ---------------------------------------------------------------------------
// Figurines procédurales (aucun fichier à télécharger) + modèles importés.
// Unité de la scène : le pouce. Une figurine 28-32 mm fait ~1,2” de haut.
// ---------------------------------------------------------------------------

const mat = (color: THREE.ColorRepresentation, rough = 0.8, metal = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

const M = {
  leather: mat('#3b2a1c'),
  boots: mat('#1f1812'),
  skin: mat('#b08a6e'),
  metal: mat('#6d6a64', 0.45, 0.7),
  brass: mat('#9c7a3c', 0.4, 0.8),
  wood: mat('#5a3d22'),
  cloth: mat('#d8ccb0'),
  dark: mat('#262421'),
  lens: mat('#20302a', 0.2, 0.3),
  bone: mat('#d9cfb5', 0.7),
};

function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o;
}
function cyl(rt: number, rb: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 12) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); return o;
}
function sph(r: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); o.position.set(x, y, z); return o;
}

/** Ajoute `o` à `parent` et renvoie `o` (et non le parent, comme le fait Object3D.add). */
function put<T extends THREE.Object3D>(parent: THREE.Object3D, o: T): T { parent.add(o); return o; }

/** Fabrique une silhouette selon le « look » du profil. Le personnage regarde vers −Z. */
export function proceduralFigure(p: UnitProfile, color: string): THREE.Group {
  // Fiche de design inspirée des illustrations officielles (minis/designs.ts).
  const d = designFigure(p);
  if (d) { if (p.base <= 25) d.scale.setScalar(0.95); return d; }
  if ((p.look as string) !== 'bete') {
    const s = sculptFigure(p, color);
    s.scale.setScalar(scaleForBase(p.base));
    return s;
  }
  const g = new THREE.Group();
  const coat = mat(color, 0.85);
  const coatDark = mat(new THREE.Color(color).multiplyScalar(0.65), 0.9);
  const look = p.look ?? 'soldat';
  const bulk = look === 'lourd' ? 1.25 : look === 'bete' ? 1.15 : 1;

  // Jambes et bottes
  for (const sx of [-0.09, 0.09]) {
    g.add(cyl(0.055 * bulk, 0.05 * bulk, 0.36, coatDark, sx * bulk, 0.26, 0));
    g.add(box(0.11 * bulk, 0.09, 0.17, M.boots, sx * bulk, 0.045, -0.02));
  }
  // Manteau long (tronc de cône)
  const coatLen = look === 'pretre' ? 0.62 : 0.42;
  g.add(cyl(0.16 * bulk, 0.22 * bulk, coatLen, coat, 0, 0.62 - coatLen / 2 + 0.1, 0));
  // Buste
  g.add(cyl(0.17 * bulk, 0.16 * bulk, 0.3, coat, 0, 0.83, 0));
  // Ceinturon et cartouchières
  g.add(cyl(0.165 * bulk, 0.165 * bulk, 0.05, M.leather, 0, 0.7, 0));
  put(g, box(0.06, 0.32, 0.02, M.leather, 0.05, 0.85, -0.16 * bulk)).rotation.z = 0.5;
  // Bras
  for (const sx of [-1, 1]) {
    const arm = cyl(0.05 * bulk, 0.045 * bulk, 0.34, coat, sx * 0.21 * bulk, 0.8, -0.06);
    arm.rotation.x = -0.6; g.add(arm);
    g.add(sph(0.045, M.leather, sx * 0.21 * bulk, 0.66, -0.19));
  }
  // Tête
  const headY = 1.06 + (bulk - 1) * 0.12;
  if (look === 'bete') {
    g.add(sph(0.12, M.skin, 0, headY - 0.05, -0.05));
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.2, 8), M.bone);
      horn.position.set(sx * 0.08, headY + 0.08, -0.03); horn.rotation.z = -sx * 0.5; g.add(horn);
    }
    g.rotation.x = 0.18; // posture voûtée
  } else {
    g.add(sph(0.1, M.skin, 0, headY, 0));
    // Masque à gaz : groin + oculaires
    put(g, cyl(0.035, 0.045, 0.09, M.dark, 0, headY - 0.04, -0.1)).rotation.x = Math.PI / 2;
    g.add(sph(0.028, M.lens, -0.045, headY + 0.02, -0.085));
    g.add(sph(0.028, M.lens, 0.045, headY + 0.02, -0.085));
    if (look === 'officier') {
      g.add(cyl(0.12, 0.11, 0.07, coatDark, 0, headY + 0.1, 0));
      g.add(cyl(0.15, 0.15, 0.015, M.dark, 0, headY + 0.065, -0.03));
      // Cape
      const cape = box(0.4, 0.62, 0.03, coatDark, 0, 0.66, 0.2); cape.rotation.x = -0.12; g.add(cape);
    } else if (look === 'pretre') {
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 12), coat); hood.position.set(0, headY + 0.08, 0.02); g.add(hood);
    } else {
      // Casque de tranchée (bord large)
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.metal);
      helm.position.set(0, headY + 0.02, 0); g.add(helm);
      g.add(cyl(0.17, 0.17, 0.012, M.metal, 0, headY + 0.02, 0, 16));
    }
  }

  // Armes et accessoires
  const ranged = p.weapons.find(w => w.kind === 'tir');
  const meleeW = p.weapons.find(w => w.kind === 'cac');
  if (look === 'lourd') {
    // Grosse arme portée à la hanche
    const gun = new THREE.Group();
    gun.add(box(0.1, 0.12, 0.5, M.metal, 0, 0, -0.15));
    put(gun, cyl(0.03, 0.03, 0.3, M.metal, 0, 0, -0.5)).rotation.x = Math.PI / 2;
    gun.add(cyl(0.07, 0.07, 0.16, M.brass, 0.1, 0.02, 0.05));
    gun.position.set(0.12, 0.66, -0.08); g.add(gun);
    // Plaques d'armure
    g.add(box(0.36, 0.26, 0.05, M.metal, 0, 0.86, -0.17));
    for (const sx of [-1, 1]) g.add(sph(0.08, M.metal, sx * 0.24, 0.98, 0));
  } else if (look === 'pretre') {
    const staff = cyl(0.018, 0.018, 1.3, M.wood, 0.24, 0.65, -0.12); g.add(staff);
    g.add(box(0.03, 0.22, 0.03, M.brass, 0.24, 1.36, -0.12));
    g.add(box(0.15, 0.03, 0.03, M.brass, 0.24, 1.38, -0.12));
  } else if (look === 'bete') {
    for (const sx of [-1, 1]) {
      const blade = box(0.025, 0.04, 0.38, M.metal, sx * 0.24, 0.66, -0.36); g.add(blade);
    }
  } else if (ranged && (ranged.range ?? 0) >= 18) {
    const len = look === 'tireur' ? 0.95 : 0.8;
    const rifle = new THREE.Group();
    rifle.add(box(0.045, 0.06, len, M.wood, 0, 0, 0));
    put(rifle, cyl(0.015, 0.015, len * 0.5, M.metal, 0, 0.03, -len * 0.55)).rotation.x = Math.PI / 2;
    if (look === 'tireur') put(rifle, cyl(0.022, 0.022, 0.22, M.dark, 0, 0.07, -0.08)).rotation.x = Math.PI / 2;
    if (meleeW && /baïonnette/i.test(meleeW.name)) rifle.add(box(0.012, 0.03, 0.16, M.metal, 0, 0.03, -len * 0.85));
    rifle.position.set(0.05, 0.84, -0.18); rifle.rotation.x = -0.12; rifle.rotation.y = 0.15;
    g.add(rifle);
  } else {
    if (ranged) g.add(box(0.035, 0.08, 0.16, M.metal, 0.21, 0.66, -0.26));
    if (meleeW) {
      const blade = box(0.02, 0.05, 0.5, M.metal, -0.21, 0.72, -0.4); blade.rotation.x = 0.5; g.add(blade);
    }
  }
  // Petit sac à dos pour les troupes
  if (look === 'soldat' || look === 'tireur') g.add(box(0.24, 0.24, 0.1, M.leather, 0, 0.86, 0.18));

  g.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const s = scaleForBase(p.base);
  g.scale.setScalar(s);
  return g;
}

/** Les grands socles portent des figurines plus grandes. */
export function scaleForBase(baseMm: number) { return Math.max(0.8, Math.min(2.2, baseMm / 32)); }

/** Socle noir biseauté avec liseré à la couleur de la bande. */
export function makeBase(baseMm: number, color: string, widthMm?: number): THREE.Group {
  const r = (baseMm * MM) / 2;
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r, 0.12, 40), mat('#2a2622', 0.9));
  top.position.y = 0.06; top.castShadow = true; top.receiveShadow = true;
  g.add(top);
  const flock = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 0.92, 0.01, 40), mat('#5b4a35', 1));
  flock.position.y = 0.125; flock.receiveShadow = true; g.add(flock);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.97, 0.025, 6, 48), mat(color, 0.6));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.1; g.add(rim);
  // Socle ovale : la longueur est dans l'axe de la figurine (z local).
  if (widthMm && widthMm < baseMm) g.scale.x = widthMm / baseMm;
  return g;
}

// ---------------------------------------------------------------------------
// Modèles importés : stockés dans IndexedDB, clé = « idBande/idProfil ».
// ---------------------------------------------------------------------------
const DB_NAME = 'trench-croisade';
function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('models');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export interface StoredModel { name: string; ext: string; data: ArrayBuffer; /** Rotation autour de la verticale (radians), si le fichier regarde dans le mauvais sens. */ rotY?: number; /** Teinte de « peinture » d'un STL (sans couleurs). */ tint?: string; /** Nom affiché (décors). */ label?: string }
export async function putModel(key: string, m: StoredModel) {
  const d = await db();
  await new Promise<void>((res, rej) => { const t = d.transaction('models', 'readwrite'); t.objectStore('models').put(m, key); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
export async function getModel(key: string): Promise<StoredModel | undefined> {
  const d = await db();
  return new Promise((res, rej) => { const r = d.transaction('models').objectStore('models').get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
export async function deleteModel(key: string) {
  const d = await db();
  await new Promise<void>((res) => { const t = d.transaction('models', 'readwrite'); t.objectStore('models').delete(key); t.oncomplete = () => res(); });
}
export async function listModelKeys(): Promise<string[]> {
  const d = await db();
  return new Promise((res) => { const r = d.transaction('models').objectStore('models').getAllKeys(); r.onsuccess = () => res(r.result as string[]); });
}

const cache = new Map<string, Promise<THREE.Object3D | null>>();
export function invalidateModel(key: string) { cache.delete(key); }

/** Charge un modèle importé, le met à l'échelle et le pose sur le socle. Renvoie un clone. */
export async function loadCustomModel(key: string, p: UnitProfile, color: string): Promise<THREE.Object3D | null> {
  if (!cache.has(key)) cache.set(key, (async () => {
    const m = key.startsWith('file:') ? await libStored(key.slice(5)) : await getModel(key);
    if (!m) return null;
    let obj: THREE.Object3D;
    if (m.ext === 'stl') {
      const geo = new STLLoader().parse(m.data);
      geo.computeVertexNormals();
      obj = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: m.tint ?? '#8a857c', roughness: 0.55, metalness: 0.15 }));
      // Les STL d'impression sont en Z vers le haut : on les redresse.
      obj.rotation.x = -Math.PI / 2;
    } else if (m.ext === 'obj') {
      obj = new OBJLoader().parse(new TextDecoder().decode(m.data));
      obj.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = mat(color, 0.7); });
    } else {
      const gltf = await new GLTFLoader().parseAsync(m.data, '');
      obj = gltf.scene;
    }
    const wrap = new THREE.Group();
    wrap.add(obj);
    wrap.rotation.y = m.rotY ?? 0;
    wrap.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(wrap);
    const size = box.getSize(new THREE.Vector3());
    // Fichiers d'impression en millimètres (figurine de 20 à 150 mm) : échelle réelle.
    // Sinon, on ajuste la hauteur à celle d'une figurine de ce socle.
    const target = 1.2 * scaleForBase(p.base);
    const s = size.y >= 20 && size.y <= 150 ? MM : target / Math.max(size.y, 1e-6);
    wrap.scale.setScalar(s);
    wrap.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(wrap);
    const c = b2.getCenter(new THREE.Vector3());
    wrap.position.set(-c.x, -b2.min.y, -c.z);
    // Les fichiers d'impression ont souvent leur propre socle : il reste sous le nôtre, à peine visible.
    const outer = new THREE.Group(); outer.add(wrap);
    outer.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return outer;
  })().catch(e => { console.error(e); return null; }));
  const base = await cache.get(key)!;
  return base ? base.clone(true) : null;
}

// ---------------------------------------------------------------------------
// Bibliothèque locale : public/modeles/index.json → { "faction/unité": { file, rotY } }.
// Chaque modèle listé est copié dans IndexedDB sous « unit:faction/unité » ;
// il remplace alors la figurine générée partout (jeu et galerie).
// ---------------------------------------------------------------------------
/** Clé de stockage : « decor:… » telle quelle (décors), sinon « unit:faction/unité ». */
const libKey = (k: string) => k.startsWith('decor:') ? k : 'unit:' + k;
/** Un modèle de la bibliothèque. `variants` : autres modèles proposés pour la même unité. */
export type LibModel = { file: string; rotY?: number; tint?: string; label?: string };
export type LibEntry = LibModel & { variants?: LibModel[] };

// Bibliothèque importée depuis un dossier (site en ligne, sans dossier modeles/) :
// index.json sous LIB_INDEX, chaque fichier listé sous « libfile:chemin ».
const LIB_INDEX = 'libindex';
const libFileKey = (file: string) => 'libfile:' + file;

/** Réponse utilisable : présente et pas la page HTML de repli du serveur. */
const usable = (r: Response) => r.ok && !(r.headers.get('content-type') ?? '').includes('text/html');

let indexPromise: Promise<Record<string, LibEntry>> | null = null;
/** index.json de la bibliothèque : celui du serveur, sinon celui importé dans ce navigateur, sinon vide. */
export function libraryIndex(): Promise<Record<string, LibEntry>> {
  return indexPromise ??= fetch('./modeles/index.json', { cache: 'no-cache' })
    .then(r => usable(r) ? r.json() : Promise.reject())
    .catch(async () => {
      const m = await getModel(LIB_INDEX).catch(() => undefined);
      return m ? JSON.parse(new TextDecoder().decode(m.data)) : {};
    })
    .catch(() => ({}));
}

/** Clé d'un modèle de la bibliothèque choisi figurine par figurine (constructeur de bande). */
export const fileModelKey = (file: string) => 'file:' + file;

/** Tous les modèles proposés pour une unité « faction/unité » : principal puis variantes. */
export function unitModels(idx: Record<string, LibEntry>, unit: string): LibModel[] {
  const e = idx[unit];
  return e ? [e, ...(e.variants ?? [])] : [];
}

/** Un fichier de la bibliothèque prêt à charger, avec l'orientation et la teinte de son entrée. */
async function libStored(file: string): Promise<StoredModel | undefined> {
  const m = Object.values(await libraryIndex()).flatMap(e => [e, ...(e.variants ?? [])]).find(x => x.file === file);
  const data = await libraryFile(file);
  if (!data) return undefined;
  return { name: 'lib:' + file, ext: file.split('.').pop()!.toLowerCase(), data, rotY: m?.rotY ?? 0, tint: m?.tint, label: m?.label };
}

/** Contenu d'un fichier de la bibliothèque : sur le serveur, sinon dans la copie importée. */
async function libraryFile(file: string): Promise<ArrayBuffer | null> {
  try { const r = await fetch('./modeles/' + encodeURI(file)); if (usable(r)) return await r.arrayBuffer(); } catch { /* hors ligne ou absent */ }
  const m = await getModel(libFileKey(file)).catch(() => undefined);
  return m ? m.data : null;
}

// Choix du modèle par unité, fait sur la page des figurines : fichier retenu,
// ou GENERATED pour garder la figurine générée. Partagé par la page et le jeu.
const CHOICE_KEY = 'tc-modele-choix';
export const GENERATED = '';
const choices = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(CHOICE_KEY) ?? '{}'); } catch { return {}; } };
export function libraryChoice(unit: string): string | undefined { return choices()[unit]; }

/** Modèle retenu pour une entrée : le choix du joueur s'il est encore proposé, sinon le modèle principal. */
function chosenModel(unit: string, e: LibEntry): LibModel | null {
  const c = choices()[unit];
  if (c === GENERATED) return null;
  return [e, ...(e.variants ?? [])].find(m => m.file === c) ?? e;
}

/** Copie dans IndexedDB le modèle `m` de la bibliothèque, s'il n'y est pas déjà. */
async function storeLibModel(key: string, m: LibModel): Promise<boolean> {
  const tag = `lib:${m.file}`;
  const cur = await getModel(key).catch(() => undefined);
  if (cur && cur.name === tag && (cur.rotY ?? 0) === (m.rotY ?? 0) && cur.tint === m.tint && cur.label === m.label) return true;
  const data = await libraryFile(m.file);
  if (!data) return false;
  await putModel(key, { name: tag, ext: m.file.split('.').pop()!.toLowerCase(), data, rotY: m.rotY ?? 0, tint: m.tint, label: m.label });
  invalidateModel(key);
  return true;
}

/** Retient le modèle choisi pour une unité (`file`, ou GENERATED) et l'applique tout de suite. */
export async function setLibraryChoice(unit: string, file: string): Promise<void> {
  const all = choices(); all[unit] = file;
  localStorage.setItem(CHOICE_KEY, JSON.stringify(all));
  const key = libKey(unit);
  const e = (await libraryIndex())[unit];
  const m = e ? chosenModel(unit, e) : null;
  if (!m) { await deleteModel(key); invalidateModel(key); return; }
  if (!await storeLibModel(key, m)) throw new Error(`fichier introuvable : ${m.file}`);
}

export async function syncLibrary(): Promise<string[]> {
  const idx = await libraryIndex();
  const done: string[] = [];
  for (const [unit, e] of Object.entries(idx)) {
    const key = libKey(unit);
    const cur = await getModel(key).catch(() => undefined);
    if (cur && !cur.name.startsWith('lib:')) continue;            // import manuel : prioritaire
    const m = chosenModel(unit, e);
    if (!m) { if (cur) { await deleteModel(key); invalidateModel(key); } continue; }
    try { if (await storeLibModel(key, m)) done.push(key); }
    catch { /* fichier absent : on garde la figurine générée */ }
  }
  return done;
}

/** Importe un dossier de modèles choisi par le joueur (index.json + fichiers 3D),
 *  pour retrouver sa bibliothèque sur un autre appareil sans la publier.
 *  Tous les modèles listés (variantes comprises) sont gardés dans ce navigateur :
 *  la liste déroulante des figurines marche alors sans dossier modeles/ sur le serveur.
 *  `onProgress(fait, total)` suit la copie. */
export async function importLibraryFiles(files: FileList | File[], onProgress?: (done: number, total: number) => void): Promise<string[]> {
  const list = [...files];
  // Chemin relatif au dossier choisi (sans le dossier lui-même), et nom seul en secours.
  const rel = (f: File) => (f.webkitRelativePath || f.name).replace(/\\/g, '/').split('/').slice(f.webkitRelativePath ? 1 : 0).join('/').toLowerCase();
  const byPath = new Map(list.map(f => [rel(f), f]));
  const byName = new Map(list.map(f => [f.name.toLowerCase(), f]));
  const find = (file: string) => byPath.get(file.toLowerCase()) ?? byName.get(file.split('/').pop()!.toLowerCase());
  const idxFile = byPath.get('index.json') ?? byName.get('index.json');
  if (!idxFile) throw new Error('index.json introuvable dans le dossier choisi');
  const text = await idxFile.text();
  const idx = JSON.parse(text) as Record<string, LibEntry>;
  const wanted = [...new Set(Object.values(idx).flatMap(e => [e, ...(e.variants ?? [])].map(m => m.file)))].filter(find);
  let n = 0;
  for (const file of wanted) {
    const f = find(file)!;
    await putModel(libFileKey(file), { name: file, ext: file.split('.').pop()!.toLowerCase(), data: await f.arrayBuffer() });
    onProgress?.(++n, wanted.length);
  }
  await putModel(LIB_INDEX, { name: 'index.json', ext: 'json', data: new TextEncoder().encode(text).buffer as ArrayBuffer });
  indexPromise = Promise.resolve(idx);
  // Pose sur chaque unité le modèle choisi (ou le principal), comme au démarrage.
  const done: string[] = [];
  for (const [unit, e] of Object.entries(idx)) {
    const key = libKey(unit);
    const m = chosenModel(unit, e);
    if (!m) continue;
    if (await storeLibModel(key, m).catch(() => false)) done.push(key);
  }
  return done;
}
