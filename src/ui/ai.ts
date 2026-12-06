// ---------------------------------------------------------------------------
// IA : joue toute seule la bande contrôlée par l'automa.
//
// Elle suit les arbres de décision « Le Front sans joueur » (data/rules.ts,
// AUTOMA) : choix de la figurine à activer, puis profil Assaut, Tir ou
// Hybride. Elle passe par les mêmes fonctions que le joueur (ACTIONS, jets,
// dés 3D, journal), donc toutes les règles de mouvement, de terrain, de ligne
// de vue et de couvert s'appliquent.
// ---------------------------------------------------------------------------

import type { App } from './app';
import type { GameState, MiniState } from '../game/state';
import { store, profileOf, baseRadius, TABLE_SIZE } from '../game/state';
import type { Weapon } from '../data/types';
import { guessProfile, type AutomaProfile } from '../data/rules';
import { actionState, engagedWith, enemiesOf, gap, hasKw, moveOf, type Activation } from '../game/activation';
import { pathInfo, sight, placementError, crossesEnemy, passesNearEnemy, type PathInfo } from '../game/terrain';
import { injuryLabel, outcomeLabel, type AttackOptions } from '../game/dice';
import { esc } from './cards';
import type { Objective } from '../game/state';
import { rulesOf, liveObjectives, carriedBy, distToObj, presence, objectiveValue, objectiveActions, lastTurn, CONTROL_RANGE, ACTION_RANGE } from '../game/objectives';
import { findRoute, legsAlong, type Pt } from '../game/path';

/** Ce que la figurine cherche à faire dans le scénario, comme le ferait un joueur. */
type Plan = { kind: 'hold' | 'seize' | 'carry' | 'go' | 'fight'; o?: Objective; x?: number; z?: number; within?: number };

const LS = 'tc-ai';
export interface AiPrefs { auto: boolean; delay: number }
export function aiPrefs(): AiPrefs {
  try { return { auto: true, delay: 500, ...JSON.parse(localStorage.getItem(LS) ?? '{}') }; } catch { return { auto: true, delay: 500 }; }
}
export function setAiPrefs(p: Partial<AiPrefs>) { localStorage.setItem(LS, JSON.stringify({ ...aiPrefs(), ...p })); }

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const alive = (g: GameState, uid: string) => g.minis.find(m => m.uid === uid && !m.ooa);
const wScore = (w: Weapon) => (w.hit ?? 0) * 1.2 + (w.injury ?? 0) + (w.injuryDice ?? 0) * 1.1 + (hasKw(w, 'MORTEL') ? 1 : 0);

/** Camp dont c'est le tour d'activer une figurine (activations alternées), ou null. */
export function nextSide(g: GameState): 0 | 1 | null {
  if (g.phase !== 'activation' || g.activation) return null;
  const can = (s: 0 | 1) => g.minis.some(m => m.side === s && !m.ooa && !m.activated);
  const last = g.lastSide ?? null;
  const first: 0 | 1 = last == null ? (g.initiative ?? 0) : (1 - last) as 0 | 1;
  if (can(first)) return first;
  const other = (1 - first) as 0 | 1;
  return can(other) ? other : null;
}

export class AI {
  busy = false;
  status = '';
  constructor(private app: App) {
    setInterval(() => this.tick(), 700);
  }

  aiSide(g: GameState): 0 | 1 | null {
    const i = g.sides.findIndex(s => s.control === 'automa');
    return i < 0 ? null : (i as 0 | 1);
  }

  /** L'IA joue-t-elle maintenant ? */
  ready(g: GameState): boolean {
    const side = this.aiSide(g);
    return side != null && !g.finished && nextSide(g) === side && (document.getElementById('modal')?.hidden ?? true) && !this.app.pending;
  }

  private tick() {
    const g = store.g;
    if (!g || this.busy || !aiPrefs().auto) return;
    if (this.ready(g)) void this.playOne();
  }

  private setStatus(t: string) {
    this.status = t;
    const el = document.getElementById('aiStatus');
    if (el) { el.textContent = t; el.hidden = !t; }
  }

  private async pause(k = 1) { await sleep(aiPrefs().delay * k); }

  /** Joue une activation complète d'une figurine de l'IA. */
  async playOne(): Promise<void> {
    const g0 = store.g; if (!g0 || this.busy) return;
    const side = this.aiSide(g0); if (side == null || nextSide(g0) !== side) return;
    this.busy = true;
    this.app.aiBusy = true;
    try {
      const m = this.chooseModel(g0, side);
      if (!m) return;
      const p = profileOf(g0, m);
      this.setStatus(`IA : ${p.name}…`);
      this.app.select(m.uid);
      await this.pause();
      if (!(await this.app.startActivation(m.uid))) return;
      await this.runProfile(m.uid);
      if (store.g?.activation?.uid === m.uid) this.app.endActivation();
    } catch (e) {
      console.error('IA', e);
      if (store.g?.activation) this.app.endActivation('erreur de l’IA');
    } finally {
      this.busy = false;
      this.app.aiBusy = false;
      this.setStatus('');
      const g = store.g;
      if (g && g.phase === 'activation' && nextSide(g) == null && !g.activation) this.app.toast('Toutes les figurines ont été activées : Fin du tour.', true);
    }
  }

