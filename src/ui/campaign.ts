// ---------------------------------------------------------------------------
// Écrans de la campagne solo : liste et création, tableau de campagne,
// préparation d'une partie (scénario, force déployée), phase de Campagne pas
// à pas (résultat, traumatismes, promotions et expérience, exploration,
// intendance), puis la phase automatique de la bande IA.
// ---------------------------------------------------------------------------

import { FACTIONS, EQ } from '../data/catalogue';
import { SCENARIOS } from '../data/rules';
import { SKILL_TABLES, EXPLORATION, LAST_GAME, XP_CIRCLES, type SkillTableId, type ExploTableId, type Lieu, type ExploOption } from '../data/campaignRules';
import {
  campaigns, saveCampaign, deleteCampaign, campaignOf, newCampaign, nextGame, finished, pending, rollScenario, aiForce,
  forceCost, forceWarband, available, isElite, unitOfFig, outcomeFrom, resultFrom, troopDies, applyTrauma, promote, gainXp,
  rollSkill, learn, SKILL_IDS, exploreDice, rerollsAllowed, exploTotal, exploTablesFor, findLieu, loot, addSurvivor, aiPhase,
  closeGame, bandValue, seuilOf, MECENES, mecenesFor, rootOf, d6, d66, type Campaign, type CampSide, type Result, type CampGame,
} from '../game/campaign';
import { drafts, starterDraft, totals, Builder, type Draft } from './builder';
import { newGame, readSave, store, type GameState, type GroundType, GROUND_LABEL } from '../game/state';
import { generateBattlefield } from '../game/terrain';
import { esc } from './cards';
import type { App } from './app';

const RES_LABEL: Record<Result, string> = { victoire: 'Victoire', defaite: 'Défaite', egalite: 'Égalité' };
const STEPS = ['resultat', 'traumas', 'promotion', 'exploration', 'intendance', 'ia'] as const;
type Step = typeof STEPS[number];
interface PhaseState { done: Step[]; exploits?: Record<string, number>; foeExploits?: number; result?: Result; lines: Record<string, string[]>;
  /** Jets de progression en attente (uid de figurine). */ progress?: string[]; offer?: { uid: string; a: { roll: number; nom: string; texte: string }; b: { roll: number; nom: string; texte: string } };
  explo?: { table: ExploTableId; dice: number[]; rerolls: number; used?: number[]; total?: number; lieu?: Lieu | null; chosen?: string } }
type Game = CampGame & { phase?: PhaseState };

export class CampaignUI {
  constructor(private app: App) {}
  private c: Campaign | null = null;

  private modal(html: string) {
    this.app.modal(`<div class="camp">${html}</div>`);
    document.querySelector('#modal .dialog')!.classList.add('wide');
    const root = document.querySelector<HTMLElement>('#modal .camp')!;
    root.addEventListener('click', e => this.click(e));
    root.addEventListener('change', e => this.change(e));
  }
  private save() { if (this.c) saveCampaign(this.c); }
  private game(): Game | undefined { return this.c ? pending(this.c) as Game | undefined : undefined; }

