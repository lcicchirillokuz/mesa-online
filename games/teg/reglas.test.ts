import { describe, expect, it } from 'vitest';
import { IDS_PAISES, paisesDeContinente } from './datos';
import {
  buscarCanje,
  calcularEjercitos,
  cantidadDadosAtaque,
  cantidadDadosDefensa,
  cumpleObjetivoSecreto,
  esCanjeValido,
  resolverDados,
  resolverDestruir,
  valorCanje,
  verificarVictoria,
  type EstadoJugador,
  type EstadoTEG,
  type Objetivo,
} from './reglas';

function jugador(color: EstadoJugador['color'], extra: Partial<EstadoJugador> = {}): EstadoJugador {
  return { color, eliminado: false, eliminadoPor: null, abandono: false, cartas: [], cantidadCartas: 0, objetivo: null, canjes: 0, rondasIniciales: 2, ...extra };
}

/** Tablero donde `dueno(id)` decide de quién es cada país. */
function tablero(dueno: (id: string, i: number) => string): Pick<EstadoTEG, 'paises' | 'jugadores'> {
  const paises: EstadoTEG['paises'] = {};
  IDS_PAISES.forEach((id, i) => (paises[id] = { dueno: dueno(id, i), ejercitos: 1 }));
  return { paises, jugadores: { '0': jugador('rojo'), '1': jugador('azul'), '2': jugador('verde') } };
}

describe('dados', () => {
  it('cantidad de dados', () => {
    expect(cantidadDadosAtaque(2)).toBe(1);
    expect(cantidadDadosAtaque(4)).toBe(3);
    expect(cantidadDadosAtaque(10)).toBe(3);
    expect(cantidadDadosDefensa(1)).toBe(1);
    expect(cantidadDadosDefensa(2)).toBe(2);
    expect(cantidadDadosDefensa(8)).toBe(3);
  });

  it('compara de mayor a menor', () => {
    const r = resolverDados([2, 6, 4], [5, 3]);
    expect(r.ataque).toEqual([6, 4, 2]);
    expect(r.defensa).toEqual([5, 3]);
    expect(r.perdidasDefensa).toBe(2);
    expect(r.perdidasAtaque).toBe(0);
  });

  it('el empate lo gana el defensor', () => {
    const r = resolverDados([5, 3], [5, 3, 1]);
    expect(r.perdidasAtaque).toBe(2);
    expect(r.perdidasDefensa).toBe(0);
  });

  it('resultado mixto', () => {
    const r = resolverDados([6, 1, 1], [4, 4, 4]);
    expect(r.perdidasDefensa).toBe(1);
    expect(r.perdidasAtaque).toBe(2);
  });

  it('un dado contra tres compara solo uno', () => {
    const r = resolverDados([6], [1, 1, 1]);
    expect(r.perdidasDefensa + r.perdidasAtaque).toBe(1);
  });
});

describe('canje de tarjetas', () => {
  it('tres iguales o tres distintas', () => {
    expect(esCanjeValido(['galeon', 'galeon', 'galeon'])).toBe(true);
    expect(esCanjeValido(['galeon', 'canon', 'globo'])).toBe(true);
    expect(esCanjeValido(['galeon', 'galeon', 'globo'])).toBe(false);
  });
  it('el comodín completa cualquier trío', () => {
    expect(esCanjeValido(['galeon', 'galeon', 'comodin'])).toBe(true);
    expect(esCanjeValido(['galeon', 'canon', 'comodin'])).toBe(true);
    expect(esCanjeValido(['comodin', 'comodin', 'globo'])).toBe(true);
  });
  it('tienen que ser 3', () => {
    expect(esCanjeValido(['galeon', 'galeon'])).toBe(false);
  });
  it('valores: 4, 7, 10 y después +5', () => {
    expect([1, 2, 3, 4, 5, 6].map(valorCanje)).toEqual([4, 7, 10, 15, 20, 25]);
  });
  it('encuentra un canje en la mano', () => {
    const mano = [
      { pais: 'a', simbolo: 'galeon' as const },
      { pais: 'b', simbolo: 'galeon' as const },
      { pais: 'c', simbolo: 'globo' as const },
      { pais: 'd', simbolo: 'canon' as const },
    ];
    const idx = buscarCanje(mano)!;
    expect(esCanjeValido(idx.map((i) => mano[i].simbolo))).toBe(true);
    expect(buscarCanje(mano.slice(0, 2))).toBeNull();
  });
});

