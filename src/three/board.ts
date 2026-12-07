import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { GameState, MiniState, GroundType } from '../game/state';
import { TABLE_SIZE, profileOf, baseRadius, baseGap } from '../game/state';
import { SCENARIOS } from '../data/rules';
import { makeBase, proceduralFigure, loadCustomModel, fileModelKey } from './figures';
import { designKey } from './minis/designs';
import { buildTerrain, outline } from './terrain3d';
import { activationToken, TOKEN_RADIUS } from './tokens';
import { diceThemeFor } from './dice3d';
import { sight, pathInfo, placementError, crossesEnemy, terrainLabel } from '../game/terrain';
import { controller, objPos, CONTROL_RANGE } from '../game/objectives';
import { groundGeometry, groundHeight, groundSig } from './ground';
import { viewPrefs, onViewPrefs, type ViewPrefs } from './viewprefs';

/** Calques : 2 = décors (occultants), 3 = figurines (silhouettes). */
const L_TERRAIN = 2, L_MINI = 3;

export type Tool = 'select' | 'measure' | 'target';
export type MoveKind = 'deplacement' | 'course' | 'charge' | 'repli' | 'libre';
/** Déplacement déclaré : la figurine peut être déplacée de `max` pouces au plus (centre à centre). */
export interface MoveMode { uid: string; kind: MoveKind; max: number; label: string; /** Points déjà parcourus (segments précédents). */ path?: { x: number; z: number }[] }

interface MiniView {
  root: THREE.Group;      // position/rotation sur la table
  body: THREE.Group;      // la figurine (couchée si À terre)
  markers: THREE.Group;   // jetons Sang / Bénédiction
  ring: THREE.Mesh;       // anneau de sélection
  label: CSS2DObject;
  key: string;            // signature pour savoir quand reconstruire
  modelKey: string;
}

export interface BoardEvents {
  select(uid: string | null): void;
  hover(uid: string | null): void;
  /** `armed` : fin d'un déplacement déclaré (sinon placement libre ou rotation). */
  moved(uid: string, x: number, z: number, rot: number, dist: number, armed: boolean): void;
  objectiveMoved(id: string, x: number, z: number): void;
  target(uid: string): void;
  cancelTool(): void;
  /** La figurine peut-elle être déplacée maintenant ? `free` : Maj enfoncée (placement libre). */
  canDrag(uid: string, free: boolean): boolean;
  /** Mode décors : sélection et déplacement d'un décor. */
  terrainSelect(id: string | null): void;
  terrainMoved(id: string, x: number, z: number): void;
}

