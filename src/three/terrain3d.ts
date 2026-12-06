// Rendu 3D procédural des décors. La géométrie de ligne de vue (game/terrain.ts)
// est calculée à part ; ici on cherche seulement à ce que ce soit lisible et beau.
import * as THREE from 'three';
import type { TerrainPiece } from '../game/terrain';
import { TERRAIN, seeded, volumes } from '../game/terrain';

const mat = (color: string, roughness = 0.9, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const M = {
  stone: mat('#7d7468'), stoneDark: mat('#5a5249'), brick: mat('#7a4a36'), plaster: mat('#a39886'),
  sand: mat('#9a8761'), sandDark: mat('#7b6a4a'), wood: mat('#4b3522'), woodDark: mat('#33251a'),
  mud: mat('#3e3125'), mudDark: mat('#2a2119'), water: new THREE.MeshStandardMaterial({ color: '#2b2a20', roughness: 0.15, metalness: 0.3 }),
  iron: mat('#3d3a36', 0.6, 0.6), rust: mat('#5b3a26', 0.8, 0.3), roof: mat('#3d2e28'),
  bone: mat('#c8bba0', 0.7),
};

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
}
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = h / 2, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);

/** Rangée de sacs de sable le long de l'axe x, sur `layers` couches. */
function sandbags(len: number, layers: number, depth = 0.9) {
  const g = new THREE.Group();
  const bag = new THREE.CapsuleGeometry(0.22, 0.45, 3, 8);
  bag.rotateZ(Math.PI / 2); bag.scale(1, 0.75, depth / 0.5 > 2 ? 1 : depth / 0.5);
  const per = Math.max(1, Math.floor(len / 0.82));
  for (let l = 0; l < layers; l++) {
    const off = l % 2 ? 0.41 : 0;
    for (let i = 0; i < per - (l % 2); i++) {
      for (const dz of depth > 0.6 ? [-0.2, 0.2] : [0]) {
        const b = mesh(bag, (i + l) % 3 ? M.sand : M.sandDark, -len / 2 + 0.41 + off + i * 0.82, 0.17 + l * 0.29, dz);
        b.rotation.y = (Math.sin(i * 7.3 + l) * 0.08);
        g.add(b);
      }
    }
  }
  return g;
}

/** Mur avec ouverture : rendu des volumes de LdV sous forme de blocs de pierre ou de brique. */
function wallFromVolumes(t: TerrainPiece, m: THREE.Material) {
  const g = new THREE.Group();
  for (const v of volumes(t)) {
    const b = box(v.hx * 2, v.y1 - v.y0, v.hz * 2, m, v.cx, (v.y0 + v.y1) / 2, v.cz);
    g.add(b);
  }
  return g;
}

function rubble(rnd: () => number, w: number, d: number, n: number, mats = [M.stone, M.stoneDark, M.brick]) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const s = 0.2 + rnd() * 0.5;
    const r = mesh(new THREE.DodecahedronGeometry(s, 0), mats[Math.floor(rnd() * mats.length)], (rnd() - 0.5) * w, s * 0.5, (rnd() - 0.5) * d);
    r.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    r.scale.y = 0.6 + rnd() * 0.4;
    g.add(r);
  }
  return g;
}

function disc(r: number, m: THREE.Material, y = 0.01) {
  const o = new THREE.Mesh(new THREE.CircleGeometry(r, 40), m);
  o.rotation.x = -Math.PI / 2; o.position.y = y; o.receiveShadow = true;
  return o;
}

