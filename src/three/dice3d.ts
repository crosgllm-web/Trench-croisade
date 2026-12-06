// ---------------------------------------------------------------------------
// Dés 3D, dans l'esprit de « Dice So Nice » : les dés sont lancés avec une vraie
// physique (cannon-es) dans une couche transparente au-dessus de la table, avec
// un bruit de roulement synthétisé à chaque choc.
//
// Le résultat est tiré AVANT l'animation (le moteur de règles reste synchrone) :
// on simule d'abord le lancer, on regarde quelle face finit en haut, puis on
// réattribue les faces du dé pour que cette face porte la valeur tirée.
// ---------------------------------------------------------------------------

import * as THREE from 'three';
import * as CANNON from 'cannon-es';

/** Apparence d'un dé : couleurs, matière et symbole de faction sur la face 1. */
export interface DiceTheme {
  id: string;
  body: string;
  pip: string;
  /** Couleur du symbole de la face 1. */
  accent: string;
  symbol: 'croix' | 'croix-inversee' | 'croissant' | 'ancre' | 'calice' | 'oeil' | 'point';
  metalness?: number;
  roughness?: number;
}

export const DICE_THEMES: Record<string, DiceTheme> = {
  antioche: { id: 'antioche', body: '#5b6143', pip: '#eadcae', accent: '#d8b24c', symbol: 'croix', metalness: 0.15, roughness: 0.5 },
  pelerins: { id: 'pelerins', body: '#d8cbae', pip: '#3a2a1e', accent: '#8b1a1a', symbol: 'croix', roughness: 0.65 },
  affliction: { id: 'affliction', body: '#e9e2d1', pip: '#5a1414', accent: '#5a1414', symbol: 'croix', roughness: 0.55 },
  sultanat: { id: 'sultanat', body: '#b48d4a', pip: '#1d3a63', accent: '#1d3a63', symbol: 'croissant', metalness: 0.55, roughness: 0.35 },
  heretiques: { id: 'heretiques', body: '#1b1515', pip: '#c9302c', accent: '#e3a12f', symbol: 'croix-inversee', metalness: 0.3, roughness: 0.4 },
  pilleurs: { id: 'pilleurs', body: '#1f4b4f', pip: '#ece3cf', accent: '#ece3cf', symbol: 'ancre', metalness: 0.1, roughness: 0.4 },
  graal: { id: 'graal', body: '#5d6b2f', pip: '#1c1f10', accent: '#d2dc74', symbol: 'calice', roughness: 0.6 },
  cour: { id: 'cour', body: '#3e1f47', pip: '#d4af37', accent: '#d4af37', symbol: 'oeil', metalness: 0.4, roughness: 0.35 },
  neutre: { id: 'neutre', body: '#efe6d2', pip: '#1d1712', accent: '#8b1a1a', symbol: 'point', roughness: 0.35 },
};

/** Thème de dés d'une faction, d'après son nom (variantes comprises : le nom de la faction mère est entre parenthèses). */
export function diceThemeFor(faction: string): DiceTheme {
  const f = faction.toLowerCase();
  const pick = (k: string) => DICE_THEMES[k];
  if (/pilleur|léviathan|leviathan|chœur|choeur/.test(f)) return pick('pilleurs');
  if (/graal|hégémon|hegemon/.test(f)) return pick('graal');
  if (/serpent|\bcour\b/.test(f)) return pick('cour');
  if (/sultanat|mur de fer|alamut|sagesse/.test(f)) return pick('sultanat');
  if (/affliction|lazare|troupeau/.test(f)) return pick('affliction');
  if (/pèlerin|pelerin|plaie|méthode|methode/.test(f)) return pick('pelerins');
  if (/hérétique|heretique|avarice|fantôme|fantome/.test(f)) return pick('heretiques');
  if (/antioche|alba|papaux|abyssinie|éire|eire|prusse/.test(f)) return pick('antioche');
  return pick('neutre');
}

