// Jeton d'activation : disque de résine sculpté (bordure, couronne d'épines,
// crânes) avec le symbole de la faction en relief au centre, posé à côté d'une
// figurine qui a déjà été activée ce tour.
import * as THREE from 'three';
import { drawSymbol, type DiceTheme } from './dice3d';

export const TOKEN_RADIUS = 0.45; // ≈ 23 mm
const H = 0.14;
const S = 512;

const cache = new Map<string, THREE.Material[]>();
const geo = new THREE.CylinderGeometry(TOKEN_RADIUS, TOKEN_RADIUS * 1.04, H, 48);

/** Teinte de résine : sombre pour le fond, plus claire pour les reliefs « brossés à sec ». */
function palette(t: DiceTheme) {
  // Résine rouge sang pour les hérétiques et le thème neutre (comme les jetons peints), sinon couleurs des dés.
  const red = t.id === 'heretiques' || t.id === 'neutre';
  const baseC = new THREE.Color(red ? '#5a0e16' : t.body).multiplyScalar(red ? 1 : 0.55);
  const relief = new THREE.Color(red ? '#d8576e' : t.accent);
  const mid = baseC.clone().lerp(relief, 0.25);
  return { base: '#' + baseC.getHexString(), relief: '#' + relief.getHexString(), mid: '#' + mid.getHexString() };
}

/** Dessine les reliefs du dessus du jeton. `fg` : couleur des reliefs, `bg` : fond (pour les évidements du symbole). */
function relief(x: CanvasRenderingContext2D, t: DiceTheme, fg: string, bg: string, bone: string) {
  const c = S / 2;
  x.save();
  x.strokeStyle = fg; x.fillStyle = fg; x.lineCap = 'round';
  // Bordure extérieure et anneau intérieur
  x.lineWidth = 22; x.beginPath(); x.arc(c, c, 240, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 9; x.beginPath(); x.arc(c, c, 168, 0, Math.PI * 2); x.stroke();
  // Couronne d'épines entre les deux
  x.lineWidth = 6;
  for (let k = 0; k < 2; k++) {
    x.beginPath();
    for (let i = 0; i <= 240; i++) {
      const a = (i / 240) * Math.PI * 2, r = 198 + Math.sin(a * 18 + k * Math.PI) * 14;
      x.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
    }
    x.stroke();
  }
  x.lineWidth = 4;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2, r0 = 186 + (i % 2) * 20;
    x.beginPath(); x.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    x.lineTo(c + Math.cos(a + 0.05) * (r0 + (i % 2 ? -14 : 14)), c + Math.sin(a + 0.05) * (r0 + (i % 2 ? -14 : 14))); x.stroke();
  }
  // Crânes
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6, px = c + Math.cos(a) * 204, py = c + Math.sin(a) * 204;
    x.save(); x.translate(px, py); x.rotate(a + Math.PI / 2);
    x.fillStyle = bone;
    x.beginPath(); x.ellipse(0, -3, 15, 14, 0, 0, Math.PI * 2); x.fill();
    x.fillRect(-8, 6, 16, 10);
    x.fillStyle = bg;
    x.beginPath(); x.arc(-6, -2, 4.5, 0, Math.PI * 2); x.arc(6, -2, 4.5, 0, Math.PI * 2); x.fill();
    x.fillRect(-1.5, 5, 3, 5);
    x.restore();
  }
  // Symbole de la faction (dessiné sur 128 × 128, agrandi)
  x.translate(c - 64 * 2.4, c - 64 * 2.4); x.scale(2.4, 2.4);
  drawSymbol(x, t.symbol, fg, bg);
  x.restore();
}

function materials(t: DiceTheme): THREE.Material[] {
  const hit = cache.get(t.id); if (hit) return hit;
  const p = palette(t);
  // Couleur : fond sombre taché, reliefs clairs avec un brossage à sec irrégulier
  const col = document.createElement('canvas'); col.width = col.height = S;
  const x = col.getContext('2d')!;
  const grad = x.createRadialGradient(S / 2, S / 2, 40, S / 2, S / 2, S / 2);
  grad.addColorStop(0, p.mid); grad.addColorStop(1, p.base);
  x.fillStyle = grad; x.fillRect(0, 0, S, S);
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1800; i++) { x.fillStyle = `rgba(0,0,0,${rnd() * 0.25})`; x.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 5, 2 + rnd() * 5); }
  relief(x, t, p.relief, p.base, '#d9ccb0');
  for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(255,235,220,${rnd() * 0.12})`; x.fillRect(rnd() * S, rnd() * S, 1.5, 1.5); }
  // Relief : blanc = en saillie
  const bump = document.createElement('canvas'); bump.width = bump.height = S;
  const b = bump.getContext('2d')!;
  b.fillStyle = '#202020'; b.fillRect(0, 0, S, S);
  b.filter = 'blur(2px)';
  relief(b, t, '#ffffff', '#202020', '#ffffff');
  const map = new THREE.CanvasTexture(col); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const bumpMap = new THREE.CanvasTexture(bump);
  const top = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 10, roughness: 0.6, metalness: 0.05 });
  const side = new THREE.MeshStandardMaterial({ color: p.base, roughness: 0.7 });
  const mats = [side, top, side];
  cache.set(t.id, mats);
  return mats;
}

/** Jeton d'activation aux couleurs et au symbole de la faction. */
export function activationToken(t: DiceTheme): THREE.Mesh {
  const m = new THREE.Mesh(geo, materials(t));
  m.position.y = H / 2;
  m.castShadow = m.receiveShadow = true;
  m.name = 'activation-token';
  return m;
}
