// ---------------------------------------------------------------------------
// Constructeur de bande, dans le jeu (reprend le « Registre des bandes »).
//
// Le brouillon est au format « registre-trench-crusade » (compatible avec
// l'export du Registre) ; à l'enregistrement il est converti en bande du
// moteur par fromRegistre. Toutes les factions et variantes du catalogue,
// leurs armureries (coûts, limites, réservé aux ÉLITES), options et
// mercenaires sont proposés.
// ---------------------------------------------------------------------------

import { FACTIONS, MERCS, EQ, MERC_RULES, type CatFaction, type CatUnit } from '../data/catalogue';
import { fromRegistre, type Registre } from '../data/registre';
import { saveCustomWarband, uid } from '../game/state';
import type { Warband } from '../data/types';
import { esc } from './cards';

interface Equip { eq: string; inclus?: boolean; cout?: number; gloire?: number }
export interface DraftFig { uid: string; unite: string; merc?: boolean; nom: string; options: string[]; equip: Equip[] }
export interface Draft { id: string; nom: string; faction: string; budget: number; figurines: DraftFig[]; notes?: string }

const LS = 'tc-registre';
export function drafts(): Draft[] { try { return JSON.parse(localStorage.getItem(LS) ?? '[]'); } catch { return []; } }
function saveDraft(d: Draft) { localStorage.setItem(LS, JSON.stringify([...drafts().filter(x => x.id !== d.id), d])); }
export function deleteDraft(id: string) { localStorage.setItem(LS, JSON.stringify(drafts().filter(x => x.id !== id))); }
/** Brouillon d'une bande enregistrée (id du moteur « reg-<id> »). */
export const draftOf = (warbandId: string) => drafts().find(d => `reg-${d.id}` === warbandId);

// ------------------------------------------------------------ catalogue
const fac = (id: string): CatFaction => FACTIONS[id];
const parentOf = (id: string) => fac(id).parent ?? id;
export function unitsOf(fid: string): Record<string, CatUnit> {
  const f = fac(fid), p = f.parent ? fac(f.parent) : undefined;
  return Object.keys(f.unites).length ? f.unites : p?.unites ?? {};
}
function unitOf(fid: string, fig: DraftFig): CatUnit | undefined {
  return fig.merc ? MERCS[fig.unite] : unitsOf(fid)[fig.unite] ?? (fac(fid).parent ? fac(fac(fid).parent!).unites[fig.unite] : undefined);
}
export function mercsFor(fid: string): [string, CatUnit][] {
  const p = parentOf(fid);
  return Object.entries(MERCS).filter(([, u]) => !u.factions || u.factions.includes(p) || u.factions.includes(fid));
}
const armory = (fid: string) => fac(fid).armurerie ?? (fac(fid).parent ? fac(fac(fid).parent!).armurerie : []) ?? [];

/** Pièces d'armurerie que cette figurine peut recevoir. */
function allowedFor(fid: string, fig: DraftFig) {
  const u = unitOf(fid, fig); if (!u) return [];
  // « Seulement des pièces coûtant 10 ducats ou moins » (texte d'équipement de l'unité).
  const cap = u.equip_txt?.match(/co[uû]tant (\d+) ducats ou moins/i);
  return armory(fid).filter(a => {
    if (!EQ[a.eq]) return false;
    if (cap && a.cout > +cap[1]) return false;
    const res = a.reserve ?? [];
    if (a.elite && res.length) return u.elite || res.includes(fig.unite);
    if (a.elite) return u.elite;
    if (res.length) return res.includes(fig.unite);
    return true;
  });
}