export interface DiceGroup {
  /** Valeurs tirées, dans l'ordre. */
  values: number[];
  /** Indices des dés gardés (les autres sont grisés une fois posés). */
  keep?: number[];
  /** Couleur du dé (CSS). */
  color?: string;
  /** Couleur de chaque dé, si elles diffèrent (ex. départage entre deux joueurs). */
  colors?: string[];
  /** Thème de faction (prioritaire sur `color`). */
  theme?: DiceTheme;
  /** Thème de chaque dé (ex. départage : un dé par bande). */
  themes?: DiceTheme[];
  /** Légende affichée pendant le lancer. */
  label?: string;
}

const LS = 'tc-dice3d';
export interface DicePrefs { enabled: boolean; sound: boolean; volume: number }
export function dicePrefs(): DicePrefs {
  try { return { enabled: true, sound: true, volume: 0.7, ...JSON.parse(localStorage.getItem(LS) ?? '{}') }; }
  catch { return { enabled: true, sound: true, volume: 0.7 }; }
}
export function setDicePrefs(p: Partial<DicePrefs>) { localStorage.setItem(LS, JSON.stringify({ ...dicePrefs(), ...p })); }

const SIZE = 1.6;           // arête du dé
const STEP = 1 / 60;
const MAX_STEPS = 60 * 6;
// Valeur portée par chaque face de BoxGeometry : +x, −x, +y, −y, +z, −z (faces opposées = 7).
const BASE_FACES = [1, 6, 2, 5, 3, 4];
const NORMALS = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)];

interface Frame { p: Float32Array; q: Float32Array }
interface Hit { step: number; v: number }

