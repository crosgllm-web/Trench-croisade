import type { GameState, MiniState, Control, Phase } from '../game/state';
import { store, newGame, profileOf, listSaves, readSave, deleteSave, currentSaveId, customWarbands, saveCustomWarband,
  deleteCustomWarband, validateWarband, uid, TABLE_SIZE } from '../game/state';
import { EXAMPLE_WARBANDS, TEST_WARBANDS } from '../data/warbands';
import { isRegistre, fromRegistre } from '../data/registre';
import { SCENARIOS, AUTOMA, guessProfile, type TreeNode, type AutomaProfile } from '../data/rules';
import { rollDice, d6, outcomeOf, outcomeLabel, injuryLabel, diceText, resolveAttack, applyInjury, type AttackOptions } from '../game/dice';
import { Board, edgeDist, fmtIn } from '../three/board';
import { putModel, deleteModel, listModelKeys, invalidateModel } from '../three/figures';
import { unitCard, esc } from './cards';
import type { Warband } from '../data/types';

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => Array.from(r.querySelectorAll(s)) as T[];

const PHASES: Record<Phase, string> = { deploiement: 'Déploiement', initiative: 'Initiative', activation: 'Activation', moral: 'Moral' };

export class App {
  board: Board;
  listSide: 0 | 1 = 0;
  rightTab: 'carte' | 'des' | 'journal' | 'automa' = 'carte';
  pending: { attacker: string; weapon: number } | null = null;
  automa = { prof: null as AutomaProfile | null, actPath: [] as boolean[], profPath: [] as boolean[] };

