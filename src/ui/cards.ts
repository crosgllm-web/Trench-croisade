import type { GameState, MiniState } from '../game/state';
import { profileOf } from '../game/state';
import { keywordText } from '../data/rules';
import { fmt } from '../game/dice';
import type { Weapon } from '../data/types';

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const kw = (k: string) => `<span class="kw" title="${esc(keywordText(k) ?? '')}">${esc(k)}</span>`;
const dice = (n: number) => (n === 0 ? '—' : `${fmt(n)} DÉ`);

export function weaponLine(w: Weapon) {
  const kind = w.kind === 'cac' ? 'Corps à corps' : w.kind === 'grenade' ? 'Grenade' : `${w.range ?? '?'}”`;
  return `${esc(kind)}${w.hit ? ` · ${fmt(w.hit)} DÉ` : ''}${w.injuryDice ? ` · ${fmt(w.injuryDice)} DÉ BLESS.` : ''}${w.injury ? ` · ${fmt(w.injury)} MOD. BLESS.` : ''}`;
}

export interface CardOptions {
  /** Panneau d'ACTIONS affiché en tête de carte. */
  actions?: string;
  /** Autorisation de chaque arme (phase d'Activation) ; absent = libre. */
  weaponGate?: (i: number) => { ok: boolean; why?: string };
  /** Autorisation des capacités qui coûtent une ACTION. */
  abilityGate?: (i: number) => { ok: boolean; why?: string };
}

/**
 * Carte d'unité. `full` ajoute les commandes (marqueurs, attaques, capacités).
 * Les boutons portent des data-attributs gérés par l'application.
 */