const tmpV = new THREE.Vector3();
const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export class Board {
  renderer: THREE.WebGLRenderer;
  labels: CSS2DRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  tool: Tool = 'select';
  selected: string | null = null;
  hovered: string | null = null;
  showGrid = false;
  modelKeys = new Set<string>();
  moveMode: MoveMode | null = null;
  /** Mode « Décors » : on manipule les décors au lieu des figurines. */
  editTerrain = false;
  selTerrain: string | null = null;
  private terrainViews = new Map<string, { grp: THREE.Group; sig: string }>();
  private terrainGroup = new THREE.Group();

  private views = new Map<string, MiniView>();
  private objViews = new Map<string, THREE.Group>();
  private g: GameState | null = null;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private deployGroup = new THREE.Group();
  private grid: THREE.GridHelper;
  private overlay = new THREE.Group();        // anneaux de mouvement, lignes de mesure…
  private rangeGroup = new THREE.Group();     // portées d'armes
  private drag: { uid?: string; obj?: string; ter?: string; sx: number; sz: number; ox: number; oz: number; moved: boolean; max?: number } | null = null;
  private measure: { a: THREE.Vector3; b: THREE.Vector3; ra: number; rb: number; line: THREE.Line; label: CSS2DObject; active: boolean } | null = null;
  private keys = new Set<string>();
  private host: HTMLElement;
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private ground!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private groundKey = '';
  private vp: ViewPrefs = viewPrefs();
  private depthMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  private silMat = new THREE.MeshBasicMaterial({ color: '#9fd0ff', transparent: true, opacity: 0.38, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false });

  constructor(host: HTMLElement, private ev: BoardEvents) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.appendChild(this.renderer.domElement);

    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'labels-layer';
    host.appendChild(this.labels.domElement);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
    this.camera.position.set(TABLE_SIZE / 2, 34, TABLE_SIZE + 22);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(TABLE_SIZE / 2, 0, TABLE_SIZE / 2);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.minDistance = 3;
    this.controls.maxDistance = 120;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls.screenSpacePanning = false;

    this.buildWorld();
    this.grid = new THREE.GridHelper(TABLE_SIZE, TABLE_SIZE, 0x2b2218, 0x2b2218);
    this.grid.position.set(TABLE_SIZE / 2, 0.012, TABLE_SIZE / 2);
    (this.grid.material as THREE.Material).transparent = true;
    (this.grid.material as THREE.Material).opacity = 0.35;
    this.grid.visible = false;
    this.scene.add(this.grid, this.deployGroup, this.overlay, this.rangeGroup, this.terrainGroup);

    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.bindInput();
    this.renderer.setAnimationLoop(() => this.frame());
    onViewPrefs(p => { this.vp = p; });
  }

  // -------------------------------------------------------------------- monde
  private buildWorld() {
    this.scene.background = new THREE.Color('#15120e');
    this.scene.fog = new THREE.Fog('#15120e', 70, 160);
    this.hemi = new THREE.HemisphereLight('#d8cdb8', '#2b2217', 0.9);
    this.scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#fff1d6', 2.2);
    sun.position.set(TABLE_SIZE * 0.2, 40, TABLE_SIZE * 0.1);
    sun.target.position.set(TABLE_SIZE / 2, 0, TABLE_SIZE / 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    const c = sun.shadow.camera as THREE.OrthographicCamera;
    c.left = -30; c.right = 30; c.top = 30; c.bottom = -30; c.near = 1; c.far = 120;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun, sun.target);

    // Plateau : boue texturée procédurale
    const tex = this.groundTexture('boue');
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.anisotropy = 8;
    // Plateau : champ de hauteur (creusé par les tranchées et les cratères) posé sur un caisson
    this.ground = new THREE.Mesh(groundGeometry([]), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    this.ground.receiveShadow = this.ground.castShadow = true;
    this.ground.name = 'table';
    this.scene.add(this.ground);
    const table = new THREE.Mesh(new THREE.BoxGeometry(TABLE_SIZE, 1, TABLE_SIZE),
      new THREE.MeshStandardMaterial({ color: '#241b13', roughness: 1 }));
    table.position.set(TABLE_SIZE / 2, -2.3, TABLE_SIZE / 2);
    this.scene.add(table);
    // Cadre en bois
    const wood = new THREE.MeshStandardMaterial({ color: '#3a2716', roughness: 0.7 });
    const t = 0.8, L = TABLE_SIZE + 2 * t;
    for (const [x, z, w, d] of [[TABLE_SIZE / 2, -t / 2, L, t], [TABLE_SIZE / 2, TABLE_SIZE + t / 2, L, t], [-t / 2, TABLE_SIZE / 2, t, TABLE_SIZE], [TABLE_SIZE + t / 2, TABLE_SIZE / 2, t, TABLE_SIZE]] as const) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 2.6, d), wood);
      b.position.set(x, -1.05, z); b.castShadow = b.receiveShadow = true; this.scene.add(b);
    }
    // Sol de la pièce
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#1d1813', roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(TABLE_SIZE / 2, -12, TABLE_SIZE / 2); this.scene.add(floor);
    const legs = new THREE.MeshStandardMaterial({ color: '#2c1e12' });
    for (const [x, z] of [[1, 1], [TABLE_SIZE - 1, 1], [1, TABLE_SIZE - 1], [TABLE_SIZE - 1, TABLE_SIZE - 1]]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(1.5, 11, 1.5), legs); l.position.set(x, -6.5, z); this.scene.add(l);
    }
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.labels.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame() {
    // Déplacement clavier de la caméra (ZQSD / WASD / flèches)
    const k = this.keys;
    if (k.size && !this.drag) {
      const fwd = new THREE.Vector3(); this.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
      const step = 0.012 * this.camera.position.distanceTo(this.controls.target) + 0.1;
      const mv = new THREE.Vector3();
      if (k.has('z') || k.has('w') || k.has('arrowup')) mv.add(fwd);
      if (k.has('s') || k.has('arrowdown')) mv.sub(fwd);
      if (k.has('d') || k.has('arrowright')) mv.add(right);
      if (k.has('q') || k.has('a') || k.has('arrowleft')) mv.sub(right);
      if (mv.lengthSq()) { mv.normalize().multiplyScalar(step); this.camera.position.add(mv); this.controls.target.add(mv); }
    }
    this.controls.update();
    this.updateLight();
    if (this.beacon) { const a = this.beacon.getObjectByName('arrow'); if (a) a.position.y = 2 + 0.25 * Math.sin(performance.now() / 180); }
    this.renderer.render(this.scene, this.camera);
    if (this.vp.xray && this.views.size && this.terrainViews.size) this.renderSilhouettes();
    this.labels.render(this.scene, this.camera);
  }

  /** Oriente le soleil : fixe, ou du côté de la caméra pour éclairer ce que l'on regarde. */
  private updateLight() {
    const p = this.vp, c = TABLE_SIZE / 2;
    let az = p.az * Math.PI / 180;
    if (p.follow) {
      const d = this.camera.position.clone().sub(this.controls.target);
      az += Math.atan2(d.x, d.z);
    }
    const el = Math.max(10, Math.min(89, p.el)) * Math.PI / 180;
    this.sun.position.set(c + Math.sin(az) * Math.cos(el) * 50, Math.sin(el) * 50, c + Math.cos(az) * Math.cos(el) * 50);
    this.sun.intensity = 2.2 * p.power;
    this.hemi.intensity = 0.9 * (0.5 + 0.5 * p.power);
  }

  /** Silhouettes des figurines masquées par un décor (dessinées par-dessus, à travers). */
  private renderSilhouettes() {
    const r = this.renderer, sc = this.scene;
    for (const v of this.views.values()) if (v.root.visible) v.body.traverse(o => { if ((o as THREE.Mesh).isMesh) o.layers.enable(L_MINI); });
    const bg = sc.background;
    r.autoClear = false; r.shadowMap.autoUpdate = false; sc.background = null;
    r.clearDepth();
    this.camera.layers.set(L_TERRAIN); sc.overrideMaterial = this.depthMat; r.render(sc, this.camera);
    this.camera.layers.set(L_MINI); sc.overrideMaterial = this.silMat; r.render(sc, this.camera);
    this.camera.layers.set(0); sc.overrideMaterial = null; sc.background = bg;
    r.autoClear = true; r.shadowMap.autoUpdate = true;
  }

  /** Hauteur du sol (fond des tranchées, cratères). */
  groundAt(x: number, z: number) { return groundHeight(this.g?.terrain, x, z); }

  private groundType: GroundType = 'boue';
  private groundTexture(type: GroundType) {
    const tex = new THREE.CanvasTexture(groundCanvas(type));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.anisotropy = 8;
    return tex;
  }

  private syncGround(g: GameState) {
    const type = g.ground ?? 'boue';
    if (type !== this.groundType) {
      this.groundType = type;
      const m = this.ground.material;
      m.map?.dispose(); m.map = this.groundTexture(type); m.roughness = type === 'neige' ? 0.75 : 0.95; m.needsUpdate = true;
    }
    const k = groundSig(g.terrain);
    if (k === this.groundKey) return;
    this.groundKey = k;
    groundGeometry(g.terrain, this.ground.geometry);
  }

  cameraState(): GameState['camera'] {
    const p = this.camera.position, t = this.controls.target;
    return { pos: [p.x, p.y, p.z], target: [t.x, t.y, t.z] };
  }
  setCamera(c?: GameState['camera']) {
    if (!c) return;
    this.camera.position.set(...c.pos);
    this.controls.target.set(...c.target);
  }
  viewFrom(side: 0 | 1 | 'top') {
    const m = TABLE_SIZE / 2;
    this.controls.target.set(m, 0, m);
    if (side === 'top') this.camera.position.set(m, 55, m + 0.01);
    else this.camera.position.set(m, 30, side === 0 ? TABLE_SIZE + 20 : -20);
  }
  focusOn(uid: string) {
    const m = this.g?.minis.find(x => x.uid === uid); if (!m) return;
    const d = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    this.controls.target.set(m.x, 0, m.z);
    this.camera.position.copy(this.controls.target).add(d.setLength(Math.min(d.length(), 18)));
  }
  setGrid(on: boolean) { this.showGrid = on; this.grid.visible = on; }

  // -------------------------------------------------------------- synchronisation
  sync(g: GameState) {
    this.g = g;
    const alive = new Set<string>();
    for (const m of g.minis) {
      alive.add(m.uid);
      const p = profileOf(g, m);
      const color = g.sides[m.side].warband.color;
      // Modèle importé pour cette figurine, sinon celui choisi dans le constructeur,
      // sinon celui de son type d'unité (bibliothèque).
      const own = `${g.sides[m.side].warband.id}/${p.id}`;
      const modelKey = this.modelKeys.has(own) ? own
        : p.modelFile === '' ? ''
        : p.modelFile ? fileModelKey(p.modelFile)
        : `unit:${designKey(p) ?? p.type}`;
      const sig = [p.base, p.baseW, p.look, color, this.hasModel(modelKey) ? modelKey : 'proc'].join('|');
      let v = this.views.get(m.uid);
      if (!v || v.key !== sig) {
        if (v) this.scene.remove(v.root);
        v = this.buildMini(m, sig, modelKey);
        this.views.set(m.uid, v);
      }
      this.updateMini(v, m);
    }
    for (const [id, v] of this.views) if (!alive.has(id)) { this.scene.remove(v.root); v.label.element.remove(); this.views.delete(id); }
    this.syncObjectives(g);
    this.syncDeploy(g);
    this.syncTerrain(g);
    if (this.selected && !g.minis.some(m => m.uid === this.selected && !m.ooa)) this.selected = null;
    this.refreshSelectionFx();
  }

  /** Un modèle 3D est-il disponible pour cette clé ? Les fichiers choisis dans le constructeur sont tentés au chargement. */
  private hasModel(key: string) { return key.startsWith('file:') || this.modelKeys.has(key); }

  private buildMini(m: MiniState, sig: string, modelKey: string): MiniView {
    const g = this.g!;
    const p = profileOf(g, m);
    const color = g.sides[m.side].warband.color;
    const root = new THREE.Group();
    root.userData.uid = m.uid;
    const base = makeBase(p.base, color, p.baseW);
    root.add(base);
    const body = new THREE.Group();
    body.position.y = 0.13;
    const proc = proceduralFigure(p, color);
    ownMaterials(proc);
    body.add(proc);
    if (this.hasModel(modelKey)) {
      loadCustomModel(modelKey, p, color).then(obj => { if (obj) { ownMaterials(obj); body.remove(proc); body.add(obj); this.updateMini(this.views.get(m.uid)!, this.g!.minis.find(x => x.uid === m.uid) ?? m); } });
    }
    root.add(body);
    const markers = new THREE.Group();
    root.add(markers);
    const r = baseRadius(p);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r + 0.06, r + 0.16, 48), new THREE.MeshBasicMaterial({ color: '#f2d27a', transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; ring.visible = false;
    root.add(ring);
    const el = document.createElement('div');
    el.className = 'mini-label';
    const label = new CSS2DObject(el);
    label.position.set(0, 1.9 * Math.max(1, p.base / 32), 0);
    root.add(label);
    this.scene.add(root);
    return { root, body, markers, ring, label, key: sig, modelKey };
  }

  private updateMini(v: MiniView, m: MiniState) {
    const g = this.g!;
    const p = profileOf(g, m);
    v.root.visible = !m.ooa;
    v.root.position.set(m.x, this.groundAt(m.x, m.z), m.z);
    v.root.rotation.y = m.rot;
    // Couchée si À terre
    v.body.rotation.set(m.down ? -Math.PI / 2 : 0, 0, 0);
    v.body.position.set(0, m.down ? 0.25 : 0.13, m.down ? 0.45 * Math.max(1, p.base / 32) : 0);
    // Figurine activée : légèrement grisée
    v.body.traverse(o => {
      const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (mm && 'emissive' in mm) { mm.transparent = m.activated; mm.opacity = m.activated ? 0.55 : 1; }
    });
    // Jetons
    v.markers.clear();
    const r = baseRadius(p);
    const tok = (n: number, color: string, angle: number) => {
      for (let i = 0; i < n; i++) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 20), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
        t.position.set(Math.cos(angle) * (r + 0.25), 0.05 + i * 0.085, Math.sin(angle) * (r + 0.25));
        t.castShadow = true;
        v.markers.add(t);
      }
    };
    tok(m.blood, '#a01818', 0.6);
    tok(m.blessing, '#e2b93b', 2.5);
    // Jeton d'activation, à droite du socle
    if (m.activated && !m.ooa) {
      const t = activationToken(diceThemeFor(g.sides[m.side].warband.faction));
      t.position.x = r + TOKEN_RADIUS + 0.12; t.position.z = -0.15;
      t.rotation.y = 0.3;
      v.markers.add(t);
    }
    v.markers.rotation.y = -m.rot; // les jetons restent du même côté à l'écran
    const status = [m.down ? 'À terre' : '', m.activated ? 'activée' : ''].filter(Boolean).join(' · ');
    v.label.element.innerHTML = `<b>${esc(p.name)}</b>${status ? `<span>${status}</span>` : ''}`;
    v.label.element.style.setProperty('--c', g.sides[m.side].warband.color);
  }

  private syncObjectives(g: GameState) {
    const alive = new Set<string>();
    for (const o of g.objectives) {
      alive.add(o.id);
      let v = this.objViews.get(o.id);
      if (!v) {
        v = new THREE.Group();
        v.userData.obj = o.id;
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.79, 0.79, 0.1, 40), new THREE.MeshStandardMaterial({ color: '#c9b37a', metalness: 0.5, roughness: 0.4 }));
        disc.position.y = 0.05; disc.castShadow = disc.receiveShadow = true;
        const ico = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshStandardMaterial({ color: '#e8d9a8', emissive: '#4a3a10', metalness: 0.6, roughness: 0.3 }));
        ico.position.y = 0.55; ico.castShadow = true;
        v.add(disc, ico);
        const el = document.createElement('div'); el.className = 'obj-label';
        const lab = new CSS2DObject(el); lab.position.y = 1.2; v.add(lab);
        // Zone de contrôle : socle à 3” ou moins du centre du marqueur.
        const ring = new THREE.Mesh(new THREE.RingGeometry(CONTROL_RANGE - 0.05, CONTROL_RANGE + 0.05, 64), new THREE.MeshBasicMaterial({ color: '#c9b37a', transparent: true, opacity: 0.35, depthWrite: false }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.userData.ring = true; v.add(ring);
        this.scene.add(v);
        this.objViews.set(o.id, v);
      }
      const pos = objPos(g, o);
      v.visible = !o.gone;
      v.position.set(pos.x, this.groundAt(pos.x, pos.z) + (o.carrier ? 1.4 : 0), pos.z);
      const ctl = controller(g, o);
      const col = ctl == null ? '#c9b37a' : g.sides[ctl].warband.color;
      ((v.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial).color.set(col);
      const ring = v.children[3] as THREE.Mesh;
      ring.visible = !o.carrier;
      (ring.material as THREE.MeshBasicMaterial).color.set(col);
      (v.children[0] as THREE.Mesh).visible = !o.carrier;
      const el = (v.children[2] as CSS2DObject).element;
      el.textContent = o.label + (o.carrier ? ' (porté)' : ctl != null ? ` · ${g.sides[ctl].warband.name}` : '');
      el.style.setProperty('--c', col);
    }
    for (const [id, v] of this.objViews) if (!alive.has(id)) {
      this.scene.remove(v); (v.children[2] as CSS2DObject).element.remove(); this.objViews.delete(id);
    }
  }

  private syncTerrain(g: GameState) {
    const alive = new Set<string>();
    for (const t of g.terrain ?? []) {
      alive.add(t.id);
      const sig = `${t.kind}|${t.w}|${t.d}`;
      let v = this.terrainViews.get(t.id);
      if (!v || v.sig !== sig) {
        if (v) this.terrainGroup.remove(v.grp);
        const grp = new THREE.Group();
        grp.userData.terrain = t.id;
        grp.add(buildTerrain(t));
        grp.traverse(o => { if ((o as THREE.Mesh).isMesh) o.layers.enable(L_TERRAIN); });
        v = { grp, sig };
        this.terrainViews.set(t.id, v);
        this.terrainGroup.add(grp);
      }
      v.grp.position.set(t.x, 0, t.z);
      v.grp.rotation.y = -t.rot;
      // Contour de sélection
      const old = v.grp.getObjectByName('outline'); if (old) v.grp.remove(old);
      if (this.editTerrain && t.id === this.selTerrain) { const o = outline(t, '#f2d27a'); o.name = 'outline'; v.grp.add(o); }
      else if (this.editTerrain) { const o = outline(t, '#7d8f6a'); o.name = 'outline'; v.grp.add(o); }
    }
    for (const [id, v] of this.terrainViews) if (!alive.has(id)) { this.terrainGroup.remove(v.grp); this.terrainViews.delete(id); }
    this.syncGround(g);
  }

  setEditTerrain(on: boolean) {
    this.editTerrain = on;
    if (!on) this.selTerrain = null;
    if (this.g) this.syncTerrain(this.g);
  }
  selectTerrain(id: string | null) {
    this.selTerrain = id;
    if (this.g) this.syncTerrain(this.g);
  }
  private pickTerrain(): string | null {
    const hit = this.raycaster.intersectObjects([this.terrainGroup], true)[0];
    let o: THREE.Object3D | null = hit?.object ?? null;
    while (o && !o.userData.terrain) o = o.parent;
    if (o) return o.userData.terrain;
    // Décor bas (barbelés, cratère) : on clique dans son emprise au sol.
    const p = this.floorPoint(); if (!p || !this.g) return null;
    const t = (this.g.terrain ?? []).find(t => {
      const dx = p.x - t.x, dz = p.z - t.z, c = Math.cos(t.rot), s = Math.sin(t.rot);
      const lx = dx * c + dz * s, lz = -dx * s + dz * c;
      return Math.abs(lx) <= t.w / 2 && Math.abs(lz) <= t.d / 2;
    });
    return t?.id ?? null;
  }

  private syncDeploy(g: GameState) {
    clearGroup(this.deployGroup);
    if (g.phase !== 'deploiement') return;
    const sc = SCENARIOS.find(s => s.id === g.scenarioId);
    const d = sc?.deploy ?? 6;
    ([0, 1] as const).forEach(side => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(TABLE_SIZE, d), new THREE.MeshBasicMaterial({ color: g.sides[side].warband.color, transparent: true, opacity: 0.18, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(TABLE_SIZE / 2, 0.015, side === 0 ? TABLE_SIZE - d / 2 : d / 2);
      this.deployGroup.add(mesh);
    });
  }

  // ------------------------------------------------------------ sélection et portées
  select(uid: string | null) {
    this.selected = uid;
    this.refreshSelectionFx();
  }

  /** Figurine survolée dans la liste de gauche : mise en évidence sur la table (anneau, nom, balise). */
  highlight(uid: string | null) {
    if (uid === this.listHover) return;
    this.listHover = uid;
    this.refreshSelectionFx();
  }
  private listHover: string | null = null;
  private beacon: THREE.Group | null = null;

  private refreshSelectionFx() {
    for (const [id, v] of this.views) {
      const lit = id === this.selected || id === this.hovered || id === this.listHover;
      v.ring.visible = lit;
      (v.ring.material as THREE.MeshBasicMaterial).color.set(id === this.listHover && id !== this.selected ? '#7fe0ff' : id === this.selected ? '#f2d27a' : '#9fc2d6');
      v.label.element.classList.toggle('show', lit);
    }
    // Balise lumineuse au-dessus de la figurine survolée dans la liste
    if (this.beacon) { this.beacon.removeFromParent(); this.beacon = null; }
    const hv = this.listHover ? this.views.get(this.listHover) : undefined;
    if (hv && hv.root.visible) {
      const b = new THREE.Group();
      const m = new THREE.MeshBasicMaterial({ color: '#7fe0ff', transparent: true, opacity: 0.35, depthWrite: false });
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 8), m); col.position.y = 4.2;
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 16), new THREE.MeshBasicMaterial({ color: '#7fe0ff', transparent: true, opacity: 0.9, depthWrite: false }));
      arrow.rotation.x = Math.PI; arrow.position.y = 2.0; arrow.name = 'arrow';
      b.add(col, arrow); b.renderOrder = 9;
      hv.root.add(b); this.beacon = b;
    }
    this.updateHoverDistance();
  }

  /** Arme (ou désarme) un déplacement déclaré et affiche son cercle. */
  armMove(mm: MoveMode | null) {
    this.moveMode = mm;
    clearGroup(this.overlay);
    if (!mm || !this.g) return;
    const m = this.g.minis.find(x => x.uid === mm.uid); if (!m) return;
    this.overlay.add(circle(m.x, m.z, mm.max, mm.kind === 'charge' ? '#e05a4a' : '#e7d48c', `${mm.label} : ${fmtIn(mm.max)}${mm.path ? ' restants' : ''} : fais glisser la figurine`, true));
    this.drawPath(mm.path, m.x, m.z);
  }

  /** Trajet déjà parcouru pendant ce mouvement (segments successifs). */
  private drawPath(path: { x: number; z: number }[] | undefined, x: number, z: number) {
    if (!path?.length) return;
    const pts = [...path, { x, z }];
    for (let i = 1; i < pts.length; i++) this.overlay.add(line(new THREE.Vector3(pts[i - 1].x, 0.06, pts[i - 1].z), new THREE.Vector3(pts[i].x, 0.06, pts[i].z), '#8fb0c8'));
  }

  /** Affiche des cercles de portée (en pouces, mesurés depuis le bord du socle). */
  showRanges(uid: string | null, ranges: { r: number; color: string; label: string }[]) {
    clearGroup(this.rangeGroup);
    if (!uid || !this.g) return;
    const m = this.g.minis.find(x => x.uid === uid); if (!m) return;
    const br = baseRadius(profileOf(this.g, m));
    for (const rr of ranges) this.rangeGroup.add(circle(m.x, m.z, rr.r + br, rr.color, rr.label));
  }

  // ------------------------------------------------------------------- entrée
  private bindInput() {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', e => this.onDown(e));
    el.addEventListener('pointermove', e => this.onMove(e));
    window.addEventListener('pointerup', e => this.onUp(e));
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => {
      if (this.selected && (e.altKey || this.drag)) {
        e.preventDefault(); e.stopPropagation();
        this.rotateSelected(e.deltaY > 0 ? 15 : -15);
      }
    }, { capture: true, passive: false });
    window.addEventListener('keydown', e => {
      if ((e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]')) return;
      const k = e.key.toLowerCase();
      if (['z', 'q', 's', 'd', 'w', 'a', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k) && !e.ctrlKey && !e.metaKey) this.keys.add(k);
    });
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  rotateSelected(deg: number) {
    if (!this.selected || !this.g) return;
    const m = this.g.minis.find(x => x.uid === this.selected); if (!m) return;
    this.ev.moved(m.uid, m.x, m.z, m.rot + (deg * Math.PI) / 180, 0, false);
  }

  private setPointer(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }
  private floorPoint(): THREE.Vector3 | null {
    return this.raycaster.ray.intersectPlane(FLOOR, tmpV) ? tmpV.clone() : null;
  }
  private pickMini(): string | null {
    const roots = [...this.views.values()].filter(v => v.root.visible).map(v => v.root);
    const hit = this.raycaster.intersectObjects(roots, true)[0];
    let o: THREE.Object3D | null = hit?.object ?? null;
    while (o && !o.userData.uid) o = o.parent;
    return o?.userData.uid ?? null;
  }
  private pickObjective(): string | null {
    const hit = this.raycaster.intersectObjects([...this.objViews.values()], true)[0];
    let o: THREE.Object3D | null = hit?.object ?? null;
    while (o && !o.userData.obj) o = o.parent;
    return o?.userData.obj ?? null;
  }

  private onDown(e: PointerEvent) {
    if (e.button !== 0 || !this.g) return;
    this.setPointer(e);
    const uid = this.pickMini();
    if (this.tool === 'target') {
      if (uid) this.ev.target(uid); else this.ev.cancelTool();
      this.controls.enabled = false;
      return;
    }
    if (this.tool === 'measure') {
      const p = this.floorPoint(); if (!p) return;
      this.controls.enabled = false;
      let ra = 0;
      if (uid) { const m = this.g.minis.find(x => x.uid === uid)!; p.set(m.x, 0, m.z); ra = baseRadius(profileOf(this.g, m)); }
      this.startMeasure(p, ra);
      return;
    }
    if (this.editTerrain) {
      const id = this.pickTerrain();
      this.ev.terrainSelect(id);
      const t = id && this.g.terrain?.find(x => x.id === id);
      const p = this.floorPoint();
      if (t && p) {
        this.controls.enabled = false;
        this.drag = { ter: t.id, sx: t.x, sz: t.z, ox: p.x - t.x, oz: p.z - t.z, moved: false };
      }
      return;
    }
    const obj = uid ? null : this.pickObjective();
    if (uid || obj) {
      const p = this.floorPoint(); if (!p) return;
      this.controls.enabled = false;
      if (uid) {
        const m = this.g.minis.find(x => x.uid === uid)!;
        this.ev.select(uid);
        if (!this.ev.canDrag(uid, e.shiftKey)) { this.controls.enabled = true; return; }
        const armed = !e.shiftKey && this.moveMode?.uid === uid ? this.moveMode.max : undefined;
        this.drag = { uid, sx: m.x, sz: m.z, ox: p.x - m.x, oz: p.z - m.z, moved: false, max: armed };
      } else {
        const o = this.g.objectives.find(x => x.id === obj)!;
        this.drag = { obj: obj!, sx: o.x, sz: o.z, ox: p.x - o.x, oz: p.z - o.z, moved: false };
      }
    } else {
      this.downOnEmpty = { x: e.clientX, y: e.clientY };
    }
  }
  private downOnEmpty: { x: number; y: number } | null = null;

  private onMove(e: PointerEvent) {
    if (!this.g) return;
    this.setPointer(e);
    if (this.measure?.active) {
      const p = this.floorPoint(); if (!p) return;
      let rb = 0;
      const uid = this.pickMini();
      if (uid) { const m = this.g.minis.find(x => x.uid === uid)!; p.set(m.x, 0, m.z); rb = baseRadius(profileOf(this.g, m)); }
      this.measure.b.copy(p); this.measure.rb = rb;
      this.drawMeasure();
      return;
    }
    if (this.drag) {
      const p = this.floorPoint(); if (!p) return;
      let x = clamp(p.x - this.drag.ox, 0.3, TABLE_SIZE - 0.3), z = clamp(p.z - this.drag.oz, 0.3, TABLE_SIZE - 0.3);
      // Déplacement déclaré : on ne peut pas dépasser la distance autorisée.
      const dd = Math.hypot(x - this.drag.sx, z - this.drag.sz);
      if (this.drag.max != null && dd > this.drag.max) {
        const k = this.drag.max / dd; x = this.drag.sx + (x - this.drag.sx) * k; z = this.drag.sz + (z - this.drag.sz) * k;
      }
      if (Math.hypot(x - this.drag.sx, z - this.drag.sz) > 0.05) this.drag.moved = true;
      if (this.drag.uid) {
        const v = this.views.get(this.drag.uid)!;
        v.root.position.set(x, this.groundAt(x, z) + 0.25, z);
        this.drawMoveGuide(this.drag.uid, x, z);
      } else if (this.drag.obj) {
        this.objViews.get(this.drag.obj)!.position.set(x, 0, z);
      } else if (this.drag.ter) {
        this.terrainViews.get(this.drag.ter)?.grp.position.set(x, 0, z);
      }
      return;
    }
    const uid = e.buttons ? null : this.pickMini();
    if (uid !== this.hovered) {
      this.hovered = uid;
      this.refreshSelectionFx();
      this.ev.hover(uid);
      this.renderer.domElement.style.cursor = uid ? (this.tool === 'target' ? 'crosshair' : 'grab') : this.tool === 'select' ? '' : 'crosshair';
    }
  }

  private onUp(e: PointerEvent) {
    this.controls.enabled = true;
    if (this.measure?.active) { this.measure.active = false; return; }
    if (this.drag && this.g) {
      const d = this.drag; this.drag = null;
      clearGroup(this.overlay);
      if (d.uid) {
        const v = this.views.get(d.uid)!;
        const m = this.g.minis.find(x => x.uid === d.uid)!;
        v.root.position.y = this.groundAt(v.root.position.x, v.root.position.z);
        if (d.moved) this.ev.moved(d.uid, v.root.position.x, v.root.position.z, m.rot, Math.hypot(v.root.position.x - d.sx, v.root.position.z - d.sz), d.max != null);
        else v.root.position.set(m.x, this.groundAt(m.x, m.z), m.z);
      } else if (d.obj && d.moved) {
        const v = this.objViews.get(d.obj)!;
        this.ev.objectiveMoved(d.obj, v.position.x, v.position.z);
      } else if (d.ter && d.moved) {
        const v = this.terrainViews.get(d.ter)!;
        this.ev.terrainMoved(d.ter, v.grp.position.x, v.grp.position.z);
      }
      return;
    }
    if (this.downOnEmpty && e.button === 0) {
      const moved = Math.hypot(e.clientX - this.downOnEmpty.x, e.clientY - this.downOnEmpty.y) > 4;
      if (!moved && this.tool === 'select') this.ev.select(null);
    }
    this.downOnEmpty = null;
  }

  // ------------------------------------------------------------------- aides
  private drawMoveGuide(uid: string, x: number, z: number) {
    const g = this.g!, m = g.minis.find(q => q.uid === uid)!, p = profileOf(g, m);
    clearGroup(this.overlay);
    const armed = this.drag?.max != null && this.moveMode?.uid === uid ? this.moveMode : null;
    const mv = armed ? armed.max : m.down ? p.move / 2 : p.move;
    this.overlay.add(circle(m.x, m.z, mv, armed?.kind === 'charge' ? '#e05a4a' : '#e7d48c', armed ? `${armed.label} ${fmtIn(mv)}${armed.path ? ' restants' : ''}` : `${fmtIn(mv)} mouvement (placement libre)`, true));
    if (armed) this.drawPath(armed.path, m.x, m.z);
    const d = Math.hypot(x - m.x, z - m.z);
    const fly = (p.keywords ?? []).some(k => /^VOL/.test(k));
    const info = armed && !fly ? pathInfo(g, m.x, m.z, x, z, baseRadius(p)) : null;
    const cost = info?.cost ?? d;
    const place = placementError(g, m, x, z);
    const thru = armed ? crossesEnemy(g, m, x, z) : null;
    const bad = cost > mv + 1e-3 || !!info?.impassable || !!place || !!thru;
    const col = bad ? '#e05a4a' : info?.dangerous || info?.climb ? '#e0b44a' : '#bfe08a';
    const ln = line(new THREE.Vector3(m.x, 0.05, m.z), new THREE.Vector3(x, 0.05, z), col);
    this.overlay.add(ln);
    const notes = [place ? 'emplacement interdit : ' + place : thru ? 'traverse une figurine ennemie' : '', info?.impassable && !place ? 'infranchissable' : '', cost > d + 0.05 ? `compte ${fmtIn(cost)}` : '', info?.climb ? 'escalade : jet risqué' : '', info?.dangerous ? 'terrain dangereux : jet risqué' : ''].filter(Boolean);
    if (notes.length) this.overlay.add(tag(new THREE.Vector3(x, 3, z), notes.join(' · '), col));
    // Fantôme à la position de départ
    const ghost = new THREE.Mesh(new THREE.CircleGeometry(baseRadius(p), 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, depthWrite: false }));
    ghost.rotation.x = -Math.PI / 2; ghost.position.set(m.x, 0.03, m.z);
    this.overlay.add(ghost);
    this.overlay.add(tag(new THREE.Vector3(x, 1.6, z), `${fmtIn(d)}`, col));
    // Alerte : à 1” d'un ennemi
    const near = g.minis.filter(o => o.side !== m.side && !o.ooa && edgeDist(g, m, o, x, z) <= 1);
    if (near.length && armed?.kind !== 'charge') this.overlay.add(tag(new THREE.Vector3(x, 2.3, z), 'à 1” d’un ennemi : interdit hors charge', '#e05a4a'));
  }

  private startMeasure(p: THREE.Vector3, ra: number) {
    this.clearMeasure();
    const geo = new THREE.BufferGeometry().setFromPoints([p, p]);
    const ln = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#7fd4ff', depthTest: false }));
    ln.renderOrder = 10;
    const el = document.createElement('div'); el.className = 'measure-label';
    const label = new CSS2DObject(el);
    this.scene.add(ln, label);
    this.measure = { a: p.clone(), b: p.clone(), ra, rb: 0, line: ln, label, active: true };
    this.drawMeasure();
  }
  private drawMeasure() {
    const m = this.measure!;
    const a = m.a.clone(), b = m.b.clone();
    const dir = b.clone().sub(a); const len = dir.length();
    const edge = Math.max(0, len - m.ra - m.rb);
    if (len > 1e-6) { dir.normalize(); a.addScaledVector(dir, m.ra); b.addScaledVector(dir, -m.rb); }
    a.y = b.y = 0.2;
    m.line.geometry.setFromPoints([a, b]);
    m.label.position.copy(a.clone().add(b).multiplyScalar(0.5)).setY(0.8);
    m.label.element.textContent = fmtIn(edge) + (m.ra || m.rb ? ' (socle à socle)' : '');
  }
  clearMeasure() {
    if (!this.measure) return;
    this.scene.remove(this.measure.line, this.measure.label);
    this.measure.label.element.remove();
    this.measure = null;
  }

  /** Ligne d'attaque de l'IA : du tireur (ou de l'attaquant) à sa cible. */
  private attackLine = new THREE.Group();
  showAttack(aUid: string, tUid: string, text: string, melee: boolean) {
    this.clearAttack();
    if (!this.g) return;
    const a = this.g.minis.find(m => m.uid === aUid), b = this.g.minis.find(m => m.uid === tUid);
    if (!a || !b) return;
    const col = melee ? '#e0904a' : '#e05a4a';
    const pa = new THREE.Vector3(a.x, 0.9, a.z), pb = new THREE.Vector3(b.x, 0.9, b.z);
    this.attackLine.add(line(pa, pb, col));
    const ring = new THREE.Mesh(new THREE.RingGeometry(baseRadius(profileOf(this.g, b)) + 0.08, baseRadius(profileOf(this.g, b)) + 0.22, 40), new THREE.MeshBasicMaterial({ color: col, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(b.x, 0.04, b.z);
    this.attackLine.add(ring);
    this.attackLine.add(tag(pa.clone().add(pb).multiplyScalar(0.5).setY(1.6), text, col));
    this.scene.add(this.attackLine);
  }
  clearAttack() {
    this.scene.remove(this.attackLine);
    this.attackLine.traverse(o => { if (o instanceof CSS2DObject) o.element.remove(); });
    this.attackLine = new THREE.Group();
  }

  /** Quand une figurine est sélectionnée et qu'on en survole une autre : distance socle à socle. */
  private hoverLine = new THREE.Group();
  private updateHoverDistance() {
    this.scene.remove(this.hoverLine);
    this.hoverLine.traverse(o => { if (o instanceof CSS2DObject) o.element.remove(); });
    this.hoverLine = new THREE.Group();
    if (!this.g || !this.selected || !this.hovered || this.selected === this.hovered) return;
    const a = this.g.minis.find(m => m.uid === this.selected), b = this.g.minis.find(m => m.uid === this.hovered);
    if (!a || !b) return;
    const d = edgeDist(this.g, a, b);
    const pa = new THREE.Vector3(a.x, 0.3, a.z), pb = new THREE.Vector3(b.x, 0.3, b.z);
    let col = '#9fc2d6', txt = fmtIn(d);
    if (a.side !== b.side) {
      const s = sight(this.g, a, b);
      if (!s.visible) { col = '#e05a4a'; txt += ' · hors de vue'; }
      else if (s.cover) { col = '#e0b44a'; txt += ` · COUVERT (${terrainLabel(s.coverBy!).toLowerCase()})`; }
      else txt += ' · à découvert';
    }
    this.hoverLine.add(line(pa, pb, col));
    this.hoverLine.add(tag(pa.clone().add(pb).multiplyScalar(0.5).setY(1), txt, col));
    this.scene.add(this.hoverLine);
  }

  setTool(t: Tool) {
    this.tool = t;
    if (t !== 'measure') this.clearMeasure();
    this.renderer.domElement.style.cursor = t === 'select' ? '' : 'crosshair';
  }

  /** Fait glisser une figurine jusqu'à (x, z) (déplacements de l'IA). */
  animateMini(uid: string, x: number, z: number, ms = 600): Promise<void> {
    const v = this.views.get(uid), m = this.g?.minis.find(q => q.uid === uid);
    if (!v || !m) return Promise.resolve();
    const sx = m.x, sz = m.z, t0 = performance.now();
    v.root.rotation.y = Math.atan2(sx - x, sz - z); // les figurines regardent vers −Z
    return new Promise(res => {
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        const px = sx + (x - sx) * e, pz = sz + (z - sz) * e;
        v.root.position.set(px, this.groundAt(px, pz) + 0.2 * Math.sin(Math.PI * k), pz);
        if (k < 1) requestAnimationFrame(step); else { v.root.position.y = this.groundAt(x, z); res(); }
      };
      step();
    });
  }

  screenshot(): string { return this.renderer.domElement.toDataURL('image/png'); }
}

// ------------------------------------------------------------------ utilitaires
export function edgeDist(g: GameState, a: MiniState, b: MiniState, ax = a.x, az = a.z) {
  return baseGap(g, a, b, ax, az);
}
/** Vide un groupe en retirant aussi les étiquettes HTML (CSS2D) qu'il contient, même imbriquées. */
function clearGroup(grp: THREE.Object3D) {
  grp.traverse(o => { if (o instanceof CSS2DObject) o.element.remove(); });
  grp.clear();
}
/** Chaque figurine a ses propres matériaux (pour la griser sans toucher aux autres). */
function ownMaterials(o: THREE.Object3D) {
  o.traverse(c => { const m = c as THREE.Mesh; if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(x => x.clone()) : m.material.clone(); });
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const fmtIn = (d: number) => `${d.toFixed(1).replace('.', ',')}”`;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

function line(a: THREE.Vector3, b: THREE.Vector3, color: string) {
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color, depthTest: false }));
  l.renderOrder = 10; return l;
}
function circle(x: number, z: number, r: number, color: string, label: string, dashed = false) {
  const grp = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; pts.push(new THREE.Vector3(x + Math.cos(a) * r, 0.04, z + Math.sin(a) * r)); }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const l = dashed
    ? new THREE.Line(geo, new THREE.LineDashedMaterial({ color, dashSize: 0.4, gapSize: 0.25, depthTest: false }))
    : new THREE.Line(geo, new THREE.LineBasicMaterial({ color, depthTest: false }));
  if (dashed) l.computeLineDistances();
  l.renderOrder = 9;
  grp.add(l);
  const fill = new THREE.Mesh(new THREE.RingGeometry(Math.max(0, r - 0.08), r, 96), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
  fill.rotation.x = -Math.PI / 2; fill.position.set(x, 0.03, z);
  grp.add(fill);
  grp.add(tag(new THREE.Vector3(x, 0.3, z - r), label, color, true));
  return grp;
}
function tag(p: THREE.Vector3, text: string, color: string, small = false) {
  const el = document.createElement('div');
  el.className = 'measure-label' + (small ? ' small' : '');
  el.style.borderColor = color;
  el.textContent = text;
  const o = new CSS2DObject(el); o.position.copy(p); return o;
}

