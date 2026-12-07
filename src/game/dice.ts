import type { GameState, MiniState } from './state';
import { dropRelics } from './objectives';
import { profileOf } from './state';
import type { Weapon } from '../data/types';

export const d6 = () => 1 + Math.floor(Math.random() * 6);

export interface Roll { dice: number[]; keep: number[]; total: number; base: number; net: number }

/** Lance `base` dés + |net| dés, garde les `base` plus hauts (net ≥ 0) ou plus bas (net < 0). */
export function rollDice(base: number, net: number): Roll {
  const n = base + Math.abs(net);
  const dice = Array.from({ length: n }, d6);
  const order = dice.map((v, i) => ({ v, i })).sort((a, b) => (net >= 0 ? b.v - a.v : a.v - b.v));
  const keep = order.slice(0, base).map(x => x.i);
  return { dice, keep, total: keep.reduce((t, i) => t + dice[i], 0), base, net };
}

export type Outcome = 'echec' | 'reussite' | 'critique';
export const outcomeOf = (total: number): Outcome => (total >= 12 ? 'critique' : total >= 7 ? 'reussite' : 'echec');
export const outcomeLabel: Record<Outcome, string> = { echec: 'Échec', reussite: 'Réussite', critique: 'Réussite critique' };

export function injuryLabel(t: number): string {
  if (t >= 9) return 'Hors de combat';
  if (t >= 7) return 'À terre';
  if (t >= 2) return 'Blessure légère';
  return 'Pas d’effet';
}

const has = (w: Weapon, k: string) => (w.keywords ?? []).some(x => x.toUpperCase().startsWith(k));

export interface AttackOptions {
  cover: boolean;
  longRange: boolean;
  height: boolean;      // tireur 3” plus haut (tir) / charge plongeante (cac)
  secondary: boolean;   // arme secondaire (cac)
  justCharged: boolean; // pour BLOCAGE
  extraDice: number;    // bonus/malus libre (jet de résolution)
  extraInjury?: number; // bonus/malus libre (jet de blessure)
  spendBlood: number;   // marqueurs Sang de la cible dépensés sur la blessure
  spendBlessing: number;// marqueurs Bénédiction de la cible dépensés pour réduire la blessure
  massacre: boolean;
}

export interface AttackResult {
  lines: string[];
  hit?: Roll;
  outcome: Outcome;
  injury?: Roll;
  injuryTotal?: number;
  effect?: 'rien' | 'sang' | 'terre' | 'hdc';
  extraBlood: number;
  massacre?: boolean;
}