  // ------------------------------------------------------------ accueil
  hub() {
    this.c = null;
    const list = campaigns().sort((a, b) => b.updated - a.updated);
    const mine = drafts();
    const facOpts = Object.entries(FACTIONS).map(([id, f]) => `<option value="${id}">${esc(f.nom)}${f.parent ? ' (variante)' : ''}</option>`).join('');
    this.modal(`<h2>Campagne solo</h2>
      <p class="small">Les règles de campagne du livre (p. 87-122) : 12 parties, seuil de 700 à 1 800 ducats, scénario tiré au d6. Après chaque partie, la phase de Campagne : traumatismes, promotions, expérience, exploration et intendance. La bande adverse est jouée par l’IA et fait sa propre phase de Campagne toute seule.</p>
      <div class="menu-grid">
        <section><h3>Reprendre</h3>
          ${list.length ? `<ul class="saves">${list.map(c => `<li><button data-copen="${c.id}"><b>${esc(c.nom)}</b><small>${finished(c) ? 'Terminée' : `Partie ${nextGame(c)}/${LAST_GAME}`} · ${esc(c.me.draft.nom)} contre ${esc(c.foe.draft.nom)} · ${c.me.vpc} – ${c.foe.vpc} PV de campagne</small></button><button class="sm ghost" data-cdel="${c.id}" title="Supprimer">✕</button></li>`).join('')}</ul>` : '<p class="small">Aucune campagne.</p>'}
        </section>
        <section><h3>Nouvelle campagne</h3>
          <form id="campNew" class="atk">
            <label>Nom <input name="nom" value="Campagne ${list.length + 1}"></label>
            <label>Ta bande <select name="band">
              ${mine.length ? `<optgroup label="Mes bandes (constructeur)">${mine.map(d => `<option value="d:${d.id}">${esc(d.nom)} — ${esc(FACTIONS[d.faction]?.nom ?? d.faction)} (${totals(d).ducats} d.)</option>`).join('')}</optgroup>` : ''}
              <optgroup label="Bande type à 700 ducats">${Object.entries(FACTIONS).map(([id, f]) => `<option value="t:${id}">${esc(f.nom)}</option>`).join('')}</optgroup></select></label>
            <label>Mécène <select name="mecene"></select></label>
            <label>Bande adverse (IA) <select name="foe">${facOpts}</select></label>
            <p class="small">Ta bande doit valoir 700 ducats au plus : le reste va dans ton Coffre-fort.</p>
            <button class="primary" type="submit">Commencer la campagne</button>
          </form></section></div>`);
    const form = document.querySelector<HTMLFormElement>('#campNew')!;
    const foeSel = form.querySelector<HTMLSelectElement>('[name=foe]')!;
    foeSel.value = 'heretiques';
    const syncMec = () => {
      const v = form.querySelector<HTMLSelectElement>('[name=band]')!.value;
      const fid = v.startsWith('d:') ? mine.find(d => 'd:' + d.id === v)?.faction ?? 'antioche' : v.slice(2);
      const list = mecenesFor(rootOf(fid));
      form.querySelector<HTMLSelectElement>('[name=mecene]')!.innerHTML = (list.length ? list : MECENES).map(m => `<option value="${m.id}">${esc(m.nom)}</option>`).join('');
    };
    form.querySelector('[name=band]')!.addEventListener('change', syncMec); syncMec();
    form.addEventListener('submit', e => {
      e.preventDefault();
      const f = new FormData(form), v = String(f.get('band'));
      const d: Draft | undefined = v.startsWith('d:') ? structuredClone(mine.find(x => 'd:' + x.id === v)!) : starterDraft(v.slice(2), 700);
      if (!d?.figurines.length) { alert('Cette bande est vide.'); return; }
      if (totals(d).ducats > 700 && !confirm(`Ta bande vaut ${totals(d).ducats} ducats, plus que le seuil de 700 : tu ne pourras pas tout déployer à la première partie. Continuer ?`)) return;
      if (v.startsWith('t:')) d.nom = `${FACTIONS[d.faction].nom}`;
      const c = newCampaign(String(f.get('nom')) || 'Campagne', d, String(f.get('mecene')), String(f.get('foe')));
      saveCampaign(c); this.view(c.id);
    });
  }

  // ------------------------------------------------------------ tableau
  view(id: string) {
    const c = campaignOf(id); if (!c) { this.hub(); return; }
    this.c = c;
    const n = nextGame(c), [seuil, force] = seuilOf(n), g = this.game();
    const live = g?.gameId ? (store.g?.id === g.gameId ? store.g : readSave(g.gameId)) : null;
    const mec = (s: CampSide) => MECENES.find(m => m.id === s.mecene)?.nom ?? '—';
    let actions: string;
    if (finished(c)) actions = `<p class="verdict ${c.me.vpc >= c.foe.vpc ? 'good' : 'bad'}">Campagne terminée : ${c.me.vpc} contre ${c.foe.vpc} points de victoire de campagne. ${c.me.vpc > c.foe.vpc ? 'Tu l’emportes !' : c.me.vpc < c.foe.vpc ? 'La bande adverse l’emporte.' : 'Égalité.'}</p>`;
    else if (g?.phase) actions = `<button class="primary" data-cphase>Continuer la phase de Campagne</button>`;
    else if (g?.gameId) actions = `${live ? `<button class="primary" data-cresume>${live.finished ? 'Revoir la partie' : 'Reprendre la partie'}</button>` : '<span class="small">Partie introuvable dans ce navigateur.</span>'}
      <button data-cphase>${live?.finished ? 'Phase de Campagne' : 'Terminer la partie et passer à la phase de Campagne'}</button>
      <button class="ghost" data-ccancel>Annuler cette partie</button>`;
    else actions = `<button class="primary" data-cprep>Préparer la partie ${n}</button>`;
    this.modal(`<div class="chead"><h2>${esc(c.nom)}</h2><button class="sm ghost" data-chub>Toutes les campagnes</button></div>
      <div class="cstats">
        <span><b>Partie ${Math.min(n, LAST_GAME)}</b> / ${LAST_GAME}</span><span>Seuil <b>${seuil}</b> ducats</span><span>Force déployée <b>${force}</b> figurines</span>
        <span>PV de campagne <b>${c.me.vpc}</b> – <b>${c.foe.vpc}</b></span>
      </div>
      ${g && !g.gameId && !g.phase ? '' : g ? `<p class="small">Partie ${g.n} : ${esc(SCENARIOS.find(s => s.id === g.scenario)?.name ?? g.scenario)}${live ? ` · PV ${(live.vp ?? [0, 0]).join(' – ')}${live.finished ? ' · terminée' : ` · tour ${live.turn}`}` : ''}</p>` : ''}
      <div class="row">${actions}</div>
      <div class="cbands">
        ${this.sidePanel(c, c.me, 'Ta bande', mec(c.me), true)}
        ${this.sidePanel(c, c.foe, 'Bande adverse (IA)', mec(c.foe), false)}
      </div>
      ${c.games.some(x => x.report) ? `<details class="small"><summary>Comptes rendus des parties</summary>${c.games.filter(x => x.report).map(x => `<h4>Partie ${x.n} · ${esc(SCENARIOS.find(s => s.id === x.scenario)?.name ?? '')} · ${x.result ? RES_LABEL[x.result] : ''}</h4>${x.report!.map(l => `<p>${esc(l)}</p>`).join('')}`).join('')}</details>` : ''}`);
  }

