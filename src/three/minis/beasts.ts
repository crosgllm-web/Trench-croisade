// ---------------------------------------------------------------------------
// Bêtes et grandes créatures : quadrupèdes (loup, molosse, lion, taureau),
// sauterelle, sanctuaire d'anachorète, amalgame, saint profané.
// Elles regardent vers −Z ; tailles en pouces, ajustées au socle.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { v, mat, shade, STD, sph, box, cylY, cone, torus, seg, lathe, skirt, finish, rng, type V } from './kit';
import { buildHuman, type Palette } from './humanoid';

export interface BeastSpec {
  kind: 'wolf' | 'hound' | 'lion' | 'bull';
  /** Longueur du corps (épaules → hanches), en pouces. */
  length: number;
  palette: { hide: string; hide2: string; metal: string; accent: string };
  armored?: boolean;
  mech?: boolean;
  sores?: boolean;
  seed?: string;
}

/** Quadrupède : tronc ovoïde, quatre pattes articulées, cou, tête selon l'espèce. */
export function buildBeast(s: BeastSpec): THREE.Group {
  const g = new THREE.Group();
  const L = s.length, H = s.kind === 'bull' ? L * 0.62 : s.kind === 'lion' ? L * 0.6 : L * 0.55;
  const hide = s.mech ? mat(s.palette.metal, 0.35, 0.85) : mat(s.palette.hide, 0.85), hide2 = mat(s.palette.hide2, 0.85);
  const metal = mat(s.palette.metal, 0.35, 0.8), accent = mat(s.palette.accent, 0.4, 0.4);
  const r = rng(s.seed ?? s.kind);
  const bodyR = L * (s.kind === 'bull' ? 0.3 : s.kind === 'lion' ? 0.24 : 0.2);
  const chest = v(0, H, -L * 0.35), rump = v(0, H * 0.95, L * 0.4);
  // Tronc
  g.add(sph(bodyR, hide, chest, 1, s.kind === 'bull' ? 1.15 : 1.05, 1.1));
  g.add(sph(bodyR * 0.85, hide, rump, 1, 0.95, 1.05));
  g.add(seg(chest, rump, bodyR * 0.95, bodyR * 0.8, hide, false));
  if (s.kind === 'bull') g.add(sph(bodyR * 0.8, hide, chest.clone().add(v(0, bodyR * 0.55, -0.05)), 1, 0.8, 1.1)); // bosse
  // Pattes : épaule/hanche → genou → pied
  const legs: [V, number][] = [[v(-bodyR * 0.6, H - bodyR * 0.3, -L * 0.38), -1], [v(bodyR * 0.6, H - bodyR * 0.3, -L * 0.38), -1], [v(-bodyR * 0.55, H * 0.95 - bodyR * 0.3, L * 0.42), 1], [v(bodyR * 0.55, H * 0.95 - bodyR * 0.3, L * 0.42), 1]];
  legs.forEach(([top, back], i) => {
    const stride = (i % 2 ? 1 : -1) * L * 0.08 * (back < 0 ? 1 : -1);
    const foot = v(top.x * 1.05, 0.04, top.z + stride);
    const knee = top.clone().lerp(foot, 0.5).add(v(0, 0, back * L * 0.07));
    const lr = bodyR * (s.kind === 'bull' ? 0.36 : 0.3);
    g.add(seg(top, knee, lr, lr * 0.7, hide));
    g.add(seg(knee, foot, lr * 0.7, lr * 0.55, s.armored ? metal : hide));
    if (s.kind === 'bull') g.add(cylY(lr * 0.7, lr * 0.75, 0.06, STD.dark(), foot.clone().add(v(0, -0.01, 0))));
    else for (let t = -1; t <= 1; t++) g.add(cone(0.012, 0.05, STD.bone(), foot.clone().add(v(t * lr * 0.35, -0.01, -lr * 0.6))).rotateX(-Math.PI / 2));
  });
  // Cou et tête
  const neck = chest.clone().add(v(0, bodyR * 0.5, -bodyR * 0.7));
  const head = neck.clone().add(v(0, s.kind === 'bull' ? -bodyR * 0.2 : bodyR * 0.25, -bodyR * (s.kind === 'bull' ? 0.6 : 0.9)));
  g.add(seg(chest.clone().add(v(0, bodyR * 0.2, -bodyR * 0.3)), head, bodyR * 0.55, bodyR * 0.4, hide, false));
  const hr = bodyR * (s.kind === 'bull' ? 0.55 : 0.45);
  g.add(sph(hr, hide, head, 1, 0.95, 1.1));
  const snout = head.clone().add(v(0, -hr * 0.25, -hr * (s.kind === 'bull' ? 0.9 : 1.1)));
  g.add(sph(hr * (s.kind === 'bull' ? 0.7 : 0.55), hide2, snout, 1, 0.8, s.kind === 'bull' ? 1 : 1.6));
  // Mâchoire ouverte et crocs
  if (s.kind !== 'bull') {
    const jaw = sph(hr * 0.45, hide2, snout.clone().add(v(0, -hr * 0.35, hr * 0.1)), 1, 0.5, 1.5); jaw.rotation.x = 0.35; g.add(jaw);
    for (const sx of [-1, 1]) g.add(cone(0.012, 0.06, STD.bone(), snout.clone().add(v(sx * hr * 0.25, -hr * 0.2, -hr * 0.6))).rotateX(Math.PI));
  }
  for (const sx of [-1, 1]) g.add(sph(hr * 0.13, s.mech ? STD.glowRed() : s.kind === 'lion' ? STD.glowGold() : STD.glowRed(), head.clone().add(v(sx * hr * 0.45, hr * 0.25, -hr * 0.7))));
  // Oreilles, cornes, crinière
  if (s.kind === 'wolf' || s.kind === 'hound') for (const sx of [-1, 1]) g.add(cone(hr * 0.25, hr * 0.7, hide, head.clone().add(v(sx * hr * 0.5, hr * 0.85, 0))).rotateZ(-sx * 0.3));
  if (s.kind === 'bull') for (const sx of [-1, 1]) {
    g.add(seg(head.clone().add(v(sx * hr * 0.7, hr * 0.5, 0)), head.clone().add(v(sx * hr * 1.6, hr * 1.2, -hr * 0.3)), hr * 0.2, hr * 0.05, STD.bone(), false));
  }
  if (s.kind === 'lion') {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      g.add(cone(hr * 0.35, hr * 0.9, hide2, head.clone().add(v(Math.cos(a) * hr * 0.95, Math.sin(a) * hr * 0.9 + hr * 0.1, hr * 0.3))).rotateZ(a - Math.PI / 2));
    }
  }
  if (s.kind === 'bull' && s.mech) {
    // Taureau d'airain : chaudière et cheminées
    g.add(cylY(bodyR * 0.5, bodyR * 0.55, bodyR * 0.7, STD.dark(), rump.clone().add(v(0, bodyR * 0.8, 0))));
    for (const sx of [-1, 1]) g.add(cylY(0.04, 0.05, bodyR * 1.1, STD.iron(), rump.clone().add(v(sx * bodyR * 0.3, bodyR * 1.2, -bodyR * 0.2))));
    g.add(sph(hr * 0.35, STD.flame(), snout.clone().add(v(0, -hr * 0.1, -hr * 0.6))));
    for (let i = 0; i < 6; i++) g.add(sph(0.03, STD.brass(), chest.clone().add(v(Math.cos(i) * bodyR, bodyR * 0.3 - i * 0.05, Math.sin(i) * bodyR * 0.3))));
  }
  // Queue
  g.add(seg(rump.clone().add(v(0, 0, bodyR * 0.7)), rump.clone().add(v(0, s.kind === 'lion' ? -bodyR : bodyR * 0.3, bodyR * 2)), bodyR * 0.15, bodyR * 0.05, hide, false));
  if (s.kind === 'lion') g.add(sph(bodyR * 0.18, hide2, rump.clone().add(v(0, -bodyR, bodyR * 2))));
  // Armure et harnachement
  if (s.armored) {
    g.add(lathe([[0.001, bodyR * 1.25], [bodyR * 0.9, bodyR * 1.0], [bodyR * 1.1, 0]], metal, chest.y - 0.02, 1, 1.4).translateZ(chest.z * 0.5 + rump.z * 0.5));
    for (let i = 0; i < 5; i++) g.add(cone(0.02, 0.1, STD.iron(), v(0, H + bodyR * 1.1, -L * 0.3 + i * L * 0.15)));
    g.add(torus(bodyR * 0.55, 0.025, accent, chest.clone().add(v(0, bodyR * 0.3, -bodyR * 0.5))).rotateX(0.6));
  }
  if (s.sores) for (let i = 0; i < 10; i++) g.add(sph(0.025 + r() * 0.03, mat('#7a8a52', 0.5), v((r() - 0.5) * bodyR * 1.6, H + (r() - 0.3) * bodyR, (r() - 0.5) * L * 0.9)));
  return finish(g) as THREE.Group;
}

