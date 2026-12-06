// ---------------------------------------------------------------------------
// Recherche de chemin pour l'IA : contourner les décors en plusieurs segments.
//
// Une grille de ½” couvre la table ; le TERRAIN INFRANCHISSABLE, les socles
// ennemis et (hors charge) la zone de 1” autour des ennemis sont fermés ; le
// terrain difficile coûte double ; le terrain dangereux et l'escalade sont
// évités autant que possible. Le chemin trouvé est ensuite découpé en
// segments rectilignes légaux, chacun vérifié avec les mêmes règles que le
// joueur (pathInfo, placement, socles ennemis, zone de 1”).
// ---------------------------------------------------------------------------

import type { GameState, MiniState } from './state';
import { profileOf, baseRadius, baseGapSigned, TABLE_SIZE } from './state';
import { TERRAIN, terrainHeight, inFootprint, pathInfo, placementError, crossesEnemy, passesNearEnemy, volumes, distToVol, type PathInfo } from './terrain';
import { engagedWith } from './activation';

const STEP = 0.5;
export interface Pt { x: number; z: number }

const flies = (g: GameState, m: MiniState) => (profileOf(g, m).keywords ?? []).some(k => /^VOL\b/.test(k));

/** Chemin (centres de cases) de la figurine vers (gx, gz), arrêté à `within` pouces du but ; null si rien. */
export function findRoute(g: GameState, m: MiniState, gx: number, gz: number, within: number, charge = false): Pt[] | null {
  const N = Math.round(TABLE_SIZE / STEP), r = baseRadius(profileOf(g, m)), fly = flies(g, m);
  const enemies = g.minis.filter(e => e.side !== m.side && !e.ooa && e.placed).map(e => ({ e, r: baseRadius(profileOf(g, e)) }));
  const startNear = new Set(enemies.filter(({ e }) => baseGapSigned(g, m, e) <= 1 + 1e-6).map(({ e }) => e.uid));
  const terr = (g.terrain ?? []).map(t => ({ t, def: TERRAIN[t.kind], vols: volumes(t) }));
  const mult = new Float32Array(N * N), pen = new Float32Array(N * N);
  const si = Math.min(N - 1, Math.max(0, Math.floor(m.x / STEP))), sj = Math.min(N - 1, Math.max(0, Math.floor(m.z / STEP)));
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const k = i * N + j, x = (i + 0.5) * STEP, z = (j + 0.5) * STEP;
    let mu = 1, pe = 0;
    if (x < r || z < r || x > TABLE_SIZE - r || z > TABLE_SIZE - r) mu = Infinity;
    if (mu < Infinity && !fly) for (const { t, def, vols } of terr) {
      if (def.impassable && inFootprint(t, x, z, r * 0.6)) { mu = Infinity; break; }
      if (!inFootprint(t, x, z, r)) continue;
      if (def.difficult && inFootprint(t, x, z)) mu = 2;
      if (def.dangerous && inFootprint(t, x, z)) pe += 3;
      if (def.climb && vols.some(v => v.y0 < 1 && v.y1 > 1 && distToVol(t, v, x, z) <= r * 0.5)) pe += 8 + 2 * terrainHeight(t);
    }
    if (mu < Infinity) for (const { e, r: re } of enemies) {
      const gap = Math.hypot(e.x - x, e.z - z) - r - re;
      if (gap < 0 && !startNear.has(e.uid)) { mu = Infinity; break; }
      if (!charge && gap <= 1 && !startNear.has(e.uid)) { mu = Infinity; break; }
    }
    mult[k] = mu; pen[k] = pe;
  }
  mult[si * N + sj] = 1;
  // A* (8 voisins), tas binaire.
  const gs = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), closed = new Uint8Array(N * N);
  const h = (k: number) => { const x = (Math.floor(k / N) + 0.5) * STEP, z = (k % N + 0.5) * STEP; return Math.hypot(x - gx, z - gz); };
  const heap: { k: number; f: number }[] = [];
  const push = (k: number, f: number) => { heap.push({ k, f }); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, rr = l + 1; let s = i; if (l < heap.length && heap[l].f < heap[s].f) s = l; if (rr < heap.length && heap[rr].f < heap[s].f) s = rr; if (s === i) break; [heap[s], heap[i]] = [heap[i], heap[s]]; i = s; } } return top; };
  const start = si * N + sj; gs[start] = 0; push(start, h(start));
  let best = start, bestH = h(start), goal = -1, iter = 0;
  while (heap.length && iter++ < 40000) {
    const { k } = pop(); if (closed[k]) continue; closed[k] = 1;
    const hk = h(k);
    if (hk < bestH) { best = k; bestH = hk; }
    if (hk <= within) { goal = k; break; }
    const i = Math.floor(k / N), j = k % N;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const nk = ni * N + nj; if (closed[nk] || mult[nk] === Infinity) continue;
      if (di && dj && (mult[i * N + nj] === Infinity || mult[ni * N + j] === Infinity)) continue; // pas de coin coupé
      const step = (di && dj ? Math.SQRT2 : 1) * STEP * (mult[k] + mult[nk]) / 2 + pen[nk] * STEP;
      const ng = gs[k] + step;
      if (ng < gs[nk]) { gs[nk] = ng; from[nk] = k; push(nk, ng + h(nk)); }
    }
  }
  let k = goal >= 0 ? goal : best;
  if (k === start) return null;
  const out: Pt[] = [];
  while (k >= 0) { out.push({ x: (Math.floor(k / N) + 0.5) * STEP, z: (k % N + 0.5) * STEP }); k = from[k]; }
  out.reverse(); out[0] = { x: m.x, z: m.z };
  return out;
}

