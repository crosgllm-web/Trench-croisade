// ---------------------------------------------------------------------------
// Page de validation des figurines (figurines.html). Chaque unité du
// catalogue tourne à côté d'une
// illustration officielle ; on peut noter ✓ / ✗ et commenter.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { FACTIONS, MERCS } from './data/catalogue';
import { fromRegistre, type Registre } from './data/registre';
import type { UnitProfile } from './data/types';
import { makeBase, proceduralFigure, loadCustomModel, putModel, getModel, listModelKeys, invalidateModel, syncLibrary, importLibraryFiles, libraryIndex, setLibraryChoice, GENERATED } from './three/figures';
import { designKey } from './three/minis/designs';

const WIKI = 'https://static.wikia.nocookie.net/trench-crusade/images/';
const WG = 'https://www.wargamer.com/wp-content/sites/wargamer/';
const TTB = 'https://assets.tabletopbattles.com/wp-content/uploads/';

/** Illustrations : par unité, sinon par faction. [url, légende]. */
const ART: Record<string, [string, string]> = {
  'antioche/yeoman': [WIKI + '6/66/Yeoman.jpg/revision/latest?cb=20250402233036', 'Yeoman — illustration officielle (wiki)'],
  'antioche/fantassin_lourd': [WIKI + '7/71/New_antioch_mechanized_infantry.jpg/revision/latest?cb=20250402225038', 'Infanterie mécanisée — illustration officielle'],
  'antioche/lieutenant': [WIKI + 'b/b5/Hauptmann.png/revision/latest?cb=20250328151720', 'Hauptmann (Prusse) — même archétype d’officier'],
  'antioche/soldat_choc': [WIKI + '7/78/Stosstruppen.png/revision/latest?cb=20250327123519', 'Stosstruppen (Prusse) — archétype du soldat de choc'],
  'antioche/aumonier': [WIKI + '2/2b/Feldkaplane.png/revision/latest?cb=20250327122655', 'Feldkaplan (Prusse) — archétype de l’aumônier'],
  antioche: [WG + '2026/03/trench-crusade-new-antioch-veterans.jpg', 'Vétérans de Nouvelle-Antioche — figurines officielles peintes'],
  'pelerins/anachorete': [WIKI + '7/75/Shrine_anchorite.png/revision/latest?cb=20250510192522', 'Sanctuaire d’anachorète — illustration officielle'],
  'affliction/sanctuaire': [WIKI + '7/75/Shrine_anchorite.png/revision/latest?cb=20250510192522', 'Sanctuaire d’anachorète — illustration officielle'],
  'affliction/prophete': [WG + '2026/09/trench-crusade-sacred-affliction-lazarist-prophet.jpg', 'Prophète lazariste — figurine officielle'],
  'affliction/castigateur': [WG + '2026/09/trench-crusade-sacred-affliction-castigator.jpg', 'Castigateur — figurine officielle'],
  'affliction/lepreux': [WG + '2026/11/trench-crusade-leper-pilgrims-banner-1200x675.jpg', 'Pèlerins lépreux — figurines officielles'],
  affliction: [WG + '2026/09/trench-crusade-sacred-warband.jpg', 'Bande de la Procession — figurines officielles'],
  pelerins: [WIKI + 'e/ea/Sacred_procession.jpg/revision/latest?cb=20250510192025', 'Procession de pèlerins — illustration officielle'],
  'sultanat/yuzbasi': [WIKI + 'f/fa/Yuzbasi_captain.png/revision/latest?cb=20250909105109', 'Yüzbaşı — illustration officielle'],
  'sultanat/azab': [WIKI + 'b/b9/Azeb.png/revision/latest?cb=20250510171410', 'Azab — illustration officielle'],
  'sultanat/janissaire': [WIKI + '6/68/Janissary.png/revision/latest?cb=20250909094640', 'Janissaire — illustration officielle'],
  'sultanat/sapeur': [WIKI + '8/8f/Sultanate_sapper.png/revision/latest?cb=20250510163111', 'Sapeur — illustration officielle'],
  sultanat: [WIKI + '6/68/Janissary.png/revision/latest?cb=20250909094640', 'Sultanat de fer (référence de faction)'],
  'heretiques/soldat': [WIKI + '8/8a/Heretic_soldier.jpg/revision/latest?cb=20250327175159', 'Soldat hérétique — illustration officielle'],
  'heretiques/commando': [WIKI + '7/76/Death_commando.jpg/revision/latest?cb=20250409131226', 'Commando de la Mort — illustration officielle'],
  'heretiques/oint': [WIKI + '2/24/Anointed.png/revision/latest?cb=20250714032621', 'Oint — illustration officielle'],
  'heretiques/sorciere': [TTB + '2025/12/Artillery-Witch-1024x771.jpg', 'Sorcière artilleuse — figurine peinte'],
  heretiques: [TTB + '2025/12/Heretic-Troopers-1024x771.jpg', 'Légion hérétique — figurines peintes'],
  'pilleurs/pilleur': [WIKI + '2/21/Heretic_naval_raider.png/revision/latest?cb=20250327143640', 'Pilleur naval — illustration officielle'],
  'pilleurs/capitaine': [WG + '2026/09/trench-crusade-heretic-naval-raiders-elites.jpg', 'Élites des Pilleurs (capitaine, choriste noyé) — officiel'],
  'pilleurs/choriste_noye': [WG + '2026/09/trench-crusade-heretic-naval-raiders-elites.jpg', 'Élites des Pilleurs (capitaine, choriste noyé) — officiel'],
  'pilleurs/oint_pilleur': [WG + '2026/09/trench-crusade-heretic-naval-raiders-elites.jpg', 'Élites des Pilleurs — officiel'],
  pilleurs: [WG + '2026/09/trench-crusade-heretic-naval-raiders-troops.jpg', 'Pilleurs navals — figurines officielles'],
  'graal/chevalier_peste': [WIKI + '7/7f/Yersinia_rex.jpg/revision/latest?cb=20250408191932', 'Yersinia Rex — chevalier de la peste (officiel)'],
  'graal/esclave': [WIKI + '5/5f/Missionaries_of_black_grail.png/revision/latest?cb=20250509235956', 'Missionnaires du Graal noir — illustration officielle'],
  'graal/heraut': [WIKI + '5/5f/Missionaries_of_black_grail.png/revision/latest?cb=20250509235956', 'Missionnaires du Graal noir — illustration officielle'],
  graal: [TTB + '2025/09/Black_Grail-1024x516.jpg', 'Graal noir : Seigneur des Tumeurs, amalgames, molosse — figurines peintes'],
  'cour/sorcier': [WG + '2026/03/trench-crusade-auxilliary-sorcerer.jpg', 'Sorcier — figurine officielle'],
  cour: [TTB + '2025/09/Cot7HS_Darius_minis_Trench-1024x809.jpg', 'Cour : préteurs, sorcier, sauterelle — figurines peintes'],
};