/** Sauterelle de la Fosse : insecte démoniaque à six pattes et ailes membraneuses. */
export function buildLocust(L: number, palette: { shell: string; flesh: string; accent: string }): THREE.Group {
  const g = new THREE.Group();
  const shell = mat(palette.shell, 0.35, 0.3), flesh = mat(palette.flesh, 0.7), acc = mat(palette.accent, 0.4, 0.3);
  const H = L * 0.35;
  g.add(sph(L * 0.16, shell, v(0, H, -L * 0.25), 1, 0.9, 1.2));          // thorax
  g.add(sph(L * 0.2, flesh, v(0, H * 0.95, L * 0.18), 0.9, 0.8, 1.6));    // abdomen
  for (let i = 0; i < 5; i++) g.add(torus(L * 0.17 - i * 0.012, 0.012, shell, v(0, H * 0.95, L * 0.02 + i * L * 0.08)));
  const head = v(0, H * 1.15, -L * 0.48);
  g.add(sph(L * 0.1, shell, head, 1, 1, 1.2));
  for (const sx of [-1, 1]) {
    g.add(sph(L * 0.04, STD.glowRed(), head.clone().add(v(sx * L * 0.06, L * 0.03, -L * 0.05))));
    g.add(seg(head.clone().add(v(sx * L * 0.03, L * 0.06, -L * 0.05)), head.clone().add(v(sx * L * 0.15, L * 0.3, -L * 0.2)), 0.008, 0.004, shell, false));
    g.add(cone(0.015, L * 0.1, STD.bone(), head.clone().add(v(sx * L * 0.04, -L * 0.07, -L * 0.08))).rotateX(Math.PI - 0.3));
    for (let i = 0; i < 3; i++) {
      const hip = v(sx * L * 0.12, H * 0.9, -L * 0.33 + i * L * 0.14);
      const knee = hip.clone().add(v(sx * L * 0.18, L * (i === 2 ? 0.3 : 0.12), (i - 1) * L * 0.08));
      const foot = v(sx * L * 0.32, 0.02, hip.z + (i - 1) * L * 0.18);
      g.add(seg(hip, knee, 0.025, 0.018, shell)); g.add(seg(knee, foot, 0.018, 0.008, shell));
    }
    // ailes
    const wing = box(L * 0.22, 0.008, L * 0.65, mat(shade(palette.flesh, 1.2), 0.3, 0, undefined), v(sx * L * 0.16, H * 1.35, L * 0.1));
    (wing.material as THREE.MeshStandardMaterial).transparent = true; (wing.material as THREE.MeshStandardMaterial).opacity = 0.6;
    wing.rotation.z = -sx * 0.35; wing.rotation.y = sx * 0.15; g.add(wing);
  }
  // Cavalier squelettique minuscule ? Non : une couronne d'épines dorée sur le thorax.
  for (let i = 0; i < 5; i++) g.add(cone(0.012, 0.07, acc, v(-L * 0.08 + i * L * 0.04, H + L * 0.15, -L * 0.25)));
  return finish(g) as THREE.Group;
}