export class Dice3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
  private meshes: THREE.Mesh[] = [];
  private faceTex = new Map<string, THREE.Texture>();
  private audio: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private halfW = 10;
  private halfD = 6;
  private busy: Promise<void> = Promise.resolve();
  private skip: (() => void) | null = null;
  private caption: HTMLDivElement;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const el = this.renderer.domElement;
    el.className = 'dice-layer';
    host.appendChild(el);
    this.caption = document.createElement('div');
    this.caption.className = 'dice-caption';
    this.caption.hidden = true;
    host.appendChild(this.caption);
    el.addEventListener('pointerdown', () => this.skip?.());
    this.caption.addEventListener('pointerdown', () => this.skip?.());

    this.scene.add(new THREE.HemisphereLight('#fff6e6', '#3a2e22', 1.1));
    const sun = new THREE.DirectionalLight('#ffffff', 2.0);
    sun.position.set(-6, 20, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera as THREE.OrthographicCamera;
    c.left = -20; c.right = 20; c.top = 20; c.bottom = -20;
    this.scene.add(sun);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.35 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.camera.position.set(0, 26, 7);
    this.camera.lookAt(0, 0, 0.6);
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // Zone de lancer : ce que voit la caméra au sol, un peu en retrait des bords.
    const dist = this.camera.position.length();
    const vh = 2 * Math.tan((this.camera.fov * Math.PI) / 360) * dist;
    this.halfD = vh / 2 - 1.5;
    this.halfW = (vh * this.camera.aspect) / 2 - 1.5;
  }

  /** Lance des groupes de dés l'un après l'autre (ex. jet de résolution puis jet de blessure). */
  roll(groups: DiceGroup[]): Promise<void> {
    const prefs = dicePrefs();
    const valid = groups.filter(g => g.values.length);
    if (!prefs.enabled || !valid.length) return Promise.resolve();
    this.busy = this.busy.then(async () => { for (const g of valid) await this.rollOne(g, prefs); });
    return this.busy;
  }

  private async rollOne(group: DiceGroup, prefs: DicePrefs) {
    this.clear();
    const n = group.values.length;
    const { frames, hits } = this.simulate(n);
    const last = frames[frames.length - 1];

    for (let i = 0; i < n; i++) {
      const q = new THREE.Quaternion(last.q[i * 4], last.q[i * 4 + 1], last.q[i * 4 + 2], last.q[i * 4 + 3]);
      let up = 0, best = -2;
      NORMALS.forEach((nv, f) => { const y = nv.clone().applyQuaternion(q).y; if (y > best) { best = y; up = f; } });
      const faces = BASE_FACES.slice();
      const want = faces.indexOf(group.values[i]);
      if (want !== up) {
        // Échange la face du dessus avec celle qui porte la valeur voulue, et leurs opposées (somme 7 conservée).
        const swap = (a: number, b: number) => { [faces[a], faces[b]] = [faces[b], faces[a]]; };
        if (want === (up ^ 1)) swap(up, want);
        else { swap(up, want); swap(up ^ 1, want ^ 1); }
      }
      const plain = group.colors?.[i] ?? group.color;
      const th = group.themes?.[i] ?? group.theme ?? (plain ? plainTheme(plain) : DICE_THEMES.neutre);
      const mats = faces.map(v => new THREE.MeshStandardMaterial({ map: this.texture(v, th), roughness: th.roughness ?? 0.4, metalness: th.metalness ?? 0.05, transparent: true }));
      const mesh = new THREE.Mesh(roundedBox(SIZE), mats);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.meshes.push(mesh);
    }

    this.caption.hidden = !group.label;
    this.caption.textContent = group.label ?? '';
    this.renderer.domElement.classList.add('on');

    // Lecture de la simulation en temps réel, avec le son des chocs.
    await new Promise<void>(resolve => {
      let done = false;
      const start = performance.now();
      let hitIdx = 0;
      this.skip = () => { done = true; };
      const tick = () => {
        const k = done ? frames.length - 1 : Math.min(frames.length - 1, Math.floor((performance.now() - start) / 1000 / STEP));
        this.pose(frames[k]);
        while (hitIdx < hits.length && hits[hitIdx].step <= k) {
          if (!done && prefs.sound) this.clack(hits[hitIdx].v, prefs.volume);
          hitIdx++;
        }
        this.renderer.render(this.scene, this.camera);
        if (k >= frames.length - 1) { resolve(); return; }
        requestAnimationFrame(tick);
      };
      tick();
    });

    // Dés gardés en évidence, les autres grisés.
    if (group.keep && group.keep.length < n) {
      this.meshes.forEach((m, i) => {
        if (group.keep!.includes(i)) return;
        (m.material as THREE.MeshStandardMaterial[]).forEach(mt => { mt.opacity = 0.35; mt.color.set('#888'); });
      });
    }
    this.renderer.render(this.scene, this.camera);
    await this.wait(group.keep ? 1100 : 800);
    this.skip = null;
    this.renderer.domElement.classList.remove('on');
    this.caption.hidden = true;
    await this.wait(250);
    this.clear();
    this.renderer.render(this.scene, this.camera);
  }

  private wait(ms: number) {
    return new Promise<void>(r => { const t = setTimeout(r, ms); this.skip = () => { clearTimeout(t); r(); }; });
  }

  private pose(f: Frame) {
    this.meshes.forEach((m, i) => {
      m.position.set(f.p[i * 3], f.p[i * 3 + 1], f.p[i * 3 + 2]);
      m.quaternion.set(f.q[i * 4], f.q[i * 4 + 1], f.q[i * 4 + 2], f.q[i * 4 + 3]);
    });
  }

  private clear() {
    for (const m of this.meshes) {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material[]).forEach(x => x.dispose());
    }
    this.meshes = [];
  }

  /** Simule le lancer de `n` dés jusqu'à ce qu'ils soient tous immobiles. */
  private simulate(n: number): { frames: Frame[]; hits: Hit[] } {
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82 * 6, 0) });
    world.allowSleep = true;
    const diceMat = new CANNON.Material('die'), floorMat = new CANNON.Material('floor'), wallMat = new CANNON.Material('wall');
    world.addContactMaterial(new CANNON.ContactMaterial(floorMat, diceMat, { friction: 0.12, restitution: 0.45 }));
    world.addContactMaterial(new CANNON.ContactMaterial(wallMat, diceMat, { friction: 0, restitution: 0.75 }));
    world.addContactMaterial(new CANNON.ContactMaterial(diceMat, diceMat, { friction: 0.05, restitution: 0.5 }));
    const floor = new CANNON.Body({ mass: 0, material: floorMat, shape: new CANNON.Plane() });
    floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    world.addBody(floor);
    const wall = (x: number, z: number, ry: number) => {
      const b = new CANNON.Body({ mass: 0, material: wallMat, shape: new CANNON.Plane() });
      b.quaternion.setFromEuler(0, ry, 0); b.position.set(x, 0, z); world.addBody(b);
    };
    const W = this.halfW, D = this.halfD;
    wall(-W, 0, Math.PI / 2); wall(W, 0, -Math.PI / 2); wall(0, -D, 0); wall(0, D, Math.PI);

    const hits: Hit[] = [];
    let step = 0;
    const bodies: CANNON.Body[] = [];
    const h = SIZE / 2;
    for (let i = 0; i < n; i++) {
      const b = new CANNON.Body({ mass: 1, material: diceMat, shape: new CANNON.Box(new CANNON.Vec3(h, h, h)), sleepSpeedLimit: 0.25, sleepTimeLimit: 0.3 });
      // Lancés depuis le bas-gauche de l'écran, vers le centre.
      b.position.set(-W + 1.5 + Math.random() * 2, 3 + i * 1.4, D - 1.5 - Math.random() * 2 - (i % 3));
      b.quaternion.setFromEuler(Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3);
      b.velocity.set(16 + Math.random() * 10, 2 + Math.random() * 3, -(12 + Math.random() * 8));
      b.angularVelocity.set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30);
      b.addEventListener('collide', (e: { contact: CANNON.ContactEquation }) => {
        const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (v > 1.2) hits.push({ step, v });
      });
      world.addBody(b);
      bodies.push(b);
    }
    const frames: Frame[] = [];
    const snap = () => {
      const p = new Float32Array(n * 3), q = new Float32Array(n * 4);
      bodies.forEach((b, i) => { p.set([b.position.x, b.position.y, b.position.z], i * 3); q.set([b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w], i * 4); });
      frames.push({ p, q });
    };
    snap();
    for (step = 1; step <= MAX_STEPS; step++) {
      world.step(STEP);
      snap();
      if (step > 30 && bodies.every(b => b.sleepState === CANNON.Body.SLEEPING)) break;
    }
    hits.sort((a, b) => a.step - b.step);
    return { frames, hits };
  }

  /** Texture d'une face : points (ou symbole de faction sur le 1) sur fond coloré. */
  private texture(v: number, th: DiceTheme): THREE.Texture {
    const key = `${v}|${th.id}|${th.body}|${th.pip}`;
    const hit = this.faceTex.get(key); if (hit) return hit;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = th.body; x.fillRect(0, 0, 128, 128);
    const g = x.createRadialGradient(64, 64, 20, 64, 64, 95);
    g.addColorStop(0, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0.18)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const pips: Record<number, [number, number][]> = {
      1: [[64, 64]], 2: [[34, 34], [94, 94]], 3: [[30, 30], [64, 64], [98, 98]],
      4: [[34, 34], [94, 34], [34, 94], [94, 94]], 5: [[32, 32], [96, 32], [64, 64], [32, 96], [96, 96]],
      6: [[34, 28], [94, 28], [34, 64], [94, 64], [34, 100], [94, 100]],
    };
    if (v === 1 && th.symbol !== 'point') drawSymbol(x, th.symbol, th.accent, th.body);
    else {
      x.fillStyle = v === 1 ? th.accent : th.pip;
      for (const [px, py] of pips[v]) {
        x.beginPath(); x.arc(px, py, v === 1 ? 17 : 11, 0, Math.PI * 2); x.fill();
        // Léger creux : ombre en haut à gauche du point.
        x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2; x.beginPath(); x.arc(px, py, v === 1 ? 17 : 11, Math.PI * 0.9, Math.PI * 1.6); x.stroke();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    this.faceTex.set(key, t);
    return t;
  }

  /** Bruit d'un dé qui heurte la table : bref éclat de bruit filtré. */
  private clack(v: number, volume: number) {
    try {
      this.audio ??= new AudioContext();
      const a = this.audio;
      if (a.state === 'suspended') a.resume();
      if (!this.noise) {
        const len = Math.floor(a.sampleRate * 0.25);
        this.noise = a.createBuffer(1, len, a.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      const t = a.currentTime;
      const src = a.createBufferSource();
      src.buffer = this.noise;
      const bp = a.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800 + Math.random() * 2600;
      bp.Q.value = 3 + Math.random() * 4;
      const gain = a.createGain();
      const amp = Math.min(1, v / 14) * volume * 0.9;
      gain.gain.setValueAtTime(amp, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.05 + Math.random() * 0.04);
      src.connect(bp).connect(gain).connect(a.destination);
      src.start(t, Math.random() * 0.15, 0.1);
      // Petit « toc » grave du bois sous les dés.
      if (v > 5) {
        const o = a.createOscillator(), og = a.createGain();
        o.frequency.value = 140 + Math.random() * 60;
        og.gain.setValueAtTime(amp * 0.4, t);
        og.gain.exponentialRampToValueAtTime(0.0008, t + 0.06);
        o.connect(og).connect(a.destination);
        o.start(t); o.stop(t + 0.07);
      }
    } catch { /* pas d'audio disponible */ }
  }
}

/** Cube aux arêtes adoucies, avec les mêmes groupes de faces que BoxGeometry. */
function roundedBox(size: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(size, size, size, 6, 6, 6);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3(), h = size / 2, r = size * 0.14, inner = h - r;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const c = new THREE.Vector3(Math.max(-inner, Math.min(inner, v.x)), Math.max(-inner, Math.min(inner, v.y)), Math.max(-inner, Math.min(inner, v.z)));
    const d = v.clone().sub(c);
    if (d.lengthSq() > 1e-9) v.copy(c.add(d.setLength(r)));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function luminance(css: string): number {
  const c = new THREE.Color(css);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

/** Thème uni à partir d'une simple couleur (points clairs sur fond sombre). */
function plainTheme(color: string): DiceTheme {
  const dark = luminance(color) < 0.35;
  return { id: 'uni-' + color, body: color, pip: dark ? '#f3ead6' : '#1d1712', accent: dark ? '#f3ead6' : '#8b1a1a', symbol: 'point' };
}

/** Symbole de faction dessiné sur la face 1 (128 × 128). */
export function drawSymbol(x: CanvasRenderingContext2D, sym: DiceTheme['symbol'], color: string, body: string) {
  x.save();
  x.fillStyle = color; x.strokeStyle = color; x.lineCap = 'round'; x.lineJoin = 'round';
  x.translate(64, 64);
  switch (sym) {
    case 'croix': // croix latine
      x.fillRect(-7, -40, 14, 80); x.fillRect(-26, -22, 52, 14); break;
    case 'croix-inversee':
      x.fillRect(-7, -40, 14, 80); x.fillRect(-26, 8, 52, 14); break;
    case 'croissant':
      x.beginPath(); x.arc(-4, 0, 34, 0, Math.PI * 2); x.fill();
      x.fillStyle = body; x.beginPath(); x.arc(10, -6, 29, 0, Math.PI * 2); x.fill();
      x.fillStyle = color; star(x, 22, 8, 9); break;
    case 'ancre':
      x.lineWidth = 8;
      x.beginPath(); x.moveTo(0, -30); x.lineTo(0, 34); x.stroke();
      x.beginPath(); x.moveTo(-18, -18); x.lineTo(18, -18); x.stroke();
      x.beginPath(); x.arc(0, -38, 8, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.arc(0, 6, 30, Math.PI * 0.15, Math.PI * 0.85); x.stroke();
      x.beginPath(); x.moveTo(-34, 14); x.lineTo(-26, 22); x.lineTo(-20, 12); x.fill();
      x.beginPath(); x.moveTo(34, 14); x.lineTo(26, 22); x.lineTo(20, 12); x.fill(); break;
    case 'calice':
      x.beginPath(); x.moveTo(-28, -34); x.lineTo(28, -34); x.quadraticCurveTo(26, 2, 0, 6); x.quadraticCurveTo(-26, 2, -28, -34); x.fill();
      x.fillRect(-5, 4, 10, 24); x.beginPath(); x.ellipse(0, 32, 22, 7, 0, 0, Math.PI * 2); x.fill(); break;
    case 'oeil':
      x.beginPath(); x.moveTo(-40, 0); x.quadraticCurveTo(0, -36, 40, 0); x.quadraticCurveTo(0, 36, -40, 0); x.fill();
      x.fillStyle = body; x.beginPath(); x.ellipse(0, 0, 7, 17, 0, 0, Math.PI * 2); x.fill(); break;
    default:
      x.beginPath(); x.arc(0, 0, 17, 0, Math.PI * 2); x.fill();
  }
  x.restore();
}
function star(x: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  x.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  x.fill();
}