  // ------------------------------------------------------------------ choix
  /** Arbre « Qui s'active ? ». */
  chooseModel(g: GameState, side: 0 | 1): MiniState | null {
    const mine = g.minis.filter(m => m.side === side && !m.ooa && !m.activated);
    if (!mine.length) return null;
    const best = (list: { m: MiniState; s: number }[]) => list.sort((a, b) => b.s - a.s)[0]?.m;
    // 1. Combattre ou charger
    const fight = mine.map(m => {
      const p = profileOf(g, m);
      const melee = Math.max(0, ...p.weapons.filter(w => w.kind === 'cac').map(wScore));
      if (engagedWith(g, m).length) return { m, s: 100 + melee };
      const t = this.chargeTarget(g, m);
      return t ? { m, s: 50 + melee - gap(g, m, t) } : null;
    }).filter(Boolean) as { m: MiniState; s: number }[];
    if (fight.length) return best(fight)!;
    // 1 bis. Une ACTION d'objectif possible tout de suite (saisir un reliquaire).
    const seize = mine.find(m => objectiveActions(g, { uid: m.uid, done: [], halfMove: m.down }, m).some(x => x.ok));
    if (seize) return seize;
    // 2. Tirer
    const shoot = mine.map(m => { const s = this.shotFrom(g, m, m.x, m.z); return s ? { m, s: wScore(s.w) + (s.cover ? 0 : 2) } : null; })
      .filter(Boolean) as { m: MiniState; s: number }[];
    if (shoot.length) return best(shoot)!;
    // 3. Hors couvert face à l'ennemi
    // Scénario : d'abord celles qui doivent aller prendre ou contester un objectif.
    if (rulesOf(g)) {
      const go = mine.map(m => ({ m, p: this.plan(g, m) })).filter(x => x.p.kind === 'go' || x.p.kind === 'carry');
      if (go.length) return best(go.map(({ m, p }) => ({ m, s: -Math.hypot((p.x ?? m.x) - m.x, (p.z ?? m.z) - m.z) })))!;
    }
    const exposed = mine.filter(m => !this.coveredAt(g, m, m.x, m.z));
    const pool = exposed.length ? exposed : mine;
    // 4. La plus proche de l'ennemi
    return best(pool.map(m => ({ m, s: -this.nearestEnemyDist(g, m) })))!;
  }

  nearestEnemy(g: GameState, m: MiniState, x = m.x, z = m.z) {
    return enemiesOf(g, m).map(e => ({ e, d: gap(g, m, e, x, z) })).sort((a, b) => a.d - b.d)[0];
  }
  nearestEnemyDist(g: GameState, m: MiniState) { return this.nearestEnemy(g, m)?.d ?? 99; }

  /** À couvert (ou hors de vue) face aux ennemis proches ? */
  coveredAt(g: GameState, m: MiniState, x: number, z: number): boolean {
    const virt = { ...m, x, z };
    const foes = enemiesOf(g, m).map(e => ({ e, d: gap(g, m, e, x, z) })).sort((a, b) => a.d - b.d).slice(0, 3);
    if (!foes.length) return true;
    return foes.every(({ e }) => { const s = sight(g, e, virt); return !s.visible || s.cover; });
  }

  /** Cible de charge : ennemi en vue à 12” qu'elle peut sans doute atteindre (Mouvement + 3,5”). */
  chargeTarget(g: GameState, m: MiniState, a?: Activation | null): MiniState | null {
    const p = profileOf(g, m);
    const heavy = p.weapons.some(w => hasKw(w, 'LOURD')) && !(p.keywords ?? []).includes('FORT');
    const reach = Math.min(12, moveOf(g, m, a ?? { uid: m.uid, done: [], halfMove: m.down }) + (heavy ? 0 : 3.5));
    if (!p.weapons.some(w => w.kind === 'cac') && p.weapons.length) { /* sans arme de mêlée : poings */ }
    const list = enemiesOf(g, m).map(e => ({ e, d: gap(g, m, e) }))
      .filter(({ e, d }) => d <= 12 && d <= reach + 1 && sight(g, m, e).visible)
      .sort((x, y) => this.meleeRank(g, y.e) - this.meleeRank(g, x.e) || x.d - y.d);
    return list[0]?.e ?? null;
  }

  /** Ordre des cibles au corps à corps : À terre, le plus de SANG, la plus dangereuse, pas encore activée. */
  meleeRank(g: GameState, e: MiniState) {
    const p = profileOf(g, e);
    return (e.down ? 100 : 0) + e.blood * 10 + Math.max(0, ...p.weapons.map(wScore)) + (e.activated ? 0 : 0.5) + this.objectiveThreat(g, e);
  }