export function buildTerrain(t: TerrainPiece): THREE.Group {
  const g = new THREE.Group();
  const rnd = seeded(t.id);
  const W = t.w, D = t.d, def = TERRAIN[t.kind];
  switch (t.kind) {
    case 'mur': {
      g.add(wallFromVolumes(t, M.brick));
      // Briques cassées au sommet et au pied
      g.add(rubble(rnd, W, D + 1.2, 6, [M.brick, M.stoneDark]));
      for (let i = 0; i < 5; i++) g.add(box(0.5 + rnd() * 0.6, 0.25, D + 0.05, M.stoneDark, (rnd() - 0.5) * (W - 1), 0.4 + rnd() * 1.8, 0));
      break;
    }
    case 'muret': {
      g.add(box(W, def.h, D, M.stone));
      g.add(box(W + 0.1, 0.12, D + 0.12, M.stoneDark, 0, def.h + 0.06));
      break;
    }
    case 'sacs': {
      const s = sandbags(W, 3, D); g.add(s);
      break;
    }
    case 'barbeles': {
      const posts = Math.max(3, Math.round(W / 1.5));
      const wire = new THREE.LineBasicMaterial({ color: '#8b8378' });
      for (let i = 0; i < posts; i++) {
        const x = -W / 2 + (i / (posts - 1)) * W;
        // Chevaux de frise : deux poteaux en X
        for (const s of [-1, 1]) {
          const p = mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.3, 5), M.woodDark, x, 0.5, 0);
          p.rotation.x = s * 0.6;
          g.add(p);
        }
      }
      for (const [y, z] of [[0.25, -0.35], [0.55, 0], [0.25, 0.35], [0.8, 0]]) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 120; i++) {
          const k = i / 120, a = k * Math.PI * 2 * W * 2.2;
          pts.push(new THREE.Vector3(-W / 2 + k * W, y + Math.sin(a) * 0.16, z + Math.cos(a) * 0.16));
        }
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire));
      }
      break;
    }
    case 'cratere': {
      const r = W / 2;
      // Rebord : tore aplati ; fond : disque sombre et flaque
      const rim = mesh(new THREE.TorusGeometry(r - 0.45, 0.55, 8, 32), M.mud, 0, 0.05, 0);
      rim.rotation.x = Math.PI / 2; rim.scale.z = 1.1;
      g.add(rim);
      g.add(disc(r - 0.5, M.mudDark, 0.012));
      g.add(disc(r * 0.35, M.water, 0.02));
      g.add(rubble(rnd, r, r, 5, [M.mud, M.stoneDark]));
      break;
    }
    case 'decombres': {
      g.add(rubble(rnd, W * 0.9, D * 0.9, 22));
      g.add(box(W * 0.6, 0.35, D * 0.4, M.stoneDark, (rnd() - 0.5), 0.17, (rnd() - 0.5)));
      for (let i = 0; i < 3; i++) {
        const b = box(1.6, 0.12, 0.18, M.woodDark, (rnd() - 0.5) * W * 0.7, 0.35, (rnd() - 0.5) * D * 0.7);
        b.rotation.set(0, rnd() * 3, 0.3); g.add(b);
      }
      break;
    }
    case 'bois': {
      const ground = disc(1, M.mudDark, 0.008); ground.scale.set(W / 2, D / 2, 1); g.add(ground);
      for (const v of volumes(t)) {
        const h = v.y1;
        const trunk = mesh(new THREE.CylinderGeometry(0.1, 0.28, h, 6), M.woodDark, v.cx, h / 2, v.cz);
        trunk.rotation.z = (rnd() - 0.5) * 0.2;
        g.add(trunk);
        for (let b = 0; b < 3; b++) {
          const len = 0.8 + rnd() * 1.1;
          const br = mesh(new THREE.CylinderGeometry(0.03, 0.08, len, 4), M.woodDark, v.cx, h * (0.55 + rnd() * 0.4), v.cz);
          const a = rnd() * Math.PI * 2;
          br.rotation.set(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9);
          br.position.x += Math.sin(a) * len * 0.3; br.position.z -= Math.cos(a) * len * 0.3;
          g.add(br);
        }
      }
      g.add(rubble(rnd, W * 0.8, D * 0.8, 6, [M.woodDark, M.mud]));
      break;
    }
    case 'ruine':
    case 'ruine-angle': {
      g.add(wallFromVolumes(t, M.plaster));
      // Sol carrelé et gravats
      const floor = box(W - 0.3, 0.08, D - 0.3, M.stoneDark, 0, 0.04, 0);
      g.add(floor);
      g.add(rubble(rnd, W * 0.8, D * 0.8, t.kind === 'ruine' ? 14 : 8));
      // Poutres effondrées
      const beam = box(W * 0.8, 0.22, 0.22, M.wood, 0, 0.9, 0);
      beam.rotation.set(0.2, rnd() * 0.8, 0.45);
      g.add(beam);
      break;
    }
    case 'batiment': {
      const h = def.h;
      g.add(box(W, h, D, M.stone));
      // Toit à deux pans
      const tri = new THREE.Shape([new THREE.Vector2(-D / 2 - 0.2, 0), new THREE.Vector2(D / 2 + 0.2, 0), new THREE.Vector2(0, D * 0.45)]);
      const rg = new THREE.ExtrudeGeometry(tri, { depth: W + 0.4, bevelEnabled: false });
      rg.translate(0, 0, -(W + 0.4) / 2); rg.rotateY(Math.PI / 2);
      g.add(mesh(rg, M.roof, 0, h, 0));
      // Fenêtres et porte (sombres)
      for (const s of [-1, 1]) {
        for (const x of [-W * 0.28, W * 0.28]) g.add(box(0.7, 0.9, 0.05, M.mudDark, x, h * 0.62, s * (D / 2 + 0.01)));
      }
      g.add(box(0.9, 1.6, 0.05, M.woodDark, 0, 0.8, D / 2 + 0.02));
      break;
    }
    case 'monument': {
      g.add(box(W, 0.5, D, M.stoneDark));
      g.add(box(W * 0.7, 0.4, D * 0.7, M.stone, 0, 0.7));
      // Calvaire : grande croix
      g.add(box(0.35, def.h - 0.9, 0.35, M.stone, 0, 0.9 + (def.h - 0.9) / 2));
      g.add(box(1.5, 0.3, 0.3, M.stone, 0, def.h - 0.7));
      g.add(mesh(new THREE.SphereGeometry(0.3, 10, 8), M.bone, 0.3, 0.75, 0.3));
      break;
    }
    case 'tranchee': {
      // Fond boueux, caillebotis, parapets de sacs de sable et étais
      g.add(box(W, 0.02, D - 1.2, M.mudDark, 0, 0.011, 0));
      for (let x = -W / 2 + 0.4; x < W / 2 - 0.2; x += 0.55) g.add(box(0.4, 0.05, 0.9, M.wood, x, 0.04, 0));
      for (const s of [-1, 1]) {
        const bags = sandbags(W, 3, 0.5);
        bags.position.z = s * (D / 2 - 0.35);
        g.add(bags);
        for (let x = -W / 2 + 1; x < W / 2; x += 2.2) g.add(box(0.14, 1.1, 0.14, M.woodDark, x, 0.55, s * (D / 2 - 0.7)));
      }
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