/** Sanctuaire d'anachorète : reliquaire gothique de pierre et de métal, porté sur de grandes jambes, avec un pèlerin muré dedans. */
export function buildShrine(palette: Palette): THREE.Group {
  const g = new THREE.Group();
  const stone = mat('#4e4c4a', 0.6, 0.6), metal = mat(palette.metal, 0.4, 0.75), cloth = mat(palette.cloth, 0.85), gold = STD.gold();
  // Jambes de marcheur (pèlerins enchaînés sous le sanctuaire)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const hip = v(sx * 0.32, 1.0, sz * 0.28), foot = v(sx * 0.42, 0.05, sz * 0.38 - (sx * sz) * 0.08);
    const knee = hip.clone().lerp(foot, 0.5).add(v(sx * 0.12, 0.05, 0));
    g.add(seg(hip, knee, 0.14, 0.12, metal)); g.add(seg(knee, foot, 0.12, 0.1, metal));
    g.add(box(0.24, 0.1, 0.3, STD.iron(), foot.clone().add(v(0, -0.01, -0.04))));
  }
  // Coffre du reliquaire
  g.add(box(0.85, 0.9, 0.75, stone, v(0, 1.45, 0)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cylY(0.05, 0.05, 1.3, metal, v(sx * 0.42, 1.6, sz * 0.37)));
  // Niche avec le saint muré, vitrail
  g.add(box(0.42, 0.58, 0.05, STD.dark(), v(0, 1.5, -0.38)));
  g.add(box(0.36, 0.5, 0.02, mat('#c8a040', 0.3, 0, '#5a3a08'), v(0, 1.5, -0.405)));
  g.add(box(0.04, 0.5, 0.025, metal, v(0, 1.5, -0.415))); g.add(box(0.36, 0.04, 0.025, metal, v(0, 1.58, -0.415)));
  // Toit gothique et flèches
  g.add(lathe([[0.62, 0], [0.5, 0.3], [0.001, 0.75]], stone, 1.9, 1, 0.85, 4, Math.PI / 4));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cone(0.07, 0.5, stone, v(sx * 0.42, 2.25, sz * 0.37), 4));
  g.add(box(0.05, 0.4, 0.05, gold, v(0, 2.85, 0))); g.add(box(0.25, 0.05, 0.05, gold, v(0, 2.95, 0)));
  // Bannières, chaînes et bougies
  for (const sx of [-1, 1]) {
    g.add(box(0.28, 0.6, 0.015, cloth, v(sx * 0.44, 1.1, -0.1)).rotateY(sx * Math.PI / 2));
    for (let i = 0; i < 6; i++) g.add(torus(0.025, 0.007, STD.iron(), v(sx * 0.3, 0.95 - i * 0.05, -0.3)).rotateY(i % 2 ? Math.PI / 2 : 0));
  }
  for (let i = 0; i < 5; i++) { const p = v(-0.3 + i * 0.15, 1.92, -0.3); g.add(cylY(0.02, 0.02, 0.1, STD.wax(), p)); g.add(cone(0.012, 0.035, STD.flame(), p.clone().add(v(0, 0.07, 0)))); }
  // Roue de Sainte-Catherine (bras gauche) et broyeuse d'os (bras droit)
  const wheel = torus(0.42, 0.04, STD.darkwood(), v(-0.62, 1.4, -0.15)); wheel.rotation.y = Math.PI / 2 - 0.3; g.add(wheel);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.add(seg(v(-0.62, 1.4, -0.15), v(-0.62 + Math.sin(0.3) * Math.cos(a) * 0.4, 1.4 + Math.sin(a) * 0.4, -0.15 - Math.cos(0.3) * Math.cos(a) * 0.4), 0.02, 0.02, STD.darkwood(), false)); }
  g.add(seg(v(-0.42, 1.55, 0), v(-0.62, 1.4, -0.15), 0.07, 0.06, metal));
  g.add(seg(v(0.42, 1.55, 0), v(0.6, 1.3, -0.4), 0.07, 0.06, metal));
  g.add(box(0.2, 0.25, 0.3, STD.iron(), v(0.6, 1.2, -0.5)));
  for (let i = 0; i < 4; i++) g.add(cone(0.03, 0.12, STD.steel(), v(0.6, 1.2 - 0.12 + i * 0.08, -0.68)).rotateX(-Math.PI / 2));
  for (let i = 0; i < 9; i++) g.add(torus(0.025, 0.007, STD.iron(), v(-0.3 + i * 0.075, 0.95 - (i % 3) * 0.05, -0.39)));
  g.add(sph(0.05, STD.blood(), v(0.1, 1.85, -0.38), 1, 2, 0.3));
  // Canon / mortier sur le flanc
  g.add(seg(v(0.45, 1.6, 0.0), v(0.45, 1.75, -0.55), 0.07, 0.06, metal, false));
  g.scale.setScalar(1.15);
  return finish(g) as THREE.Group;
}