  /** Tirs refusés par le joueur (« Tir impossible ») : tireur à cette position → cible à cette position. */
  private vetoes = new Set<string>();
  private vetoKey(m: MiniState, x: number, z: number, t: MiniState) { return `${m.uid}@${x.toFixed(1)},${z.toFixed(1)}>${t.uid}@${t.x.toFixed(1)},${t.z.toFixed(1)}`; }

  /** Meilleur tir possible depuis (x, z) : arme, cible, couvert, portée longue. */
  shotFrom(g: GameState, m: MiniState, x: number, z: number, a?: Activation | null, afterMove = false) {
    const p = profileOf(g, m);
    const virt = { ...m, x, z };
    const engaged = engagedWith(g, m, x, z).length > 0;
    let best: { w: Weapon; wi: number; t: MiniState; cover: boolean; long: boolean; score: number } | null = null;
    p.weapons.forEach((w, wi) => {
      if (w.kind === 'cac' || !w.range) return;
      if (engaged && !hasKw(w, 'PISTOLET')) return;
      if (afterMove && hasKw(w, 'LOURD')) return;
      if (a && !actionState(g, a, 'tir', wi).ok) return;
      for (const t of enemiesOf(g, m)) {
        const d = gap(g, m, t, x, z);
        if (d > w.range) continue;
        if (this.vetoes.has(this.vetoKey(m, x, z, t))) continue;
        const s = sight(g, virt, t);
        if (!s.visible) continue;
        const long = d > w.range / 2;
        // Cibles : hors couvert, la plus proche, À terre puis SANG, pas encore activée.
        const score = wScore(w) * 2 + (s.cover ? 0 : 6) + (long ? 0 : 1) - d * 0.15 + (t.down ? 1 : 0) + t.blood * 0.3 + (t.activated ? 0 : 0.3) + this.objectiveThreat(g, t) * 0.4;
        if (!best || score > best.score) best = { w, wi, t, cover: s.cover, long, score };
      }
    });
    return best as { w: Weapon; wi: number; t: MiniState; cover: boolean; long: boolean; score: number } | null;
  }

  // ------------------------------------------------------------- profils
  async runProfile(uid: string) {
    const g = store.g!; const m = alive(g, uid)!; const p = profileOf(g, m);
    const prof: AutomaProfile = guessProfile(p.weapons);
    const active = () => store.g?.activation?.uid === uid && !!alive(store.g, uid);
    const me = () => alive(store.g!, uid)!;

    // Engagée : Combat (ou Repli pour un tireur face à plus fort).
    if (engagedWith(g, m).length) {
      const foe = engagedWith(g, m).sort((a, b) => this.meleeRank(g, b) - this.meleeRank(g, a))[0];
      const mine = p.melee + Math.max(0, ...p.weapons.filter(w => w.kind === 'cac').map(wScore));
      const theirs = profileOf(g, foe).melee + Math.max(0, ...profileOf(g, foe).weapons.filter(w => w.kind === 'cac').map(wScore));
      if ((prof === 'tir' && theirs > mine + 1 || (carriedBy(g, m) && theirs >= mine)) && await this.retreat(uid)) {
        if (active()) await this.shoot(uid, true);
        return;
      }
      await this.fight(uid);
      return;
    }

    // Objectifs du scénario.
    const plan = this.plan(g, m);
    if (plan.kind !== 'fight' && await this.playPlan(uid, plan, prof)) return;
    if (!active()) return;

    if (prof === 'assaut') {
      const t = this.chargeTarget(g, m);
      if (t) { await this.charge(uid, t.uid); return; }
      await this.advance(uid, true);
      return;
    }

    if (prof === 'tir') {
      const s = this.shotFrom(g, m, m.x, m.z, g.activation);
      if (s) {
        if (s.cover || hasKw(s.w, 'LOURD') || this.coveredAt(g, m, m.x, m.z)) { if (await this.shoot(uid, false) || !active()) return; }
        // Déplacement vers un couvert d'où elle garde une cible, puis Tir.
        else if (await this.moveToFiringSpot(uid, true)) { if (active()) await this.shoot(uid, true); return; }
        else if (await this.shoot(uid, false) || !active()) return;
        // Tir refusé par le joueur : elle se repositionne.
      }
      if (await this.moveToFiringSpot(uid, false)) { if (active()) await this.shoot(uid, true); return; }
      if (!active()) return;
      await this.advance(uid, true);
      if (active()) await this.shoot(uid, true);
      return;
    }

    // Hybride
    const near = enemiesOf(g, m).filter(e => gap(g, m, e) <= 6 && sight(g, m, e).visible);
    if (near.length) {
      const assault = p.weapons.findIndex(w => w.kind !== 'cac' && hasKw(w, 'ASSAUT'));
      if (assault >= 0) await this.shoot(uid, false, true);
      const t = active() ? this.chargeTarget(store.g!, me(), store.g!.activation) : null;
      if (t && actionState(store.g!, store.g!.activation!, 'charge').ok) { await this.charge(uid, t.uid); return; }
    }
    if (active() && this.shotFrom(store.g!, me(), me().x, me().z, store.g!.activation)) {
      const w = await this.shoot(uid, false);
      if (w) {
        if (active() && !hasKw(w, 'LOURD') && !hasKw(w, 'RECHARGEMENT')) await this.advance(uid, false);
        return;
      }
    }
    if (active()) await this.advance(uid, true);
  }