  private sidePanel(c: Campaign, s: CampSide, title: string, mec: string, mine: boolean) {
    const d = s.draft, t = totals(d);
    const nextXp = (x: number) => XP_CIRCLES.find(k => k > x);
    return `<section class="cband">
      <h3>${title} · ${esc(d.nom)}</h3>
      <p class="small">${esc(FACTIONS[d.faction]?.nom ?? d.faction)} · Mécène : ${esc(mec)} · valeur ${bandValue(d)} ducats</p>
      <p class="small">Coffre-fort <b>${s.coffre}</b> ducats · gloire <b>${s.gloire}</b> ☼${s.credit ? ` · crédit d’armurerie ${s.credit}` : ''}${s.explo.length ? ` · exploration : ${esc(s.explo.join(', '))}` : ''}</p>
      <table class="croster">${d.figurines.map((f, i) => `<tr class="${f.absent ? 'off' : ''}">
        <td><b>${esc(f.nom)}</b>${isElite(d, f) ? ` <em>${f.promu ? 'promue ÉLITE' : 'ÉLITE'}</em>` : ''}${f.absent ? ' <span class="bad">absente</span>' : ''}<div class="small">${esc(unitOfFig(d, f)?.nom ?? f.unite)} · ${f.equip.map(e => esc(EQ[e.eq]?.nom ?? e.eq)).join(', ') || 'sans équipement'}</div>
          ${(f.competences ?? []).length ? `<div class="small comp">${f.competences!.map(k => `<span title="${esc(k.texte)}">${esc(k.nom)}</span>`).join(' · ')}</div>` : ''}
          ${(f.sequelles ?? []).length ? `<div class="small seq">${f.sequelles!.map(esc).join(' · ')}</div>` : ''}</td>
        <td class="num">${isElite(d, f) ? `${f.xp ?? 0} XP${nextXp(f.xp ?? 0) ? `<small>→ ${nextXp(f.xp ?? 0)}</small>` : ''}` : ''}${f.cicatrices ? `<small>${f.cicatrices} cicatrice${f.cicatrices > 1 ? 's' : ''}</small>` : ''}</td>
        <td class="num">${t.figs[i].cost} d.</td></tr>`).join('')}</table>
      ${mine && s.journal.length ? `<details class="small"><summary>Journal de guerre (${s.journal.length})</summary>${s.journal.map(j => `<p>${esc(j)}</p>`).join('')}</details>` : ''}
    </section>`;
  }