export interface Totals { ducats: number; gloire: number; figs: { cost: number; glory: number }[]; warnings: string[] }
export function totals(d: Draft): Totals {
  const warnings: string[] = [];
  const figs = d.figurines.map(f => {
    const u = unitOf(d.faction, f);
    let cost = u?.cout ?? 0, glory = u?.gloire ?? 0;
    for (const e of f.equip) { if (!e.inclus) { cost += e.cout ?? 0; glory += e.gloire ?? 0; } }
    for (const o of f.options) cost += u?.options?.find(x => x.id === o)?.cout ?? 0;
    return { cost, glory };
  });
  const ducats = figs.reduce((n, f) => n + f.cost, 0), gloire = figs.reduce((n, f) => n + f.glory, 0);
  if (ducats > d.budget) warnings.push(`Budget dépassé : ${ducats} ducats pour ${d.budget}.`);
  // Effectifs minimum et maximum.
  for (const [id, u] of Object.entries(unitsOf(d.faction))) {
    const n = d.figurines.filter(f => !f.merc && f.unite === id).length;
    if (u.min && n < u.min) warnings.push(`${u.nom} : ${u.min} au minimum (${n}).`);
    if (u.max != null && n > u.max) warnings.push(`${u.nom} : ${u.max} au maximum (${n}).`);
  }
  for (const [id, u] of mercsFor(d.faction)) {
    const n = d.figurines.filter(f => f.merc && f.unite === id).length;
    if (u.max != null && n > u.max) warnings.push(`${u.nom} (mercenaire) : ${u.max} au maximum.`);
  }
  // Limites d'armurerie, sur toute la bande.
  for (const a of armory(d.faction)) {
    if (a.limite == null) continue;
    const n = d.figurines.reduce((k, f) => k + f.equip.filter(e => e.eq === a.eq && !e.inclus).length, 0);
    if (n > a.limite) warnings.push(`${EQ[a.eq]?.nom ?? a.eq} : limite ${a.limite} (${n}).`);
  }
  for (const f of d.figurines) {
    const hands = f.equip.map(e => EQ[e.eq]).filter(e => e && (e.cat === 'tir' || e.cat === 'cac')).reduce((n, e) => n + (e!.mains ?? 1), 0);
    if (hands > 4) warnings.push(`${f.nom} : beaucoup d’armes (${hands} mains au total), vérifie les combinaisons.`);
  }
  if (!d.figurines.length) warnings.push('Aucune figurine.');
  return { ducats, gloire, figs, warnings };
}

function newFig(fid: string, unite: string, merc = false, nameHint?: string): DraftFig {
  const u = merc ? MERCS[unite] : unitsOf(fid)[unite];
  const arm = armory(fid);
  const equip: Equip[] = (u.base ?? []).map(b => {
    const a = arm.find(x => x.eq === b.eq);
    return { eq: b.eq, inclus: b.inclus || merc || !a, cout: a?.cout ?? 0, gloire: a?.gloire ?? 0 };
  });
  return { uid: uid(), unite, merc, nom: nameHint ?? u.nom, options: [], equip };
}

/** Bande type prête à jouer pour une faction : chef, minimums, puis des troupes armées jusqu'au budget. */
export function starterDraft(fid: string, budget = fac(fid).budget ?? 700): Draft {
  const d: Draft = { id: 'type-' + fid, nom: `Bande type — ${fac(fid).nom}`, faction: fid, budget, figurines: [] };
  const units = Object.entries(unitsOf(fid));
  const count = (id: string) => d.figurines.filter(f => f.unite === id).length;
  const arm = (fig: DraftFig, room: number) => {
    const ok = allowedFor(fid, fig).filter(a => (a.gloire ?? 0) === 0 && a.cout <= room);
    const hasWeapon = fig.equip.some(e => ['tir', 'cac'].includes(EQ[e.eq]?.cat ?? ''));
    if (hasWeapon) return;
    const used = (eq: string) => d.figurines.reduce((k, f) => k + f.equip.filter(e => e.eq === eq).length, 0);
    const pick = (cat: string) => ok.filter(a => EQ[a.eq].cat === cat && (a.limite == null || used(a.eq) < a.limite)).sort((a, b) => b.cout - a.cout)[0];
    const fusil = ok.find(a => /fusil_verrou|fusil_semi/.test(a.eq)) ?? pick('tir');
    const w = fig.equip.length < 3 ? ((d.figurines.length % 3 === 2 ? pick('cac') : fusil) ?? fusil ?? pick('cac')) : undefined;
    if (w) fig.equip.push({ eq: w.eq, cout: w.cout, gloire: w.gloire });
    const armure = ok.find(a => EQ[a.eq].cat === 'armure' && a.cout <= 15 && a.cout <= room - (w?.cout ?? 0));
    if (armure && !fig.equip.some(e => EQ[e.eq]?.cat === 'armure')) fig.equip.push({ eq: armure.eq, cout: armure.cout, gloire: armure.gloire });
  };
  const add = (id: string) => {
    const f = newFig(fid, id);
    const n = count(id); if (n) f.nom = `${f.nom} ${n + 1}`;
    d.figurines.push(f); arm(f, d.budget - totals(d).ducats);
    if (totals(d).ducats > d.budget) { d.figurines.pop(); return false; }
    return true;
  };
  // Chef (et minimums), puis une ÉLITE, puis des troupes.
  for (const [id, u] of units) for (let i = 0; i < (u.min ?? 0); i++) add(id);
  const elites = units.filter(([id, u]) => u.elite && (u.max == null || count(id) < u.max) && !(u.gloire ?? 0)).sort((a, b) => a[1].cout - b[1].cout);
  if (elites[0]) add(elites[0][0]);
  const troops = units.filter(([, u]) => !u.elite && !(u.gloire ?? 0)).sort((a, b) => a[1].cout - b[1].cout);
  let guard = 0;
  while (guard++ < 40 && troops.length) {
    const room = d.budget - totals(d).ducats;
    const cand = troops.filter(([id, u]) => (u.max == null || count(id) < u.max) && u.cout <= room);
    if (!cand.length) break;
    // On alterne : la moins chère le plus souvent, parfois une plus forte.
    const [id] = guard % 3 === 0 && cand.length > 1 ? cand[Math.min(cand.length - 1, 1 + (guard % cand.length))] : cand[0];
    if (!add(id)) break;
  }
  return d;
}