/** Segment légal de `a` vers `b` (mêmes règles que pour le joueur ; l'IA évite l'escalade). */
export function legOk(g: GameState, m: MiniState, a: Pt, b: Pt, charge: boolean): PathInfo | null {
  const v = { ...m, x: a.x, z: a.z };
  const info: PathInfo = flies(g, m) ? { cost: Math.hypot(b.x - a.x, b.z - a.z) } : pathInfo(g, a.x, a.z, b.x, b.z, baseRadius(profileOf(g, m)));
  if (info.impassable || info.climb) return null;
  if (placementError(g, v, b.x, b.z)) return null;
  if (crossesEnemy(g, v, b.x, b.z)) return null;
  if (!charge && (passesNearEnemy(g, v, b.x, b.z) || engagedWith(g, v, b.x, b.z).length)) return null;
  return info;
}

/**
 * Découpe le chemin en segments rectilignes légaux qui tiennent dans `budget` (pouces comptés),
 * puis garde le meilleur point d'arrêt selon `score`. Renvoie les points d'arrivée de chaque segment.
 */
export function legsAlong(g: GameState, m: MiniState, path: Pt[], budget: number, charge: boolean, score: (x: number, z: number) => number): Pt[] {
  const legs: { to: Pt; cost: number }[] = [];
  let cur: Pt = { x: m.x, z: m.z }, used = 0, i = 0;
  while (i < path.length - 1 && legs.length < 8) {
    let pick = -1, info: PathInfo | null = null;
    for (let j = path.length - 1; j > i; j--) {
      if (Math.hypot(path[j].x - cur.x, path[j].z - cur.z) > budget - used + 0.6) continue;
      info = legOk(g, m, cur, path[j], charge);
      if (info) { pick = j; break; }
    }
    if (pick < 0) {
      // Bout de segment partiel vers le point suivant atteignable.
      const nxt = path[Math.min(path.length - 1, i + 1)];
      const far = path.slice(i + 1).find(q => Math.hypot(q.x - cur.x, q.z - cur.z) > budget - used) ?? nxt;
      for (let f = 1; f > 0.05; f -= 0.05) {
        const q = { x: cur.x + (far.x - cur.x) * f, z: cur.z + (far.z - cur.z) * f };
        const inf = legOk(g, m, cur, q, charge);
        if (inf && used + inf.cost <= budget + 1e-3) { legs.push({ to: q, cost: inf.cost }); used += inf.cost; break; }
      }
      break;
    }
    if (used + info!.cost <= budget + 1e-3) { legs.push({ to: path[pick], cost: info!.cost }); used += info!.cost; cur = path[pick]; i = pick; continue; }
    // Trop long : on s'arrête en chemin sur ce segment.
    for (let f = 0.95; f > 0.05; f -= 0.05) {
      const q = { x: cur.x + (path[pick].x - cur.x) * f, z: cur.z + (path[pick].z - cur.z) * f };
      const inf = legOk(g, m, cur, q, charge);
      if (inf && used + inf.cost <= budget + 1e-3) { legs.push({ to: q, cost: inf.cost }); used += inf.cost; break; }
    }
    break;
  }
  if (!legs.length) return [];
  // Meilleur arrêt : les fins de segments et des points intermédiaires du dernier segment.
  let bestN = legs.length, bestPt = legs[legs.length - 1].to, bestS = score(bestPt.x, bestPt.z);
  let a: Pt = { x: m.x, z: m.z };
  legs.forEach((l, n) => {
    const len = Math.hypot(l.to.x - a.x, l.to.z - a.z), steps = Math.max(1, Math.floor(len / 0.75));
    for (let s = 1; s <= steps; s++) {
      const q = { x: a.x + (l.to.x - a.x) * (s / steps), z: a.z + (l.to.z - a.z) * (s / steps) };
      if (s < steps && !legOk(g, m, a, q, charge)) continue;
      const sc = score(q.x, q.z);
      if (sc > bestS + 1e-6) { bestS = sc; bestN = n + 1; bestPt = q; }
    }
    a = l.to;
  });
  return [...legs.slice(0, bestN - 1).map(l => l.to), bestPt];
}
