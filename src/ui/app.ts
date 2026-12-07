import type { GameState, MiniState, Control, Phase, GroundType } from '../game/state';
import { GROUND_LABEL } from '../game/state';
import { store, newGame, profileOf, listSaves, readSave, deleteSave, currentSaveId, customWarbands, saveCustomWarband,
  deleteCustomWarband, validateWarband, uid, TABLE_SIZE, baseRadius } from '../game/state';
import { EXAMPLE_WARBANDS, TEST_WARBANDS } from '../data/warbands';
import { isRegistre, fromRegistre } from '../data/registre';
import { SCENARIOS, AUTOMA, guessProfile, type TreeNode, type AutomaProfile } from '../data/rules';
import { rollDice, d6, fmt, outcomeOf, outcomeLabel, injuryLabel, diceText, resolveAttack, applyInjury, plainInjury, type AttackOptions, type AttackResult, type Roll } from '../game/dice';
import { TERRAIN, terrainLabel, generateBattlefield, pathInfo, dangerousAt, sight, placementError, crossesEnemy, passesNearEnemy, type TerrainKind, type TerrainPiece, type PathInfo } from '../game/terrain';
import { Board, edgeDist, fmtIn } from '../three/board';
import { Dice3D, dicePrefs, setDicePrefs, diceThemeFor, type DiceGroup, type DiceTheme } from '../three/dice3d';
import { type Activation, MOVE_LABEL, actionState, shotCount, checkMoveEnd, moveOf, gap, hasKw, dashDice } from '../game/activation';
import { putModel, deleteModel, listModelKeys, invalidateModel, syncLibrary, importLibraryFiles } from '../three/figures';
import { unitCard, esc, type CardOptions } from './cards';
import { AI, aiPrefs, setAiPrefs, nextSide } from './ai';
import { Builder, draftOf, deleteDraft, starterWarbands } from './builder';
import { CampaignUI } from './campaign';
import { attackSound, sfxPrefs, setSfxPrefs } from './sfx';
import { viewPrefs, setViewPrefs } from '../three/viewprefs';
import { listDecors, loadDecor, decorShape, type DecorInfo } from '../three/decorModels';
import { objectiveActions, applyObjectiveAction, carriedBy, scoreEndOfTurn, vpSummary, scenarioGoal } from '../game/objectives';
import type { Warband } from '../data/types';

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => Array.from(r.querySelectorAll(s)) as T[];

const PHASES: Record<Phase, string> = { deploiement: 'Déploiement', initiative: 'Initiative', activation: 'Activation', moral: 'Moral' };

export class App {
  board: Board;
  listSide: 0 | 1 = 0;
  rightTab: 'carte' | 'des' | 'journal' | 'automa' | 'decors' = 'carte';
  /** Cible attendue : attaque (weapon ≥ 0) ou charge. `free` : hors activation. */
  pending: { attacker: string; weapon: number; free?: boolean; charge?: boolean } | null = null;
  dice: Dice3D;
  ai: AI;
  /** L'IA joue : on n'affiche pas les consignes destinées au joueur. */
  aiBusy = false;
  automa = { prof: null as AutomaProfile | null, actPath: [] as boolean[], profPath: [] as boolean[] };
  campaign = new CampaignUI(this);

