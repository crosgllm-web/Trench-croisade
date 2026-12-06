/** Préférences d'affichage : orientation de la lumière, silhouettes à travers les décors. */
export interface ViewPrefs {
  /** La lumière suit la caméra (éclaire ce que l'on regarde). */
  follow: boolean;
  /** Azimut en degrés (absolu si `follow` est faux, sinon décalage par rapport à la caméra). */
  az: number;
  /** Hauteur du soleil en degrés au-dessus de l'horizon. */
  el: number;
  /** Intensité (1 = normale). */
  power: number;
  /** Silhouettes des figurines cachées derrière un décor. */
  xray: boolean;
}

const KEY = 'tc-vue';
const DEF: ViewPrefs = { follow: true, az: 30, el: 55, power: 1, xray: true };
const listeners = new Set<(p: ViewPrefs) => void>();

export function viewPrefs(): ViewPrefs {
  try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...DEF }; }
}
export function setViewPrefs(p: Partial<ViewPrefs>) {
  const v = { ...viewPrefs(), ...p };
  localStorage.setItem(KEY, JSON.stringify(v));
  for (const f of listeners) f(v);
}
export function onViewPrefs(f: (p: ViewPrefs) => void) { listeners.add(f); }