/** Amalgame : masse de chairs et de corps fondus, bras multiples. */
export function buildAmalgam(seed: string): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  const fleshes = ['#8b9a6a', '#9e8a6a', '#7a6a52', '#a07860'].map(c => mat(c, 0.7));
  for (let i = 0; i < 16; i++) g.add(sph(0.2 + r() * 0.2, fleshes[i % 4], v((r() - 0.5) * 0.8, 0.35 + r() * 0.9, (r() - 0.5) * 0.7)));
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2, base = v(Math.cos(a) * 0.35, 0.6 + r() * 0.6, Math.sin(a) * 0.3);
    const tip = base.clone().add(v(Math.cos(a) * 0.45, (r() - 0.3) * 0.4, Math.sin(a) * 0.45 - 0.2));
    g.add(seg(base, tip, 0.06, 0.035, fleshes[i % 4]));
    for (let f = 0; f < 3; f++) g.add(cone(0.012, 0.07, STD.bone(), tip.clone().add(v((f - 1) * 0.025, 0, -0.03))).rotateX(-Math.PI / 2));
  }
  for (let i = 0; i < 6; i++) { const p = v((r() - 0.5) * 0.6, 0.6 + r() * 0.7, -0.35 - r() * 0.05); g.add(sph(0.07, STD.bone(), p)); g.add(sph(0.02, STD.glowGreen(), p.clone().add(v(0, 0.01, -0.06)))); }
  for (let i = 0; i < 4; i++) g.add(cylY(0.03, 0.03, 0.25, STD.iron(), v((r() - 0.5) * 0.5, 1.4, (r() - 0.5) * 0.4)).rotateZ((r() - 0.5) * 0.8));
  return finish(g) as THREE.Group;
}