/** Texture procédurale du sol (raccordable : les taches débordent sur les bords opposés). */
function groundCanvas(type: GroundType = 'boue'): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d')!;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const P: Record<GroundType, { base: string; hue: [number, number]; sat: [number, number]; lum: [number, number]; dots: string }> = {
    boue: { base: '#5d4b35', hue: [28, 42], sat: [18, 36], lum: [28, 50], dots: '20,14,8' },
    plaine: { base: '#56603a', hue: [62, 95], sat: [22, 40], lum: [24, 42], dots: '24,30,12' },
    neige: { base: '#d9dee2', hue: [200, 215], sat: [8, 22], lum: [78, 96], dots: '120,130,140' },
    desert: { base: '#b39566', hue: [32, 44], sat: [32, 48], lum: [52, 70], dots: '90,66,36' },
    cendres: { base: '#3b3734', hue: [20, 30], sat: [2, 10], lum: [18, 36], dots: '10,9,8' },
  };
  const p = P[type];
  x.fillStyle = p.base; x.fillRect(0, 0, 512, 512);
  const blob = (px: number, py: number, r: number) => { for (const [dx, dy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) { x.beginPath(); x.arc(px + dx, py + dy, r, 0, 7); x.fill(); } };
  for (let i = 0; i < 2600; i++) {
    const r = 2 + rnd() * 26, a = 0.05 + rnd() * 0.12;
    x.fillStyle = `hsla(${p.hue[0] + rnd() * (p.hue[1] - p.hue[0])}, ${p.sat[0] + rnd() * (p.sat[1] - p.sat[0])}%, ${p.lum[0] + rnd() * (p.lum[1] - p.lum[0])}%, ${a})`;
    blob(rnd() * 512, rnd() * 512, r);
  }
  if (type === 'plaine') {
    // Brins d'herbe et touffes jaunies
    for (let i = 0; i < 7000; i++) {
      const px = rnd() * 512, py = rnd() * 512, l = 4 + rnd() * 7, a = rnd() * Math.PI;
      x.strokeStyle = `hsla(${60 + rnd() * 40}, ${30 + rnd() * 30}%, ${22 + rnd() * 28}%, ${0.25 + rnd() * 0.4})`;
      x.lineWidth = 1; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l * 0.3, py - l); x.stroke();
    }
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(80,60,35,${0.15 + rnd() * 0.2})`; blob(rnd() * 512, rnd() * 512, 6 + rnd() * 18); }
  } else if (type === 'neige') {
    // Boue qui affleure, traces et reflets
    for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(70,58,44,${0.08 + rnd() * 0.18})`; blob(rnd() * 512, rnd() * 512, 3 + rnd() * 16); }
    for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(255,255,255,${rnd() * 0.6})`; x.fillRect(rnd() * 512, rnd() * 512, 1, 1); }
  } else if (type === 'desert') {
    // Rides de sable
    for (let i = 0; i < 90; i++) {
      const y0 = rnd() * 512, ph = rnd() * 6;
      x.strokeStyle = `rgba(${rnd() < 0.5 ? '120,92,55' : '220,196,150'},${0.12 + rnd() * 0.15})`; x.lineWidth = 1 + rnd() * 2;
      x.beginPath();
      for (let k = 0; k <= 512; k += 8) { const yy = y0 + Math.sin(k / 40 + ph) * 6; k ? x.lineTo(k, yy) : x.moveTo(k, yy); }
      x.stroke();
    }
  } else if (type === 'cendres') {
    // Braises et gravats noircis
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${200 + rnd() * 55},${70 + rnd() * 60},20,${0.2 + rnd() * 0.5})`; x.fillRect(rnd() * 512, rnd() * 512, 1.5, 1.5); }
    for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(0,0,0,${0.15 + rnd() * 0.2})`; blob(rnd() * 512, rnd() * 512, 4 + rnd() * 20); }
  }
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${p.dots},${rnd() * 0.25})`; x.fillRect(rnd() * 512, rnd() * 512, 1.5, 1.5); }
  return c;
}
