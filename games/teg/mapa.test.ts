import { describe, expect, it } from 'vitest';
import { FRONTERAS, IDS_PAISES } from './datos';
import { ALTO_MAPA, ANCHO_MAPA, CONEXIONES_VUELTA, ETIQUETA_CONTINENTE, FORMAS, SE_TOCAN } from './mapa';

describe('mapa del mundo (solo dibujo)', () => {
  it('cada uno de los 50 países tiene forma y ficha dentro del mapa', () => {
    expect(Object.keys(FORMAS).sort()).toEqual([...IDS_PAISES].sort());
    for (const id of IDS_PAISES) {
      const f = FORMAS[id];
      expect(f.d.length, id).toBeGreaterThan(20);
      expect(f.d.startsWith('M'), id).toBe(true);
      const [x, y] = f.ficha;
      expect(x, id).toBeGreaterThan(0);
      expect(x, id).toBeLessThan(ANCHO_MAPA);
      expect(y, id).toBeGreaterThan(0);
      expect(y, id).toBeLessThan(ALTO_MAPA);
    }
  });

  it('las fichas no se pisan entre sí', () => {
    for (let i = 0; i < IDS_PAISES.length; i++)
      for (let j = i + 1; j < IDS_PAISES.length; j++) {
        const [a, b] = [FORMAS[IDS_PAISES[i]].ficha, FORMAS[IDS_PAISES[j]].ficha];
        expect(Math.hypot(a[0] - b[0], a[1] - b[1]), `${IDS_PAISES[i]} y ${IDS_PAISES[j]}`).toBeGreaterThan(40);
      }
  });

  it('las fronteras terrestres se ven en el dibujo (salvo pasos marcados con línea)', () => {
    // Pares limítrofes que en el mapa real no comparten borde: se dibujan con una línea.
    const conLinea = new Set(['espana|sahara', 'iran|mongolia']);
    for (const [a, b, extra] of FRONTERAS) {
      if (extra?.mar) continue;
      const k = [a, b].sort().join('|');
      if (conLinea.has(k)) continue;
      expect(SE_TOCAN.has(k), k).toBe(true);
    }
  });

  it('las conexiones que dan la vuelta existen y los carteles de continente están en el mapa', () => {
    for (const [a, b] of CONEXIONES_VUELTA) expect(FRONTERAS.some(([x, y]) => (x === a && y === b) || (x === b && y === a))).toBe(true);
    for (const [x, y] of Object.values(ETIQUETA_CONTINENTE)) {
      expect(x).toBeGreaterThan(0);
      expect(y).toBeLessThan(ALTO_MAPA);
    }
  });
});