/** Saint profané : géant cadavérique couronné, auréole brisée et chaînes, en lévitation sur des lambeaux. */
export function buildDesecratedSaint(palette: Palette): THREE.Group {
  const g = new THREE.Group();
  const fig = buildHuman({ size: 1.9, bulk: 1.15, palette: { ...palette, skin: '#b8b0a0' }, torso: 'robe', head: 'thorns', flesh: 'pale', extras: ['halo', 'chains', 'stigmata', 'long-cape'], pose: 'cast', weapons: [] });
  fig.position.y = 0.15;
  g.add(fig);
  // Lambeaux et pointes sous la robe (lévitation)
  const rag = mat(shade(palette.cloth, 0.6), 0.9);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.add(cone(0.05, 0.35, rag, v(Math.cos(a) * 0.25, 0.18, Math.sin(a) * 0.22)).rotateX(Math.PI)); }
  g.add(skirt(0.4, 0.0, 0.3, 0.42, rag, 10, 0.04));
  return finish(g) as THREE.Group;
}

/** Seigneur des Tumeurs : colosse boursouflé. */
export function buildTumourLord(palette: Palette, weapons: Parameters<typeof buildHuman>[0]['weapons']): THREE.Group {
  const g = buildHuman({ size: 1.55, bulk: 1.55, hunch: 0.25, palette, torso: 'rags', head: 'tumour', flesh: 'dead', legs: 'wraps', extras: ['tumors', 'flies', 'chains'], weapons, pose: 'brace' });
  return g;
}

export { cylY };