/** Bandes types de toutes les factions et variantes (moteur). */
let starterCache: Warband[] | null = null;
export function starterWarbands(): Warband[] {
  if (starterCache) return starterCache;
  const reg: Registre = { format: 'registre-trench-crusade', bandes: Object.keys(FACTIONS).map(fid => { const d = starterDraft(fid); return { ...d, figurines: d.figurines.map(f => ({ ...f })) }; }) };
  starterCache = fromRegistre(reg).bands;
  return starterCache;
}

/** Convertit un brouillon en bande du moteur. */
export function toWarband(d: Draft): { band?: Warband; warnings: string[] } {
  const r = fromRegistre({ format: 'registre-trench-crusade', bandes: [{ ...d, figurines: d.figurines.map(f => ({ ...f })) }] });
  return { band: r.bands[0], warnings: r.warnings };
}

// ------------------------------------------------------------------- UI
export class Builder {
  d: Draft;
  constructor(private host: HTMLElement, init: Draft | null, private onDone: (saved?: Warband) => void) {
    const fid = init?.faction ?? 'antioche';
    this.d = init ? structuredClone(init) : { id: uid(), nom: 'Nouvelle bande', faction: fid, budget: fac(fid).budget ?? 700, figurines: [] };
    host.addEventListener('click', e => this.click(e));
    host.addEventListener('change', e => this.change(e));
    this.render();
  }

  private factionOptions() {
    const roots = Object.entries(FACTIONS).filter(([, f]) => !f.parent);
    return roots.map(([id, f]) => `<optgroup label="${esc(f.nom)}">${[[id, f] as const, ...Object.entries(FACTIONS).filter(([, v]) => v.parent === id)]
      .map(([vid, v]) => `<option value="${vid}" ${vid === this.d.faction ? 'selected' : ''}>${esc(v.nom)}${v.parent ? ' (variante)' : ''}</option>`).join('')}</optgroup>`).join('');
  }

