/**
 * Ayudas de dibujo del mapa de Conquista (solo pantalla, nada de reglas).
 * Las formas de los países están en `mapa-geo.ts` (generado por scripts/generar-mapa.mjs).
 */
import type { ContinenteId } from './datos';

export { ALTO_MAPA, ANCHO_MAPA, FORMAS, COSTAS, ECUADOR, FRONTERAS_INTERNAS, FRONTERAS_CONTINENTES, GRILLA, SE_TOCAN } from './mapa-geo';

/** Conexiones marítimas que "dan la vuelta al mundo": se dibujan saliendo por los bordes del mapa. */
export const CONEXIONES_VUELTA: Array<[string, string]> = [
  ['alaska', 'kamchatka'],
  ['australia', 'chile'],
];

/** Dónde va el cartel de cada continente (en el océano), en coordenadas del mapa. */
export const ETIQUETA_CONTINENTE: Record<ContinenteId, [number, number]> = {
  americaNorte: [215, 640],
  americaSur: [330, 830],
  europa: [735, 470],
  asia: [1840, 570],
  africa: [835, 760],
  oceania: [1605, 955],
};

/** Color de acento de cada continente (bordes de cartas, etiquetas). */
export const COLOR_CONTINENTE: Record<ContinenteId, string> = {
  americaNorte: '#f4c95d',
  americaSur: '#8bd17c',
  europa: '#7cc6f2',
  asia: '#f29e9e',
  africa: '#f6a94b',
  oceania: '#c59be3',
};

// ------------------------------------------------------------------ colores
function aRGB(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}
function aHex([r, g, b]: number[]) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
/** Mezcla un color con otro (t = 0 → el primero, t = 1 → el segundo). */
export function mezclar(hex: string, con: string, t: number) {
  const a = aRGB(hex);
  const b = aRGB(con);
  return aHex(a.map((v, i) => v + (b[i] - v) * t));
}
export const aclarar = (hex: string, t: number) => mezclar(hex, '#ffffff', t);
export const oscurecer = (hex: string, t: number) => mezclar(hex, '#000000', t);

/** Curva (camino SVG) suave entre dos puntos, combada hacia un costado. */
export function curva([x1, y1]: [number, number], [x2, y2]: [number, number], comba = 0.16) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  // siempre hacia "arriba" de la línea, para que el dibujo sea estable
  const s = dx >= 0 ? -1 : 1;
  const cx = mx + s * dy * comba * -1;
  const cy = my + s * dx * comba;
  return `M${x1} ${y1}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2} ${y2}`;
}

/** Países cuyo nombre va arriba de la ficha (para que no se pisen en zonas apretadas). */
export const NOMBRE_ARRIBA = new Set(['borneo', 'labrador', 'turquia', 'gran-bretana', 'suecia', 'islandia', 'kamchatka', 'taimir']);
