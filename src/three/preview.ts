// Petit aperçu 3D tournant d'une figurine (fiche du constructeur de bande).
// Un seul rendu WebGL, déplacé dans l'emplacement demandé à chaque affichage.
import * as THREE from 'three';
import type { UnitProfile } from '../data/types';
import { makeBase, proceduralFigure, loadCustomModel } from './figures';
import { MM } from '../game/state';

let renderer: THREE.WebGLRenderer | null = null;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
const turn = new THREE.Group();
scene.add(turn);
scene.add(new THREE.HemisphereLight('#f3ead8', '#3a3128', 1.6));
const sun = new THREE.DirectionalLight('#ffffff', 2.2);
sun.position.set(3, 6, 4);
scene.add(sun);
let token = 0;
let frame = 0;

/** Affiche dans `slot` la figurine `p`, avec le modèle `key` s'il y en a un (sinon la figurine générée). */
export function showPreview(slot: HTMLElement, p: UnitProfile, color: string, key: string | null) {
  renderer ??= new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const size = slot.clientWidth || 160;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(size, size * 1.25);
  camera.aspect = 1 / 1.25;
  camera.updateProjectionMatrix();
  slot.replaceChildren(renderer.domElement);
  const my = ++token;
  turn.clear();
  turn.add(makeBase(p.base, color, p.baseW));
  const body = new THREE.Group();
  body.position.y = 0.13;
  body.add(proceduralFigure(p, color));
  turn.add(body);
  frame3(p);
  if (key) loadCustomModel(key, p, color).then(obj => { if (obj && my === token) { body.clear(); body.add(obj); frame3(p); } });
  cancelAnimationFrame(frame);
  const r = renderer;
  const loop = () => {
    if (!r.domElement.isConnected || my !== token) return;
    turn.rotation.y += 0.012;
    r.render(scene, camera);
    frame = requestAnimationFrame(loop);
  };
  loop();
}

/** Cadre la caméra sur la figurine. */
function frame3(p: UnitProfile) {
  const box = new THREE.Box3().setFromObject(turn);
  const h = Math.max(box.max.y, 0.5), w = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, p.base * MM);
  const dist = Math.max(h * 1.25, w * 1.6) / Math.tan((camera.fov * Math.PI) / 360) * 0.6;
  camera.position.set(0, h * 0.75, dist);
  camera.lookAt(0, h * 0.45, 0);
}