const COLORS: Record<string, string> = { antioche: '#5d6648', pelerins: '#a89470', affliction: '#c9b05a', sultanat: '#b89140', heretiques: '#7a3f22', pilleurs: '#4f7a5e', graal: '#6fae3a', cour: '#ff6a1a', merc: '#8a7a5a' };

// ------------------------------------------------------------- profils
interface Entry { key: string; fac: string; name: string; socle: string; p: UnitProfile }
const entries: Entry[] = [];
const seen = new Set<string>();
const reg: Registre = { format: 'registre-trench-crusade', bandes: [] };
for (const [fk, f] of Object.entries(FACTIONS)) {
  const figs = Object.entries(f.unites).filter(([uk]) => !seen.has(`${f.parent ?? fk}/${uk}`)).map(([uk, u]) => {
    seen.add(`${f.parent ?? fk}/${uk}`);
    return { unite: uk, uid: `${fk}/${uk}`, equip: (u.base ?? []).map(b => ({ eq: b.eq, inclus: b.inclus })) };
  });
  if (figs.length) reg.bandes.push({ nom: fk, faction: fk, figurines: figs });
}
reg.bandes.push({ nom: 'merc', faction: 'antioche', figurines: Object.entries(MERCS).map(([uk, u]) => ({ unite: uk, merc: true, uid: `merc/${uk}`, equip: (u.base ?? []).map(b => ({ eq: b.eq, inclus: b.inclus })) })) });
for (const b of fromRegistre(reg).bands) for (const p of b.units) {
  const fac = (p.model ?? '').split('/')[0];
  const cat = fac === 'merc' ? MERCS[p.model!.split('/')[1]] : FACTIONS[fac]?.unites[p.model!.split('/')[1]];
  entries.push({ key: designKey(p) ?? p.model ?? p.id, fac, name: p.type, socle: cat?.socle ?? `${p.base} mm`, p });
}