  // ------------------------------------------------------------ préparation
  private prep: { scenario: string | null; roll: number; ids: string[]; label: string; force: string[] } | null = null;
  prepare() {
    const c = this.c!; const n = nextGame(c), [seuil, maxN] = seuilOf(n);
    if (!this.prep) {
      const r = rollScenario(c);
      // Force par défaut : les figurines disponibles les plus chères qui tiennent dans le seuil.
      const t = totals(c.me.draft);
      const order = available(c.me).map(f => ({ f, cost: t.figs[c.me.draft.figurines.indexOf(f)].cost })).sort((a, b) => Number(isElite(c.me.draft, b.f)) - Number(isElite(c.me.draft, a.f)) || b.cost - a.cost);
      const force: string[] = []; let sum = 0;
      for (const x of order) if (force.length < maxN && sum + x.cost <= seuil) { force.push(x.f.uid); sum += x.cost; }
      this.prep = { scenario: r.pick, roll: r.roll, ids: r.ids, label: r.label, force };
    }
    const p = this.prep, cost = forceCost(c.me, p.force), d = c.me.draft, t = totals(d);
    const over = cost > seuil || p.force.length > maxN;
    this.modal(`<h2>Partie ${n} · préparation</h2>
      <h4>Scénario</h4>
      <p>${esc(p.label)}${p.roll ? ` · d6 : <b>${p.roll}</b>` : ''}${p.roll === 6 ? ' → tu choisis (tu as joué le moins de parties)' : ''}</p>
      <label>Scénario <select data-cscen>${p.ids.map(id => { const s = SCENARIOS.find(x => x.id === id)!; return `<option value="${id}" ${p.scenario === id ? 'selected' : ''}>${s.num} · ${esc(s.name)} (p. ${s.page})</option>`; }).join('')}</select></label>
      <p class="small">${esc(SCENARIOS.find(s => s.id === (p.scenario ?? p.ids[0]))?.summary ?? '')}</p>
      <h4>Ta force · ${p.force.length}/${maxN} figurines · <span class="${over ? 'bad' : ''}">${cost}/${seuil} ducats</span></h4>
      <p class="small">Les figurines laissées de côté restent sur le banc de touche : elles ne gagnent pas d’expérience.</p>
      <div class="cforce">${d.figurines.map((f, i) => `<label class="${f.absent ? 'off' : ''}"><input type="checkbox" data-cforce="${f.uid}" ${p.force.includes(f.uid) ? 'checked' : ''} ${f.absent ? 'disabled' : ''}> ${esc(f.nom)} <small>${esc(unitOfFig(d, f)?.nom ?? '')}${isElite(d, f) ? ' · ÉLITE' : ''} · ${t.figs[i].cost} d.${f.absent ? ' · absente (blessure)' : ''}</small></label>`).join('')}</div>
      <h4>Table</h4>
      <div class="row"><label>Décors <select data-cdec><option value="nomansland">No Man’s Land</option><option value="tranchees">Lignes de tranchées</option><option value="vide">Table vide</option></select></label>
        <label>Sol <select data-csol>${(Object.keys(GROUND_LABEL) as GroundType[]).map(k => `<option value="${k}">${GROUND_LABEL[k]}</option>`).join('')}</select></label></div>
      <p class="small">La bande adverse déploie ses meilleures figurines dans le même seuil (${aiForce(c).length} figurines, ${forceCost(c.foe, aiForce(c))} ducats).</p>
      <div class="row"><button class="primary" data-claunch ${over || !p.force.length ? 'disabled' : ''}>Lancer la partie</button><button class="ghost" data-cback>Retour</button></div>`);
  }

  private launch() {
    const c = this.c!, p = this.prep!; const n = nextGame(c);
    const scen = p.scenario ?? p.ids[0];
    const foeForce = aiForce(c);
    // Traitement coûteux : 10 ducats par figurine concernée, avant le déploiement.
    const cost = c.me.draft.figurines.filter(f => p.force.includes(f.uid) && (f.sequelles ?? []).includes('Traitement coûteux')).length * 10;
    c.me.coffre -= cost;
    const g = newGame(forceWarband(c, 'me', p.force), forceWarband(c, 'foe', foeForce), scen, 'automa');
    g.name = `${c.nom} · partie ${n}`;
    g.campaign = { id: c.id, n };
    const dec = (document.querySelector<HTMLSelectElement>('[data-cdec]')?.value ?? 'nomansland');
    g.ground = (document.querySelector<HTMLSelectElement>('[data-csol]')?.value as GroundType) || 'boue';
    if (dec !== 'vide') g.terrain = generateBattlefield(dec as 'nomansland', SCENARIOS.find(x => x.id === scen)?.deploy ?? 6, g.objectives);
    c.games = c.games.filter(x => x.n !== n);
    c.games.push({ n, scenario: scen, gameId: g.id, force: p.force, foeForce });
    this.save(); this.prep = null;
    this.app.board.viewFrom(0);
    this.app.open(g);
    this.app.showGoal();
    if (cost) this.app.toast(`Traitement coûteux : ${cost} ducats retirés du Coffre-fort.`);
  }

  // ------------------------------------------------------- phase de Campagne
  /** Partie de campagne terminée : ouvre la phase de Campagne (depuis la table). */
  openPhaseFor(g: GameState) { if (!g.campaign) return; const c = campaignOf(g.campaign.id); if (!c) return; this.c = c; this.phase(); }