  constructor() {
    document.body.innerHTML = LAYOUT;
    queueMicrotask(() => this.syncViewButtons());
    this.board = new Board($('#viewport'), {
      select: uid => this.select(uid),
      hover: uid => this.hoverPreview(uid),
      moved: (uid, x, z, rot, dist, armed) => this.onMoved(uid, x, z, rot, dist, armed),
      canDrag: (uid, free) => this.canDrag(uid, free),
      objectiveMoved: (id, x, z) => store.commit(g => { const o = g.objectives.find(q => q.id === id); if (o) { o.x = x; o.z = z; } }),
      target: uid => this.onTarget(uid),
      cancelTool: () => this.cancelTarget(),
      terrainSelect: id => { this.board.selectTerrain(id); if (store.g) this.renderRight(store.g); },
      terrainMoved: (id, x, z) => store.commit(g => { const t = g.terrain?.find(q => q.id === id); if (t) { t.x = x; t.z = z; } }),
    });
    this.dice = new Dice3D($('#viewport'));
    this.ai = new AI(this);
    store.subscribe(g => this.render(g));
    this.bind();
    syncLibrary().catch(() => []).then(() => listModelKeys()).then(keys => { keys.forEach(k => this.board.modelKeys.add(k)); if (store.g) this.board.sync(store.g); this.refreshDecors(); }).catch(() => {});
    setInterval(() => { if (store.g) store.commit(g => { g.camera = this.board.cameraState(); }, undefined, false); }, 5000);
    document.addEventListener('tc-saved', () => {
      const el = $('#saved'); el.textContent = 'Sauvegardé ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    });

    const cur = currentSaveId(); const g = cur ? readSave(cur) : null;
    if (g) { this.open(g); } else this.showMenu();
  }

  open(g: GameState) {
    store.load(g);
    this.board.setCamera(g.camera);
    this.closeModal();
  }

  // ------------------------------------------------------------------ rendu
  render(g: GameState) {
    this.board.sync(g);
    const pend = g.activation?.pending;
    this.board.armMove(pend ? { uid: g.activation!.uid, kind: pend.kind, max: pend.max - (pend.used ?? 0), label: MOVE_LABEL[pend.kind], path: pend.path } : null);
    const act = g.activation ? g.minis.find(m => m.uid === g.activation!.uid) : undefined;
    $('#active').innerHTML = act ? `Activation : <b>${esc(profileOf(g, act).name)}</b>` : '';
    const sc = SCENARIOS.find(s => s.id === g.scenarioId)!;
    $('#gameName').textContent = g.name;
    $('#scenario').textContent = `${sc.num !== '—' ? sc.num + ' · ' : ''}${sc.name}${sc.page ? ` (p. ${sc.page})` : ''}`;
    $('#scenario').title = sc.summary ?? '';
    $('#turn').textContent = String(g.turn);
    $('#vp').textContent = vpSummary(g);
    const sec = g.secret ? ([0, 1] as const).filter(s => g.sides[s].control !== 'automa').map(s => `${g.sides[s].warband.name} : ${g.objectives.find(o => o.id === g.secret![s])?.label ?? '?'}`) : [];
    $('#vp').title = sec.length ? `Objectif prioritaire secret (+3 PV en fin de partie s’il est contrôlé) — ${sec.join(' · ')}` : 'Points de victoire';
    $<HTMLSelectElement>('#phase').value = g.phase;
    $('#initiative').textContent = g.initiative == null ? '—' : g.sides[g.initiative].warband.name;
    this.renderList(g);
    this.renderRight(g);
  }

  renderList(g: GameState) {
    $$('.side-tab').forEach((b, i) => {
      const s = g.sides[i];
      b.classList.toggle('on', i === this.listSide);
      b.style.setProperty('--c', s.warband.color);
      const up = g.minis.filter(m => m.side === i && !m.ooa && !m.down).length;
      const tot = g.minis.filter(m => m.side === i).length;
      b.innerHTML = `<b>${esc(s.warband.name)}</b><span>${esc(ctrlLabel(s.control))} · ${up}/${tot} debout${s.shaken ? ' · <em>Secouée</em>' : ''}</span>`;
    });
    const minis = g.minis.filter(m => m.side === this.listSide);
    $('#unitList').innerHTML = minis.map(m => {
      const p = profileOf(g, m);
      const st = m.ooa ? 'ooa' : m.down ? 'down' : m.activated ? 'done' : '';
      return `<li data-uid="${m.uid}" class="${st} ${m.uid === this.board.selected ? 'sel' : ''}">
        <span class="dot"></span>
        <span class="nm"><b>${esc(p.name)}</b><small>${esc(p.type)}${p.elite ? ' · ÉLITE' : ''}</small></span>
        <span class="badges">${m.blood ? `<i class="b-blood">${m.blood}</i>` : ''}${m.blessing ? `<i class="b-bless">${m.blessing}</i>` : ''}${m.down ? '<i class="b-st">À terre</i>' : ''}${m.ooa ? '<i class="b-st">HdC</i>' : ''}${m.activated && !m.ooa ? '<i class="b-ok">✓</i>' : ''}</span>
      </li>`;
    }).join('');
    const total = g.sides[this.listSide].warband.units.reduce((t, u) => t + (u.cost ?? 0), 0);
    $('#listFoot').innerHTML = `${minis.length} figurines · ${total} ducats${g.sides[this.listSide].warband.notes ? `<br><span>${esc(g.sides[this.listSide].warband.notes)}</span>` : ''}`;
  }

  syncViewButtons() { $('#btnXray').classList.toggle('on', viewPrefs().xray); }

  renderRight(g: GameState) {
    $$('.rtab').forEach(b => b.classList.toggle('on', b.dataset.tab === this.rightTab));
    $<HTMLButtonElement>('.rtab[data-tab=automa]').hidden = !g.sides.some(s => s.control === 'automa');
    const body = $('#rightBody');
    if (this.rightTab === 'carte') {
      const m = g.minis.find(x => x.uid === this.board.selected);
      body.innerHTML = m ? unitCard(g, m, true, this.cardOptions(g, m)) + this.engagementInfo(g, m)
        : `<div class="empty"><p>Clique sur une figurine (ou dans la liste) pour afficher sa carte.</p>${HELP}</div>`;
    } else if (this.rightTab === 'journal') {
      body.innerHTML = `<ol class="log">${g.log.slice().reverse().map(e => `<li class="${e.kind ?? ''}"><span>T${e.turn}</span>${esc(e.text).replace(/\n/g, '<br>')}</li>`).join('')}</ol>`;
    } else if (this.rightTab === 'des') {
      const pr = dicePrefs();
      const vp = viewPrefs();
      body.innerHTML = DICE_PANEL.replace('%PREFS%', `<section><h4>Lumière et vue</h4>
        <label><input type="checkbox" id="pFollow" ${vp.follow ? 'checked' : ''}> La lumière suit la caméra (éclaire ce que je regarde)</label>
        <label>${vp.follow ? 'Décalage' : 'Orientation'} <input type="range" id="pAz" min="-180" max="180" step="5" value="${vp.az}"></label>
        <label>Hauteur du soleil <input type="range" id="pEl" min="15" max="89" step="1" value="${vp.el}"></label>
        <label>Intensité <input type="range" id="pPow" min="0.4" max="1.8" step="0.05" value="${vp.power}"></label>
        <label><input type="checkbox" id="pXray" ${vp.xray ? 'checked' : ''}> Silhouettes des figurines cachées derrière les décors</label>
        <h4>Dés 3D</h4>
        <label><input type="checkbox" id="pDice" ${pr.enabled ? 'checked' : ''}> Lancer les dés en 3D sur la table</label>
        <label><input type="checkbox" id="pSound" ${pr.sound ? 'checked' : ''}> Son de roulement</label>
        <label>Volume <input type="range" id="pVol" min="0" max="1" step="0.05" value="${pr.volume}"></label>
        <h4>Bruitages</h4>
        <label><input type="checkbox" id="pSfx" ${sfxPrefs().on ? 'checked' : ''}> Sons de tir et de combat</label>
        <label>Volume <input type="range" id="pSfxVol" min="0" max="1" step="0.05" value="${sfxPrefs().volume}"></label>
        <p class="small">Clic sur les dés pour passer l’animation.</p></section>`);
    } else if (this.rightTab === 'decors') {
      body.innerHTML = this.terrainPanel(g);
    } else {
      body.innerHTML = this.automaPanel(g);
    }
    this.board.setEditTerrain(this.rightTab === 'decors');
  }

  terrainPanel(g: GameState): string {
    const t = g.terrain?.find(x => x.id === this.board.selTerrain);
    const kinds = (Object.keys(TERRAIN) as TerrainKind[]).filter(k => k !== 'modele');
    return `<div class="decors">
      <section><h4>Champ de bataille</h4>
        <div class="row"><button class="sm" data-gen="nomansland">No Man’s Land</button><button class="sm" data-gen="tranchees">Lignes de tranchées</button>
        <button class="sm ghost" data-gen="vide">Tout retirer</button></div>
        <p class="small">Génère des décors au hasard (remplace ceux posés). ${g.terrain?.length ?? 0} décor(s) sur la table.</p></section>
      <section><h4>Sol</h4><div class="row">${(Object.keys(GROUND_LABEL) as GroundType[]).map(k => `<button class="sm ${(g.ground ?? 'boue') === k ? 'on' : ''}" data-sol="${k}">${GROUND_LABEL[k]}</button>`).join('')}</div></section>
      <section><h4>Ajouter</h4><div class="palette">${kinds.map(k => `<button class="sm" data-tadd="${k}" title="${esc(TERRAIN[k].help)}">${esc(TERRAIN[k].label)}</button>`).join('')}</div>
        <p class="small">Le décor apparaît au centre. Glisse-le pour le placer ; <b>R</b> / Maj+R le tourne ; <b>Suppr</b> l’enlève.</p></section>
      <section><h4>Décors importés</h4>${this.decors.length
        ? `<div class="palette">${this.decors.map(d => `<button class="sm" data-dadd="${esc(d.key)}">${esc(d.label)}</button>`).join('')}</div>
          <p class="small">Modèles 3D de ta bibliothèque. Leur forme réelle sert pour la ligne de vue et l’escalade.</p>`
        : '<p class="small">Aucun. Ajoute des modèles « decor:… » à ta bibliothèque (menu ☰ → Figurines 3D → Importer un dossier).</p>'}</section>
      ${t ? `<section class="tsel"><h4>${esc(terrainLabel(t))}</h4><p class="small">${esc(TERRAIN[t.kind].help)}</p>
        <div class="row"><button class="sm" data-trot="-15">↺ 15°</button><button class="sm" data-trot="15">↻ 15°</button><button class="sm" data-trot="90">90°</button>
        <button class="sm ghost" data-tdel>Supprimer</button></div>
        ${t.kind === 'modele' ? `<p class="small">${fmtIn(t.w)} × ${fmtIn(t.d)}, ${fmtIn(t.h ?? 0)} de haut.</p></section>` : `<label>Largeur <input type="range" data-tsize="w" min="1" max="14" step="0.5" value="${t.w}"> ${fmtIn(t.w)}</label>
        <label>Profondeur <input type="range" data-tsize="d" min="0.5" max="12" step="0.5" value="${t.d}"> ${fmtIn(t.d)}</label></section>`}`
        : '<p class="small">Clique un décor sur la table pour le modifier.</p>'}
      <section><h4>Règles appliquées</h4><ul class="small">
        <li><b>Ligne de vue</b> : vérifiée à chaque tir et charge (au moins une partie de la cible visible).</li>
        <li><b>COUVERT</b> : cible au contact d’un décor d’au moins ½” qui masque une partie d’elle : −1 DÉ (case cochée d’office).</li>
        <li><b>Difficile</b> : chaque pouce compte double. <b>Dangereux</b> : jet risqué (échec : blessure, fin d’activation). <b>Infranchissable</b> : interdit.</li>
        <li><b>Murs de plus de 1”</b> : escalade, jet risqué, la hauteur compte deux fois.</li>
        <li>Sélectionne une figurine puis survole un ennemi : ligne de vue et couvert affichés.</li></ul></section>
    </div>`;
  }

  decors: DecorInfo[] = [];
  refreshDecors() { void listDecors().then(d => { this.decors = d; if (store.g && this.rightTab === 'decors') this.renderRight(store.g); }); }

  /** Pose un décor importé : sa forme (volumes) est calculée depuis le modèle 3D. */
  async addDecor(key: string) {
    const info = this.decors.find(d => d.key === key);
    const o = await loadDecor(key);
    if (!o) { this.toast('Modèle introuvable sur cet appareil.'); return; }
    const sh = decorShape(o);
    const t: TerrainPiece = { id: 't' + uid(), kind: 'modele', model: key, label: info?.label ?? key.slice(6), x: TABLE_SIZE / 2, z: TABLE_SIZE / 2, rot: 0, ...sh };
    store.commit(g => { (g.terrain ??= []).push(t); }, `Décor ajouté : ${t.label}.`);
    this.board.selectTerrain(t.id);
    this.renderRight(store.g!);
  }

  addTerrain(kind: TerrainKind) {
    const d = TERRAIN[kind];
    const t: TerrainPiece = { id: 't' + uid(), kind, x: TABLE_SIZE / 2, z: TABLE_SIZE / 2, rot: 0, w: d.w, d: d.d };
    store.commit(g => { (g.terrain ??= []).push(t); }, `Décor ajouté : ${d.label}.`);
    this.board.selectTerrain(t.id);
    this.renderRight(store.g!);
  }
  rotateTerrain(deg: number) {
    const id = this.board.selTerrain; if (!id) return;
    store.commit(g => { const t = g.terrain?.find(q => q.id === id); if (t) t.rot += (deg * Math.PI) / 180; });
  }
  deleteTerrain() {
    const id = this.board.selTerrain; if (!id) return;
    store.commit(g => { g.terrain = (g.terrain ?? []).filter(q => q.id !== id); }, 'Décor retiré.');
    this.board.selectTerrain(null);
    this.renderRight(store.g!);
  }

  engagementInfo(g: GameState, m: MiniState): string {
    if (m.ooa) return '';
    const enemies = g.minis.filter(o => o.side !== m.side && !o.ooa)
      .map(o => ({ o, d: edgeDist(g, m, o) })).sort((a, b) => a.d - b.d).slice(0, 4);
    if (!enemies.length) return '';
    return `<div class="near"><h4>Ennemis les plus proches</h4>${enemies.map(({ o, d }) =>
      `<div data-uid="${o.uid}" class="${d <= 1 ? 'engaged' : ''}"><span>${esc(profileOf(g, o).name)}</span><b>${fmtIn(d)}</b>${d <= 1 ? '<em>engagé</em>' : ''}</div>`).join('')}</div>`;
  }

  // ----------------------------------------------------------------- sélection
  select(uid: string | null) {
    this.board.select(uid);
    if (uid && store.g) {
      const m = store.g.minis.find(x => x.uid === uid)!;
      this.listSide = m.side;
      this.rightTab = 'carte';
    }
    this.board.showRanges(null, []);
    if (store.g) { this.renderList(store.g); this.renderRight(store.g); }
  }

  hoverPreview(uid: string | null, anchor?: HTMLElement) {
    const pv = $('#preview');
    if (!uid || !store.g || uid === this.board.selected) { pv.hidden = true; return; }
    const m = store.g.minis.find(x => x.uid === uid); if (!m) { pv.hidden = true; return; }
    pv.innerHTML = unitCard(store.g, m, false);
    pv.hidden = false;
    if (anchor) {
      const r = anchor.getBoundingClientRect();
      pv.style.left = r.right + 10 + 'px';
      pv.style.top = Math.min(r.top, window.innerHeight - pv.offsetHeight - 10) + 'px';
      pv.style.right = 'auto';
    } else {
      pv.style.left = ''; pv.style.top = ''; pv.style.right = '';
    }
  }

  onMoved(uid: string, x: number, z: number, rot: number, dist: number, armed: boolean) {
    const g = store.g; if (!g) return;
    const m = g.minis.find(q => q.uid === uid)!;
    const name = profileOf(g, m).name;
    const a = g.activation;
    if (armed && a?.uid === uid && a.pending) { void this.performMove(uid, x, z, rot); return; }
    const perr = placementError(g, { ...m, rot }, x, z);
    if (perr) { this.toast(perr); store.emit(); return; }
    store.commit(gg => {
      const q = gg.minis.find(v => v.uid === uid)!;
      q.x = x; q.z = z; q.rot = rot;
    }, dist > 0.05 ? `${name} est placée librement (${fmtIn(dist)}).` : undefined);
  }

  /**
   * Un segment du mouvement déclaré, de la position actuelle jusqu'à (x, z) en ligne droite : terrain difficile,
   * escalade, terrain dangereux. Le mouvement reste ouvert tant qu'il reste de la distance (on peut zigzaguer
   * pour contourner un décor) ; `finish` le termine. Renvoie false si refusé ou raté.
   */
  async performMove(uid: string, x: number, z: number, rot?: number, finish = false): Promise<boolean> {
    const g = store.g!; const a = g.activation; const m = g.minis.find(q => q.uid === uid)!;
    if (!a || a.uid !== uid || !a.pending) return false;
    const p = profileOf(g, m), name = p.name, dist = Math.hypot(x - m.x, z - m.z);
    const refuse = (msg: string) => { if (!this.aiBusy) this.toast(msg); store.emit(); return false; };
    const err = checkMoveEnd(g, a, m, x, z) ?? placementError(g, { ...m, rot: rot ?? m.rot }, x, z);
    if (err) return refuse(err);
    const thru = crossesEnemy(g, m, x, z);
    if (thru) return refuse(`On ne peut pas traverser le socle de ${profileOf(g, thru).name} (figurine ennemie) : contourne-la.`);
    if (a.pending.kind === 'deplacement' || a.pending.kind === 'course') {
      const near = passesNearEnemy(g, m, x, z);
      if (near) return refuse(`Le trajet passe à 1” ou moins de ${profileOf(g, near).name} : seule une Charge le permet.`);
    }
    const fly = (p.keywords ?? []).some(k => /^VOL\b/.test(k));
    const info: PathInfo = fly ? { cost: dist } : pathInfo(g, m.x, m.z, x, z, baseRadius(p));
    if (info.impassable) return refuse(`${terrainLabel(info.impassable)} : TERRAIN INFRANCHISSABLE, contourne-le en plusieurs segments.`);
    const { kind, target, max } = a.pending;
    const used = a.pending.used ?? 0, left = max - used;
    if (info.cost > left + 0.05) return refuse(`Ce segment compte ${fmtIn(info.cost)}${info.cost > dist + 0.05 ? ' (terrain difficile ou escalade)' : ''} : il reste ${fmtIn(left)}.`);
    const notes: string[] = [];
    if (info.cost > dist + 0.05) notes.push(`compte ${fmtIn(info.cost)}`);
    if (fly) notes.push('VOL : ignore le terrain');
    const th = this.theme(m.side);
    if (info.climb) {
      const nd = await this.askDice(m.side, `${name} escalade : jet risqué`, 0, []);
      if (nd == null) return refuse('Escalade annulée.');
      const r = rollDice(2, nd); const ok = outcomeOf(r.total) !== 'echec';
      await this.dice.roll([diceGroup(r, `${name} escalade : jet risqué`, th)]);
      if (!ok) {
        store.commit(gg => { const aa = gg.activation!; if (!aa.done.includes(kind)) aa.done.push(kind); aa.pending = undefined; },
          { t: Date.now(), turn: g.turn, kind: 'jet', text: `${name} tente d’escalader (${terrainLabel(info.climb).toLowerCase()}) : ${diceText(r)} → échec, elle reste au pied.` });
        this.endActivation('escalade ratée');
        this.toast(`Escalade ratée (${r.total}) : fin d’activation.`);
        return false;
      }
      notes.push(`escalade réussie (${r.total})`);
    }
    let hurt: AttackResult | null = null;
    if (info.dangerous) {
      const r = rollDice(2, await this.askDice(m.side, `${name} traverse ${terrainLabel(info.dangerous).toLowerCase()} : jet risqué`, 0, [], false) ?? 0); const ok = outcomeOf(r.total) !== 'echec';
      await this.dice.roll([diceGroup(r, `${name} traverse ${terrainLabel(info.dangerous).toLowerCase()} : jet risqué`, th)]);
      if (ok) notes.push(`terrain dangereux franchi (${r.total})`);
      else {
        hurt = plainInjury(g, m, 'terrain dangereux');
        await this.dice.roll([diceGroup(hurt.injury!, `Blessure : ${terrainLabel(info.dangerous)}`, th)]);
        notes.push(`terrain dangereux : échec (${r.total}). ${hurt.lines[0]}`);
      }
    }
    const total = used + info.cost;
    const tgt = kind === 'charge' && target ? g.minis.find(q => q.uid === target) : undefined;
    const reached = !!tgt && gap(g, m, tgt, x, z) <= 1 + 1e-6;
    const over = finish || !!hurt || max - total < 0.1 || reached;
    if (tgt && over) notes.push(reached ? `charge réussie, au contact de ${profileOf(g, tgt).name}` : 'charge ratée, la cible n’est pas atteinte');
    const from = { x: m.x, z: m.z }, start = a.pending.path?.[0] ?? from;
    store.commit(gg => {
      const q = gg.minis.find(v => v.uid === uid)!;
      if (rot == null || Math.abs(rot - q.rot) < 1e-9) rot = Math.atan2(q.x - x, q.z - z);
      q.x = x; q.z = z; q.rot = rot;
      const aa = gg.activation!;
      if (over) { if (!aa.done.includes(kind)) aa.done.push(kind); aa.pending = undefined; }
      else aa.pending = { ...aa.pending!, used: total, path: [...(aa.pending!.path ?? [from]), { x, z }] };
      if (hurt) { applyInjury(gg, q, hurt, 0, 0); q.activated = true; gg.activation = null; }
    }, { t: Date.now(), turn: g.turn, kind: hurt ? 'jet' : undefined, text: over
      ? `${name} : ${MOVE_LABEL[kind]} ${used ? `terminé, ${fmtIn(total)} comptés en ${(a.pending.path?.length ?? 1)} segments (à ${fmtIn(Math.hypot(x - start.x, z - start.z))} du départ)` : `de ${fmtIn(dist)}`}${notes.length ? ' : ' + notes.join(' ; ') : ''}.${hurt ? ' Fin d’activation.' : ''}`
      : `${name} : ${MOVE_LABEL[kind]}, segment de ${fmtIn(dist)}, reste ${fmtIn(max - total)}${notes.length ? ' : ' + notes.join(' ; ') : ''}.` });
    if (hurt) this.toast(`Terrain dangereux : ${injuryLabel(hurt.injuryTotal!)}, fin d’activation.`);
    else if (!over && !this.aiBusy) this.toast(`Reste ${fmtIn(max - total)} : fais glisser à nouveau (zigzag), ou « Terminer le mouvement ».`);
    return !hurt;
  }

  /** Clôt un mouvement commencé en plusieurs segments (avant une autre ACTION ou la fin d'activation). */
  settleMove() {
    const g = store.g; const a = g?.activation; const pend = a?.pending;
    if (!g || !a || !pend || !(pend.used ?? 0)) return;
    const m = g.minis.find(x => x.uid === a.uid)!; const name = profileOf(g, m).name;
    const tgt = pend.kind === 'charge' && pend.target ? g.minis.find(q => q.uid === pend.target) : undefined;
    const reached = !!tgt && gap(g, m, tgt) <= 1 + 1e-6;
    store.commit(gg => { const aa = gg.activation!; if (!aa.done.includes(pend.kind)) aa.done.push(pend.kind); aa.pending = undefined; },
      `${name} : ${MOVE_LABEL[pend.kind]} terminé, ${fmtIn(pend.used!)} comptés${tgt ? (reached ? ', au contact' : ' : charge ratée') : ''}.`);
  }

  // --------------------------------------------------------------- activation
  /** Déplacement à la souris : libre hors phase d'Activation ou avec Maj, sinon seulement après une ACTION de mouvement. */
  canDrag(uid: string, free: boolean): boolean {
    const g = store.g; if (!g) return false;
    if (free || g.phase !== 'activation') return true;
    const a = g.activation;
    if (a?.uid === uid && a.pending) return true;
    this.toast(a?.uid === uid
      ? 'Déclare d’abord une ACTION de mouvement sur la carte (Déplacement, Course, Charge ou Repli). Maj + glisser : placement libre.'
      : 'Choisis une ACTION sur la carte pour activer cette figurine. Maj + glisser : placement libre.');
    return false;
  }

  /** Dés aux couleurs de la faction d'une bande. */
  theme(side: 0 | 1): DiceTheme { return diceThemeFor(store.g?.sides[side].warband.faction ?? ''); }
  /** Panneau de dés : faction de la figurine sélectionnée, sinon la tienne. */
  panelTheme(): DiceTheme {
    const m = store.g?.minis.find(x => x.uid === this.board.selected);
    return this.theme(m ? m.side : 0);
  }

  /** Activation (réelle ou à venir) servant à griser les ACTIONS impossibles. */
  activationFor(g: GameState, m: MiniState): Activation | null {
    if (g.phase !== 'activation' || m.ooa) return null;
    if (g.activation?.uid === m.uid) return g.activation;
    if (m.activated) return null;
    return { uid: m.uid, done: [], halfMove: m.down };
  }

  cardOptions(g: GameState, m: MiniState): CardOptions {
    if (g.phase !== 'activation' || m.ooa) return {};
    const p = profileOf(g, m);
    const a = this.activationFor(g, m);
    const kindOf = (i: number) => (p.weapons[i].kind === 'cac' ? 'combat' : 'tir');
    if (!a) {
      const no = { ok: false, why: 'Déjà activée ce tour' };
      return { actions: `<section class="actions done"><h4>Actions</h4><p class="small">Déjà activée ce tour.</p></section>`, weaponGate: () => no,
        abilityGate: i => (p.abilities![i].type === 'action' ? no : { ok: true }) };
    }
    const active = g.activation?.uid === m.uid;
    const mv = moveOf(g, m, a);
    const btn = (k: 'deplacement' | 'course' | 'charge' | 'repli', label: string, hint: string) => {
      const st = actionState(g, a, k);
      const did = a.done.includes(k);
      return `<button class="act ${did ? 'did' : ''}" data-act="${k}" ${st.ok ? '' : 'disabled'} title="${esc(st.why ?? hint)}"><b>${label}</b><small>${esc(did ? 'fait' : st.ok ? hint : st.why ?? '')}</small></button>`;
    };
    const prev = g.activation && !active ? g.minis.find(x => x.uid === g.activation!.uid) : undefined;
    const pend = active ? a.pending : undefined;
    const done = a.done.map(k => k.startsWith('cap:') ? k.slice(4) : k === 'tir' ? 'Tir' : k === 'combat' ? 'Combat' : k === 'obj' ? 'Objectif' : MOVE_LABEL[k as 'course']).join(', ');
    const oacts = objectiveActions(g, a, m), held = carriedBy(g, m);
    const objHtml = oacts.length || held ? `<div class="objacts"><h5>Objectif du scénario</h5>${held ? `<p class="small">Porte <b>${esc(held.label)}</b> (le lâche si elle tombe À terre).</p>` : ''}
      <div class="actgrid">${oacts.map(o => `<button class="act" data-objact="${esc(o.key)}" ${o.ok ? '' : 'disabled'} title="${esc(o.why ?? o.hint)}"><b>${esc(o.label)}</b><small>${esc(o.ok ? o.hint : o.why ?? '')}</small></button>`).join('')}</div></div>` : '';
    const actions = `<section class="actions ${active ? 'live' : ''}">
      <h4>${active ? 'Activation en cours' : 'Actions'}${a.halfMove ? ' · <em>relevée : Mouvement réduit de moitié</em>' : ''}</h4>
      ${!active ? `<p class="small">Choisir une ACTION active cette figurine${prev ? ` (et termine celle de ${esc(profileOf(g, prev).name)})` : ''}.</p>` : ''}
      ${pend ? `<div class="pend"><b>${MOVE_LABEL[pend.kind]} : fais glisser la figurine (${pend.used ? `reste ${fmtIn(pend.max - pend.used)}` : `${fmtIn(pend.max)} au plus`}).</b>
          <span class="small">Plusieurs segments possibles : glisse, relâche, puis repars pour contourner un décor.</span>
          ${pend.used ? '<button class="sm primary" data-act="finish-move">Terminer le mouvement</button>' : `<button class="sm ghost" data-act="cancel-move">${pend.kind === 'deplacement' || pend.kind === 'repli' ? 'Annuler' : 'Renoncer au mouvement'}</button>`}</div>` : `
      <div class="actgrid">
        ${btn('deplacement', 'Déplacement', `${fmtIn(mv)}`)}
        ${btn('course', 'Course', `jet risqué, puis ${fmtIn(mv)}`)}
        ${btn('charge', 'Charge', `${fmtIn(mv)} + d6 (12” max)`)}
        ${btn('repli', 'Repli', `${fmtIn(mv)}, finir à plus de 1”`)}
      </div>
      <p class="small">Tir et Combat : boutons des armes ci-dessous. Chaque ACTION une seule fois (sauf armes AUTOMATIQUE ou à tirs multiples).</p>
      ${objHtml}`}
      ${active && p.weapons.some(w => w.kind !== 'cac') ? (() => { const sc = shotCount(g, a); return `<div class="shots"><span>Tirs : <b>${sc.used}</b> / ${sc.max}</span>
        <button class="sm" data-shots="-1" title="Un tir de moins permis">−</button><button class="sm" data-shots="1" title="Un tir de plus permis (capacité, règle spéciale…)">+</button>
        <span class="small">${sc.used >= sc.max ? 'plus de tir possible' : `${sc.max - sc.used} restant(s)`}</span></div>`; })() : ''}
      ${active ? `<div class="row">${done ? `<span class="small">Fait : ${esc(done)}</span>` : ''}<button class="sm primary" data-act="end">Fin d’activation</button></div>
        ${g.sides[1 - m.side].control === 'automa' ? '<p class="small">L’IA joue dès que tu termines l’activation.</p>' : ''}` : ''}
    </section>`;
    return {
      actions,
      weaponGate: i => actionState(g, a, kindOf(i), i),
      abilityGate: i => (p.abilities![i].type === 'action' ? actionState(g, a, `cap:${p.abilities![i].name}`) : { ok: true }),
    };
  }

  /** Démarre l'activation de la figurine si besoin (termine celle en cours). */
  async startActivation(uid: string): Promise<boolean> {
    const g = store.g!;
    if (g.phase !== 'activation') return true;
    if (g.activation?.uid === uid) return true;
    const m = g.minis.find(x => x.uid === uid)!;
    if (m.activated || m.ooa) { this.toast('Cette figurine a déjà été activée ce tour.'); return false; }
    const prev = g.activation;
    const prevName = prev ? profileOf(g, g.minis.find(x => x.uid === prev.uid)!).name : '';
    const stood = m.down;
    store.commit(gg => {
      if (prev) { const pm = gg.minis.find(x => x.uid === prev.uid); if (pm) pm.activated = true; }
      const q = gg.minis.find(x => x.uid === uid)!;
      q.down = false;
      gg.activation = { uid, done: [], halfMove: stood };
      gg.lastSide = q.side;
    }, { t: Date.now(), turn: g.turn, kind: 'tour', text: `${prev ? `Fin d’activation de ${prevName}. ` : ''}Activation de ${profileOf(g, m).name}${stood ? ' : elle se relève (Mouvement réduit de moitié)' : ''}.` });
    // Activée dans un TERRAIN DANGEREUX : jet risqué.
    const dz = dangerousAt(store.g!, m.x, m.z);
    if (dz && !(profileOf(g, m).keywords ?? []).some(k => /^VOL\b/.test(k))) {
      const name = profileOf(g, m).name, th = this.theme(m.side);
      const r = rollDice(2, await this.askDice(m.side, `${name} est dans ${terrainLabel(dz).toLowerCase()} : jet risqué`, 0, [], false) ?? 0);
      await this.dice.roll([diceGroup(r, `${name} est dans ${terrainLabel(dz).toLowerCase()} : jet risqué`, th)]);
      if (outcomeOf(r.total) === 'echec') {
        const hurt = plainInjury(store.g!, m, 'terrain dangereux');
        await this.dice.roll([diceGroup(hurt.injury!, `Blessure : ${terrainLabel(dz)}`, th)]);
        store.commit(gg => { const q = gg.minis.find(x => x.uid === uid)!; applyInjury(gg, q, hurt, 0, 0); q.activated = true; gg.activation = null; },
          { t: Date.now(), turn: g.turn, kind: 'jet', text: `${name} commence son activation dans un TERRAIN DANGEREUX : ${diceText(r)} → échec. ${hurt.lines[0]}. Fin d’activation.` });
        this.toast('Terrain dangereux : échec, fin d’activation.');
        return false;
      }
      store.commit(() => {}, { t: Date.now(), turn: g.turn, kind: 'jet', text: `${name} commence son activation dans un TERRAIN DANGEREUX : ${diceText(r)} → réussite.` });
    }
    return true;
  }

  endActivation(reason?: string) {
    this.settleMove();
    const g = store.g!; const a = g.activation; if (!a) return;
    const name = profileOf(g, g.minis.find(x => x.uid === a.uid)!).name;
    store.commit(gg => { const q = gg.minis.find(x => x.uid === a.uid); if (q) q.activated = true; gg.activation = null; },
      { t: Date.now(), turn: g.turn, kind: 'tour', text: `Fin d’activation de ${name}${reason ? ` : ${reason}` : ''}.` });
  }

  async declareAction(uid: string, kind: string): Promise<void> {
    if (!(await this.startActivation(uid))) return;
    const g = store.g!, a = g.activation!, m = g.minis.find(x => x.uid === uid)!, p = profileOf(g, m);
    if (kind === 'end') { this.endActivation(); return; }
    if (kind === 'cancel-move') {
      store.commit(gg => { gg.activation!.pending = undefined; }, `${p.name} renonce à son mouvement.`);
      return;
    }
    if (kind === 'finish-move') { this.settleMove(); return; }
    if (a.pending?.used) { this.settleMove(); return this.declareAction(uid, kind); }
    const st = actionState(g, a, kind);
    if (!st.ok) { this.toast(st.why ?? 'Impossible'); return; }
    const mv = moveOf(g, m, a);
    if (kind === 'deplacement' || kind === 'repli') {
      store.commit(gg => { gg.activation!.pending = { kind, max: mv }; });
      this.toast(kind === 'repli' ? 'Repli : l’adversaire peut d’abord attaquer avec chaque figurine au contact (Hors activation). Puis fais glisser la figurine.' : `Fais glisser la figurine : ${fmtIn(mv)} au plus.`);
    } else if (kind === 'course') {
      const bonus = dashDice(g, m);
      const nd = await this.askDice(m.side, `Course de ${p.name} : jet risqué`, bonus.dice, bonus.why);
      if (nd == null) return;
      const plus = diceWhy(nd, bonus.dice, bonus.why);
      const r = rollDice(2, nd); const ok = outcomeOf(r.total) !== 'echec';
      await this.dice.roll([diceGroup(r, `Course de ${p.name} : jet risqué${plus}`, this.theme(m.side))]);
      store.commit(gg => {
        const aa = gg.activation!; aa.done.push('course');
        if (ok) aa.pending = { kind: 'course', max: mv };
      }, { t: Date.now(), turn: g.turn, kind: 'jet', text: `${p.name} tente une Course, jet risqué${plus} : ${diceText(r)} → ${ok ? `réussite, ${fmtIn(mv)} de plus` : 'échec'}` });
      if (!ok) { this.endActivation('Course ratée (jet risqué)'); this.toast(`Échec (${r.total}) : fin d’activation.`); }
      else this.toast(`Réussite (${r.total}) : fais glisser la figurine, ${fmtIn(mv)} au plus.`);
    } else if (kind === 'charge') {
      this.pending = { attacker: uid, weapon: -1, charge: true };
      this.board.setTool('target');
      this.setToolButtons();
      this.toast('Charge : clique sur l’ennemi visé (à 12” ou moins). Échap pour annuler.');
    }
  }

  async declareCharge(att: MiniState, tgt: MiniState) {
    const g = store.g!; const a = g.activation; if (!a) return;
    const p = profileOf(g, att);
    if (tgt.side === att.side) { this.toast('La cible d’une charge doit être une figurine ennemie.'); return; }
    const d = gap(g, att, tgt);
    if (d > 12) { this.toast(`Cible à ${fmtIn(d)} : une charge vise un ennemi à 12” ou moins.`); return; }
    if (!sight(g, att, tgt).visible) { this.toast('Cible hors de vue : une charge vise un ennemi en ligne de vue.'); return; }
    const heavy = p.weapons.some(w => hasKw(w, 'LOURD')) && !(p.keywords ?? []).includes('FORT');
    let bonus = 0;
    if (!heavy) { bonus = d6(); await this.dice.roll([{ values: [bonus], label: `Bonus de charge de ${p.name}`, theme: this.theme(att.side) }]); }
    const max = Math.min(12, p.move + bonus) * (a.halfMove ? 0.5 : 1);
    store.commit(gg => { const aa = gg.activation!; aa.done.push('charge'); aa.pending = { kind: 'charge', max, target: tgt.uid }; },
      { t: Date.now(), turn: g.turn, kind: 'jet', text: `${p.name} charge ${profileOf(g, tgt).name} (à ${fmtIn(d)}) : ${p.move}”${heavy ? ' (LOURD : pas de bonus)' : ` + d6 (${bonus})`}${a.halfMove ? ', divisé par 2' : ''} = ${fmtIn(max)}.` });
    this.toast(max + 1 >= d ? `Charge : ${fmtIn(max)}. Fais glisser la figurine jusqu’au contact.` : `Charge : ${fmtIn(max)}, la cible est à ${fmtIn(d)} : la charge échouera, avance au plus près.`);
  }

  /** ACTION d'objectif du scénario (saisir un reliquaire…). */
  async objectiveAction(uid: string, key: string) {
    if (!(await this.startActivation(uid))) return;
    this.settleMove();
    const g = store.g!; const m = g.minis.find(x => x.uid === uid)!;
    const act = objectiveActions(g, g.activation ?? null, m).find(x => x.key === key);
    if (!act?.ok) { if (!this.aiBusy) this.toast(act?.why ?? 'Impossible'); return false; }
    store.commit(gg => { applyObjectiveAction(gg, gg.minis.find(x => x.uid === uid)!, key); },
      { t: Date.now(), turn: g.turn, kind: 'capacite', text: `${profileOf(g, m).name} : ${act.label}.` });
    this.toast(`${profileOf(g, m).name} : ${act.label}.`, true);
    return true;
  }

  async attackClicked(uid: string, weapon: number) {
    const g = store.g!; const m = g.minis.find(x => x.uid === uid)!;
    const w = profileOf(g, m).weapons[weapon];
    if (g.phase === 'activation') {
      if (!(await this.startActivation(uid))) return;
      this.settleMove();
      const st = actionState(store.g!, store.g!.activation!, w.kind === 'cac' ? 'combat' : 'tir', weapon);
      if (!st.ok) { this.toast(st.why ?? 'Impossible'); return; }
    }
    this.select(uid);
    this.startAttack(weapon, false);
  }

  // ------------------------------------------------------------------ attaques
  startAttack(weapon: number, free = true) {
    if (!this.board.selected) return;
    this.pending = { attacker: this.board.selected, weapon, free };
    this.board.setTool('target');
    this.toast('Clique sur la cible (Échap pour annuler).');
    this.setToolButtons();
  }
  cancelTarget() {
    this.pending = null;
    this.board.setTool('select');
    this.setToolButtons();
  }

  async onTarget(tuid: string) {
    const g = store.g; if (!g || !this.pending) return;
    const att = g.minis.find(m => m.uid === this.pending!.attacker)!;
    const tgt = g.minis.find(m => m.uid === tuid)!;
    if (this.pending.charge) { this.cancelTarget(); if (tgt.uid !== att.uid) this.declareCharge(att, tgt); return; }
    const weaponIdx = this.pending.weapon;
    const inAct = !this.pending.free && g.phase === 'activation' && g.activation?.uid === att.uid;
    const act = inAct ? g.activation! : null;
    this.cancelTarget();
    if (tgt.uid === att.uid) return;
    const o = await this.attackForm(att, weaponIdx, tgt, act);
    if (!o) return;
    {
      const { r, title, reload } = await this.executeAttack(att.uid, weaponIdx, tgt.uid, o, inAct);
      this.modal(`<h2>${esc(title)}</h2>${r.lines.map(l => `<p class="roll">${esc(l)}</p>`).join('')}
        <p class="verdict ${r.effect === 'hdc' ? 'bad' : r.effect ? 'mid' : 'good'}">${r.effect ? esc(injuryLabel(r.injuryTotal!)) : esc(outcomeLabel[r.outcome])}</p>
        <p class="small">Le résultat est appliqué à la cible. Ctrl+Z pour annuler.${reload ? ' RECHARGEMENT : l’activation est terminée.' : ''}</p>
        <div class="row"><button class="primary" data-close>OK</button>${inAct ? '' : `<button data-again="${att.uid},${weaponIdx}">Nouvelle attaque</button>`}</div>`);
    }
  }

  /**
   * Fenêtre des modificateurs d'attaque (couvert, portée longue, hauteur, SANG…).
   * `ai` : attaque déclarée par l'IA, pré-remplie avec ses choix ; le joueur valide
   * (ou corrige) avant le jet. Renvoie null si annulée.
   */
  attackForm(att: MiniState, weaponIdx: number, tgt: MiniState, act: Activation | null, ai?: Partial<AttackOptions>): Promise<AttackOptions | null> {
    const g = store.g!;
    const w = profileOf(g, att).weapons[weaponIdx];
    const d = edgeDist(g, att, tgt);
    const pt = profileOf(g, tgt);
    const warn: string[] = [];
    if (w.kind === 'cac' && d > 1) warn.push(`Cible à ${fmtIn(d)} : il faut être à 1” ou moins pour combattre.`);
    if (w.kind !== 'cac' && w.range && d > w.range) warn.push(`Hors de portée (${fmtIn(d)} pour ${w.range}”).`);
    if (w.kind !== 'cac' && g.minis.some(o => o.side !== att.side && !o.ooa && edgeDist(g, att, o) <= 1) && !(w.keywords ?? []).some(k => /PISTOLET/.test(k))) warn.push('Le tireur est à 1” d’un ennemi.');
    const s = sight(g, att, tgt);
    if (w.kind !== 'cac' && !s.visible) warn.push('Pas de ligne de vue : la cible est entièrement cachée par le décor.');
    const long = ai?.longRange ?? (w.kind !== 'cac' && !!w.range && d > w.range / 2);
    const cover = ai?.cover ?? s.cover;
    const height = ai?.height ?? false;
    const secondary = ai?.secondary ?? !!act?.meleeWeapons?.length;
    const justCharged = ai?.justCharged ?? !!act?.done.includes('charge');
    const blood = Math.min(tgt.blood, ai?.spendBlood ?? 6), bless = Math.min(tgt.blessing, ai?.spendBlessing ?? (tgt.blessing ? 1 : 0));
    const chk = (on: boolean) => on ? 'checked' : '';
    this.modal(`
      <h2>${ai ? 'L’IA ' + (w.kind === 'cac' ? 'attaque' : 'tire') + ' : ' : (w.kind === 'cac' ? 'Corps à corps : ' : 'Tir : ')}${esc(profileOf(g, att).name)} → ${esc(pt.name)}</h2>
      <p class="small">${esc(w.name)} · distance ${fmtIn(d)}${w.range ? ` · portée ${w.range}” (courte ≤ ${w.range / 2}”)` : ''} · armure de la cible −${pt.armour}</p>
      ${ai ? '<p class="ai-note">Vérifie les modificateurs proposés par l’IA, corrige-les si besoin, puis lance. Si l’attaque n’est pas possible (pas de ligne de vue…), refuse-la : l’IA fera autre chose.</p>' : ''}
      ${warn.map(x => `<p class="warn">${esc(x)}</p>`).join('')}
      <form id="atk" class="atk">
        <label><input type="checkbox" name="cover" ${chk(cover)}> Cible à couvert (−1 DÉ)${s.cover ? ` <em class="small">: ${esc(terrainLabel(s.coverBy!).toLowerCase())}, ${Math.round(s.seen * 100)} % visible</em>` : s.visible && s.seen < 1 ? ` <em class="small">(${Math.round(s.seen * 100)} % visible, pas de décor au contact)</em>` : ''}</label>
        ${w.kind !== 'cac' ? `<label><input type="checkbox" name="longRange" ${chk(long)}> Portée longue (−1 DÉ)</label>
        <label><input type="checkbox" name="height" ${chk(height)}> Tireur 3” ou plus au-dessus (+1 DÉ)</label>` :
        `<label><input type="checkbox" name="height" ${chk(height)}> Charge plongeante réussie (+1 DÉ)</label>
        <label><input type="checkbox" name="secondary" ${chk(secondary)}> Arme secondaire (−1 DÉ)</label>
        <label><input type="checkbox" name="justCharged" ${chk(justCharged)}> L’attaquant vient de charger (BLOCAGE)</label>`}
        <label>DÉS en plus ou en moins au jet de résolution (Légionnaire +1, capacités…) <input type="number" name="extraDice" value="${ai?.extraDice ?? 0}" min="-6" max="6"></label>
        <label>DÉS en plus ou en moins au jet de blessure <input type="number" name="extraInjury" value="${ai?.extraInjury ?? 0}" min="-6" max="6"></label>
        <label>MARQUEURS SANG de la cible dépensés (+1 DÉ BLESSURE chacun, max ${tgt.blood}) <input type="number" name="spendBlood" value="${blood}" min="0" max="${tgt.blood}"></label>
        <label>BÉNÉDICTIONS de la cible dépensées (−1 DÉ BLESSURE chacune, max ${tgt.blessing}) <input type="number" name="spendBlessing" value="${bless}" min="0" max="${tgt.blessing}"></label>
        <label><input type="checkbox" name="massacre" ${tgt.blood >= (tgt.down ? 3 : 6) ? chk(!!ai?.massacre) : 'disabled'}> Jet de massacre (coûte ${tgt.down ? 3 : 6} SANG, 3d6)</label>
        <div class="row"><button class="primary" type="submit">Lancer</button>${ai ? `<button type="button" data-close title="L’IA renonce à cette attaque et choisit une autre action">${w.kind === 'cac' ? 'Attaque impossible' : 'Tir impossible'}</button>` : '<button type="button" data-close>Annuler</button>'}</div>
      </form>`, !!ai, !!ai);
    return new Promise(res => {
      let done = false;
      $('#atk').addEventListener('submit', e => {
        e.preventDefault();
        const f = new FormData(e.target as HTMLFormElement);
        done = true;
        res({
          cover: f.has('cover'), longRange: f.has('longRange'), height: f.has('height'), secondary: f.has('secondary'),
          justCharged: f.has('justCharged'), extraDice: +(f.get('extraDice') ?? 0), extraInjury: +(f.get('extraInjury') ?? 0),
          spendBlood: Math.min(tgt.blood, +(f.get('spendBlood') ?? 0)), spendBlessing: Math.min(tgt.blessing, +(f.get('spendBlessing') ?? 0)),
          massacre: f.has('massacre'),
        });
        this.closeModal();
      });
      void this.waitModal().then(() => { if (!done) res(null); });
    });
  }

  /** Lance une attaque (dés 3D), applique le résultat et met à jour l'activation. */
  async executeAttack(attUid: string, weaponIdx: number, tgtUid: string, o: AttackOptions, inAct: boolean) {
    const g = store.g!;
    const att = g.minis.find(m => m.uid === attUid)!, tgt = g.minis.find(m => m.uid === tgtUid)!;
    const w = profileOf(g, att).weapons[weaponIdx], pt = profileOf(g, tgt);
    if (o.massacre) o.spendBlood = Math.max(0, o.spendBlood - (tgt.down ? 3 : 6));
    const r = resolveAttack(g, att, w, tgt, o);
    const spentBlood = o.massacre ? (tgt.down ? 3 : 6) + o.spendBlood : o.spendBlood;
    const title = `${profileOf(g, att).name} ${w.kind === 'cac' ? 'attaque' : 'tire sur'} ${pt.name} (${w.name})`;
    {
      const th = this.theme(att.side);
      attackSound(w);
      await this.dice.roll([...(r.hit ? [diceGroup(r.hit, `${title} : jet de résolution`, th)] : []),
        ...(r.injury ? [diceGroup(r.injury, `Jet de blessure contre ${pt.name}${r.massacre ? ' (massacre)' : ''}`, th)] : [])]);
      const reload = inAct && hasKw(w, 'RECHARGEMENT');
      store.commit(gg => {
        const t = gg.minis.find(m => m.uid === tgt.uid)!;
        if (r.effect) applyInjury(gg, t, r, spentBlood, o.spendBlessing);
        const aa = gg.activation;
        if (inAct && aa?.uid === att.uid) {
          const k = w.kind === 'cac' ? 'combat' : 'tir';
          if (!aa.done.includes(k)) aa.done.push(k);
          if (k === 'tir') { aa.shots = (aa.shots ?? (aa.done.filter(x => x === 'tir').length - 1)) + 1; aa.shotWeapon = weaponIdx; if (!hasKw(w, 'ASSAUT')) aa.shotNoAssault = true; if (hasKw(w, 'LOURD')) aa.heavyShot = true; }
          else aa.meleeWeapons = [...(aa.meleeWeapons ?? []), weaponIdx];
          if (reload) { const q = gg.minis.find(x => x.uid === att.uid); if (q) q.activated = true; gg.activation = null; }
        }
      }, { t: Date.now(), turn: g.turn, kind: 'combat', text: `${title}\n${r.lines.join('\n')}${reload ? '\nRECHARGEMENT : fin d’activation.' : ''}` });
      return { r, title, reload };
    }
  }

  // -------------------------------------------------------------------- automa
  automaPanel(g: GameState): string {
    const walk = (root: TreeNode, path: boolean[]) => { let n = root; const hist: { q: string; a: boolean }[] = []; for (const a of path) { if (!n.q) break; hist.push({ q: n.q, a }); n = (a ? n.oui : n.non)!; } return { n, hist }; };
    const tree = (root: TreeNode, path: boolean[], key: string) => {
      const { n, hist } = walk(root, path);
      let h = hist.map((x, i) => `<button class="hist" data-back="${key},${i}"><b class="${x.a ? 'y' : 'n'}">${x.a ? 'OUI' : 'NON'}</b> ${esc(x.q)}</button>`).join('');
      if (n.q) h += `<div class="qnow"><b>${esc(n.q)}</b>${n.aide ? `<div class="small">${esc(n.aide)}</div>` : ''}<div class="row"><button class="yes" data-ans="${key},1">Oui</button><button class="no" data-ans="${key},0">Non</button></div></div>`;
      else h += `<div class="leaf"><b>Elle fait :</b> ${esc(n.a)}${n.note ? `<div class="small">${esc(n.note)}</div>` : ''}${n.cible ? `<div class="small"><b>Cible :</b> ${(n.cible === 'tir' ? AUTOMA.CIBLE_TIR : AUTOMA.CIBLE_CAC).join(' → ')}</div>` : ''}</div>`;
      if (path.length) h += `<button class="sm ghost" data-reset="${key}">Recommencer</button>`;
      return h;
    };
    const sc = SCENARIOS.find(s => s.id === g.scenarioId);
    const sel = g.minis.find(m => m.uid === this.board.selected && g.sides[m.side].control === 'automa');
    if (sel && !this.automa.prof) this.automa.prof = guessProfile(profileOf(g, sel).weapons);
    const pr = aiPrefs();
    const ns = nextSide(g);
    return `<div class="automa">
      <section class="ai-box"><h4>IA</h4>
        <label><input type="checkbox" id="aiAuto" ${pr.auto ? 'checked' : ''}> L’IA joue toute seule les figurines de l’automa</label>
        <label>Vitesse <select id="aiDelay">${[[900, 'lente'], [500, 'normale'], [200, 'rapide']].map(([v, l]) => `<option value="${v}" ${pr.delay === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <p class="small">${g.phase !== 'activation' ? 'Elle joue pendant la phase d’Activation.' : ns == null ? (g.activation ? 'Activation en cours : clique « Fin d’activation » pour lui passer la main.' : 'Toutes les figurines ont été activées.') : ns === this.ai.aiSide(g) ? 'À elle de jouer.' : 'À toi de jouer : active une figurine, puis « Fin d’activation ».'}</p>
        <div class="row"><button class="sm" id="aiStep" ${this.ai.ready(g) ? '' : 'disabled'}>Faire jouer une activation</button></div>
        <p class="small">Elle suit les arbres ci-dessous (profil Assaut, Tir ou Hybride selon ses armes), avec la ligne de vue, le couvert et le terrain.</p>
      </section>
      <details><summary>Arbres de décision (jeu à la main)</summary>
      ${sc?.automaTarget ? `<p class="callout"><b>L’automa vise :</b> ${esc(sc.automaTarget)}</p>` : ''}
      <h4>1 · Qui s’active ?</h4>${tree(AUTOMA.ACTIVATION, this.automa.actPath, 'act')}
      <h4>2 · Que fait-elle ? ${sel ? `<span class="small">(${esc(profileOf(g, sel).name)})</span>` : ''}</h4>
      <div class="row">${(Object.keys(AUTOMA.PROFILS) as AutomaProfile[]).map(k => `<button class="sm ${this.automa.prof === k ? 'on' : ''}" data-prof="${k}">${AUTOMA.PROFILS[k].nom}</button>`).join('')}</div>
      <ul class="small"><li>Une capacité utile maintenant ? Elle l’utilise d’abord.</li><li>À terre ? Elle se relève (moitié du Mouvement), puis suit l’arbre.</li></ul>
      ${this.automa.prof ? tree(AUTOMA.PROFILS[this.automa.prof].arbre, this.automa.profPath, 'prof') : '<p class="small">Choisis le profil de la figurine activée.</p>'}
      <p class="small">Un doute : l’option la pire pour toi. Aucune n’est pire : un dé.</p>
      </details>
    </div>`;
  }

  // ------------------------------------------------------------------ tour
  async initiative() {
    const g = store.g!;
    const up = [0, 1].map(s => g.minis.filter(m => m.side === s && !m.ooa && !m.down).length);
    let who: 0 | 1, txt: string;
    if (up[0] !== up[1]) { who = up[0] < up[1] ? 0 : 1; txt = `${up[0]} contre ${up[1]} figurines debout`; }
    else {
      let a = 0, b = 0; const throws: DiceGroup[] = [];
      while (a === b) { a = d6(); b = d6(); throws.push({ values: [a, b], label: `Initiative, départage : ${g.sides[0].warband.name} contre ${g.sides[1].warband.name}`, themes: [this.theme(0), this.theme(1)] }); }
      await this.dice.roll(throws);
      who = a > b ? 0 : 1; txt = `égalité, départage ${a} contre ${b}`;
    }
    store.commit(gg => { gg.initiative = who; gg.phase = 'activation'; gg.lastSide = null; }, { t: Date.now(), turn: g.turn, kind: 'tour', text: `Initiative : ${g.sides[who].warband.name} (${txt}).` });
  }

  async endTurn() {
    const g = store.g!; const turnNo = g.turn;
    const lines: string[] = [];
    const throws: DiceGroup[] = [];
    const shaken = [g.sides[0].shaken, g.sides[1].shaken];
    const fled: number[] = [];
    for (const s of [0, 1] as const) {
      const all = g.minis.filter(m => m.side === s);
      const lost = all.filter(m => m.ooa || m.down).length;
      const need = Math.ceil(all.length / 2);
      if (lost >= need || shaken[s]) {
        const chef = all.some(m => !m.ooa && !m.down && (profileOf(g, m).keywords ?? []).includes('CHEF'));
        const grail = g.sides[1 - s].warband.faction.toLowerCase().includes('graal');
        const auto = (chef ? 1 : 0) - (grail ? 1 : 0);
        const nd = await this.askDice(s, `Test de moral : ${g.sides[s].warband.name}`, auto, [...(chef ? ['CHEF debout +1'] : []), ...(grail ? ['contre le Graal noir −1'] : [])], false) ?? auto;
        const r = rollDice(2, nd);
        const ok = r.total >= 7;
        throws.push(diceGroup(r, `Moral : ${g.sides[s].warband.name}`, this.theme(s)));
        lines.push(`Moral ${g.sides[s].warband.name} (${lost}/${all.length} À terre ou HdC${diceWhy(nd, auto, [...(chef ? ['CHEF'] : []), ...(grail ? ['Graal noir'] : [])]).replace(/^ \(/, ', ').replace(/\)$/, '')}) : ${diceText(r)} → ${ok ? (shaken[s] ? 'réussi, plus Secouée' : 'tient') : shaken[s] ? 'RATÉ : la bande fuit !' : 'raté : Secouée'}`);
        if (!ok && shaken[s]) fled.push(s);
        shaken[s] = !ok;
      }
    }
    await this.dice.roll(throws);
    let score: string[] = [];
    this.settleMove();
    store.commit(gg => {
      score = scoreEndOfTurn(gg);
      if (score.length) gg.log.push({ t: Date.now(), turn: gg.turn, kind: 'tour', text: ['Points de victoire, fin du tour ' + gg.turn + ' :', ...score].join('\n') });
    });
    const over = !!store.g!.finished;
    store.commit(gg => {
      gg.sides[0].shaken = shaken[0]; gg.sides[1].shaken = shaken[1];
      gg.activation = null;
      gg.minis.forEach(m => { m.activated = false; });
      gg.turn++; gg.phase = 'initiative'; gg.initiative = null; gg.lastSide = null;
    }, { t: Date.now(), turn: g.turn, kind: 'tour', text: [`Fin du tour ${g.turn}.`, ...lines].join('\n') });
    this.automa.actPath = []; this.automa.profPath = []; this.automa.prof = null;
    const vp = store.g!.vp ?? [0, 0];
    this.modal(`<h2>Fin du tour ${turnNo}</h2>${score.length ? `<h4>Points de victoire</h4>${score.map(l => `<p class="roll">${esc(l)}</p>`).join('')}<p class="small">Total : ${esc(g.sides[0].warband.name)} ${vp[0]} – ${vp[1]} ${esc(g.sides[1].warband.name)}</p>` : ''}
      ${over ? `<p class="verdict ${vp[0] >= vp[1] ? 'good' : 'bad'}">Partie terminée.</p>` : ''}
      <h4>Moral</h4>${lines.length ? lines.map(l => `<p class="roll">${esc(l)}</p>`).join('') : '<p>Aucun test de Moral.</p>'}
      ${fled.map(s => `<p class="verdict bad">${esc(g.sides[s].warband.name)} fuit et perd la partie.</p>`).join('')}
      <p>${over ? (g.campaign ? 'Partie de campagne terminée : passe à la phase de Campagne (ou continue à jouer librement).' : 'Tu peux continuer à jouer librement.') : `Tour ${turnNo + 1} : phase d’Initiative.`}</p><div class="row">${over && g.campaign ? '<button class="primary" data-campphase>Phase de Campagne</button>' : ''}<button class="${over && g.campaign ? '' : 'primary'}" data-close>Continuer</button><button data-initiative>Lancer l’Initiative</button></div>`);
  }

  /** Constructeur de bande (dans une grande fenêtre). */
  openBuilder(warbandId: string | null) {
    this.modal('<div id="bld"></div>');
    $('#modal .dialog').classList.add('wide');
    new Builder($('#bld'), warbandId ? draftOf(warbandId) ?? null : null, saved => {
      if (saved) this.toast(`Bande « ${saved.name} » enregistrée : choisis-la dans Nouvelle partie.`, true);
      this.showMenu();
    });
  }

  /** But du scénario en cours, avec l'état des objectifs. */
  showGoal() {
    const g = store.g; if (!g) return;
    this.modal(`<h2>But du scénario</h2>${scenarioGoal(g.scenarioId, g)}<div class="row"><button class="primary" data-close>OK</button></div>`);
  }

  // --------------------------------------------------------------------- menus
  showMenu() {
    const saves = listSaves();
    const mineB = [...EXAMPLE_WARBANDS, ...customWarbands()], starters = starterWarbands();
    const bands = [...mineB, ...starters];
    const opt = (w: Warband, sel: boolean) => `<option value="${esc(w.id)}" ${sel ? 'selected' : ''}>${esc(w.name)} — ${esc(w.faction)}</option>`;
    const bandSel = (first: number) => `<optgroup label="Mes bandes">${mineB.map((w, i) => opt(w, i === first)).join('')}</optgroup><optgroup label="Bandes types (toutes les factions)">${starters.map(w => opt(w, false)).join('')}</optgroup>`;
    this.modal(`
      <h1 class="title">Trench Croisade</h1>
      <p class="small">Simulateur de table pour Trench Crusade. Tout est sauvegardé automatiquement dans ce navigateur.</p>
      ${store.g ? `<div class="row"><button class="primary" data-close>Reprendre la partie en cours</button>${store.g.campaign ? '<button data-campphase>Campagne : passer à la phase de Campagne</button>' : ''}</div>` : ''}
      <div class="row"><button class="primary" data-camphub>Campagne solo</button><span class="small">Ta bande contre une bande gérée par l’IA, sur 12 parties, avec la phase de Campagne du livre.</span></div>
      <div class="menu-grid">
        <section>
          <h3>Nouvelle partie</h3>
          <form id="newGame" class="atk">
            <label>Ta bande <select name="a">${bandSel(0)}</select></label>
            <label>Bande adverse <select name="b">${bandSel(1)}</select></label>
            <label>Adversaire joué par <select name="control"><option value="adversaire">un autre joueur (même écran)</option><option value="automa">l’automa (Le Front sans joueur)</option></select></label>
            <label>Décors <select name="decors"><option value="nomansland">No Man’s Land (ruines, cratères, barbelés)</option><option value="tranchees">Lignes de tranchées</option><option value="vide">Table vide</option></select></label>
            <label>Sol <select name="sol">${(Object.keys(GROUND_LABEL) as GroundType[]).map(k => `<option value="${k}">${GROUND_LABEL[k]}</option>`).join('')}</select></label>
            <label>Scénario <select name="scenario">${SCENARIOS.map(s => `<option value="${s.id}">${s.num !== '—' ? s.num + ' · ' : ''}${esc(s.name)}${s.page ? ` (p. ${s.page})` : ''}</option>`).join('')}</select></label>
            <div id="scGoal" class="goal">${scenarioGoal(SCENARIOS[0].id)}</div>
            <button class="primary" type="submit">Commencer</button>
          </form>
          <div class="row"><button id="testGame">Partie test : Équipe d’abordage contre l’automa (scénario I)</button></div>
        </section>
        <section>
          <h3>Parties sauvegardées</h3>
          ${saves.length ? `<ul class="saves">${saves.map(s => `<li><button data-load="${s.id}"><b>${esc(s.name)}</b><small>Tour ${s.turn} · ${new Date(s.updatedAt).toLocaleString('fr-FR')}</small></button><button class="sm ghost" data-export="${s.id}" title="Exporter">⇩</button><button class="sm ghost" data-del="${s.id}" title="Supprimer">✕</button></li>`).join('')}</ul>` : '<p class="small">Aucune partie.</p>'}
          <label class="filebtn">Importer une partie (.json)<input type="file" accept=".json" id="importGame" hidden></label>
          <h3>Bandes</h3>
          <div class="row"><button class="primary" data-build>Construire une bande</button></div>
          <ul class="saves">${customWarbands().map(w => `<li><span><b>${esc(w.name)}</b><small>${esc(w.faction)} · ${w.units.length} figurines</small></span>${draftOf(w.id) ? `<button class="sm ghost" data-editband="${esc(w.id)}" title="Modifier dans le constructeur">✎</button>` : ''}<button class="sm ghost" data-delband="${esc(w.id)}">✕</button></li>`).join('') || '<li class="small">Aucune bande à toi : construis-en une, ou joue une bande type.</li>'}</ul>
          <label class="filebtn">Importer une bande (.json)<input type="file" accept=".json" id="importBand" hidden multiple></label>
          <p class="small">Format : voir docs/FORMAT-BANDES.md dans le dépôt.</p>
          <h3>Figurines 3D</h3>
          <label class="filebtn" title="Dossier contenant index.json et tes fichiers STL : copiés dans ce navigateur, une fois par appareil">Importer ma bibliothèque de modèles<input type="file" id="importLib" webkitdirectory multiple hidden></label>
          <p class="small"><a href="./figurines.html" target="_blank">Voir et valider les figurines</a></p>
        </section>
      </div>`, !store.g);
    $('#newGame').addEventListener('submit', e => {
      e.preventDefault();
      const f = new FormData(e.target as HTMLFormElement);
      const a = bands.find(w => w.id === f.get('a'))!, b = bands.find(w => w.id === f.get('b'))!;
      const g = newGame(a, b, String(f.get('scenario')), f.get('control') as Control);
      const dec = String(f.get('decors'));
      g.ground = (f.get('sol') as GroundType) || 'boue';
      if (dec !== 'vide') g.terrain = generateBattlefield(dec as 'nomansland', SCENARIOS.find(x => x.id === g.scenarioId)?.deploy ?? 6, g.objectives);
      if (a.id === b.id) g.sides[1].warband = { ...g.sides[1].warband, id: g.sides[1].warband.id + '-2', color: '#4a5b78' };
      this.board.viewFrom(0);
      this.open(g);
      this.showGoal();
    });
    $('#testGame')?.addEventListener('click', () => {
      const [a, b] = TEST_WARBANDS;
      this.board.viewFrom(0);
      const g = newGame(a, b, 's1', 'automa');
      g.terrain = generateBattlefield('nomansland', SCENARIOS.find(x => x.id === 's1')?.deploy ?? 6, g.objectives);
      this.open(g);
    });
    $('#importGame').addEventListener('change', async e => {
      const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return;
      try { const g = JSON.parse(await file.text()) as GameState; if (!g.sides || !g.minis) throw new Error('fichier de partie invalide'); g.id = uid(); this.open(g); }
      catch (err) { alert('Import impossible : ' + (err as Error).message); }
    });
    $('#importLib').addEventListener('change', async e => {
      const inp = e.target as HTMLInputElement; if (!inp.files?.length) return;
      try { const keys = await importLibraryFiles(inp.files); keys.forEach(k => this.board.modelKeys.add(k)); if (store.g) this.board.sync(store.g); this.refreshDecors(); this.toast(`${keys.length} modèle(s) 3D importé(s) dans ce navigateur.`); }
      catch (err) { alert('Import impossible : ' + (err as Error).message); }
      inp.value = '';
    });
    const scSel = $<HTMLSelectElement>('#newGame [name=scenario]');
    scSel.addEventListener('change', () => { $('#scGoal').innerHTML = scenarioGoal(scSel.value); });
    $('#importBand').addEventListener('change', async e => {
      const files = Array.from((e.target as HTMLInputElement).files ?? []);
      for (const file of files) {
        try {
          const raw = JSON.parse(await file.text());
          if (isRegistre(raw)) {
            const r = fromRegistre(raw);
            r.bands.forEach(w => saveCustomWarband(validateWarband(w)));
            if (r.warnings.length) alert(`${file.name} : ${r.bands.length} bande(s) importée(s).\n\n${r.warnings.join('\n')}`);
          } else for (const w of Array.isArray(raw) ? raw : [raw]) saveCustomWarband(validateWarband(w));
        } catch (err) { alert(`${file.name} : ${(err as Error).message}`); }
      }
      this.showMenu();
    });
  }

  exportGame(g: GameState) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(g, null, 1)], { type: 'application/json' }));
    a.download = `trench-croisade-${g.name.replace(/[^\w-]+/g, '_').slice(0, 40)}-T${g.turn}.json`;
    a.click();
  }

  /**
   * `docked` : petite fenêtre posée dans un coin de la table, sans fond sombre,
   * pour pouvoir tourner la caméra, mesurer, survoler pendant qu'elle est ouverte.
   */
  /**
   * Avant un jet de dés du joueur : il peut ajouter ou retirer des DÉS que le jeu
   * ne compte pas (Légionnaire +1, capacités, marqueurs SANG…). Les jets de
   * l'automa et de l'IA partent directement. Renvoie le nombre de DÉS en plus
   * (positif) ou en moins (négatif), ou null si le joueur annule l'action.
   */
  askDice(side: 0 | 1, title: string, auto: number, why: string[], cancel = true): Promise<number | null> {
    const g = store.g;
    if (!g || g.sides[side].control === 'automa' || this.aiBusy) return Promise.resolve(auto);
    this.modal(`<h2>${esc(title)}</h2>
      <p class="small">${why.length ? `Déjà compté : ${esc(why.join(', '))} (${fmt(auto)} DÉ).` : 'Aucun modificateur compté par le jeu.'} Dés positifs : on garde les 2 meilleurs ; négatifs : les 2 pires.</p>
      <form id="askd" class="atk">
        <label>DÉS en plus ou en moins (Légionnaire, capacité, SANG…) <input type="number" name="n" value="0" min="-6" max="6"></label>
        <div class="row"><button class="primary" type="submit">Lancer</button>${cancel ? '<button type="button" data-close>Annuler</button>' : ''}</div>
      </form>`, !cancel);
    const input = $<HTMLInputElement>('#askd input'); input.focus(); input.select();
    return new Promise(res => {
      let done = false;
      $('#askd').addEventListener('submit', e => {
        e.preventDefault(); done = true;
        res(auto + (+(new FormData(e.target as HTMLFormElement).get('n') ?? 0) || 0));
        this.closeModal();
      });
      void this.waitModal().then(() => { if (!done) res(cancel ? null : auto); });
    });
  }

  modal(html: string, locked = false, docked = false) {
    const m = $('#modal');
    m.innerHTML = `<div class="dialog">${docked ? '<button class="fold" data-fold title="Réduire / déplier">–</button>' : ''}${locked ? '' : '<button class="x" data-close>✕</button>'}${html}</div>`;
    m.classList.toggle('docked', docked);
    if (docked) {
      const r = $('#viewport').getBoundingClientRect();
      Object.assign(m.style, { top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, height: `${r.height}px` });
    } else m.removeAttribute('style');
    m.hidden = false;
    m.dataset.locked = locked ? '1' : '';
  }
  closeModal() { $('#modal').hidden = true; const w = this.modalWaiters; this.modalWaiters = []; w.forEach(f => f()); }
  private modalWaiters: (() => void)[] = [];
  /** Attend que le joueur ferme la fenêtre ouverte. */
  waitModal(): Promise<void> { return $('#modal').hidden ? Promise.resolve() : new Promise(r => this.modalWaiters.push(r)); }

  toast(t: string, force = false) {
    if (this.aiBusy && !force) return;
    const el = $('#toast'); el.textContent = t; el.hidden = false;
    clearTimeout((el as any)._t); (el as any)._t = setTimeout(() => (el.hidden = true), 2500);
  }

  setToolButtons() {
    $$('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === this.board.tool));
  }

  // ---------------------------------------------------------------- événements
  bind() {
    document.addEventListener('click', e => this.onClick(e));
    $('#unitList').addEventListener('mouseover', e => {
      const li = (e.target as HTMLElement).closest('li[data-uid]') as HTMLElement | null;
      this.hoverPreview(li?.dataset.uid ?? null, li ?? undefined);
      this.board.highlight(li?.dataset.uid ?? null);
    });
    $('#unitList').addEventListener('mouseleave', () => { this.hoverPreview(null); this.board.highlight(null); });
    $('#viewport').addEventListener('mouseleave', () => this.hoverPreview(null));
    $<HTMLSelectElement>('#phase').addEventListener('change', e => {
      const v = (e.target as HTMLSelectElement).value as Phase;
      store.commit(g => { g.phase = v; }, `Phase : ${PHASES[v]}.`);
    });
    $('#rightBody').addEventListener('mouseover', e => {
      const tr = (e.target as HTMLElement).closest('[data-weapon-hover]') as HTMLElement | null;
      const g = store.g, sel = this.board.selected;
      if (!g || !sel) return;
      if (!tr) { this.board.showRanges(null, []); return; }
      const m = g.minis.find(x => x.uid === sel)!; const w = profileOf(g, m).weapons[+tr.dataset.weaponHover!];
      if (!w) return;
      this.board.showRanges(sel, w.kind === 'cac' ? [{ r: 1, color: '#e05a4a', label: '1” mêlée' }]
        : [{ r: (w.range ?? 0) / 2, color: '#bfe08a', label: `${(w.range ?? 0) / 2}” courte` }, { r: w.range ?? 0, color: '#f0b35a', label: `${w.range}” longue` }]);
    });
    $('#rightBody').addEventListener('mouseleave', () => this.board.showRanges(null, []));
    $('#rightBody').addEventListener('input', e => { const t = e.target as HTMLInputElement; if (t.id === 'pVol') setDicePrefs({ volume: +t.value }); if (t.id === 'pSfxVol') setSfxPrefs({ volume: +t.value }); if (t.id === 'pAz') setViewPrefs({ az: +t.value }); if (t.id === 'pEl') setViewPrefs({ el: +t.value }); if (t.id === 'pPow') setViewPrefs({ power: +t.value }); });
    $('#rightBody').addEventListener('change', e => {
      const t = e.target as HTMLInputElement;
      if (t.id === 'aiDelay') { setAiPrefs({ delay: +t.value }); return; }
      const k = t.dataset.tsize as 'w' | 'd' | undefined; const id = this.board.selTerrain;
      if (!k || !id) return;
      store.commit(g => { const q = g.terrain?.find(x => x.id === id); if (q) { q[k] = +t.value; if (TERRAIN[q.kind].round) { q.w = q.d = +t.value; } } });
    });
    $('#rightBody').addEventListener('change', async e => {
      const inp = e.target as HTMLInputElement;
      if (!inp.matches('[data-model]') || !inp.files?.[0] || !store.g) return;
      const g = store.g, m = g.minis.find(x => x.uid === this.board.selected)!;
      const key = `${g.sides[m.side].warband.id}/${m.profileId}`;
      const file = inp.files[0];
      const ext = file.name.split('.').pop()!.toLowerCase();
      await putModel(key, { name: file.name, ext, data: await file.arrayBuffer() });
      invalidateModel(key);
      this.board.modelKeys.add(key);
      this.board.sync(g);
      this.toast(`Modèle « ${file.name} » appliqué à tous les ${profileOf(g, m).name}.`);
    });

    window.addEventListener('keydown', e => {
      if ((e.target as HTMLElement)?.closest('input,textarea,select')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? store.redo() : store.undo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); store.redo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); store.persistNow(); this.toast('Partie sauvegardée.'); return; }
      if (e.ctrlKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        if (!$('#modal').hidden && !$('#modal').dataset.locked) this.closeModal();
        else if (this.board.tool !== 'select') { this.cancelTarget(); }
        else this.select(null);
      }
      if (k === 'm') { this.board.setTool(this.board.tool === 'measure' ? 'select' : 'measure'); this.setToolButtons(); }
      if (this.board.editTerrain && this.board.selTerrain) {
        if (k === 'r' || k === 'e') { this.rotateTerrain(e.shiftKey ? -15 : 15); return; }
        if (k === 'delete' || k === 'backspace') { this.deleteTerrain(); return; }
      }
      if (k === 'r' || k === 'e') this.board.rotateSelected(e.shiftKey ? -45 : 45);
      if (k === 'g') this.board.setGrid(!this.board.showGrid);
      if (k === 'f' && this.board.selected) this.board.focusOn(this.board.selected);
      if (k === ' ' && this.board.selected) { e.preventDefault(); this.toggleFlag(this.board.selected, 'activated'); }
      if (k === 'delete' || k === 'backspace') { /* rien : on ne supprime pas de figurine par erreur */ }
    });
  }

  toggleFlag(uid: string, flag: 'activated' | 'down' | 'ooa') {
    const g = store.g!; const m = g.minis.find(x => x.uid === uid)!; const p = profileOf(g, m);
    const labels = { activated: ['activée', 'n’est plus activée'], down: ['est À terre', 'se relève'], ooa: ['est Hors de combat', 'revient en jeu'] } as const;
    const on = !m[flag];
    store.commit(gg => {
      const q = gg.minis.find(x => x.uid === uid)!;
      q[flag] = on;
      if (gg.activation?.uid === uid && (flag !== 'down' || on)) gg.activation = null;
      if (flag === 'down' && on) q.blood = Math.min(6, Math.max(1, q.blood));
    }, `${p.name} ${labels[flag][on ? 0 : 1]}.`);
  }

  onClick(e: MouseEvent) {
    const t = e.target as HTMLElement;
    const g = store.g;
    const d = (sel: string) => t.closest(sel) as HTMLElement | null;
    let el: HTMLElement | null;

    if ((el = d('[data-fold]'))) { const dl = el.closest('.dialog')!; dl.classList.toggle('folded'); el.textContent = dl.classList.contains('folded') ? '+' : '–'; return; }
    if (d('[data-close]') || (t.id === 'modal' && !$('#modal').dataset.locked)) { this.closeModal(); return; }
    if ((el = d('[data-load]'))) { const s = readSave(el.dataset.load!); if (s) this.open(s); return; }
    if ((el = d('[data-del]'))) { if (confirm('Supprimer cette partie ?')) { deleteSave(el.dataset.del!); this.showMenu(); } return; }
    if ((el = d('[data-export]'))) { const s = readSave(el.dataset.export!); if (s) this.exportGame(s); return; }
    if ((el = d('[data-delband]'))) { if (confirm('Supprimer cette bande de la bibliothèque ?')) { const id = el.dataset.delband!; const dr = draftOf(id); if (dr) deleteDraft(dr.id); deleteCustomWarband(id); this.showMenu(); } return; }
    if (d('[data-build]')) { this.openBuilder(null); return; }
    if (d('[data-camphub]')) { const g0 = store.g; if (g0?.campaign) this.campaign.view(g0.campaign.id); else this.campaign.hub(); return; }
    if (d('[data-campphase]')) { if (store.g) this.campaign.openPhaseFor(store.g); return; }
    if ((el = d('[data-editband]'))) { this.openBuilder(el.dataset.editband!); return; }
    if (d('#btnGoal')) { this.showGoal(); return; }
    if (d('#btnMenu')) { this.showMenu(); return; }
    if (!g) return;

    if ((el = d('.side-tab'))) { this.listSide = +el.dataset.side! as 0 | 1; this.renderList(g); return; }
    if ((el = d('#unitList li[data-uid]'))) { this.select(el.dataset.uid!); this.board.focusOn(el.dataset.uid!); this.hoverPreview(null); return; }
    if ((el = d('.near [data-uid]'))) { this.hoverPreview(null); this.select(el.dataset.uid!); return; }
    if ((el = d('.rtab'))) { this.rightTab = el.dataset.tab as App['rightTab']; this.renderRight(g); return; }
    if ((el = d('[data-tool]'))) { const tl = el.dataset.tool as 'select' | 'measure'; this.board.setTool(tl); this.setToolButtons(); return; }
    if (d('#btnLight')) { this.rightTab = 'des'; this.renderRight(g); return; }
    if (d('#btnXray')) { setViewPrefs({ xray: !viewPrefs().xray }); this.syncViewButtons(); if (this.rightTab === 'des') this.renderRight(g); return; }
    if (d('#btnGrid')) { this.board.setGrid(!this.board.showGrid); d('#btnGrid')!.classList.toggle('on', this.board.showGrid); return; }
    if ((el = d('[data-view]'))) { const v = el.dataset.view!; this.board.viewFrom(v === 'top' ? 'top' : (+v as 0 | 1)); return; }
    if (d('#btnUndo')) { store.undo(); return; }
    if (d('#btnRedo')) { store.redo(); return; }
    if (d('#btnExport')) { this.exportGame(g); return; }
    if (d('#btnInit') || d('[data-initiative]')) { this.closeModal(); this.initiative(); return; }
    if (d('#btnEndTurn')) { if (confirm(`Terminer le tour ${g.turn} ? (tests de Moral automatiques, activations remises à zéro)`)) this.endTurn(); return; }
    if (d('#btnObjective')) {
      store.commit(gg => gg.objectives.push({ id: uid(), x: TABLE_SIZE / 2, z: TABLE_SIZE / 2, label: `Objectif ${gg.objectives.length + 1}` }), 'Objectif ajouté au centre de la table.');
      return;
    }
    if (d('#btnClearObj')) { if (g.objectives.length && confirm('Retirer tous les objectifs ?')) store.commit(gg => { gg.objectives = []; }, 'Objectifs retirés.'); return; }
    if (d('#btnScreenshot')) { const a = document.createElement('a'); a.href = this.board.screenshot(); a.download = 'trench-croisade.png'; a.click(); return; }
    if ((el = d('[data-again]'))) { const [u, w] = el.dataset.again!.split(','); this.closeModal(); this.select(u); this.startAttack(+w, true); return; }
    if ((el = d('[data-gen]'))) {
      const kind = el.dataset.gen!;
      if (g.terrain?.length && !confirm('Remplacer les décors posés ?')) return;
      const sc = SCENARIOS.find(x => x.id === g.scenarioId);
      store.commit(gg => { gg.terrain = kind === 'vide' ? [] : generateBattlefield(kind as 'nomansland', sc?.deploy ?? 6, gg.objectives); },
        kind === 'vide' ? 'Décors retirés.' : `Champ de bataille généré : ${kind === 'tranchees' ? 'lignes de tranchées' : 'No Man’s Land'}.`);
      this.board.selectTerrain(null); this.renderRight(store.g!);
      return;
    }
    if ((el = d('[data-sol]'))) {
      const k = el.dataset.sol as GroundType;
      store.commit(gg => { gg.ground = k; }, `Sol de la table : ${GROUND_LABEL[k].toLowerCase()}.`);
      this.renderRight(store.g!);
      return;
    }
    if ((el = d('[data-shots]'))) {
      const dlt = +el.dataset.shots!;
      store.commit(gg => { const aa = gg.activation; if (aa) aa.shotsBonus = (aa.shotsBonus ?? 0) + dlt; }, dlt > 0 ? 'Un tir de plus permis.' : 'Un tir de moins permis.');
      return;
    }
    if ((el = d('[data-dadd]'))) { void this.addDecor(el.dataset.dadd!); return; }
    if ((el = d('[data-tadd]'))) { this.addTerrain(el.dataset.tadd as TerrainKind); return; }
    if ((el = d('[data-trot]'))) { this.rotateTerrain(+el.dataset.trot!); return; }
    if (d('[data-tdel]')) { this.deleteTerrain(); return; }
    if ((el = d('#aiAuto'))) { setAiPrefs({ auto: (el as HTMLInputElement).checked }); return; }
    if (d('#aiStep')) { void this.ai.playOne(); return; }
    if ((el = d('#pDice'))) { setDicePrefs({ enabled: (el as HTMLInputElement).checked }); return; }
    if ((el = d('#pSound'))) { setDicePrefs({ sound: (el as HTMLInputElement).checked }); return; }
    if ((el = d('#pSfx'))) { setSfxPrefs({ on: (el as HTMLInputElement).checked }); return; }
    if ((el = d('#pFollow'))) { setViewPrefs({ follow: (el as HTMLInputElement).checked, az: (el as HTMLInputElement).checked ? 30 : 200 }); this.renderRight(g); return; }
    if ((el = d('#pXray'))) { setViewPrefs({ xray: (el as HTMLInputElement).checked }); this.syncViewButtons(); return; }

    // Carte d'unité
    const sel = this.board.selected;
    const m = sel ? g.minis.find(x => x.uid === sel) : undefined;
    if (m) {
      const p = profileOf(g, m);
      if ((el = d('[data-mk]'))) {
        const [k, v] = el.dataset.mk!.split(',') as ['blood' | 'blessing', string];
        store.commit(gg => { const q = gg.minis.find(x => x.uid === sel)!; q[k] = Math.max(0, Math.min(6, q[k] + +v)); }, `${p.name} : ${+v > 0 ? '+' : '−'}1 ${k === 'blood' ? 'MARQUEUR SANG' : 'BÉNÉDICTION'}.`);
        return;
      }
      if ((el = d('[data-flag]'))) { this.toggleFlag(sel!, el.dataset.flag as 'activated'); return; }
      if (d('[data-model-reset]')) {
        const key = `${g.sides[m.side].warband.id}/${m.profileId}`;
        deleteModel(key).then(() => { invalidateModel(key); this.board.modelKeys.delete(key); this.board.sync(g); this.toast('Figurine générée rétablie.'); });
        return;
      }
      if ((el = d('[data-rot]'))) { this.board.rotateSelected(+el.dataset.rot!); return; }
      if ((el = d('[data-act]'))) { this.declareAction(sel!, el.dataset.act!); return; }
      if ((el = d('[data-objact]'))) { void this.objectiveAction(sel!, el.dataset.objact!); return; }
      if ((el = d('[data-attack]'))) { this.attackClicked(sel!, +el.dataset.attack!); return; }
      if ((el = d('[data-free-attack]'))) { this.startAttack(+el.dataset.freeAttack!, true); return; }
      if ((el = d('[data-ability]'))) {
        const a = p.abilities![+el.dataset.ability!];
        const isAction = g.phase === 'activation' && a.type === 'action';
        void (async () => {
        if (isAction) {
          if (!(await this.startActivation(sel!))) return;
          const st = actionState(store.g!, store.g!.activation!, `cap:${a.name}`);
          if (!st.ok) { this.toast(st.why ?? 'Impossible'); return; }
        }
        store.commit(gg => {
          const q = gg.minis.find(x => x.uid === sel)!; if (a.type === 'unique') q.used.push(a.name);
          if (isAction && gg.activation?.uid === sel) gg.activation.done.push(`cap:${a.name}`);
        },
          { t: Date.now(), turn: g.turn, kind: 'capacite', text: `${p.name} utilise « ${a.name} » : ${a.text}` });
        this.toast(`${p.name} utilise « ${a.name} ».`);
        })();
        return;
      }
      if (d('[data-run]')) {
        void (async () => {
        const bonus = dashDice(g, m), auto = bonus.dice - (m.down ? 1 : 0), why = [...bonus.why, ...(m.down ? ['À terre −1'] : [])];
        const nd = await this.askDice(m.side, `${p.name} : jet de course`, auto, why); if (nd == null) return;
        const r = rollDice(2, nd); const o = outcomeOf(r.total);
        await this.dice.roll([diceGroup(r, `${p.name} : jet de course`, this.theme(m.side))]).then(() => store.commit(() => {}, { t: Date.now(), turn: g.turn, kind: 'jet', text: `${p.name} court (jet risqué) : ${diceText(r)} → ${o === 'echec' ? 'échec, fin d’activation' : 'réussite, second déplacement de ' + p.move + '”'}` })
        ).then(() => this.toast(o === 'echec' ? `Échec (${r.total}) : fin d’activation.` : `Réussite (${r.total}) : +${p.move}” de course.`));
        })();
        return;
      }
      if (d('[data-charge]')) {
        const heavy = [...p.weapons.flatMap(w => w.keywords ?? []), ...(p.keywords ?? [])].includes('LOURD') && !(p.keywords ?? []).includes('FORT');
        const r = heavy ? 0 : d6();
        const mv = (m.down ? p.move / 2 : p.move);
        const tot = Math.min(12, mv + r);
        if (!heavy) this.dice.roll([{ values: [r], label: `Bonus de charge de ${p.name}`, theme: this.theme(m.side) }]);
        store.commit(() => {}, { t: Date.now(), turn: g.turn, kind: 'jet', text: `${p.name} charge : ${mv}”${heavy ? ' (LOURD, sans d6)' : ` + d6 (${r})`} = ${tot}” (max 12”).` });
        this.board.showRanges(sel, [{ r: tot, color: '#e05a4a', label: `charge ${tot}”` }]);
        this.toast(`Charge : ${tot}”. Déplace la figurine jusqu’au contact.`);
        return;
      }
    }

    // Arbres de l'automa
    if ((el = d('[data-ans]'))) { const [k, v] = el.dataset.ans!.split(','); (k === 'act' ? this.automa.actPath : this.automa.profPath).push(v === '1'); this.renderRight(g); return; }
    if ((el = d('[data-back]'))) { const [k, i] = el.dataset.back!.split(','); if (k === 'act') this.automa.actPath = this.automa.actPath.slice(0, +i); else this.automa.profPath = this.automa.profPath.slice(0, +i); this.renderRight(g); return; }
    if ((el = d('[data-reset]'))) { if (el.dataset.reset === 'act') this.automa.actPath = []; else this.automa.profPath = []; this.renderRight(g); return; }
    if ((el = d('[data-prof]'))) { this.automa.prof = el.dataset.prof as AutomaProfile; this.automa.profPath = []; this.renderRight(g); return; }

    // Panneau de dés
    if (d('#rollRes')) {
      const n = +$<HTMLInputElement>('#rDice').value || 0; const r = rollDice(2, n); const o = outcomeOf(r.total);
      $('#resOut').innerHTML = '';
      this.dice.roll([diceGroup(r, 'Jet de résolution', this.panelTheme())]).then(() => { const out = $('#resOut'); if (out) out.innerHTML = diceHtml(r) + `<p class="verdict ${o === 'echec' ? 'bad' : 'good'}">${outcomeLabel[o]}</p>`;
      store.commit(() => {}, { t: Date.now(), turn: g.turn, kind: 'jet', text: `Jet de résolution (${n >= 0 ? '+' : ''}${n} DÉ) : ${diceText(r)} → ${outcomeLabel[o]}` }); });
      return;
    }
    if (d('#rollInj')) {
      const n = +$<HTMLInputElement>('#iDice').value || 0, arm = +$<HTMLInputElement>('#iArm').value || 0, mas = $<HTMLInputElement>('#iMas').checked;
      const r = rollDice(mas ? 3 : 2, n); const t2 = r.total - arm;
      $('#injOut').innerHTML = '';
      this.dice.roll([diceGroup(r, 'Jet de blessure', this.panelTheme())]).then(() => { const out = $('#injOut'); if (out) out.innerHTML = diceHtml(r) + `<p class="verdict ${t2 >= 9 ? 'bad' : t2 >= 2 ? 'mid' : 'good'}">${arm ? `${r.total} − ${arm} = ` : ''}${t2} · ${injuryLabel(t2)}</p>`;
      store.commit(() => {}, { t: Date.now(), turn: g.turn, kind: 'jet', text: `Jet de blessure${mas ? ' (massacre)' : ''} : ${diceText(r)}${arm ? ` − ${arm}` : ''} → ${injuryLabel(t2)}` }); });
      return;
    }
    if (d('#rollD6')) {
      const v = d6(); $('#d6Out').innerHTML = '';
      this.dice.roll([{ values: [v], label: 'd6', theme: this.panelTheme() }]).then(() => { const out = $('#d6Out'); if (out) out.innerHTML = `<span class="die">${v}</span>`;
        store.commit(() => {}, { t: Date.now(), turn: g.turn, kind: 'jet', text: `d6 : ${v}` }); });
      return;
    }
  }
}

/** Groupe de dés 3D d'un jet : met en évidence les dés gardés s'il y a des DÉS en plus. */
function diceGroup(r: Roll, label: string, theme?: DiceTheme): DiceGroup {
  return { values: r.dice, keep: r.dice.length > r.base ? r.keep : undefined, label, theme };
}

function ctrlLabel(c: Control) { return c === 'joueur' ? 'toi' : c === 'automa' ? 'automa' : 'adversaire'; }
function diceHtml(r: ReturnType<typeof rollDice>) {
  return `<div class="dice">${r.dice.map((v, i) => `<span class="die ${r.keep.includes(i) ? '' : 'drop'}">${v}</span>`).join('')}<b>= ${r.total}</b></div>`;
}

const HELP = `<div class="help">
  <h4>Commandes</h4>
  <ul>
    <li><b>Phase d’Activation</b> : clique une figurine, choisis une ACTION sur sa carte (Déplacement, Course, Charge, Repli, ou les boutons Tirer / Combattre des armes), puis fais-la glisser dans le cercle. <b>Fin d’activation</b> quand elle a fini.</li>
    <li><b>Maj + glisser</b> : placement libre (déploiement, corrections). Hors phase d’Activation, le glisser est libre.</li>
    <li><b>Clic gauche + glisser</b> dans le vide : tourner la caméra. <b>Clic droit</b> : la déplacer. <b>Molette</b> : zoom.</li>
    <li><b>ZQSD</b> / WASD / flèches : déplacer la caméra. <b>F</b> : centrer sur la sélection.</li>
    <li><b>R</b> / Maj+R ou <b>Alt + molette</b> : tourner la figurine.</li>
    <li><b>M</b> : règle (clic-glisser ; partir d’une figurine mesure depuis le bord du socle).</li>
    <li>Figurine sélectionnée + survol d’une autre : distance socle à socle.</li>
    <li><b>Espace</b> : marquer activée. <b>G</b> : grille de 1”. <b>Ctrl+Z</b> / Ctrl+Y : annuler / rétablir.</li>
    <li>Survoler une arme de la carte affiche sa portée.</li>
  </ul></div>`;

const DICE_PANEL = `<div class="dicepanel">
  %PREFS%
  <section><h4>Jet de résolution</h4>
    <label>DÉS (+/−) <input type="number" id="rDice" value="0" min="-6" max="6"></label>
    <button class="primary" id="rollRes">Lancer 2d6</button><div id="resOut"></div>
    <p class="small">2-6 échec · 7-11 réussite · 12 critique.</p></section>
  <section><h4>Jet de blessure</h4>
    <label>DÉS BLESSURE (+/−) <input type="number" id="iDice" value="0" min="-6" max="6"></label>
    <label>Armure (à soustraire) <input type="number" id="iArm" value="0" min="0" max="3"></label>
    <label><input type="checkbox" id="iMas"> Massacre (3d6)</label>
    <button class="primary" id="rollInj">Lancer</button><div id="injOut"></div>
    <p class="small">≤1 rien · 2-6 1 SANG · 7-8 À terre · 9+ Hors de combat.</p></section>
  <section><h4>d6</h4><button id="rollD6">Lancer un d6</button><div id="d6Out"></div></section>
</div>`;

const LAYOUT = `
<div id="app">
  <header id="top">
    <button id="btnMenu" class="brand" title="Menu">☰ <b>Trench Croisade</b></button>
    <div class="game"><div id="gameName"></div><div id="scenario" class="small"></div></div>
    <div class="turnbox">
      <span>Tour <b id="turn">1</b></span>
      <span id="vp" class="small vp"></span>
      <button id="btnGoal" class="sm" title="Rappel du but du scénario">But</button>
      <select id="phase">${Object.entries(PHASES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <span class="small">Initiative : <b id="initiative">—</b></span>
      <button id="btnInit" class="sm">Initiative</button>
      <button id="btnEndTurn" class="sm primary">Fin du tour</button>
      <span id="active" class="small"></span>
      <span id="aiStatus" class="small ai-status" hidden></span>
    </div>
    <div class="tools">
      <button data-tool="select" class="sm on" title="Sélection et déplacement">✋</button>
      <button data-tool="measure" class="sm" title="Règle (M)">📏</button>
      <button id="btnGrid" class="sm" title="Grille 1” (G)">#</button>
      <button id="btnLight" class="sm" title="Orienter la lumière">☀</button>
      <button id="btnXray" class="sm" title="Silhouettes à travers les décors">👁</button>
      <button id="btnObjective" class="sm" title="Ajouter un objectif">◆+</button>
      <button id="btnClearObj" class="sm" title="Retirer les objectifs">◆✕</button>
      <button data-view="0" class="sm" title="Vue de mon côté">⬇</button>
      <button data-view="1" class="sm" title="Vue côté adverse">⬆</button>
      <button data-view="top" class="sm" title="Vue de dessus">⊙</button>
      <button id="btnUndo" class="sm" title="Annuler (Ctrl+Z)">↶</button>
      <button id="btnRedo" class="sm" title="Rétablir (Ctrl+Y)">↷</button>
      <button id="btnExport" class="sm" title="Exporter la partie (.json)">⇩</button>
      <button id="btnScreenshot" class="sm" title="Capture d’écran">📷</button>
      <span id="saved" class="small"></span>
    </div>
  </header>
  <aside id="left">
    <div class="side-tabs"><button class="side-tab" data-side="0"></button><button class="side-tab" data-side="1"></button></div>
    <ul id="unitList"></ul>
    <div id="listFoot" class="small"></div>
  </aside>
  <main id="viewport"></main>
  <aside id="right">
    <nav class="rtabs">
      <button class="rtab" data-tab="carte">Carte</button>
      <button class="rtab" data-tab="des">Options</button>
      <button class="rtab" data-tab="journal">Journal</button>
      <button class="rtab" data-tab="decors">Décors</button>
      <button class="rtab" data-tab="automa">Automa</button>
    </nav>
    <div id="rightBody"></div>
  </aside>
</div>
<div id="preview" class="preview" hidden></div>
<div id="toast" hidden></div>
<div id="modal" hidden></div>`;

/** « (+2 DÉ : Aussi vifs que l’éclair, à la main +1) » pour le journal ; vide sans DÉ. */
function diceWhy(total: number, auto: number, why: string[]): string {
  const parts = [...why, ...(total !== auto ? [`à la main ${fmt(total - auto)}`] : [])];
  return total || parts.length ? ` (${fmt(total)} DÉ${parts.length ? ' : ' + parts.join(', ') : ''})` : '';
}