export function unitCard(g: GameState, m: MiniState, full: boolean, o: CardOptions = {}): string {
  const p = profileOf(g, m);
  const side = g.sides[m.side];
  const status = m.ooa ? 'Hors de combat' : m.down ? 'À terre' : m.activated ? 'Activée' : 'Prête';
  const used = (n: string) => m.used.includes(n);
  return `
  <article class="card" style="--c:${esc(side.warband.color)}">
    <header>
      <div>
        <h3>${esc(p.name)}</h3>
        <div class="sub">${esc(p.type)}${p.elite ? ' · <b>ÉLITE</b>' : ''} · ${esc(side.warband.faction)}</div>
      </div>
      <div class="cost">${p.cost != null ? `${p.cost}<small> ducats</small>` : ''}${p.costGlory ? `<br>${p.costGlory}<small> gloire</small>` : ''}</div>
    </header>
    ${m.blood || m.blessing || m.down || m.ooa ? `<div class="vitals">${m.ooa ? '<span class="pill st bad">Hors de combat</span>' : m.down ? '<span class="pill st">À terre</span>' : ''}${m.blood ? `<span class="pill blood" title="MARQUEURS SANG : +1 DÉ BLESSURE chacun contre elle">${m.blood} Sang${m.blood >= (m.down ? 3 : 6) ? ' · massacre possible' : ''}</span>` : ''}${m.blessing ? `<span class="pill bless" title="MARQUEURS BÉNÉDICTION : −1 DÉ BLESSURE chacun">${m.blessing} Bénédiction${m.blessing > 1 ? 's' : ''}</span>` : ''}</div>` : ''}
    <div class="stats">
      <div><span>Mouvement</span><b>${p.move}”</b></div>
      <div><span>Tir</span><b>${dice(p.ranged)}</b></div>
      <div><span>Corps à corps</span><b>${dice(p.melee)}</b></div>
      <div><span>Armure</span><b>${p.armour ? '−' + p.armour : '0'}</b></div>
      <div><span>Socle</span><b>${p.base} mm</b></div>
    </div>
    ${full && o.actions ? o.actions : ''}
    ${p.keywords?.length ? `<div class="kws">${p.keywords.map(kw).join(' ')}</div>` : ''}
    <section>
      <h4>Armes</h4>
      <table class="weapons">${p.weapons.map((w, i) => `
        <tr data-weapon-hover="${i}">
          <td><b>${esc(w.name)}</b><div class="small">${weaponLine(w)}</div>
            ${w.keywords?.length ? `<div>${w.keywords.map(kw).join(' ')}</div>` : ''}${w.notes ? `<div class="small">${esc(w.notes)}</div>` : ''}</td>
          ${full && !m.ooa ? (() => { const st = o.weaponGate?.(i) ?? { ok: true };
            return `<td class="act"><button class="sm ${o.weaponGate && st.ok ? 'primary' : ''}" data-attack="${i}" ${st.ok ? '' : 'disabled'} title="${esc(st.why ?? '')}">${w.kind === 'cac' ? 'Combattre' : 'Tirer'}</button></td>`; })() : ''}
        </tr>`).join('') || '<tr><td class="small">Aucune arme</td></tr>'}
      </table>
    </section>
    ${p.equipment?.length ? `<section><h4>Équipement</h4><div class="small">${p.equipment.map(esc).join(' · ')}</div></section>` : ''}
    ${p.abilities?.length ? `<section><h4>Capacités</h4>${p.abilities.map((a, i) => `
      <div class="ability ${a.type === 'unique' && used(a.name) ? 'used' : ''}">
        <div><b>${esc(a.name)}</b> <span class="tag">${esc(a.type ?? 'capacité')}</span>
        ${full && !m.ooa && a.type !== 'passif' ? (() => { const st = o.abilityGate?.(i) ?? { ok: true }; const off = (a.type === 'unique' && used(a.name)) || !st.ok;
          return `<button class="sm" data-ability="${i}" ${off ? 'disabled' : ''} title="${esc(st.why ?? '')}">Utiliser</button>`; })() : ''}</div>
        <div class="small">${esc(a.text)}</div>
      </div>`).join('')}</section>` : ''}
    ${full ? `
    <section class="state">
      <h4>État · <span class="${m.ooa ? 'bad' : ''}">${status}</span></h4>
      <div class="counters">
        <span class="counter blood">Sang <button class="sm" data-mk="blood,-1">−</button><output>${m.blood}</output><button class="sm" data-mk="blood,1">+</button></span>
        <span class="counter bless">Bénédiction <button class="sm" data-mk="blessing,-1">−</button><output>${m.blessing}</output><button class="sm" data-mk="blessing,1">+</button></span>
      </div>
      <div class="toggles">
        <button class="sm ${m.activated ? 'on' : ''}" data-flag="activated">Activée</button>
        <button class="sm ${m.down ? 'on' : ''}" data-flag="down">À terre</button>
        <button class="sm ${m.ooa ? 'on' : ''}" data-flag="ooa">Hors de combat</button>
        <button class="sm" data-rot="-45" title="Tourner (Alt + molette)">⟲</button>
        <button class="sm" data-rot="45" title="Tourner (Alt + molette)">⟳</button>
      </div>
      <details class="free">
        <summary>Hors activation (réactions, corrections)</summary>
        <p class="small">Maj + glisser : placer librement une figurine. Les boutons ci-dessous lancent les dés sans compter d’ACTION.</p>
        <div class="toggles">
          ${p.weapons.map((w, i) => `<button class="sm ghost" data-free-attack="${i}">${w.kind === 'cac' ? 'Combat' : 'Tir'} : ${esc(w.name)}</button>`).join('')}
          <button class="sm ghost" data-run>Jet de course (risqué)</button>
          <button class="sm ghost" data-charge>Charge : Mouvement + d6</button>
        </div>
      </details>
      <div class="toggles">
        <label class="sm ghost filebtn">Modèle 3D…<input type="file" accept=".glb,.gltf,.stl,.obj" data-model hidden></label>
        <button class="sm ghost" data-model-reset title="Revenir à la figurine générée">Modèle par défaut</button>
      </div>
    </section>` : ''}
  </article>`;
}