  constructor() {
    document.body.innerHTML = LAYOUT;
    this.board = new Board($('#viewport'), {
      select: uid => this.select(uid),
      hover: uid => this.hoverPreview(uid),
      moved: (uid, x, z, rot, dist) => this.onMoved(uid, x, z, rot, dist),
      objectiveMoved: (id, x, z) => store.commit(g => { const o = g.objectives.find(q => q.id === id); if (o) { o.x = x; o.z = z; } }),
      target: uid => this.onTarget(uid),
      cancelTool: () => this.cancelTarget(),
    });
    store.subscribe(g => this.render(g));
    this.bind();
    listModelKeys().then(keys => { keys.forEach(k => this.board.modelKeys.add(k)); if (store.g) this.board.sync(store.g); }).catch(() => {});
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
    const sc = SCENARIOS.find(s => s.id === g.scenarioId)!;
    $('#gameName').textContent = g.name;
    $('#scenario').textContent = `${sc.num !== '—' ? sc.num + ' · ' : ''}${sc.name}${sc.page ? ` (p. ${sc.page})` : ''}`;
    $('#scenario').title = sc.summary ?? '';
    $('#turn').textContent = String(g.turn);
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

  renderRight(g: GameState) {
    $$('.rtab').forEach(b => b.classList.toggle('on', b.dataset.tab === this.rightTab));
    $<HTMLButtonElement>('.rtab[data-tab=automa]').hidden = !g.sides.some(s => s.control === 'automa');
    const body = $('#rightBody');
    if (this.rightTab === 'carte') {
      const m = g.minis.find(x => x.uid === this.board.selected);
      body.innerHTML = m ? unitCard(g, m, true) + this.engagementInfo(g, m)
        : `<div class="empty"><p>Clique sur une figurine (ou dans la liste) pour afficher sa carte.</p>${HELP}</div>`;
    } else if (this.rightTab === 'journal') {
      body.innerHTML = `<ol class="log">${g.log.slice().reverse().map(e => `<li class="${e.kind ?? ''}"><span>T${e.turn}</span>${esc(e.text).replace(/\n/g, '<br>')}</li>`).join('')}</ol>`;
    } else if (this.rightTab === 'des') {
      body.innerHTML = DICE_PANEL;
    } else {
      body.innerHTML = this.automaPanel(g);
    }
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

  onMoved(uid: string, x: number, z: number, rot: number, dist: number) {
    store.commit(g => {
      const m = g.minis.find(q => q.uid === uid)!;
      m.x = x; m.z = z; m.rot = rot;
    }, dist > 0.05 && store.g ? `${profileOf(store.g, store.g.minis.find(q => q.uid === uid)!).name} se déplace de ${fmtIn(dist)}.` : undefined);
  }

  // ------------------------------------------------------------------ attaques
  startAttack(weapon: number) {
    if (!this.board.selected) return;
    this.pending = { attacker: this.board.selected, weapon };
    this.board.setTool('target');
    this.toast('Clique sur la cible (Échap pour annuler).');
    this.setToolButtons();
  }
  cancelTarget() {
    this.pending = null;
    this.board.setTool('select');
    this.setToolButtons();
  }

  onTarget(tuid: string) {
    const g = store.g; if (!g || !this.pending) return;
    const att = g.minis.find(m => m.uid === this.pending!.attacker)!;
    const tgt = g.minis.find(m => m.uid === tuid)!;
    const w = profileOf(g, att).weapons[this.pending.weapon];
    const weaponIdx = this.pending.weapon;
    this.cancelTarget();
    if (tgt.uid === att.uid) return;
    const d = edgeDist(g, att, tgt);
    const pt = profileOf(g, tgt);
    const warn: string[] = [];
    if (w.kind === 'cac' && d > 1) warn.push(`Cible à ${fmtIn(d)} : il faut être à 1” ou moins pour combattre.`);
    if (w.kind !== 'cac' && w.range && d > w.range) warn.push(`Hors de portée (${fmtIn(d)} pour ${w.range}”).`);
    if (w.kind !== 'cac' && g.minis.some(o => o.side !== att.side && !o.ooa && edgeDist(g, att, o) <= 1) && !(w.keywords ?? []).some(k => /PISTOLET/.test(k))) warn.push('Le tireur est à 1” d’un ennemi.');
    const long = w.kind !== 'cac' && !!w.range && d > w.range / 2;
    this.modal(`
      <h2>${w.kind === 'cac' ? 'Corps à corps' : 'Tir'} : ${esc(profileOf(g, att).name)} → ${esc(pt.name)}</h2>
      <p class="small">${esc(w.name)} · distance ${fmtIn(d)}${w.range ? ` · portée ${w.range}” (courte ≤ ${w.range / 2}”)` : ''} · armure de la cible −${pt.armour}</p>
      ${warn.map(x => `<p class="warn">${esc(x)}</p>`).join('')}
      <form id="atk" class="atk">
        <label><input type="checkbox" name="cover"> Cible à couvert (−1 DÉ)</label>
        ${w.kind !== 'cac' ? `<label><input type="checkbox" name="longRange" ${long ? 'checked' : ''}> Portée longue (−1 DÉ)</label>
        <label><input type="checkbox" name="height"> Tireur 3” ou plus au-dessus (+1 DÉ)</label>` :
        `<label><input type="checkbox" name="height"> Charge plongeante réussie (+1 DÉ)</label>
        <label><input type="checkbox" name="secondary"> Arme secondaire (−1 DÉ)</label>
        <label><input type="checkbox" name="justCharged"> L’attaquant vient de charger (BLOCAGE)</label>`}
        <label>Autres DÉS (capacités, etc.) <input type="number" name="extraDice" value="0" min="-5" max="5"></label>
        <label>MARQUEURS SANG de la cible dépensés (+1 DÉ BLESSURE chacun, max ${tgt.blood}) <input type="number" name="spendBlood" value="${Math.min(tgt.blood, 6)}" min="0" max="${tgt.blood}"></label>
        <label>BÉNÉDICTIONS de la cible dépensées (−1 DÉ BLESSURE chacune, max ${tgt.blessing}) <input type="number" name="spendBlessing" value="${tgt.blessing ? 1 : 0}" min="0" max="${tgt.blessing}"></label>
        <label><input type="checkbox" name="massacre" ${tgt.blood >= (tgt.down ? 3 : 6) ? '' : 'disabled'}> Jet de massacre (coûte ${tgt.down ? 3 : 6} SANG, 3d6)</label>
        <div class="row"><button class="primary" type="submit">Lancer</button><button type="button" data-close>Annuler</button></div>
      </form>`);
    $('#atk').addEventListener('submit', e => {
      e.preventDefault();
      const f = new FormData(e.target as HTMLFormElement);
      const o: AttackOptions = {
        cover: f.has('cover'), longRange: f.has('longRange'), height: f.has('height'), secondary: f.has('secondary'),
        justCharged: f.has('justCharged'), extraDice: +(f.get('extraDice') ?? 0),
        spendBlood: Math.min(tgt.blood, +(f.get('spendBlood') ?? 0)), spendBlessing: Math.min(tgt.blessing, +(f.get('spendBlessing') ?? 0)),
        massacre: f.has('massacre'),
      };
      if (o.massacre) o.spendBlood = Math.max(0, o.spendBlood - (tgt.down ? 3 : 6));
      const r = resolveAttack(g, att, w, tgt, o);
      const spentBlood = o.massacre ? (tgt.down ? 3 : 6) + o.spendBlood : o.spendBlood;
      const title = `${profileOf(g, att).name} ${w.kind === 'cac' ? 'attaque' : 'tire sur'} ${pt.name} (${w.name})`;
      store.commit(gg => {
        const t = gg.minis.find(m => m.uid === tgt.uid)!;
        if (r.effect) applyInjury(gg, t, r, spentBlood, o.spendBlessing);
      }, { t: Date.now(), turn: g.turn, kind: 'combat', text: `${title}\n${r.lines.join('\n')}` });
      this.modal(`<h2>${esc(title)}</h2>${r.lines.map(l => `<p class="roll">${esc(l)}</p>`).join('')}
        <p class="verdict ${r.effect === 'hdc' ? 'bad' : r.effect ? 'mid' : 'good'}">${r.effect ? esc(injuryLabel(r.injuryTotal!)) : esc(outcomeLabel[r.outcome])}</p>
        <p class="small">Le résultat est appliqué à la cible. Ctrl+Z pour annuler.</p>
        <div class="row"><button class="primary" data-close>OK</button><button data-again="${att.uid},${weaponIdx}">Nouvelle attaque</button></div>`);
    });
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
    return `<div class="automa">
      ${sc?.automaTarget ? `<p class="callout"><b>L’automa vise :</b> ${esc(sc.automaTarget)}</p>` : ''}
      <h4>1 · Qui s’active ?</h4>${tree(AUTOMA.ACTIVATION, this.automa.actPath, 'act')}
      <h4>2 · Que fait-elle ? ${sel ? `<span class="small">(${esc(profileOf(g, sel).name)})</span>` : ''}</h4>
      <div class="row">${(Object.keys(AUTOMA.PROFILS) as AutomaProfile[]).map(k => `<button class="sm ${this.automa.prof === k ? 'on' : ''}" data-prof="${k}">${AUTOMA.PROFILS[k].nom}</button>`).join('')}</div>
      <ul class="small"><li>Une capacité utile maintenant ? Elle l’utilise d’abord.</li><li>À terre ? Elle se relève (moitié du Mouvement), puis suit l’arbre.</li></ul>
      ${this.automa.prof ? tree(AUTOMA.PROFILS[this.automa.prof].arbre, this.automa.profPath, 'prof') : '<p class="small">Choisis le profil de la figurine activée.</p>'}
      <p class="small">Un doute : l’option la pire pour toi. Aucune n’est pire : un dé.</p>
    </div>`;
  }

  // ------------------------------------------------------------------ tour
  initiative() {
    const g = store.g!;
    const up = [0, 1].map(s => g.minis.filter(m => m.side === s && !m.ooa && !m.down).length);
    let who: 0 | 1, txt: string;
    if (up[0] !== up[1]) { who = up[0] < up[1] ? 0 : 1; txt = `${up[0]} contre ${up[1]} figurines debout`; }
    else { let a = 0, b = 0; while (a === b) { a = d6(); b = d6(); } who = a > b ? 0 : 1; txt = `égalité, départage ${a} contre ${b}`; }
    store.commit(gg => { gg.initiative = who; gg.phase = 'activation'; }, { t: Date.now(), turn: g.turn, kind: 'tour', text: `Initiative : ${g.sides[who].warband.name} (${txt}).` });
  }

  endTurn() {
    const g = store.g!;
    const lines: string[] = [];
    const shaken = [g.sides[0].shaken, g.sides[1].shaken];
    const fled: number[] = [];
    ([0, 1] as const).forEach(s => {
      const all = g.minis.filter(m => m.side === s);
      const lost = all.filter(m => m.ooa || m.down).length;
      const need = Math.ceil(all.length / 2);
      if (lost >= need || shaken[s]) {
        const chef = all.some(m => !m.ooa && !m.down && (profileOf(g, m).keywords ?? []).includes('CHEF'));
        const grail = g.sides[1 - s].warband.faction.toLowerCase().includes('graal');
        const r = rollDice(2, (chef ? 1 : 0) - (grail ? 1 : 0));
        const ok = r.total >= 7;
        lines.push(`Moral ${g.sides[s].warband.name} (${lost}/${all.length} À terre ou HdC${chef ? ', CHEF +1 DÉ' : ''}) : ${diceText(r)} → ${ok ? (shaken[s] ? 'réussi, plus Secouée' : 'tient') : shaken[s] ? 'RATÉ : la bande fuit !' : 'raté : Secouée'}`);
        if (!ok && shaken[s]) fled.push(s);
        shaken[s] = !ok;
      }
    });
    store.commit(gg => {
      gg.sides[0].shaken = shaken[0]; gg.sides[1].shaken = shaken[1];
      gg.minis.forEach(m => { m.activated = false; });
      gg.turn++; gg.phase = 'initiative'; gg.initiative = null;
    }, { t: Date.now(), turn: g.turn, kind: 'tour', text: [`Fin du tour ${g.turn}.`, ...lines].join('\n') });
    this.automa.actPath = []; this.automa.profPath = []; this.automa.prof = null;
    this.modal(`<h2>Fin du tour ${g.turn}</h2>${lines.length ? lines.map(l => `<p class="roll">${esc(l)}</p>`).join('') : '<p>Aucun test de Moral.</p>'}
      ${fled.map(s => `<p class="verdict bad">${esc(g.sides[s].warband.name)} fuit et perd la partie.</p>`).join('')}
      <p>Tour ${g.turn + 1} : phase d’Initiative.</p><div class="row"><button class="primary" data-close>Continuer</button><button data-initiative>Lancer l’Initiative</button></div>`);
  }

  // --------------------------------------------------------------------- menus
  showMenu() {
    const saves = listSaves();
    const bands = [...EXAMPLE_WARBANDS, ...customWarbands()];
    const opt = (w: Warband, sel: boolean) => `<option value="${esc(w.id)}" ${sel ? 'selected' : ''}>${esc(w.name)} — ${esc(w.faction)}</option>`;
    this.modal(`
      <h1 class="title">Trench Croisade</h1>
      <p class="small">Simulateur de table pour Trench Crusade. Tout est sauvegardé automatiquement dans ce navigateur.</p>
      ${store.g ? `<div class="row"><button class="primary" data-close>Reprendre la partie en cours</button></div>` : ''}
      <div class="menu-grid">
        <section>
          <h3>Nouvelle partie</h3>
          <form id="newGame" class="atk">
            <label>Ta bande <select name="a">${bands.map((w, i) => opt(w, i === 0)).join('')}</select></label>
            <label>Bande adverse <select name="b">${bands.map((w, i) => opt(w, i === 1)).join('')}</select></label>
            <label>Adversaire joué par <select name="control"><option value="adversaire">un autre joueur (même écran)</option><option value="automa">l’automa (Le Front sans joueur)</option></select></label>
            <label>Scénario <select name="scenario">${SCENARIOS.map(s => `<option value="${s.id}">${s.num !== '—' ? s.num + ' · ' : ''}${esc(s.name)}${s.page ? ` (p. ${s.page})` : ''}</option>`).join('')}</select></label>
            <button class="primary" type="submit">Commencer</button>
          </form>
          <div class="row"><button id="testGame">Partie test : Équipe d’abordage contre l’automa (scénario I)</button></div>
        </section>
        <section>
          <h3>Parties sauvegardées</h3>
          ${saves.length ? `<ul class="saves">${saves.map(s => `<li><button data-load="${s.id}"><b>${esc(s.name)}</b><small>Tour ${s.turn} · ${new Date(s.updatedAt).toLocaleString('fr-FR')}</small></button><button class="sm ghost" data-export="${s.id}" title="Exporter">⇩</button><button class="sm ghost" data-del="${s.id}" title="Supprimer">✕</button></li>`).join('')}</ul>` : '<p class="small">Aucune partie.</p>'}
          <label class="filebtn">Importer une partie (.json)<input type="file" accept=".json" id="importGame" hidden></label>
          <h3>Bandes</h3>
          <ul class="saves">${customWarbands().map(w => `<li><span><b>${esc(w.name)}</b><small>${esc(w.faction)} · ${w.units.length} figurines</small></span><button class="sm ghost" data-delband="${esc(w.id)}">✕</button></li>`).join('') || '<li class="small">Aucune bande importée : les deux bandes d’exemple sont disponibles.</li>'}</ul>
          <label class="filebtn">Importer une bande (.json)<input type="file" accept=".json" id="importBand" hidden multiple></label>
          <p class="small">Format : voir docs/FORMAT-BANDES.md dans le dépôt.</p>
        </section>
      </div>`, !store.g);
    $('#newGame').addEventListener('submit', e => {
      e.preventDefault();
      const f = new FormData(e.target as HTMLFormElement);
      const a = bands.find(w => w.id === f.get('a'))!, b = bands.find(w => w.id === f.get('b'))!;
      const g = newGame(a, b, String(f.get('scenario')), f.get('control') as Control);
      if (a.id === b.id) g.sides[1].warband = { ...g.sides[1].warband, id: g.sides[1].warband.id + '-2', color: '#4a5b78' };
      this.board.viewFrom(0);
      this.open(g);
    });
    $('#testGame')?.addEventListener('click', () => {
      const [a, b] = TEST_WARBANDS;
      this.board.viewFrom(0);
      this.open(newGame(a, b, 's1', 'automa'));
    });
    $('#importGame').addEventListener('change', async e => {
      const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return;
      try { const g = JSON.parse(await file.text()) as GameState; if (!g.sides || !g.minis) throw new Error('fichier de partie invalide'); g.id = uid(); this.open(g); }
      catch (err) { alert('Import impossible : ' + (err as Error).message); }
    });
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

  modal(html: string, locked = false) {
    const m = $('#modal');
    m.innerHTML = `<div class="dialog">${locked ? '' : '<button class="x" data-close>✕</button>'}${html}</div>`;
    m.hidden = false;
    m.dataset.locked = locked ? '1' : '';
  }
  closeModal() { $('#modal').hidden = true; }

  toast(t: string) {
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
    });
    $('#unitList').addEventListener('mouseleave', () => this.hoverPreview(null));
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
      if (flag === 'down' && on) q.blood = Math.min(6, Math.max(1, q.blood));
    }, `${p.name} ${labels[flag][on ? 0 : 1]}.`);
  }

  onClick(e: MouseEvent) {
    const t = e.target as HTMLElement;
    const g = store.g;
    const d = (sel: string) => t.closest(sel) as HTMLElement | null;
    let el: HTMLElement | null;

    if (d('[data-close]') || (t.id === 'modal' && !$('#modal').dataset.locked)) { this.closeModal(); return; }
    if ((el = d('[data-load]'))) { const s = readSave(el.dataset.load!); if (s) this.open(s); return; }
    if ((el = d('[data-del]'))) { if (confirm('Supprimer cette partie ?')) { deleteSave(el.dataset.del!); this.showMenu(); } return; }
    if ((el = d('[data-export]'))) { const s = readSave(el.dataset.export!); if (s) this.exportGame(s); return; }
    if ((el = d('[data-delband]'))) { if (confirm('Supprimer cette bande de la bibliothèque ?')) { deleteCustomWarband(el.dataset.delband!); this.showMenu(); } return; }
    if (d('#btnMenu')) { this.showMenu(); return; }
    if (!g) return;

    if ((el = d('.side-tab'))) { this.listSide = +el.dataset.side! as 0 | 1; this.renderList(g); return; }
    if ((el = d('#unitList li[data-uid]'))) { this.select(el.dataset.uid!); this.board.focusOn(el.dataset.uid!); this.hoverPreview(null); return; }
    if ((el = d('.near [data-uid]'))) { this.hoverPreview(null); this.select(el.dataset.uid!); return; }
    if ((el = d('.rtab'))) { this.rightTab = el.dataset.tab as App['rightTab']; this.renderRight(g); return; }
    if ((el = d('[data-tool]'))) { const tl = el.dataset.tool as 'select' | 'measure'; this.board.setTool(tl); this.setToolButtons(); return; }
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
    if ((el = d('[data-again]'))) { const [u, w] = el.dataset.again!.split(','); this.closeModal(); this.select(u); this.startAttack(+w); return; }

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
      if ((el = d('[data-attack]'))) { this.startAttack(+el.dataset.attack!); return; }
      if ((el = d('[data-ability]'))) {
        const a = p.abilities![+el.dataset.ability!];
        store.commit(gg => { const q = gg.minis.find(x => x.uid === sel)!; if (a.type === 'unique') q.used.push(a.name); },
          { t: Date.now(), turn: g.turn, kind: 'capacite', text: `${p.name} utilise « ${a.name} » : ${a.text}` });
        this.toast(`${p.name} utilise « ${a.name} ».`);
        return;
      }
      if (d('[data-run]')) {
        const r = rollDice(2, (g.sides[m.side].shaken ? 0 : 0) - (m.down ? 1 : 0)); const o = outcomeOf(r.total);
        store.commit(() => {}, { t: Date.now(), turn: g.turn, kind: 'jet', text: `${p.name} court (jet risqué) : ${diceText(r)} → ${o === 'echec' ? 'échec, fin d’activation' : 'réussite, second déplacement de ' + p.move + '”'}` });
        this.toast(o === 'echec' ? `Échec (${r.total}) : fin d’activation.` : `Réussite (${r.total}) : +${p.move}” de course.`);
        return;
      }
      if (d('[data-charge]')) {
        const heavy = [...p.weapons.flatMap(w => w.keywords ?? []), ...(p.keywords ?? [])].includes('LOURD') && !(p.keywords ?? []).includes('FORT');
        const r = heavy ? 0 : d6();
        const mv = (m.down ? p.move / 2 : p.move);
        const tot = Math.min(12, mv + r);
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
      $('#resOut').innerHTML = diceHtml(r) + `<p class="verdict ${o === 'echec' ? 'bad' : 'good'}">${outcomeLabel[o]}</p>`;
      store.commit(() => {}, { t: Date.now(), turn: g.turn, kind: 'jet', text: `Jet de résolution (${n >= 0 ? '+' : ''}${n} DÉ) : ${diceText(r)} → ${outcomeLabel[o]}` });
      return;
    }
    if (d('#rollInj')) {
      const n = +$<HTMLInputElement>('#iDice').value || 0, arm = +$<HTMLInputElement>('#iArm').value || 0, mas = $<HTMLInputElement>('#iMas').checked;
      const r = rollDice(mas ? 3 : 2, n); const t2 = r.total - arm;
      $('#injOut').innerHTML = diceHtml(r) + `<p class="verdict ${t2 >= 9 ? 'bad' : t2 >= 2 ? 'mid' : 'good'}">${arm ? `${r.total} − ${arm} = ` : ''}${t2} · ${injuryLabel(t2)}</p>`;
      store.commit(() => {}, { t: Date.now(), turn: g.turn, kind: 'jet', text: `Jet de blessure${mas ? ' (massacre)' : ''} : ${diceText(r)}${arm ? ` − ${arm}` : ''} → ${injuryLabel(t2)}` });
      return;
    }
    if (d('#rollD6')) {
      const v = d6(); $('#d6Out').innerHTML = `<span class="die">${v}</span>`;
      store.commit(() => {}, { t: Date.now(), turn: g.turn, kind: 'jet', text: `d6 : ${v}` });
      return;
    }
  }
}

