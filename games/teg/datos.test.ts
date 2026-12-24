import { describe, expect, it } from 'vitest';
import { CONTINENTES, FRONTERAS, IDS_PAISES, PAISES, paisesDeContinente } from './datos';

describe('datos del tablero', () => {
  it('tiene exactamente 50 países sin repetir', () => {
    expect(IDS_PAISES.length).toBe(50);
    expect(new Set(IDS_PAISES).size).toBe(50);
  });

  it('cantidad de países por continente', () => {
    expect(paisesDeContinente('americaSur').length).toBe(6);
    expect(paisesDeContinente('americaNorte').length).toBe(10);
    expect(paisesDeContinente('europa').length).toBe(9);
    expect(paisesDeContinente('asia').length).toBe(15);
    expect(paisesDeContinente('africa').length).toBe(6);
    expect(paisesDeContinente('oceania').length).toBe(4);
  });

  it('bonus de continentes', () => {
    expect(CONTINENTES.asia.bonus).toBe(7);
    expect(CONTINENTES.europa.bonus).toBe(5);
    expect(CONTINENTES.americaNorte.bonus).toBe(5);
    expect(CONTINENTES.americaSur.bonus).toBe(3);
    expect(CONTINENTES.africa.bonus).toBe(3);
    expect(CONTINENTES.oceania.bonus).toBe(2);
  });

  it('todas las fronteras son de ida y vuelta y sin repetir', () => {
    for (const id of IDS_PAISES) {
      for (const v of PAISES[id].limitrofes) {
        expect(PAISES[v], `${id} -> ${v}`).toBeDefined();
        expect(PAISES[v].limitrofes, `${v} no limita con ${id}`).toContain(id);
        expect(v).not.toBe(id);
      }
      expect(new Set(PAISES[id].limitrofes).size).toBe(PAISES[id].limitrofes.length);
    }
    const claves = FRONTERAS.map(([a, b]) => [a, b].sort().join('|'));
    expect(new Set(claves).size).toBe(claves.length);
  });

  it('el grafo es conexo', () => {
    const visto = new Set<string>([IDS_PAISES[0]]);
    const cola = [IDS_PAISES[0]];
    while (cola.length) {
      const p = cola.shift()!;
      for (const v of PAISES[p].limitrofes) if (!visto.has(v)) { visto.add(v); cola.push(v); }
    }
    expect(visto.size).toBe(50);
  });

  it('tiene las conexiones marítimas clásicas', () => {
    expect(PAISES['alaska'].limitrofes).toContain('kamchatka');
    expect(PAISES['chile'].limitrofes).toContain('australia');
    expect(PAISES['brasil'].limitrofes).toContain('sahara');
    expect(PAISES['groenlandia'].limitrofes).toContain('islandia');
  });

  it('hay 2 comodines en el mazo', () => {
    expect(IDS_PAISES.filter((id) => PAISES[id].simbolo === 'comodin').length).toBe(2);
  });
});