  // ------------------------------------------------------------- actions
  /** Combat avec ses armes de corps à corps (deux au plus, la seconde à −1 DÉ). */
  async fight(uid: string, justCharged = false) {
    const g = store.g!; const m = alive(g, uid); if (!m) return;
    const p = profileOf(g, m);
    let idx = p.weapons.map((w, i) => ({ w, i })).filter(x => x.w.kind === 'cac').sort((a, b) => wScore(b.w) - wScore(a.w)).map(x => x.i);
    if (!idx.length) idx = p.weapons.map((w, i) => ({ w, i })).filter(x => hasKw(x.w, 'PISTOLET')).map(x => x.i);
    if (!idx.length) return;
    for (const [n, wi] of idx.slice(0, 2).entries()) {
      const gg = store.g!; const me = alive(gg, uid);
      if (!me || gg.activation?.uid !== uid) return;
      if (!actionState(gg, gg.activation, 'combat', wi).ok) return;
      const foes = engagedWith(gg, me).sort((a, b) => this.meleeRank(gg, b) - this.meleeRank(gg, a));
      if (!foes.length) return;
      const t = foes[0];
      await this.attack(uid, wi, t.uid, { secondary: n > 0, justCharged });
      await this.pause(0.6);
    }
  }

  /** Tir sur la meilleure cible. Renvoie l'arme utilisée. */
  async shoot(uid: string, afterMove: boolean, assaultOnly = false): Promise<Weapon | null> {
    const g = store.g!; const m = alive(g, uid); if (!m || g.activation?.uid !== uid) return null;
    const a = g.activation;
    const moved = a.done.some(k => ['deplacement', 'course', 'charge', 'repli'].includes(k));
    // Si le joueur refuse le tir (ligne de vue contestée), on essaie la cible suivante.
    for (let tries = 0; tries < 4; tries++) {
      const gg = store.g!, me = alive(gg, uid);
      if (!me || gg.activation?.uid !== uid) return null;
      let s = this.shotFrom(gg, me, me.x, me.z, gg.activation, afterMove || moved);
      if (s && assaultOnly && !hasKw(s.w, 'ASSAUT')) s = null;
      if (!s) return null;
      if (await this.attack(uid, s.wi, s.t.uid, { longRange: s.long })) {
        // AUTOMATIQUE X, tirs multiples : elle tire tant que l'arme le permet.
        for (let k = 0; k < 6; k++) {
          const g2 = store.g!, me2 = alive(g2, uid);
          if (!me2 || g2.activation?.uid !== uid || !actionState(g2, g2.activation, 'tir', s.wi).ok) break;
          const s2 = this.shotFrom(g2, me2, me2.x, me2.z, g2.activation, afterMove || moved);
          if (!s2 || s2.wi !== s.wi) break;
          if (!(await this.attack(uid, s2.wi, s2.t.uid, { longRange: s2.long }))) break;
        }
        return s.w;
      }
    }
    return null;
  }

  /** Attaque (le joueur valide les modificateurs). Renvoie false si le joueur l'a refusée. */
  private async attack(uid: string, wi: number, tuid: string, o: Partial<AttackOptions>): Promise<boolean> {
    const g = store.g!; const att = alive(g, uid)!, tgt = alive(g, tuid); if (!tgt) return false;
    const w = profileOf(g, att).weapons[wi];
    const s = sight(g, att, tgt);
    const opts: AttackOptions = {
      cover: s.cover, longRange: false, height: false, secondary: false, justCharged: false, extraDice: 0,
      spendBlood: tgt.blood, spendBlessing: tgt.blessing ? 1 : 0, massacre: false, ...o,
    };
    if (tgt.blood >= (tgt.down ? 3 : 6)) { opts.massacre = true; }
    const verb = w.kind === 'cac' ? 'attaque' : 'tire sur';
    this.setStatus(`IA : ${profileOf(g, att).name} ${verb} ${profileOf(g, tgt).name}`);
    // Ligne entre l'attaquant et sa cible, le temps de l'attaque.
    this.app.board.showAttack(uid, tuid, `${profileOf(g, att).name} ${verb} ${profileOf(g, tgt).name} (${w.name})${opts.cover ? ' · COUVERT' : ''}${opts.longRange ? ' · portée longue' : ''}`, w.kind === 'cac');
    await this.pause(0.6);
    try {
      // Le joueur valide (ou corrige) les modificateurs proposés par l'IA avant le jet.
      const chosen = await this.app.attackForm(att, wi, tgt, store.g!.activation ?? null, opts);
      if (!chosen) {
        this.vetoes.add(this.vetoKey(att, att.x, att.z, tgt));
        this.app.toast(`Attaque refusée : ${profileOf(g, att).name} choisit une autre action.`, true);
        return false;
      }
      const { r, title } = await this.app.executeAttack(uid, wi, tuid, chosen, true);
      // Fenêtre de résultat, à valider par le joueur.
      this.app.modal(`<h2>${esc(title)}</h2>${r.lines.map(l => `<p class="roll">${esc(l)}</p>`).join('')}
        <p class="verdict ${r.effect === 'hdc' ? 'bad' : r.effect ? 'mid' : 'good'}">${r.effect ? esc(injuryLabel(r.injuryTotal!)) : esc(outcomeLabel[r.outcome])}</p>
        <p class="small">Attaque de l’IA, appliquée. Ctrl+Z pour annuler.</p>
        <div class="row"><button class="primary" data-close>OK</button></div>`, false, true);
      await this.app.waitModal();
    } finally {
      this.app.board.clearAttack();
    }
    await this.pause(0.4);
    return true;
  }

