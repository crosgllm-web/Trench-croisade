// ---------------------------------------------------------------------------
// Bruitages synthétisés (Web Audio, sans fichier) : coups de feu et combats.
// Désactivables dans l'onglet Dés (options).
// ---------------------------------------------------------------------------

import type { Weapon } from '../data/types';

const LS = 'tc-sfx';
export interface SfxPrefs { on: boolean; volume: number }
export function sfxPrefs(): SfxPrefs { try { return { on: true, volume: 0.6, ...JSON.parse(localStorage.getItem(LS) ?? '{}') }; } catch { return { on: true, volume: 0.6 }; } }
export function setSfxPrefs(p: Partial<SfxPrefs>) { localStorage.setItem(LS, JSON.stringify({ ...sfxPrefs(), ...p })); }

let ctx: AudioContext | null = null;
const ac = () => (ctx ??= new AudioContext());

function noise(a: AudioContext, sec: number) {
  const b = a.createBuffer(1, Math.ceil(a.sampleRate * sec), a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource(); s.buffer = b; return s;
}

/** Une détonation : souffle de bruit filtré + coup sourd. `heavy` : plus grave et plus long. */
function bang(a: AudioContext, t: number, vol: number, heavy: boolean, crack = 1) {
  const n = noise(a, heavy ? 1.2 : 0.6);
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(heavy ? 2200 : 4200, t); lp.frequency.exponentialRampToValueAtTime(300, t + (heavy ? 0.9 : 0.4));
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * crack, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 1.1 : 0.45));
  n.connect(lp).connect(g).connect(a.destination); n.start(t); n.stop(t + (heavy ? 1.2 : 0.6));
  const o = a.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(heavy ? 90 : 140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
  const og = a.createGain(); og.gain.setValueAtTime(vol * 0.8, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(og).connect(a.destination); o.start(t); o.stop(t + 0.32);
}

/** Choc de lames : partiels métalliques désaccordés + impact. */
function clang(a: AudioContext, t: number, vol: number, blunt: boolean) {
  if (!blunt) for (const [f, d] of [[1240, 0.5], [1873, 0.35], [2711, 0.25], [3390, 0.18]]) {
    const o = a.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(f * (0.97 + Math.random() * 0.06), t);
    const g = a.createGain(); g.gain.setValueAtTime(vol * 0.22, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.02);
  }
  const n = noise(a, 0.2);
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = blunt ? 300 : 2500; bp.Q.value = 1.2;
  const g = a.createGain(); g.gain.setValueAtTime(vol * (blunt ? 1 : 0.6), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  n.connect(bp).connect(g).connect(a.destination); n.start(t); n.stop(t + 0.2);
  const o = a.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(blunt ? 110 : 180, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.15);
  const og = a.createGain(); og.gain.setValueAtTime(vol * 0.7, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  o.connect(og).connect(a.destination); o.start(t); o.stop(t + 0.2);
}

/** Souffle d'un lance-flammes. */
function flame(a: AudioContext, t: number, vol: number) {
  const n = noise(a, 1.4);
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 0.9, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
  n.connect(lp).connect(g).connect(a.destination); n.start(t); n.stop(t + 1.4);
}

const kws = (w: Weapon) => (w.keywords ?? []).join(' ').toUpperCase();

/** Son d'une attaque, choisi selon l'arme. */
export function attackSound(w: Weapon) {
  const p = sfxPrefs(); if (!p.on || p.volume <= 0) return;
  try {
    const a = ac(); if (a.state === 'suspended') void a.resume();
    const t = a.currentTime + 0.02, v = p.volume, k = kws(w), name = w.name.toLowerCase();
    if (w.kind === 'cac') { clang(a, t, v, /masse|marteau|massue|gourdin|poing|broyeuse|fléau/.test(name)); if (/BALAYAGE/.test(k)) clang(a, t + 0.22, v * 0.8, false); return; }
    if (/LANCE-FLAMMES|FEU/.test(k) || /flamme/.test(name)) { flame(a, t, v); return; }
    if (w.kind === 'grenade' || /EXPLOSION/.test(k)) { bang(a, t, v, true, 1.2); return; }
    const auto = k.match(/AUTOMATIQUE\s*\(?(\d)/);
    const heavy = /LOURD/.test(k) || /mitrailleuse|canon|sniper/.test(name);
    const shots = auto ? Math.min(6, +auto[1] + 1) : /mitrailleuse/.test(name) ? 5 : 1;
    for (let i = 0; i < shots; i++) bang(a, t + i * 0.11, v * (i ? 0.8 : 1), heavy && shots === 1);
  } catch { /* audio indisponible */ }
}