function ctrlLabel(c: Control) { return c === 'joueur' ? 'toi' : c === 'automa' ? 'automa' : 'adversaire'; }
function diceHtml(r: ReturnType<typeof rollDice>) {
  return `<div class="dice">${r.dice.map((v, i) => `<span class="die ${r.keep.includes(i) ? '' : 'drop'}">${v}</span>`).join('')}<b>= ${r.total}</b></div>`;
}

const HELP = `<div class="help">
  <h4>Commandes</h4>
  <ul>
    <li><b>Clic gauche + glisser</b> sur une figurine : la déplacer (cercles de Mouvement et de course, distance parcourue).</li>
    <li><b>Clic gauche + glisser</b> dans le vide : tourner la caméra. <b>Clic droit</b> : la déplacer. <b>Molette</b> : zoom.</li>
    <li><b>ZQSD</b> / WASD / flèches : déplacer la caméra. <b>F</b> : centrer sur la sélection.</li>
    <li><b>R</b> / Maj+R ou <b>Alt + molette</b> : tourner la figurine.</li>
    <li><b>M</b> : règle (clic-glisser ; partir d’une figurine mesure depuis le bord du socle).</li>
    <li>Figurine sélectionnée + survol d’une autre : distance socle à socle.</li>
    <li><b>Espace</b> : marquer activée. <b>G</b> : grille de 1”. <b>Ctrl+Z</b> / Ctrl+Y : annuler / rétablir.</li>
    <li>Survoler une arme de la carte affiche sa portée.</li>
  </ul></div>`;

const DICE_PANEL = `<div class="dicepanel">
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
      <select id="phase">${Object.entries(PHASES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <span class="small">Initiative : <b id="initiative">—</b></span>
      <button id="btnInit" class="sm">Initiative</button>
      <button id="btnEndTurn" class="sm primary">Fin du tour</button>
    </div>
    <div class="tools">
      <button data-tool="select" class="sm on" title="Sélection et déplacement">✋</button>
      <button data-tool="measure" class="sm" title="Règle (M)">📏</button>
      <button id="btnGrid" class="sm" title="Grille 1” (G)">#</button>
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
      <button class="rtab" data-tab="des">Dés</button>
      <button class="rtab" data-tab="journal">Journal</button>
      <button class="rtab" data-tab="automa">Automa</button>
    </nav>
    <div id="rightBody"></div>
  </aside>
</div>
<div id="preview" class="preview" hidden></div>
<div id="toast" hidden></div>
<div id="modal" hidden></div>`;