  phase() {
    const c = this.c!, gm = this.game(); if (!gm) { this.view(c.id); return; }
    const live = gm.gameId ? (store.g?.id === gm.gameId ? store.g : readSave(gm.gameId)) : null;
    if (!gm.phase) { gm.phase = { done: [], lines: {}, result: live ? resultFrom((live.vp ?? [0, 0]) as [number, number]) : 'egalite', exploits: {}, foeExploits: 0 }; this.save(); }
    const ph = gm.phase, done = (s: Step) => ph.done.includes(s);
    const cur = STEPS.find(s => !done(s));
    const me = c.me, d = me.draft;
    const playedFigs = d.figurines.filter(f => gm.force?.includes(f.uid));
    const sec = (s: Step, title: string, body: string) => `<section class="cstep ${done(s) ? 'done' : cur === s ? 'cur' : 'todo'}"><h4>${done(s) ? '✓ ' : ''}${title}</h4>${(ph.lines[s] ?? []).map(l => `<p class="roll">${esc(l)}</p>`).join('')}${cur === s ? body : ''}</section>`;
    const ooa = live ? outcomeFrom(live, 0).ooa : [];
    const html = [
      sec('resultat', 'Résultat et Exploits glorieux', `
        <p class="small">${live ? `Points de victoire : ${(live.vp ?? [0, 0]).join(' – ')}. ` : ''}Chaque Exploit glorieux donne 1 gloire, 1 dé de promotion et 1 point d’expérience de plus à l’ÉLITE qui l’a accompli.</p>
        <label>Résultat <select data-cres>${(['victoire', 'egalite', 'defaite'] as Result[]).map(r => `<option value="${r}" ${ph.result === r ? 'selected' : ''}>${RES_LABEL[r]}</option>`).join('')}</select></label>
        <div class="cforce">${playedFigs.map(f => `<label>${esc(f.nom)} <input type="number" min="0" max="5" value="${ph.exploits?.[f.uid] ?? 0}" data-cexp="${f.uid}" style="width:50px"> exploit(s)${ooa.includes(f.uid) ? ' <small class="bad">Hors de combat</small>' : ''}</label>`).join('')}</div>
        <label>Exploits de la bande adverse <input type="number" min="0" max="10" value="${ph.foeExploits ?? 0}" data-cfoeexp style="width:50px"></label>
        <div class="row"><button class="primary" data-cstep="resultat">Valider</button></div>`),
      sec('traumas', 'Traumatismes', `<p class="small">${ooa.length ? `${ooa.length} figurine(s) Hors de combat : jet de survie (d6) pour les troupes, d66 sur la table des traumatismes pour les ÉLITES.` : 'Aucune figurine Hors de combat.'}</p>
        <div class="row"><button class="primary" data-cstep="traumas">${ooa.length ? 'Lancer les dés' : 'Continuer'}</button></div>`),
      sec('promotion', 'Promotions et expérience', ph.offer ? this.offerHtml(ph) : ph.progress?.length ? this.progressHtml(ph) : `<div class="row"><button class="primary" data-cstep="promotion">Lancer les promotions et noter l’expérience</button></div>`),
      sec('exploration', 'Exploration', this.exploHtml(ph)),
      sec('intendance', 'Intendance', `<p class="small">Recrute, achète et revends avec ton Coffre-fort (${me.coffre} ducats${me.credit ? `, crédit d’armurerie ${me.credit}` : ''}, ${me.gloire} gloire).</p>
        <div class="row"><button class="primary" data-cinten>Ouvrir l’Intendance</button><button data-cstep="intendance">Passer</button></div>`),
      sec('ia', 'Phase de Campagne de la bande adverse', `<div class="row"><button class="primary" data-cstep="ia">La jouer et terminer la partie ${gm.n}</button></div>`),
    ].join('');
    this.modal(`<h2>Partie ${gm.n} · phase de Campagne</h2><div class="cphase">${html}</div><div class="row"><button class="ghost" data-cview>Retour au tableau de campagne</button></div>`);
  }