describe('ejércitos por turno', () => {
  it('mínimo 3', () => {
    const G = tablero((_, i) => (i < 4 ? '0' : '1'));
    expect(calcularEjercitos(G, '0')).toBe(3);
  });
  it('países / 2 redondeado para abajo', () => {
    // uno de cada tres países: 17 países sin ningún continente completo
    const G = tablero((_, i) => (i % 3 === 0 ? '0' : '1'));
    expect(IDS_PAISES.filter((id) => G.paises[id].dueno === '0').length).toBe(17);
    expect(calcularEjercitos(G, '0')).toBe(8);
  });
  it('bonus por continente completo', () => {
    const sur = paisesDeContinente('americaSur');
    const oce = paisesDeContinente('oceania');
    const G = tablero((id) => (sur.includes(id) || oce.includes(id) ? '0' : '1'));
    // 10 países => 5, + América del Sur 3 + Oceanía 2
    expect(calcularEjercitos(G, '0')).toBe(10);
    // jugador 1: 40 países => 20 + Asia 7 + Europa 5 + AN 5 + África 3
    expect(calcularEjercitos(G, '1')).toBe(40);
  });
});

describe('objetivos y victoria', () => {
  const orden = ['0', '1', '2'];

  it('objetivo común: 30 países', () => {
    const G = tablero((_, i) => (i < 30 ? '0' : i < 40 ? '1' : '2'));
    expect(verificarVictoria(G, orden, '0', true)?.ganador).toBe('0');
    expect(verificarVictoria(G, orden, '1', true)).toBeUndefined();
    // en la colocación inicial nadie gana por objetivo
    expect(verificarVictoria(G, orden, '0', false)).toBeUndefined();
  });

  it('objetivo de ocupar continentes', () => {
    const asia = paisesDeContinente('asia');
    const sur = paisesDeContinente('americaSur').slice(0, 2);
    const G = tablero((id) => (asia.includes(id) || sur.includes(id) ? '1' : id < 'm' ? '0' : '2'));
    G.jugadores['1'].objetivo = { tipo: 'ocupar', id: 'o3', descripcion: '', requisitos: { asia: 'todo', americaSur: 2 } };
    expect(cumpleObjetivoSecreto(G, '1')).toBe(true);
    expect(verificarVictoria(G, orden, '1', true)?.ganador).toBe('1');
    G.paises[asia[0]].dueno = '0';
    expect(cumpleObjetivoSecreto(G, '1')).toBe(false);
  });

  it('destruir un color: solo cuenta si lo elimina el dueño del objetivo', () => {
    const G = tablero((_, i) => String(i % 3));
    const obj: Objetivo = { tipo: 'destruir', id: 'd', descripcion: '', color: 'verde', victima: null };
    G.jugadores['0'].objetivo = resolverDestruir(obj, '0', G, orden);
    expect(G.jugadores['0'].objetivo).toMatchObject({ victima: '2' });
    G.jugadores['2'].eliminado = true;
    G.jugadores['2'].eliminadoPor = '1';
    expect(cumpleObjetivoSecreto(G, '0')).toBe(false); // lo eliminó otro: queda el objetivo común
    G.jugadores['2'].eliminadoPor = '0';
    expect(cumpleObjetivoSecreto(G, '0')).toBe(true);
  });

  it('destruirse a uno mismo o un color ausente pasa al jugador siguiente', () => {
    const G = tablero((_, i) => String(i % 3));
    const propio = resolverDestruir({ tipo: 'destruir', id: 'd', descripcion: '', color: 'rojo', victima: null }, '0', G, orden);
    expect(propio).toMatchObject({ victima: '1', color: 'azul' });
    const ausente = resolverDestruir({ tipo: 'destruir', id: 'd', descripcion: '', color: 'naranja', victima: null }, '2', G, orden);
    expect(ausente).toMatchObject({ victima: '0', color: 'rojo' });
  });

  it('último en pie gana', () => {
    const G = tablero((_, i) => String(i % 3));
    G.jugadores['1'].eliminado = true;
    G.jugadores['2'].abandono = true;
    expect(verificarVictoria(G, orden, '1', true)?.ganador).toBe('0');
  });
});