// ------------------------------------------------------------- rendu partagé
const W = 300, Hh = 340;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1.5); renderer.setSize(W, Hh);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.5; renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight('#d8cdb8', '#2b2217', 1.0));
const sun = new THREE.DirectionalLight('#fff1d6', 2.4); sun.position.set(3, 6, -4); sun.castShadow = true; scene.add(sun);
const rim = new THREE.DirectionalLight('#9ab0ff', 1.2); rim.position.set(-4, 3, 4); scene.add(rim);
const fill = new THREE.DirectionalLight('#ffe8c8', 1.0); fill.position.set(-3, 2, -5); scene.add(fill);
const cam = new THREE.PerspectiveCamera(30, W / Hh, 0.05, 100);

interface Card { e: Entry; ctx: CanvasRenderingContext2D; model: THREE.Group; size: THREE.Vector3; center: THREE.Vector3; visible: boolean; tag: HTMLElement; sel: HTMLSelectElement }
const cards: Card[] = [];

function buildModel(e: Entry): THREE.Group {
  const color = COLORS[e.fac] ?? '#8a7a5a';
  const g = new THREE.Group();
  g.add(makeBase(e.p.base, color, e.p.baseW));
  const fig = proceduralFigure(e.p, color); fig.position.y = 0.12; fig.name = 'fig'; g.add(fig);
  return g;
}

/** Remplace la figurine générée par le modèle importé pour ce type d'unité (ou la rétablit). */
async function refreshCustom(c: Card) {
  const key = 'unit:' + c.e.key;
  invalidateModel(key);
  const obj = (await getModel(key)) ? await loadCustomModel(key, c.e.p, COLORS[c.e.fac] ?? '#8a7a5a') : null;
  const old = c.model.getObjectByName('fig'); if (old) c.model.remove(old);
  const fig = (obj as THREE.Group | null) ?? proceduralFigure(c.e.p, COLORS[c.e.fac] ?? '#8a7a5a');
  fig.position.y = 0.12; fig.name = 'fig'; c.model.add(fig);
  const box = new THREE.Box3().setFromObject(c.model); box.getSize(c.size); box.getCenter(c.center);
  c.tag.textContent = obj ? 'Modèle importé' : '';
  await fillChoice(c);
}

const IMPORT = '__import__';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** Liste déroulante : figurine générée, modèle principal de la bibliothèque, ses variantes, et l'import manuel éventuel. */
async function fillChoice(c: Card) {
  const e = (await libraryIndex())[c.e.key];
  const cur = await getModel('unit:' + c.e.key).catch(() => undefined);
  const opts: [string, string][] = [[GENERATED, 'Figurine générée']];
  if (e) opts.push([e.file, e.label ?? e.file.split('/').pop()!], ...(e.variants ?? []).map(v => [v.file, v.label ?? v.file.split('/').pop()!] as [string, string]));
  let value = cur ? cur.name.replace(/^lib:/, '') : GENERATED;
  if (cur && !cur.name.startsWith('lib:')) { opts.push([IMPORT, `Import : ${cur.name}`]); value = IMPORT; }
  else if (!opts.some(([f]) => f === value)) opts.push([value, value.split('/').pop()!]);
  c.sel.innerHTML = opts.map(([f, l]) => `<option value="${esc(f)}">${esc(l)}</option>`).join('');
  c.sel.value = value;
  const n = opts.length - 1;
  c.sel.title = n > 1 ? `${n} modèles proposés pour cette unité` : 'Modèle 3D de cette unité';
}

// ------------------------------------------------------------- avis
const FB_KEY = 'tc-figurines-avis';
const fb: Record<string, { v?: 'ok' | 'ko'; c?: string }> = JSON.parse(localStorage.getItem(FB_KEY) ?? '{}');
const saveFb = () => { localStorage.setItem(FB_KEY, JSON.stringify(fb)); stats(); };
function stats() {
  const n = entries.length, ok = Object.values(fb).filter(x => x.v === 'ok').length, ko = Object.values(fb).filter(x => x.v === 'ko').length;
  document.getElementById('stats')!.textContent = `${n} figurines · ✓ ${ok} · ✗ ${ko}`;
}