  /** Charge puis Combat. */
  async charge(uid: string, tuid: string) {
    const g = store.g!; const m = alive(g, uid)!, t = alive(g, tuid)!;
    if (!actionState(g, g.activation!, 'charge').ok) { await this.advance(uid, true); return; }
    this.setStatus(`IA : ${profileOf(g, m).name} charge ${profileOf(g, t).name}`);
    await this.app.declareCharge(m, t);
    const a = store.g!.activation;
    if (!a?.pending) return;
    const max = a.pending.max;
    const rt = baseRadius(profileOf(g, t)), rm = baseRadius(profileOf(g, m));
    // Au contact si possible, sinon au plus près.
    const spot = this.findSpot(store.g!, m, max, (x, z) => {
      const d = Math.max(0, Math.hypot(x - t.x, z - t.z) - rm - rt);
      return (d <= 1 ? 100 - d : -d);
    }, true, { x: t.x - (t.x - m.x) / (Math.hypot(t.x - m.x, t.z - m.z) || 1) * (rm + rt + 0.02), z: t.z - (t.z - m.z) / (Math.hypot(t.x - m.x, t.z - m.z) || 1) * (rm + rt + 0.02) });
    const reach = (x: number, z: number) => { const d = Math.max(0, Math.hypot(x - t.x, z - t.z) - rm - rt); return d <= 1 ? 100 - d : -d; };
    // En ligne droite si ça suffit, sinon on contourne le décor.
    if (!spot || spot.s < 99) {
      const legs = this.routeLegs(store.g!, m, t.x, t.z, rm + rt + 0.4, max, true, reach);
      const end = legs[legs.length - 1];
      if (end && reach(end.x, end.z) > (spot?.s ?? -Infinity)) {
        await this.followLegs(uid, legs);
        const me = alive(store.g!, uid);
        if (me && engagedWith(store.g!, me).some(e => e.uid === tuid) && store.g!.activation?.uid === uid) await this.fight(uid, true);
        return;
      }
    }
    if (!spot) { await this.app.declareAction(uid, 'cancel-move'); return; }
    await this.moveTo(uid, spot.x, spot.z);
    const me = alive(store.g!, uid);
    if (me && engagedWith(store.g!, me).some(e => e.uid === tuid) && store.g!.activation?.uid === uid) await this.fight(uid, true);
  }

  /** Repli : finir à plus de 1” de tout ennemi, à couvert si possible. */
  async retreat(uid: string): Promise<boolean> {
    const g = store.g!; const m = alive(g, uid)!;
    if (!actionState(g, g.activation!, 'repli').ok) return false;
    const spot = this.findSpot(g, m, moveOf(g, m, g.activation), (x, z) => (this.coveredAt(g, m, x, z) ? 5 : 0) + this.nearestDistAt(g, m, x, z) * 0.3, false);
    if (!spot) return false;
    await this.app.declareAction(uid, 'repli');
    return this.moveTo(uid, spot.x, spot.z);
  }

  nearestDistAt(g: GameState, m: MiniState, x: number, z: number) { return this.nearestEnemy(g, m, x, z)?.d ?? 99; }

  /** Déplacement vers un couvert d'où elle voit une cible. `keep` : elle voit déjà une cible. */
  async moveToFiringSpot(uid: string, keep: boolean): Promise<boolean> {
    const g = store.g!; const m = alive(g, uid)!; const a = g.activation!;
    if (!actionState(g, a, 'deplacement').ok) return false;
    const mv = moveOf(g, m, a);
    let best = -Infinity;
    const spot = this.findSpot(g, m, mv, (x, z, info) => {
      const s = this.shotFrom(g, m, x, z, null, true);
      if (!s) return -1000;
      const sc = s.score + (this.coveredAt(g, m, x, z) ? 8 : 0) - (info.dangerous ? 6 : 0) - (info.climb ? 4 : 0) - Math.hypot(x - m.x, z - m.z) * 0.05;
      best = Math.max(best, sc);
      return sc;
    }, false);
    if (!spot || best <= -1000) return false;
    // Rien de mieux qu'ici : on ne bouge pas.
    if (keep && Math.hypot(spot.x - m.x, spot.z - m.z) < 0.5) return false;
    await this.app.declareAction(uid, 'deplacement');
    return this.moveTo(uid, spot.x, spot.z);
  }