  private progressHtml(ph: PhaseState) {
    const f = this.c!.me.draft.figurines.find(x => x.uid === ph.progress![0]);
    if (!f) { ph.progress!.shift(); return ''; }
    return `<p><b>${esc(f.nom)}</b> a droit à un jet de progression (${ph.progress!.length} en attente). Choisis deux tables :</p>
      <div class="row"><select data-ctab="a">${SKILL_IDS.map((k, i) => `<option value="${k}" ${i === 0 ? 'selected' : ''}>${SKILL_TABLES[k].nom}</option>`).join('')}</select>
      <select data-ctab="b">${SKILL_IDS.map((k, i) => `<option value="${k}" ${i === 1 ? 'selected' : ''}>${SKILL_TABLES[k].nom}</option>`).join('')}</select>
      <button class="primary" data-cprog>Lancer 2d6 sur chaque table</button></div>`;
  }
  private offerHtml(ph: PhaseState) {
    const o = ph.offer!, f = this.c!.me.draft.figurines.find(x => x.uid === o.uid)!;
    return `<p><b>${esc(f.nom)}</b> : choisis une compétence.</p><div class="row">
      ${(['a', 'b'] as const).map(k => `<button class="skill" data-cpick="${k}"><b>${esc(o[k].nom)}</b> <small>(2d6 : ${o[k].roll})</small><br><small>${esc(o[k].texte)}</small></button>`).join('')}</div>`;
  }
  private exploHtml(ph: PhaseState) {
    const c = this.c!, me = c.me, gm = this.game()!;
    const tables = exploTablesFor(c);
    const ex = ph.explo;
    if (!ex) return `<p class="small">${tables.length > 1 ? 'Choisis la table avant le jet.' : `Table des ${EXPLORATION[tables[0]].nom.toLowerCase()}.`}</p>
      <div class="row">${tables.length > 1 ? `<select data-ctable>${tables.map(t => `<option value="${t}">${EXPLORATION[t].nom}</option>`).join('')}</select>` : ''}<button class="primary" data-cxroll>Lancer les dés d’exploration</button></div>`;
    if (ex.total == null) {
      const left = rerollsAllowed(me, ph.result === 'victoire') - ex.rerolls;
      return `<p>Dés : ${ex.dice.map((v, i) => `<button class="die" data-cxre="${i}" ${left > 0 && !(ex.used ?? []).includes(i) ? '' : 'disabled'} title="Relancer ce dé">${v}</button>`).join(' ')} = <b>${exploTotal(me, ex.dice)}</b></p>
        <p class="small">${left > 0 ? `Clique un dé pour le relancer : ${left} relance${left > 1 ? 's' : ''} (1 gratuite${ph.result === 'victoire' ? ', +1 pour la victoire' : ''}${me.explo.includes('Relance') ? ', +1 par compétence Relance' : ''} ; jamais deux fois le même dé).` : 'Plus de relance.'}</p>
        <div class="row"><button class="primary" data-cxok>Garder ce résultat</button></div>`;
    }
    const l = ex.lieu;
    if (l && !ex.chosen) return `<p class="callout"><b>${ex.total} · ${esc(l.nom)}</b> — ${esc(l.texte)}</p><p class="small">Butin : ${loot(me, ex.total)} ducats (déjà ajouté). Choisis une option :</p>
      <div class="row">${l.options.map((o, i) => `<button class="skill" data-cxopt="${i}"><b>${esc(o.nom)}</b><br><small>${esc(o.texte)}</small></button>`).join('')}</div>`;
    void gm;
    return `<div class="row"><button class="primary" data-cstep="exploration">Continuer</button></div>`;
  }

  /** Applique l'option choisie d'un lieu ; ce qui ne peut pas l'être automatiquement va au Journal de guerre. */
  private applyOption(s: CampSide, l: Lieu, o: ExploOption): string {
    const parts: string[] = [];
    if (o.ducats) { s.coffre += o.ducats; parts.push(`+${o.ducats} ducats`); }
    if (o.gloire != null) {
      const v = o.gloire === 'd4' ? 1 + Math.floor(Math.random() * 4) : o.gloire === '3+d3' ? 3 + 1 + Math.floor(Math.random() * 3) : o.gloire === '6d6x10' ? 0 : o.gloire;
      if (o.gloire === '6d6x10') { const t = Array.from({ length: 6 }, d6).reduce((a, b) => a + b, 0) * 10; s.coffre += t; parts.push(`+${t} ducats`); }
      else { s.gloire += v; parts.push(`+${v} gloire`); }
    }
    if (o.armurerie) { s.credit += o.armurerie; parts.push(`crédit d’armurerie de ${o.armurerie} ducats pour l’Intendance`); }
    if (o.competence) { s.explo.push(o.competence); parts.push(`compétence d’exploration ${o.competence}`); }
    if (o.recrue) { const u = addSurvivor(s); parts.push(u ? `${u} ajouté à la bande` : 'pas de recrue pour cette faction'); }
    if (o.pot) { s.pot = true; s.coffre += 10; parts.push('+10 ducats de butin à chaque exploration'); }
    const auto = parts.length > 0;
    if (!auto) s.journal.push(`Partie ${nextGame(this.c!)} · ${l.nom} — ${o.nom} : ${o.texte}`);
    return `${l.nom} — ${o.nom} : ${auto ? parts.join(', ') : `${o.texte} (noté au Journal de guerre, à appliquer toi-même)`}.`;
  }

