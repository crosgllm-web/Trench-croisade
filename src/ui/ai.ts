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
import type { AttackOptions } from '../game/dice';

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
    return side != null && nextSide(g) === side && (document.getElementById('modal')?.hidden ?? true) && !this.app.pending;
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
    // 2. Tirer
    const shoot = mine.map(m => { const s = this.shotFrom(g, m, m.x, m.z); return s ? { m, s: wScore(s.w) + (s.cover ? 0 : 2) } : null; })
      .filter(Boolean) as { m: MiniState; s: number }[];
    if (shoot.length) return best(shoot)!;
    // 3. Hors couvert face à l'ennemi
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
    return (e.down ? 100 : 0) + e.blood * 10 + Math.max(0, ...p.weapons.map(wScore)) + (e.activated ? 0 : 0.5);
  }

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
        const s = sight(g, virt, t);
        if (!s.visible) continue;
        const long = d > w.range / 2;
        // Cibles : hors couvert, la plus proche, À terre puis SANG, pas encore activée.
        const score = wScore(w) * 2 + (s.cover ? 0 : 6) + (long ? 0 : 1) - d * 0.15 + (t.down ? 1 : 0) + t.blood * 0.3 + (t.activated ? 0 : 0.3);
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
      if (prof === 'tir' && theirs > mine + 1 && await this.retreat(uid)) {
        if (active()) await this.shoot(uid, true);
        return;
      }
      await this.fight(uid);
      return;
    }

    if (prof === 'assaut') {
      const t = this.chargeTarget(g, m);
      if (t) { await this.charge(uid, t.uid); return; }
      await this.advance(uid, true);
      return;
    }

    if (prof === 'tir') {
      const s = this.shotFrom(g, m, m.x, m.z, g.activation);
      if (s) {
        if (s.cover || hasKw(s.w, 'LOURD') || this.coveredAt(g, m, m.x, m.z)) { await this.shoot(uid, false); return; }
        // Déplacement vers un couvert d'où elle garde une cible, puis Tir.
        if (await this.moveToFiringSpot(uid, true)) { if (active()) await this.shoot(uid, true); return; }
        await this.shoot(uid, false);
        return;
      }
      if (await this.moveToFiringSpot(uid, false)) { if (active()) await this.shoot(uid, true); return; }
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
      if (active() && w && !hasKw(w, 'LOURD') && !hasKw(w, 'RECHARGEMENT')) await this.advance(uid, false);
      return;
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
    let s = this.shotFrom(g, m, m.x, m.z, a, afterMove || moved);
    if (s && assaultOnly && !hasKw(s.w, 'ASSAUT')) s = null;
    if (!s) return null;
    await this.attack(uid, s.wi, s.t.uid, { longRange: s.long });
    return s.w;
  }

  private async attack(uid: string, wi: number, tuid: string, o: Partial<AttackOptions>) {
    const g = store.g!; const att = alive(g, uid)!, tgt = alive(g, tuid); if (!tgt) return;
    const w = profileOf(g, att).weapons[wi];
    const s = sight(g, att, tgt);
    const opts: AttackOptions = {
      cover: s.cover, longRange: false, height: false, secondary: false, justCharged: false, extraDice: 0,
      spendBlood: tgt.blood, spendBlessing: tgt.blessing ? 1 : 0, massacre: false, ...o,
    };
    if (tgt.blood >= (tgt.down ? 3 : 6)) { opts.massacre = true; }
    this.setStatus(`IA : ${profileOf(g, att).name} ${w.kind === 'cac' ? 'attaque' : 'tire sur'} ${profileOf(g, tgt).name}`);
    const { r } = await this.app.executeAttack(uid, wi, tuid, opts, true);
    this.app.toast(`${profileOf(g, att).name} → ${profileOf(g, tgt).name} : ${r.lines[r.lines.length - 1]}`, true);
    await this.pause();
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

  /** Déplacement (puis Course) vers l'objectif ou l'ennemi le plus proche, en finissant à couvert. */
  async advance(uid: string, run: boolean) {
    for (const kind of run ? ['deplacement', 'course'] as const : ['deplacement'] as const) {
      const g = store.g!; const m = alive(g, uid); const a = g.activation;
      if (!m || a?.uid !== uid) return;
      if (!actionState(g, a, kind).ok) continue;
      const goal = this.goal(g, m);
      if (!goal) return;
      const mv = moveOf(g, m, a);
      const d0 = Math.hypot(goal.x - m.x, goal.z - m.z);
      if (d0 < 1.2) return;
      const spot = this.findSpot(g, m, mv, (x, z, info) => {
        const prog = d0 - Math.hypot(goal.x - x, goal.z - z);
        return prog + (this.coveredAt(g, m, x, z) ? 2.5 : 0) - (info.dangerous ? 5 : 0) - (info.climb ? 3 : 0) - (info.cost - Math.hypot(x - m.x, z - m.z)) * 0.3;
      }, false, goal);
      if (!spot || Math.hypot(spot.x - m.x, spot.z - m.z) < 0.4) return;
      await this.app.declareAction(uid, kind);
      const aa = store.g!.activation;
      if (aa?.uid !== uid || !aa.pending) return; // Course ratée
      if (!(await this.moveTo(uid, spot.x, spot.z))) return;
      await this.pause(0.5);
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
    const ok = await this.app.performMove(uid, x, z);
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