  /** Déplacement (puis Course) vers le but, en contournant les décors et en finissant à couvert si possible. */
  async advance(uid: string, run: boolean, target?: { x: number; z: number; within?: number }) {
    for (const kind of run ? ['deplacement', 'course'] as const : ['deplacement'] as const) {
      const g = store.g!; const m = alive(g, uid); const a = g.activation;
      if (!m || a?.uid !== uid) return;
      if (!actionState(g, a, kind).ok) continue;
      const goal: { x: number; z: number; within?: number } | null = target ?? this.goal(g, m);
      if (!goal) return;
      const stop = (goal.within ?? 1.2) + baseRadius(profileOf(g, m));
      const d0 = Math.hypot(goal.x - m.x, goal.z - m.z);
      if (d0 <= stop + 0.15) return;
      const legs = this.routeLegs(g, m, goal.x, goal.z, stop, moveOf(g, m, a), false, (x, z) =>
        Math.min(d0 - Math.hypot(goal.x - x, goal.z - z), d0 - stop) + (this.coveredAt(g, m, x, z) ? 2.5 : 0));
      const end = legs[legs.length - 1];
      if (!end || Math.hypot(end.x - m.x, end.z - m.z) < 0.4) return;
      await this.app.declareAction(uid, kind);
      const aa = store.g!.activation;
      if (aa?.uid !== uid || !aa.pending) return; // Course ratée
      if (!(await this.followLegs(uid, legs))) return;
      await this.pause(0.5);
    }
  }

  /** Chemin vers (gx, gz) découpé en segments légaux dans `budget`, avec le meilleur point d'arrêt. */
  routeLegs(g: GameState, m: MiniState, gx: number, gz: number, stop: number, budget: number, charge: boolean, score: (x: number, z: number) => number): Pt[] {
    const path = findRoute(g, m, gx, gz, stop, charge);
    return path ? legsAlong(g, m, path, budget, charge, score) : [];
  }

  /** Joue un mouvement déclaré segment par segment (le dernier termine le mouvement). */
  async followLegs(uid: string, legs: Pt[]): Promise<boolean> {
    for (const [i, q] of legs.entries()) {
      const me = alive(store.g!, uid); if (!me) return false;
      await this.app.board.animateMini(uid, q.x, q.z, 300 + Math.hypot(q.x - me.x, q.z - me.z) * 65);
      const ok = await this.app.performMove(uid, q.x, q.z, undefined, i === legs.length - 1);
      const a = store.g?.activation;
      if (!ok) {
        if (a?.uid === uid && a.pending) { if (a.pending.used) this.app.settleMove(); else await this.app.declareAction(uid, 'cancel-move'); }
        await this.pause(0.4);
        return false;
      }
      if (a?.uid !== uid || !a.pending) break;
    }
    await this.pause(0.5);
    return true;
  }

  // ------------------------------------------------------------ scénario
  /** Menace d'un ennemi pour les objectifs : porteur de reliquaire, ou présent sur un objectif. */
  objectiveThreat(g: GameState, e: MiniState): number {
    if (!rulesOf(g)) return 0;
    if (carriedBy(g, e)) return 30;
    return liveObjectives(g).some(o => !o.carrier && distToObj(g, e, o) <= CONTROL_RANGE) ? 3 : 0;
  }