/** Résout une attaque (tir ou corps à corps) et renvoie le détail ; n'applique rien à l'état. */
export function resolveAttack(g: GameState, att: MiniState, w: Weapon, tgt: MiniState, o: AttackOptions): AttackResult {
  const pa = profileOf(g, att), pt = profileOf(g, tgt);
  const lines: string[] = [];
  const melee = w.kind === 'cac';
  let net = (melee ? pa.melee : pa.ranged) + (w.hit ?? 0) + o.extraDice;
  const mods: string[] = [`${melee ? 'CàC' : 'Tir'} ${fmt(melee ? pa.melee : pa.ranged)}`];
  if (w.hit) mods.push(`arme ${fmt(w.hit)}`);
  if (o.extraDice) mods.push(`divers ${fmt(o.extraDice)}`);
  if (o.cover && !has(w, 'IGNORE COUVERT')) { net--; mods.push('couvert −1'); }
  if (!melee && o.longRange) {
    if (has(w, 'CHEVROTINE')) mods.push('portée longue (CHEVROTINE : −1 DÉ BLESSURE)');
    else { net--; mods.push('portée longue −1'); }
  }
  if (o.height) { net++; mods.push(melee ? 'charge plongeante +1' : 'hauteur +1'); }
  if (melee && o.secondary) { net--; mods.push('arme secondaire −1'); }
  if (melee && (pt.keywords ?? []).includes('PEUR') && !(pa.keywords ?? []).includes('PEUR')) { net--; mods.push('PEUR −1'); }
  if (melee && o.justCharged && (pt.keywords ?? []).includes('BLOCAGE')) { net--; mods.push('BLOCAGE −1'); }
  if (att.down) { net--; mods.push('attaquant À terre −1'); }
  if (g.sides[att.side].shaken) mods.push('bande Secouée : jet risqué');

  let outcome: Outcome;
  let hit: Roll | undefined;
  if (has(w, 'LANCE-FLAMMES')) {
    outcome = 'reussite';
    lines.push('LANCE-FLAMMES : touche automatiquement.');
  } else {
    hit = rollDice(2, net);
    outcome = outcomeOf(hit.total);
    lines.push(`Jet de résolution (${mods.join(', ')}) : ${diceText(hit)} → ${outcomeLabel[outcome]}`);
  }
  const res: AttackResult = { lines, hit, outcome, extraBlood: 0, massacre: o.massacre };
  if (outcome === 'echec') return res;

  // Jet de blessure
  let inet = 0;
  const imods: string[] = [];
  if (outcome === 'critique') { const c = has(w, 'CRITIQUE') ? 2 : 1; inet += c; imods.push(`critique +${c}`); }
  if (w.injuryDice) { inet += w.injuryDice; imods.push(`arme ${fmt(w.injuryDice)} DÉ BLESSURE`); }
  if (melee && tgt.down) { inet++; imods.push('cible À terre +1'); }
  if (!melee && o.longRange && has(w, 'CHEVROTINE')) { inet--; imods.push('CHEVROTINE −1'); }
  if (o.extraInjury) { inet += o.extraInjury; imods.push(`divers ${fmt(o.extraInjury)}`); }
  if (o.spendBlood) { inet += o.spendBlood; imods.push(`${o.spendBlood} SANG dépensé(s)`); }
  if (o.spendBlessing) { inet -= o.spendBlessing; imods.push(`${o.spendBlessing} BÉNÉDICTION(S) −${o.spendBlessing}`); }
  const mortel = has(w, 'MORTEL');
  const base = (o.massacre ? 3 : 2) + (mortel ? 1 : 0);
  const inj = rollDice(base, inet);
  let armour = pt.armour;
  if (has(w, 'IGNORE ARMURE')) armour = 0;
  else if (has(w, 'PERFORANT')) armour = Math.max(0, armour - 1);
  const flat = (w.injury ?? 0) - Math.min(3, armour);
  const total = inj.total + flat;
  const flatTxt = flat ? ` ${flat > 0 ? '+' : '−'} ${Math.abs(flat)} (arme ${fmt(w.injury ?? 0)}, armure −${Math.min(3, armour)})` : '';
  lines.push(`Jet de blessure${o.massacre ? ' (MASSACRE)' : ''}${imods.length ? ' (' + imods.join(', ') + ')' : ''} : ${diceText(inj)}${flatTxt} = ${total} → ${injuryLabel(total)}`);
  res.injury = inj;
  res.injuryTotal = total;
  res.effect = total >= 9 ? 'hdc' : total >= 7 ? 'terre' : total >= 2 ? 'sang' : 'rien';
  if (['FEU', 'GAZ', 'SHRAPNEL'].some(k => has(w, k))) { res.extraBlood = 1; lines.push('FEU / GAZ / SHRAPNEL : +1 MARQUEUR SANG.'); }
  return res;
}

/** Applique le résultat d'une blessure à la cible. */
export function applyInjury(g: GameState, tgt: MiniState, r: AttackResult, spentBlood: number, spentBlessing: number) {
  const p = profileOf(g, tgt);
  tgt.blood = Math.max(0, tgt.blood - spentBlood);
  tgt.blessing = Math.max(0, tgt.blessing - spentBlessing);
  let blood = r.extraBlood;
  switch (r.effect) {
    case 'sang': blood += 1; break;
    case 'terre': blood += tgt.down ? 2 : 1; tgt.down = true; break;
    case 'hdc':
      if ((p.keywords ?? []).some(k => /ROBUSTE|GOLEM/.test(k)) && !tgt.used.includes('__robuste') && !r.massacre) {
        tgt.down = true; tgt.used.push('__robuste'); blood += 1;
      } else { tgt.ooa = true; tgt.down = false; }
      break;
  }
  tgt.blood = Math.min(6, tgt.blood + blood);
  dropRelics(g);
}

export const fmt = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
export const diceText = (r: Roll) => r.dice.map((v, i) => (r.keep.includes(i) ? `[${v}]` : `${v}`)).join(' ') + ` = ${r.total}`;

/** Jet de blessure sans arme (terrain dangereux, chute…) : 2d6 moins l'ARMURE. */
export function plainInjury(g: GameState, tgt: MiniState, why: string): AttackResult {
  const arm = Math.min(3, profileOf(g, tgt).armour);
  const inj = rollDice(2, 0);
  const total = inj.total - arm;
  return {
    lines: [`Jet de blessure (${why}) : ${diceText(inj)}${arm ? ` − ${arm} (armure)` : ''} = ${total} → ${injuryLabel(total)}`],
    outcome: 'reussite', injury: inj, injuryTotal: total, extraBlood: 0,
    effect: total >= 9 ? 'hdc' : total >= 7 ? 'terre' : total >= 2 ? 'sang' : 'rien',
  };
}