  render() {
    const d = this.d, f = fac(d.faction), t = totals(d);
    const units = Object.entries(unitsOf(d.faction));
    const count = (id: string, merc = false) => d.figurines.filter(x => x.unite === id && !!x.merc === merc).length;
    const unitRow = (id: string, u: CatUnit, merc = false) => {
      const n = count(id, merc), full = u.max != null && n >= u.max;
      return `<li class="${full ? 'full' : ''}"><div><b>${esc(u.nom)}</b>${u.elite ? ' <em>ÉLITE</em>' : ''}<small>${u.mvt.split('/')[0]} · Tir ${esc(u.tir)} · CàC ${esc(u.cac)} · Arm. ${esc(u.armure)} · ${esc(u.socle)}</small>
        <small class="mots">${esc(u.mots.filter(k => k !== 'ÉLITE').join(', '))}</small></div>
        <span class="price">${u.cout ? `${u.cout} d.` : ''}${u.gloire ? ` ${u.gloire} ☼` : ''}<small>${n}${u.max != null ? '/' + u.max : ''}${u.min ? ` · min ${u.min}` : ''}</small></span>
        <button class="sm" data-addunit="${id}" data-merc="${merc ? 1 : ''}" ${full ? 'disabled' : ''}>+</button></li>`;
    };
    const figCard = (fig: DraftFig, i: number) => {
      const u = unitOf(d.faction, fig); if (!u) return '';
      const allowed = allowedFor(d.faction, fig);
      return `<article class="bfig">
        <header><input value="${esc(fig.nom)}" data-fname="${i}"><span class="price">${t.figs[i].cost} d.${t.figs[i].glory ? ` · ${t.figs[i].glory} ☼` : ''}</span><button class="sm ghost" data-dupe="${i}" title="Dupliquer">⧉</button><button class="sm ghost" data-delfig="${i}" title="Retirer">✕</button></header>
        <small>${esc(u.nom)}${fig.merc ? ' · mercenaire' : ''}${u.equip_txt ? ` — ${esc(u.equip_txt)}` : ''}</small>
        <div class="chips">${fig.equip.map((e, k) => `<span class="chip ${e.inclus ? 'inc' : ''}" title="${esc(EQ[e.eq]?.mots ?? '')}${EQ[e.eq]?.regles ? ' — ' + esc(EQ[e.eq]!.regles) : ''}">${esc(EQ[e.eq]?.nom ?? e.eq)}${e.inclus ? '' : ` <b>${e.cout ?? 0}${e.gloire ? ` +${e.gloire}☼` : ''}</b>`}${e.inclus ? '' : `<button data-deleq="${i},${k}">✕</button>`}</span>`).join('')}</div>
        ${allowed.length ? `<select data-addeq="${i}"><option value="">+ Équipement…</option>${['tir', 'cac', 'grenade', 'armure', 'bouclier', 'materiel', 'special'].map(cat => {
          const list = allowed.filter(a => EQ[a.eq].cat === cat); if (!list.length) return '';
          return `<optgroup label="${{ tir: 'Armes de tir', cac: 'Corps à corps', grenade: 'Grenades', armure: 'Armures', bouclier: 'Boucliers', materiel: 'Matériel', special: 'Spécial' }[cat]}">${list.map(a => `<option value="${a.eq}">${esc(EQ[a.eq].nom)} — ${a.cout ? a.cout + ' d.' : ''}${a.gloire ? ` ${a.gloire}☼` : ''}${a.restr ? ` (${esc(a.restr)})` : ''}</option>`).join('')}</optgroup>`;
        }).join('')}</select>` : ''}
        ${u.options?.length ? `<div class="opts">${u.options.map(o => `<label title="${esc(o.texte)}"><input type="checkbox" data-opt="${i},${o.id}" ${fig.options.includes(o.id) ? 'checked' : ''}> ${esc(o.nom)}${o.cout ? ` (+${o.cout} d.)` : ''}</label>`).join('')}</div>` : ''}
      </article>`;
    };
    this.host.innerHTML = `<div class="builder">
      <h2>Constructeur de bande</h2>
      <div class="bhead">
        <label>Nom <input data-bname value="${esc(d.nom)}"></label>
        <label>Faction <select data-faction>${this.factionOptions()}</select></label>
        <label>Budget <input type="number" data-budget value="${d.budget}" min="100" step="50" style="width:80px"> ducats</label>
      </div>
      <p class="small">${esc(f.alignement ?? '')}${f.differences ? ` · ${esc(f.differences)}` : ''}</p>
      ${f.regles?.length ? `<details class="small"><summary>Règles de faction (${f.regles.length})</summary>${f.regles.map(r => `<p><b>${esc(r.nom)}</b> : ${esc(r.texte)}</p>`).join('')}</details>` : ''}
      <div class="bcols">
        <section class="broster"><h4>Unités</h4><ul>${units.map(([id, u]) => unitRow(id, u)).join('')}</ul>
          <h4>Mercenaires</h4><ul>${mercsFor(d.faction).map(([id, u]) => unitRow(id, u, true)).join('') || '<li class="small">Aucun pour cette faction.</li>'}</ul>
          ${MERC_RULES.length ? `<details class="small"><summary>Règles des mercenaires</summary>${MERC_RULES.map(r => `<p><b>${esc(r.nom)}</b> : ${esc(r.texte)}</p>`).join('')}</details>` : ''}</section>
        <section class="bband"><h4>Ta bande · ${d.figurines.length} figurine${d.figurines.length > 1 ? 's' : ''}</h4>
          ${d.figurines.map(figCard).join('') || '<p class="small">Ajoute des unités avec « + », ou pars d’une bande type.</p>'}</section>
      </div>
      <footer class="bfoot">
        <div class="tot ${t.ducats > d.budget ? 'bad' : ''}"><b>${t.ducats}</b> / ${d.budget} ducats${t.gloire ? ` · ${t.gloire} ☼ gloire` : ''}</div>
        ${t.warnings.length ? `<ul class="warns">${t.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : '<p class="ok small">Bande valide.</p>'}
        <div class="row"><button class="primary" data-bsave>Enregistrer la bande</button><button data-bstarter>Remplir avec une bande type</button>
          <button data-bexport>Exporter (format Registre)</button><button class="ghost" data-bclose>Fermer</button></div>
      </footer></div>`;
  }

  private click(e: Event) {
    const el = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!el) return;
    const d = this.d;
    if (el.dataset.addunit) {
      const merc = !!el.dataset.merc, id = el.dataset.addunit;
      const f = newFig(d.faction, id, merc);
      const n = d.figurines.filter(x => x.unite === id).length; if (n) f.nom = `${f.nom} ${n + 1}`;
      d.figurines.push(f);
    } else if (el.dataset.delfig) d.figurines.splice(+el.dataset.delfig, 1);
    else if (el.dataset.dupe) { const f = structuredClone(d.figurines[+el.dataset.dupe]); f.uid = uid(); f.nom += ' bis'; d.figurines.splice(+el.dataset.dupe + 1, 0, f); }
    else if (el.dataset.deleq) { const [i, k] = el.dataset.deleq.split(',').map(Number); d.figurines[i].equip.splice(k, 1); }
    else if ('bstarter' in el.dataset) { if (d.figurines.length && !confirm('Remplacer la bande par une bande type ?')) return; const s = starterDraft(d.faction, d.budget); d.figurines = s.figurines; }
    else if ('bexport' in el.dataset) {
      const blob = new Blob([JSON.stringify({ format: 'registre-trench-crusade', version: 1, bandes: [d] }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${d.nom.replace(/[^\p{L}\d]+/gu, '_')}.json`; a.click();
      return;
    } else if ('bsave' in el.dataset) {
      const { band, warnings } = toWarband(d);
      if (!band) { alert('Enregistrement impossible : ' + warnings.join(' ')); return; }
      saveDraft(d); saveCustomWarband(band);
      this.onDone(band);
      return;
    } else if ('bclose' in el.dataset) { this.onDone(); return; }
    else return;
    this.render();
  }

  private change(e: Event) {
    const el = e.target as HTMLInputElement | HTMLSelectElement; const d = this.d;
    if ('bname' in el.dataset) d.nom = el.value;
    else if ('budget' in el.dataset) d.budget = Math.max(0, +el.value || 0);
    else if ('faction' in el.dataset) {
      if (d.figurines.length && !confirm('Changer de faction vide la bande. Continuer ?')) { this.render(); return; }
      d.faction = el.value; d.budget = fac(el.value).budget ?? d.budget; d.figurines = [];
    } else if (el.dataset.fname != null) d.figurines[+el.dataset.fname].nom = el.value;
    else if (el.dataset.addeq != null && el.value) {
      const a = armory(d.faction).find(x => x.eq === el.value)!;
      d.figurines[+el.dataset.addeq].equip.push({ eq: a.eq, cout: a.cout, gloire: a.gloire });
    } else if (el.dataset.opt) {
      const [i, o] = el.dataset.opt.split(','); const f = d.figurines[+i];
      f.options = (el as HTMLInputElement).checked ? [...f.options, o] : f.options.filter(x => x !== o);
    } else return;
    this.render();
  }
}