  private runStep(step: Step) {
    const c = this.c!, gm = this.game()!, ph = gm.phase!, me = c.me, d = me.draft;
    const live = gm.gameId ? (store.g?.id === gm.gameId ? store.g : readSave(gm.gameId)) : null;
    const lines: string[] = [];
    const exploitsOf = (uid: string) => ph.exploits?.[uid] ?? 0;
    const totalExp = Object.values(ph.exploits ?? {}).reduce((a, b) => a + b, 0);
    switch (step) {
      case 'resultat':
        // Les blessés qui ont manqué cette partie sont de retour.
        d.figurines.forEach(f => { f.absent = false; });
        me.gloire += totalExp; c.foe.gloire += ph.foeExploits ?? 0;
        lines.push(`${RES_LABEL[ph.result!]}. Exploits glorieux : ${totalExp} (+${totalExp} gloire) ; bande adverse : ${ph.foeExploits ?? 0}.`);
        break;
      case 'traumas': {
        const ooa = live ? outcomeFrom(live, 0).ooa : [];
        for (const id of ooa) {
          const f = d.figurines.find(x => x.uid === id); if (!f) continue;
          if (!isElite(d, f)) { const r = d6(); if (troopDies(r)) { d.figurines = d.figurines.filter(x => x !== f); lines.push(`${f.nom} : ${r}, morte ou trop gravement blessée.`); } else lines.push(`${f.nom} : ${r}, survit.`); }
          else lines.push(applyTrauma(me, f, d66(), c.foe.draft.nom));
        }
        if (!lines.length) lines.push('Personne à soigner.');
        break;
      }
      case 'promotion': {
        lines.push(...promote(me, totalExp));
        const prog: string[] = [];
        // Récits de guerre : +1 point d'expérience aux autres ÉLITES.
        const tales = d.figurines.some(f => (f.competences ?? []).some(k => k.nom === 'Récits de guerre'));
        for (const f of d.figurines) if (isElite(d, f) && gm.force?.includes(f.uid)) {
          const gain = 1 + (exploitsOf(f.uid) > 0 ? 1 : 0) + (tales && !(f.competences ?? []).some(k => k.nom === 'Récits de guerre') ? 1 : 0);
          const rolls = gainXp(f, gain);
          lines.push(`${f.nom} : +${gain} XP (${f.xp})${rolls ? ` → ${rolls} jet${rolls > 1 ? 's' : ''} de progression` : ''}.`);
          for (let k = 0; k < rolls; k++) prog.push(f.uid);
        }
        ph.progress = prog;
        if (prog.length) { ph.lines[step] = [...(ph.lines[step] ?? []), ...lines]; this.save(); this.phase(); return; }
        break;
      }
      case 'exploration': break;
      case 'intendance': lines.push('Intendance passée.'); break;
      case 'ia': {
        const foeOut = live ? outcomeFrom(live, 1) : { ooa: [], played: gm.foeForce ?? [] };
        // Exploits adverses répartis au hasard entre ses figurines présentes.
        const ex: Record<string, number> = {};
        for (let k = 0; k < (ph.foeExploits ?? 0); k++) { const p = foeOut.played[Math.floor(Math.random() * foeOut.played.length)]; if (p) ex[p] = (ex[p] ?? 0) + 1; }
        const res: Result = ph.result === 'victoire' ? 'defaite' : ph.result === 'defaite' ? 'victoire' : 'egalite';
        lines.push(...aiPhase(c, { ...foeOut, exploits: ex, result: res }));
        gm.result = ph.result; gm.vp = (live?.vp ?? [0, 0]) as [number, number];
        gm.report = Object.values(ph.lines).flat().concat(lines);
        closeGame(c, ph.result!);
        delete gm.phase;
        this.save();
        this.app.toast(`Partie ${gm.n} terminée : ${RES_LABEL[gm.result!]}. ${finished(c) ? 'Fin de la campagne !' : `Prochaine : partie ${gm.n + 1}.`}`, true);
        this.view(c.id);
        return;
      }
    }
    ph.lines[step] = [...(ph.lines[step] ?? []), ...lines];
    if (!ph.done.includes(step)) ph.done.push(step);
    this.save(); this.phase();
  }

  private intendance() {
    const c = this.c!, me = c.me;
    this.app.modal('<div id="bld"></div>');
    document.querySelector('#modal .dialog')!.classList.add('wide');
    new Builder(document.querySelector<HTMLElement>('#bld')!, me.draft, () => this.phase(), {
      coffre: me.coffre, credit: me.credit, gloire: me.gloire, title: `Intendance · ${me.draft.nom}`,
      onSave: (d, left) => {
        me.draft = d; me.coffre = left.coffre; me.credit = left.credit; me.gloire = left.gloire;
        const ph = this.game()!.phase!;
        ph.lines.intendance = [`Intendance : valeur de la bande ${bandValue(d)} ducats, Coffre-fort ${me.coffre} ducats.`];
        if (!ph.done.includes('intendance')) ph.done.push('intendance');
        this.save(); this.phase();
      },
      onCancel: () => this.phase(),
    });
  }