// ------------------------------------------------------------- DOM
const root = document.getElementById('root')!;
const filter = document.getElementById('filter') as HTMLSelectElement;
const FAC_NAMES: Record<string, string> = { antioche: 'Principauté de Nouvelle-Antioche', pelerins: 'Pèlerins des tranchées', affliction: 'Procession de l’Affliction sacrée', sultanat: 'Sultanat de fer', heretiques: 'Légion hérétique', pilleurs: 'Pilleurs navals hérétiques', graal: 'Culte du Graal noir', cour: 'Cour du Serpent à sept têtes', merc: 'Mercenaires' };
filter.innerHTML = `<option value="">Toutes les factions</option>` + Object.entries(FAC_NAMES).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
const io = new IntersectionObserver(es => { for (const x of es) { const c = cards.find(c => c.ctx.canvas === x.target); if (c) c.visible = x.isIntersecting; } });

let section = '';
let grid: HTMLElement | null = null;
for (const e of entries) {
  if (e.fac !== section) {
    section = e.fac;
    const h = document.createElement('h2'); h.textContent = FAC_NAMES[e.fac] ?? e.fac; h.dataset.fac = e.fac; root.append(h);
    grid = document.createElement('div'); grid.className = 'grid'; grid.dataset.fac = e.fac; root.append(grid);
  }
  const art = ART[e.key] ?? ART[e.key.split('/')[0]] ?? ART[e.fac];
  const card = document.createElement('div'); card.className = 'card';
  const id = e.p.model ?? e.key;
  const f = fb[id] ?? {};
  if (f.v) card.classList.add(f.v);
  card.innerHTML = `
    <div class="pair"><canvas width="${W * 1.5}" height="${Hh * 1.5}"></canvas>
      <div class="art">${art ? `<a href="${art[0]}" target="_blank" rel="noreferrer"><img loading="lazy" referrerpolicy="no-referrer" src="${art[0]}" alt=""></a>` : 'Aucune illustration trouvée'}</div></div>
    <div class="meta"><b>${e.name}</b><small>${e.socle} · ${e.key}</small></div>
    <div class="src">${art ? art[1] : ''}</div>
    <label class="choix">Modèle <select></select></label>
    <div class="vote"><button data-v="ok">✓ Validé</button><button data-v="ko">✗ À revoir</button><label class="imp" title="Fichier STL, GLB ou OBJ (ex. MyMiniFactory) : il remplace ce modèle partout dans le jeu">Importer 3D<input type="file" accept=".stl,.glb,.gltf,.obj" hidden></label><button data-act="rot" title="Tourner le modèle importé d’un demi-tour">↻</button><button data-act="del" title="Revenir au modèle généré">✕</button><em class="tag"></em><input placeholder="Commentaire…" value="${(f.c ?? '').replace(/"/g, '&quot;')}"></div>`;
  card.querySelectorAll<HTMLButtonElement>('button[data-v]').forEach(b => b.onclick = () => {
    const v = b.dataset.v as 'ok' | 'ko';
    fb[id] = { ...fb[id], v: fb[id]?.v === v ? undefined : v };
    card.classList.remove('ok', 'ko'); if (fb[id].v) card.classList.add(fb[id].v!);
    saveFb();
  });
  card.querySelector<HTMLInputElement>('input[placeholder]')!.onchange = ev => { fb[id] = { ...fb[id], c: (ev.target as HTMLInputElement).value }; saveFb(); };
  const img = card.querySelector('img');
  if (img) img.onerror = () => { img.parentElement!.parentElement!.innerHTML = `<span>Image bloquée par le site — <a href="${art![0]}" target="_blank" rel="noreferrer">ouvrir l’illustration</a></span>`; };
  grid!.append(card);
  const canvas = card.querySelector('canvas')!;
  const model = buildModel(e);
  const box = new THREE.Box3().setFromObject(model);
  const c: Card = { e, ctx: canvas.getContext('2d')!, model, size: box.getSize(new THREE.Vector3()), center: box.getCenter(new THREE.Vector3()), visible: false, tag: card.querySelector('.tag')!, sel: card.querySelector('.choix select')! };
  cards.push(c);
  const ukey = 'unit:' + e.key;
  c.sel.onchange = async () => {
    if (c.sel.value === IMPORT) return;
    c.sel.disabled = true;
    try { await setLibraryChoice(e.key, c.sel.value); }
    catch (err) { alert('Modèle indisponible : ' + (err as Error).message); }
    c.sel.disabled = false;
    await refreshCustom(c);
  };
  card.querySelector<HTMLInputElement>('input[type=file]')!.onchange = async ev => {
    const file = (ev.target as HTMLInputElement).files?.[0]; if (!file) return;
    await putModel(ukey, { name: file.name, ext: file.name.split('.').pop()!.toLowerCase(), data: await file.arrayBuffer() });
    await refreshCustom(c);
  };
  card.querySelector<HTMLButtonElement>('[data-act=rot]')!.onclick = async () => { const m = await getModel(ukey); if (!m) return; m.rotY = ((m.rotY ?? 0) + Math.PI) % (Math.PI * 2); await putModel(ukey, m); await refreshCustom(c); };
  // Retenu comme choix : sans cela, la bibliothèque remettrait son modèle au prochain chargement.
  card.querySelector<HTMLButtonElement>('[data-act=del]')!.onclick = async () => { await setLibraryChoice(e.key, GENERATED); await refreshCustom(c); };
  io.observe(canvas);
}
filter.onchange = () => root.querySelectorAll<HTMLElement>('[data-fac]').forEach(el => el.style.display = !filter.value || el.dataset.fac === filter.value ? '' : 'none');
document.getElementById('export')!.onclick = async () => {
  const lines = entries.map(e => { const id = e.p.model ?? e.key; const f = fb[id]; return f?.v || f?.c ? `${f.v === 'ok' ? '✓' : f.v === 'ko' ? '✗' : '·'} ${e.name} (${id})${f.c ? ' : ' + f.c : ''}` : ''; }).filter(Boolean);
  await navigator.clipboard.writeText(lines.join('\n') || 'Aucun retour.');
  (document.getElementById('export') as HTMLButtonElement).textContent = 'Copié !';
};
const libdir = document.getElementById('libdir') as HTMLInputElement;
libdir.onchange = async () => {
  if (!libdir.files?.length) return;
  const label = libdir.parentElement!, txt = label.firstChild!, before = txt.textContent;
  try {
    const keys = await importLibraryFiles(libdir.files, (n, t) => { txt.textContent = `Copie des modèles… ${n} / ${t}`; });
    txt.textContent = 'Mise à jour des figurines…';
    for (const c of cards) if (keys.includes('unit:' + c.e.key)) await refreshCustom(c); else await fillChoice(c);
    alert(`${keys.length} modèle(s) importé(s) dans ce navigateur, avec tous les choix de la liste déroulante.`);
  }
  catch (err) { alert('Import impossible : ' + (err as Error).message); }
  txt.textContent = before;
  libdir.value = '';
};
stats();
syncLibrary().catch(() => []).then(() => listModelKeys()).then(keys => { for (const c of cards) if (keys.includes('unit:' + c.e.key)) refreshCustom(c); else fillChoice(c); }).catch(() => {});

// ------------------------------------------------------------- boucle
const q = new URLSearchParams(location.search);
const FIXED = q.has('a') ? +q.get('a')! : null;
if (q.get('f')) { filter.value = q.get('f')!; filter.onchange!(new Event('change')); }
function frame(t: number) {
  for (const c of cards) {
    if (!c.visible) continue;
    scene.add(c.model);
    c.model.rotation.y = FIXED != null ? FIXED : t * 0.0006 + Math.PI * 0.15;
    const h = Math.max(c.size.y, c.size.x * 0.8, c.size.z * 0.8);
    const d = h / (2 * Math.tan((cam.fov * Math.PI) / 360)) * 1.35;
    cam.position.set(0, c.center.y + h * 0.25, -d); cam.lookAt(0, c.center.y * 0.95, 0);
    renderer.render(scene, cam);
    scene.remove(c.model);
    c.ctx.clearRect(0, 0, c.ctx.canvas.width, c.ctx.canvas.height);
    c.ctx.drawImage(renderer.domElement, 0, 0);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