  /** Rôle de la figurine dans le scénario. */
  plan(g: GameState, m: MiniState): Plan {
    const rules = rulesOf(g);
    if (!rules) return { kind: 'fight' };
    const side = m.side;
    const friends = g.minis.filter(f => f.side === side && f.uid !== m.uid && !f.ooa && !f.down);
    if (rules === 'reliques') {
      const held = carriedBy(g, m);
      if (held) return { kind: 'carry', o: held, x: m.x, z: side === 0 ? TABLE_SIZE - 2 : 2, within: 0.5 };
      const free = liveObjectives(g).filter(o => !o.carrier);
      const best = free.map(o => {
        const d = distToObj(g, m, o);
        const rivals = friends.filter(f => !carriedBy(g, f) && distToObj(g, f, o) < d - 0.5).length;
        return { o, d, s: objectiveValue(g, o, side) * 3 - d * 0.35 - rivals * 5 };
      }).sort((a, b) => b.s - a.s)[0];
      if (best && best.s > -7) return { kind: best.d <= ACTION_RANGE ? 'seize' : 'go', o: best.o, x: best.o.x, z: best.o.z, within: ACTION_RANGE - 0.25 };
      return { kind: 'fight' };
    }
    const last = !!lastTurn(g) && g.turn >= lastTurn(g);
    const count = (o: Objective) => { const pr = presence(g, o); return { mine: pr[side], theirs: pr[1 - side] }; };
    // Je tiens un objectif que mon départ ferait perdre : je reste.
    for (const o of liveObjectives(g)) {
      if (distToObj(g, m, o) > CONTROL_RANGE) continue;
      const { mine, theirs } = count(o);
      if (mine - 1 <= theirs) return { kind: 'hold', o, x: o.x, z: o.z, within: CONTROL_RANGE - 0.4 };
    }
    let best: { o: Objective; s: number } | null = null;
    for (const o of liveObjectives(g)) {
      const { mine, theirs } = count(o);
      const d = distToObj(g, m, o);
      const incoming = friends.filter(f => distToObj(g, f, o) > CONTROL_RANGE && distToObj(g, f, o) < d).length;
      const short = theirs - mine + 1 - incoming;
      const s = objectiveValue(g, o, side) * (short > 0 ? 2 : 0.3) - d * (last ? 0.1 : 0.22);
      if (!best || s > best.s) best = { o, s };
    }
    if (best && best.s > -2) return { kind: 'go', o: best.o, x: best.o.x, z: best.o.z, within: CONTROL_RANGE - 0.4 };
    return { kind: 'fight' };
  }

  /** Joue le rôle de scénario. Renvoie false pour laisser l'arbre de profil continuer. */
  async playPlan(uid: string, plan: Plan, prof: AutomaProfile): Promise<boolean> {
    const active = () => store.g?.activation?.uid === uid && !!alive(store.g, uid);
    const me = () => alive(store.g!, uid)!;
    const o = plan.o!;
    const target = { x: plan.x!, z: plan.z!, within: plan.within };
    const canShootThenMove = () => { const s = this.shotFrom(store.g!, me(), me().x, me().z, store.g!.activation); return s && !hasKw(s.w, 'LOURD') && !hasKw(s.w, 'RECHARGEMENT') ? s : null; };
    switch (plan.kind) {
      case 'seize':
        await this.seize(uid, o);
        if (active()) await this.carryMove(uid, false);
        return true;
      case 'carry':
        if (prof !== 'assaut' && canShootThenMove()) await this.shoot(uid, false);
        if (active()) await this.carryMove(uid, true);
        return true;
      case 'go': {
        const g = store.g!;
        // Un ennemi tout près, sur le chemin ou sur l'objectif : on le charge.
        const t = prof !== 'tir' ? this.chargeTarget(g, me(), g.activation) : null;
        if (t && (gap(g, me(), t) <= 4 || distToObj(g, t, o) <= CONTROL_RANGE + 1)) { await this.charge(uid, t.uid); return true; }
        if (prof !== 'assaut' && canShootThenMove()) await this.shoot(uid, false);
        if (!active()) return true;
        await this.advance(uid, prof === 'assaut' || !store.g!.activation!.done.includes('tir'), target);
        if (active() && rulesOf(store.g!) === 'reliques') await this.seize(uid, o);
        if (active() && prof !== 'assaut' && !store.g!.activation!.done.includes('tir')) await this.shoot(uid, true);
        return true;
      }
      case 'hold': {
        const g = store.g!;
        const t = prof !== 'tir' ? this.chargeTarget(g, me(), g.activation) : null;
        if (t && distToObj(g, t, o) <= CONTROL_RANGE + 2) { await this.charge(uid, t.uid); return true; }
        if (prof !== 'assaut' && this.shotFrom(g, me(), me().x, me().z, g.activation)) { await this.shoot(uid, false); return true; }
        // Rester sur l'objectif, à couvert si possible.
        if (!this.coveredAt(g, me(), me().x, me().z) && actionState(g, g.activation!, 'deplacement').ok) {
          const m0 = me();
          const spot = this.findSpot(g, m0, moveOf(g, m0, g.activation), (x, z) => (distToObj(g, m0, o, x, z) <= CONTROL_RANGE - 0.2 ? 10 : -100) + (this.coveredAt(g, m0, x, z) ? 5 : 0) - Math.hypot(x - m0.x, z - m0.z) * 0.1, false);
          if (spot && spot.s > 14 && Math.hypot(spot.x - m0.x, spot.z - m0.z) > 0.4) { await this.app.declareAction(uid, 'deplacement'); await this.moveTo(uid, spot.x, spot.z); }
        }
        if (active() && prof !== 'assaut') await this.shoot(uid, true);
        return true;
      }
    }
    return false;
  }