  // ------------------------------------------------------------ événements
  private click(e: Event) {
    const el = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!el) return;
    const ds = el.dataset, c = this.c;
    if (ds.copen) { this.view(ds.copen); return; }
    if (ds.cdel) { if (confirm('Supprimer cette campagne ?')) { deleteCampaign(ds.cdel); this.hub(); } return; }
    if ('chub' in ds) { this.hub(); return; }
    if (!c) return;
    if ('cview' in ds || 'cback' in ds) { this.prep = null; this.view(c.id); return; }
    if ('cprep' in ds) { this.prepare(); return; }
    if ('claunch' in ds) { this.launch(); return; }
    if ('cresume' in ds) { const g = this.game(); const s = g?.gameId ? readSave(g.gameId) : null; if (s) this.app.open(s); return; }
    if ('ccancel' in ds) { if (confirm('Annuler cette partie ? Elle ne compte pas, tu pourras la rejouer.')) { c.games = c.games.filter(x => x.n !== nextGame(c)); this.save(); this.view(c.id); } return; }
    if ('cphase' in ds) { this.phase(); return; }
    if ('cinten' in ds) { this.intendance(); return; }
    if (ds.cstep) { this.runStep(ds.cstep as Step); return; }
    const ph = this.game()?.phase;
    if (!ph) return;
    if ('cprog' in ds) {
      const uidF = ph.progress![0], f = c.me.draft.figurines.find(x => x.uid === uidF)!;
      const ta = (document.querySelector<HTMLSelectElement>('[data-ctab=a]')!.value) as SkillTableId, tb = (document.querySelector<HTMLSelectElement>('[data-ctab=b]')!.value) as SkillTableId;
      const a = rollSkill(ta, f, c.me.mecene), b = rollSkill(tb, f, c.me.mecene);
      ph.offer = { uid: uidF, a: { roll: a.roll, ...a.skill }, b: { roll: b.roll, ...b.skill } };
      this.save(); this.phase(); return;
    }
    if (ds.cpick) {
      const o = ph.offer!, f = c.me.draft.figurines.find(x => x.uid === o.uid)!, sk = o[ds.cpick as 'a' | 'b'];
      learn(f, { nom: sk.nom, texte: sk.texte });
      ph.lines.promotion = [...(ph.lines.promotion ?? []), `${f.nom} apprend « ${sk.nom} ».`];
      ph.offer = undefined; ph.progress!.shift();
      if (!ph.progress!.length && !ph.done.includes('promotion')) ph.done.push('promotion');
      this.save(); this.phase(); return;
    }
    if ('cxroll' in ds) {
      const table = (document.querySelector<HTMLSelectElement>('[data-ctable]')?.value ?? exploTablesFor(c)[0]) as ExploTableId;
      ph.explo = { table, dice: exploreDice(c, c.me), rerolls: 0 };
      this.save(); this.phase(); return;
    }
    if (ds.cxre != null && ph.explo && !(ph.explo.used ?? []).includes(+ds.cxre)) { ph.explo.dice[+ds.cxre] = d6(); ph.explo.rerolls++; ph.explo.used = [...(ph.explo.used ?? []), +ds.cxre]; this.save(); this.phase(); return; }
    if ('cxok' in ds && ph.explo) {
      const ex = ph.explo; ex.total = exploTotal(c.me, ex.dice);
      ex.lieu = findLieu(c.me, ex.table, ex.total);
      const gain = loot(c.me, ex.total); c.me.coffre += gain;
      const already = !ex.lieu && EXPLORATION[ex.table].lieux.some(l => l.res === ex.total);
      ph.lines.exploration = [`${ex.dice.join(' + ')} = ${ex.total} (${EXPLORATION[ex.table].nom.toLowerCase()}) : ${ex.lieu ? ex.lieu.nom : already ? 'lieu déjà découvert, pillé' : 'rien de particulier'}. Butin : +${gain} ducats.`];
      if (ex.lieu) c.me.lieux.push(ex.lieu.nom);
      else if (!ph.done.includes('exploration')) ph.done.push('exploration');
      this.save(); this.phase(); return;
    }
    if (ds.cxopt != null && ph.explo?.lieu) {
      const l = ph.explo.lieu, o = l.options[+ds.cxopt];
      ph.explo.chosen = o.nom;
      ph.lines.exploration = [...(ph.lines.exploration ?? []), this.applyOption(c.me, l, o)];
      if (!ph.done.includes('exploration')) ph.done.push('exploration');
      this.save(); this.phase(); return;
    }
  }

  private change(e: Event) {
    const el = e.target as HTMLInputElement | HTMLSelectElement; const c = this.c; if (!c) return;
    if (el.dataset.cforce && this.prep) {
      const id = el.dataset.cforce; const on = (el as HTMLInputElement).checked;
      this.prep.force = on ? [...this.prep.force, id] : this.prep.force.filter(x => x !== id);
      this.prepare(); return;
    }
    if ('cscen' in el.dataset && this.prep) { this.prep.scenario = el.value; this.prepare(); return; }
    const ph = this.game()?.phase; if (!ph) return;
    if ('cres' in el.dataset) { ph.result = el.value as Result; this.save(); }
    else if (el.dataset.cexp) { ph.exploits = { ...ph.exploits, [el.dataset.cexp]: Math.max(0, +el.value || 0) }; this.save(); }
    else if ('cfoeexp' in el.dataset) { ph.foeExploits = Math.max(0, +el.value || 0); this.save(); }
  }
}