  /** ACTION : saisir le reliquaire s'il est à portée. */
  async seize(uid: string, o: Objective) {
    const g = store.g!; const m = alive(g, uid); if (!m || g.activation?.uid !== uid) return;
    const act = objectiveActions(g, g.activation, m).find(x => x.obj === o.id && x.ok);
    if (!act) return;
    this.setStatus(`IA : ${profileOf(g, m).name} saisit ${o.label}`);
    await this.app.objectiveAction(uid, act.key);
    await this.pause();
  }

  /** Le porteur rentre vers son bord, à couvert et loin des ennemis. */
  async carryMove(uid: string, run: boolean) {
    for (const kind of run ? ['deplacement', 'course'] as const : ['deplacement'] as const) {
      const g = store.g!; const m = alive(g, uid); const a = g.activation;
      if (!m || a?.uid !== uid || !actionState(g, a, kind).ok) continue;
      if (kind === 'course' && this.nearestEnemyDist(g, m) > 10) return;
      const homeZ = m.side === 0 ? TABLE_SIZE - 2 : 2;
      const legs = this.routeLegs(g, m, m.x, homeZ, 1, moveOf(g, m, a), false, (x, z) =>
        (Math.abs(m.z - homeZ) - Math.abs(z - homeZ)) * 0.6 + (this.coveredAt(g, m, x, z) ? 4 : 0) + Math.min(8, this.nearestDistAt(g, m, x, z)) * 0.5);
      const end = legs[legs.length - 1];
      if (!end || Math.hypot(end.x - m.x, end.z - m.z) < 0.4) return;
      await this.app.declareAction(uid, kind);
      const aa = store.g!.activation;
      if (aa?.uid !== uid || !aa.pending) return;
      if (!(await this.followLegs(uid, legs))) return;
    }
  }

  /** But du déplacement : l'objectif s'il est plus proche que tout ennemi, sinon l'ennemi le plus proche. */
  goal(g: GameState, m: MiniState): { x: number; z: number } | null {
    const foe = this.nearestEnemy(g, m);
    const obj = g.objectives.map(o => ({ o, d: Math.hypot(o.x - m.x, o.z - m.z) })).sort((a, b) => a.d - b.d)[0];
    if (obj && (!foe || obj.d < foe.d) && obj.d > 1) return { x: obj.o.x, z: obj.o.z };
    return foe ? { x: foe.e.x, z: foe.e.z } : obj ? { x: obj.o.x, z: obj.o.z } : null;
  }

  private async moveTo(uid: string, x: number, z: number): Promise<boolean> {
    await this.app.board.animateMini(uid, x, z, 350 + Math.hypot(x - (alive(store.g!, uid)?.x ?? x), z - (alive(store.g!, uid)?.z ?? z)) * 70);
    const ok = await this.app.performMove(uid, x, z, undefined, true);
    if (!ok && store.g?.activation?.uid === uid && store.g.activation.pending) await this.app.declareAction(uid, 'cancel-move');
    await this.pause(0.6);
    return ok;
  }

  // ---------------------------------------------------------- recherche
  /**
   * Meilleur point d'arrivée à `max` pouces ou moins (trajet en ligne droite), légal :
   * sur la table, sans chevaucher une figurine, sans traverser d'infranchissable,
   * terrain difficile et escalade compris, et (hors charge) à plus de 1” des ennemis.
   */
  findSpot(g: GameState, m: MiniState, max: number, score: (x: number, z: number, info: PathInfo) => number, allowEngage: boolean, toward?: { x: number; z: number }) {
    const p = profileOf(g, m); const r = baseRadius(p);
    const pts: { x: number; z: number }[] = [];
    for (const k of [0.25, 0.5, 0.75, 0.9, 1]) for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      pts.push({ x: m.x + Math.cos(a) * max * k, z: m.z + Math.sin(a) * max * k });
    }
    if (toward) {
      const d = Math.hypot(toward.x - m.x, toward.z - m.z) || 1;
      for (let k = 1; k <= 12; k++) { const t = Math.min(max, d) * (k / 12); pts.push({ x: m.x + (toward.x - m.x) / d * t, z: m.z + (toward.z - m.z) / d * t }); }
    }
    let best: { x: number; z: number; s: number } | null = null;
    for (const q of pts) {
      if (q.x < r + 0.2 || q.z < r + 0.2 || q.x > TABLE_SIZE - r - 0.2 || q.z > TABLE_SIZE - r - 0.2) continue;
      if (placementError(g, m, q.x, q.z)) continue;
      if (!allowEngage && engagedWith(g, m, q.x, q.z).length) continue;
      if (crossesEnemy(g, m, q.x, q.z)) continue;
      if (!allowEngage && passesNearEnemy(g, m, q.x, q.z)) continue;
      const fly = (p.keywords ?? []).some(k => /^VOL\b/.test(k));
      const info = fly ? { cost: Math.hypot(q.x - m.x, q.z - m.z) } : pathInfo(g, m.x, m.z, q.x, q.z, r);
      if (info.impassable || info.cost > max + 0.01) continue;
      const s = score(q.x, q.z, info);
      if (!best || s > best.s) best = { ...q, s };
    }
    return best;
  }
}
