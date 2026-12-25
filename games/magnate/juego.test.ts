import { describe, expect, it } from 'vitest';
import { Client } from 'boardgame.io/client';
import type { Game } from 'boardgame.io';
import { JuegoMagnate } from './juego';
import { CASILLAS, COMPRABLES, DINERO_INICIAL, POS_CARCEL, POS_GRUPO, TOTAL_CASILLAS, precioDe } from './datos';
import {
  alquiler,
  puedeConstruir,
  puedeHipotecar,
  enSubasta,
  puedeVender,
  sePuedeIntercambiar,
  type EstadoMagnate,
} from './reglas';

/** Cliente con el estado inicial retocado por `ajustar`. */
function cliente(numPlayers: number, ajustar?: (G: EstadoMagnate) => void, seed = 'prueba', alEmpezar?: (G: EstadoMagnate) => void) {
  const onBegin = JuegoMagnate.turn!.onBegin!;
  const juego: Game<EstadoMagnate> = {
    ...JuegoMagnate,
    seed,
    turn: {
      ...JuegoMagnate.turn,
      onBegin: (a: any) => {
        (onBegin as any)(a);
        if (a.ctx.turn === 1) alEmpezar?.(a.G);
      },
    },
    setup: (c: any) => {
      const G = (JuegoMagnate.setup as any)(c);
      ajustar?.(G);
      return G;
    },
  } as any;
  const c = Client({ game: juego, numPlayers, debug: false });
  c.start();
  return c;
}
const estado = (c: ReturnType<typeof cliente>) => c.getState()!;
const como = (c: ReturnType<typeof cliente>, p: string) => {
  c.updatePlayerID(p);
  return c.moves as any;
};

describe('tablero', () => {
  it('tiene 40 casillas, 28 comprables y 8 grupos', () => {
    expect(TOTAL_CASILLAS).toBe(40);
    expect(COMPRABLES).toHaveLength(28);
    expect(Object.keys(POS_GRUPO)).toHaveLength(8);
    expect(CASILLAS[POS_CARCEL].tipo).toBe('carcel');
    expect(CASILLAS[30].tipo).toBe('irCarcel');
    for (const c of CASILLAS) if (c.tipo === 'propiedad') expect(c.alquileres).toHaveLength(6);
  });
});

describe('reglas', () => {
  const base = () => {
    const c = cliente(2);
    return structuredClone(estado(c).G) as EstadoMagnate;
  };

  it('alquiler simple, doble con el grupo completo y con casas', () => {
    const G = base();
    G.props[1].dueno = '0';
    expect(alquiler(G, 1, 7)).toBe(2);
    G.props[3].dueno = '0';
    expect(alquiler(G, 1, 7)).toBe(4);
    G.props[1].casas = 2;
    expect(alquiler(G, 1, 7)).toBe(30);
    G.props[1].casas = 5;
    expect(alquiler(G, 1, 7)).toBe(250);
    G.props[3].hipotecada = true;
    expect(alquiler(G, 3, 7)).toBe(0);
  });

  it('estaciones y servicios', () => {
    const G = base();
    G.props[5].dueno = '1';
    expect(alquiler(G, 5, 7)).toBe(25);
    G.props[15].dueno = '1';
    G.props[25].dueno = '1';
    expect(alquiler(G, 5, 7)).toBe(100);
    G.props[12].dueno = '0';
    expect(alquiler(G, 12, 8)).toBe(32);
    G.props[28].dueno = '0';
    expect(alquiler(G, 12, 8)).toBe(80);
  });

  it('se construye y se vende parejo, y no se hipoteca con casas en el grupo', () => {
    const G = base();
    expect(puedeConstruir(G, '0', 1)).toBe(false); // no tiene el grupo
    G.props[1].dueno = '0';
    G.props[3].dueno = '0';
    expect(puedeConstruir(G, '0', 1)).toBe(true);
    G.props[1].casas = 1;
    expect(puedeConstruir(G, '0', 1)).toBe(false); // primero en Mataderos
    expect(puedeConstruir(G, '0', 3)).toBe(true);
    expect(puedeVender(G, '0', 1)).toBe(true);
    expect(puedeVender(G, '0', 3)).toBe(false);
    expect(puedeHipotecar(G, '0', 3)).toBe(false);
    G.props[1].casas = 0;
    expect(puedeHipotecar(G, '0', 3)).toBe(true);
  });
});

describe('partida', () => {
  it('tirar, comprar y terminar el turno', () => {
    const c = cliente(2);
    const p = estado(c).ctx.currentPlayer;
    let G = estado(c).G;
    // forzamos hasta caer en algo comprable (la semilla es fija, así que es determinista)
    como(c, p).tirarDados();
    G = estado(c).G;
    const pos = G.jugadores[p].pos;
    expect(G.dados).not.toBeNull();
    expect(pos).toBe((G.dados![0] + G.dados![1]) % 40);
    if (G.etapa === 'comprar') {
      como(c, p).comprar();
      G = estado(c).G;
      expect(G.props[pos].dueno).toBe(p);
      expect(G.jugadores[p].dinero).toBe(DINERO_INICIAL - precioDe(pos));
    }
    if (G.etapa === 'fin') {
      como(c, p).terminarTurno();
      expect(estado(c).ctx.currentPlayer).not.toBe(p);
    } else {
      expect(G.etapa).toBe('tirar'); // sacó dobles
    }
  });

  it('el que no está en turno no puede tirar', () => {
    const c = cliente(2);
    const p = estado(c).ctx.currentPlayer;
    const otro = p === '0' ? '1' : '0';
    como(c, otro).tirarDados();
    expect(estado(c).G.dados).toBeNull();
  });

  it('pagar la multa para salir de la cárcel', () => {
    const c = cliente(2, (G) => {
      G.jugadores['0'].pos = POS_CARCEL;
      G.jugadores['0'].enCarcel = true;
    });
    como(c, '0').pagarCarcel();
    const G = estado(c).G;
    expect(G.jugadores['0'].enCarcel).toBe(false);
    expect(G.jugadores['0'].dinero).toBe(DINERO_INICIAL - 50);
    expect(G.etapa).toBe('tirar');
  });

  it('deuda al comenzar el turno: hipotecar para cubrirla', () => {
    const c = cliente(2, (G) => {
      G.jugadores['0'].dinero = -20;
      G.props[39].dueno = '0';
    });
    let G = estado(c).G;
    expect(G.etapa).toBe('deuda');
    como(c, '0').tirarDados();
    expect(estado(c).G.dados).toBeNull(); // no puede tirar con deuda
    como(c, '0').hipotecar(39);
    G = estado(c).G;
    expect(G.jugadores['0'].dinero).toBe(180);
    expect(G.etapa).toBe('tirar');
  });

  it('quiebra: las propiedades pasan al acreedor y gana el otro', () => {
    const c = cliente(2, (G) => {
      G.jugadores['0'].dinero = -500;
      G.jugadores['0'].acreedor = '1';
      G.props[1].dueno = '0';
      G.props[1].hipotecada = true;
    });
    como(c, '0').declararQuiebra();
    const s = estado(c);
    expect(s.G.props[1].dueno).toBe('1');
    expect(s.G.jugadores['0'].quebrado).toBe(true);
    // el acreedor se queda con lo que tenía el quebrado (-500) y paga 10% de interés por la hipotecada
    expect(s.G.jugadores['1'].dinero).toBe(DINERO_INICIAL - 500 - 3);
    expect(s.ctx.gameover).toMatchObject({ ganador: '1' });
  });

  it('abandonar con 3 jugadores: sus propiedades vuelven al banco y sigue la partida', () => {
    const c = cliente(3, (G) => {
      G.props[5].dueno = '2';
    });
    como(c, '2').abandonar();
    const s = estado(c);
    expect(s.G.props[5].dueno).toBeNull();
    expect(s.G.subasta?.pos).toBe(5); // vuelve al banco y se subasta
    expect(s.G.jugadores['2'].abandono).toBe(true);
    expect(s.ctx.gameover).toBeUndefined();
  });

  it('intercambio: propuesta, aceptación y validaciones', () => {
    const c = cliente(2, (G) => {
      G.props[1].dueno = '0';
      G.props[3].dueno = '1';
    });
    // no puede pedir algo que el otro no tiene, ni más plata de la que tiene
    como(c, '0').proponerIntercambio({ para: '1', da: [1], plataDa: 0, libresDa: 0, pide: [5], plataPide: 0, libresPide: 0 });
    expect(estado(c).G.oferta).toBeNull();
    como(c, '0').proponerIntercambio({ para: '1', da: [], plataDa: 0, libresDa: 0, pide: [3], plataPide: 99999, libresPide: 0 });
    expect(estado(c).G.oferta).toBeNull();
    // propuesta válida: Villa Lugano + $100 por Mataderos
    como(c, '0').proponerIntercambio({ para: '1', da: [1], plataDa: 100, libresDa: 0, pide: [3], plataPide: 0, libresPide: 0 });
    expect(estado(c).G.oferta).not.toBeNull();
    como(c, '1').responderIntercambio(true);
    const G = estado(c).G;
    expect(G.oferta).toBeNull();
    expect(G.props[1].dueno).toBe('1');
    expect(G.props[3].dueno).toBe('0');
    expect(G.jugadores['0'].dinero).toBe(DINERO_INICIAL - 100);
    expect(G.jugadores['1'].dinero).toBe(DINERO_INICIAL + 100);
  });

  it('al terminar las rondas gana el de mayor patrimonio', () => {
    const c = cliente(2, (G) => {
      G.rondaMax = 1;
      G.props[39].dueno = '1';
    });
    for (let k = 0; k < 40 && !estado(c).ctx.gameover; k++) {
      const s = estado(c);
      const m = como(c, s.ctx.currentPlayer);
      if (s.G.etapa === 'tirar') m.tirarDados();
      else if (s.G.etapa === 'comprar') m.noComprar();
      else if (s.G.etapa === 'subasta') {
        for (const q of enSubasta(s.G, s.ctx.playOrder)) como(c, q).retirarse();
      } else if (s.G.etapa === 'fin') m.terminarTurno();
      else m.declararQuiebra();
    }
    expect(estado(c).ctx.gameover).toBeDefined();
    expect(estado(c).G.ronda).toBe(2);
  });

  it('el orden de los mazos no se manda a los jugadores', () => {
    const vista = (JuegoMagnate.playerView as any)({ G: estado(cliente(2)).G, ctx: {}, playerID: '0' });
    expect(vista.mazos.suerte).toEqual([]);
    expect(vista.mazos.comunidad).toEqual([]);
  });
});

/** Si al jugador le falta una sola propiedad de un grupo, ofrece el doble de su precio. */
function buscarTrato(G: EstadoMagnate, p: string) {
  for (const posiciones of Object.values(POS_GRUPO)) {
    const ajenas = posiciones.filter((i) => G.props[i].dueno !== p);
    if (ajenas.length !== 1) continue;
    const pos = ajenas[0];
    const q = G.props[pos].dueno;
    if (q === null || !sePuedeIntercambiar(G, q, pos)) continue;
    const plataDa = Math.min(G.jugadores[p].dinero, precioDe(pos) * 2);
    if (plataDa <= 0) continue;
    return { para: q, da: [], plataDa, libresDa: 0, pide: [pos], plataPide: 0, libresPide: 0 };
  }
  return null;
}

/** Un jugador automático simple: compra todo lo que puede, construye, y se defiende de las deudas. */
function jugarSola(numPlayers: number, seed: string, maxMovimientos = 6000) {
  const c = cliente(numPlayers, undefined, seed);
  const intentados = new Set<string>();
  for (let k = 0; k < maxMovimientos; k++) {
    const s = estado(c);
    if (s.ctx.gameover) return s;
    const p = s.ctx.currentPlayer;
    const G = s.G;
    const m = como(c, p);
    const j = G.jugadores[p];
    const antes = s._stateID;

    // invariantes
    for (const pos of COMPRABLES) {
      const e = G.props[pos];
      if (e.hipotecada) expect(e.casas).toBe(0);
      expect(e.casas).toBeGreaterThanOrEqual(0);
      expect(e.casas).toBeLessThanOrEqual(5);
    }
    if (G.ultimaTarjeta) expect(s.ctx.playOrder).toContain(G.ultimaTarjeta.jugador); // se sabe quién la sacó
    if (G.etapa !== 'deuda' && G.etapa !== 'comprar' && G.etapa !== 'subasta' && j.dinero < 0) throw new Error(G.etapa + ' ' + j.dinero + '\n' + G.log.slice(-8).map((l) => l.texto).join('\n'));

    switch (G.etapa) {
      case 'tirar':
        if (j.enCarcel && j.cartasLibre.length) m.usarTarjetaLibre();
        else if (j.enCarcel && j.dinero > 300) m.pagarCarcel();
        else m.tirarDados();
        break;
      case 'comprar':
        if (j.dinero >= precioDe(j.pos)) m.comprar();
        else m.noComprar();
        break;
      case 'subasta': {
        // cada participante puja hasta el precio de lista si le alcanza; si no, se retira
        const sub = G.subasta!;
        const quien = enSubasta(G, s.ctx.playOrder).find((q) => q !== sub.ganador)!;
        const oferta = sub.mejor + 10;
        if (oferta <= precioDe(sub.pos) && oferta <= G.jugadores[quien].dinero) como(c, quien).pujar(oferta);
        else como(c, quien).retirarse();
        break;
      }
      case 'fin': {
        if (G.oferta) {
          como(c, G.oferta.para).responderIntercambio(true);
          break;
        }
        const pos = COMPRABLES.find((i) => puedeConstruir(G, p, i) && j.dinero > 50);
        if (pos !== undefined) {
          m.construir(pos);
          break;
        }
        const clave = `${s.ctx.turn}`;
        const trato = intentados.has(clave) ? null : buscarTrato(G, p);
        intentados.add(clave);
        if (trato) m.proponerIntercambio(trato);
        else m.terminarTurno();
        break;
      }
      case 'deuda': {
        const vender = COMPRABLES.find((i) => puedeVender(G, p, i));
        const hip = COMPRABLES.find((i) => puedeHipotecar(G, p, i));
        if (vender !== undefined) m.venderCasa(vender);
        else if (hip !== undefined) m.hipotecar(hip);
        else m.declararQuiebra();
        break;
      }
    }
    expect(estado(c)._stateID).not.toBe(antes); // ningún movimiento del bot fue inválido
  }
  return estado(c);
}

describe('reglas oficiales', () => {
  it('16 tarjetas en cada mazo', () => {
    const G = estado(cliente(2)).G;
    expect(G.cantidadMazo.suerte).toBe(16);
    expect(G.cantidadMazo.comunidad).toBe(16);
  });

  it('si no la compra, se subasta entre todos y gana la oferta más alta', () => {
    // forzamos la etapa de compra parando al jugador 0 en Villa Lugano
    const c2 = cliente(3, undefined, 'prueba', (G) => {
      G.jugadores['0'].pos = 1;
      G.etapa = 'comprar';
    });
    como(c2, '0').noComprar();
    expect(estado(c2).G.subasta?.pos).toBe(1);
    como(c2, '1').pujar(10);
    como(c2, '2').pujar(30);
    como(c2, '0').pujar(20); // menor que la mejor: no vale
    expect(estado(c2).G.subasta?.mejor).toBe(30);
    como(c2, '2').retirarse(); // el que va ganando no se puede retirar
    expect(estado(c2).G.subasta?.ganador).toBe('2');
    como(c2, '0').retirarse();
    como(c2, '1').retirarse();
    const G = estado(c2).G;
    expect(G.subasta).toBeNull();
    expect(G.props[1].dueno).toBe('2');
    expect(G.jugadores['2'].dinero).toBe(DINERO_INICIAL - 30);
    expect(G.etapa).toBe('fin');
  });

  it('el banco tiene 32 casas: sin casas no se construye', () => {
    const c = cliente(2, (G) => {
      G.props[1].dueno = '0';
      G.props[3].dueno = '0';
      G.casasBanco = 1;
    });
    como(c, '0').construir(1);
    como(c, '0').construir(3);
    const G = estado(c).G;
    expect(G.props[1].casas).toBe(1);
    expect(G.props[3].casas).toBe(0);
    expect(G.casasBanco).toBe(0);
  });

  it('el hotel devuelve 4 casas al banco', () => {
    const c = cliente(2, (G) => {
      G.props[1] = { dueno: '0', casas: 4, hipotecada: false };
      G.props[3] = { dueno: '0', casas: 4, hipotecada: false };
      G.casasBanco = 24;
    });
    como(c, '0').construir(1);
    const G = estado(c).G;
    expect(G.props[1].casas).toBe(5);
    expect(G.casasBanco).toBe(28);
    expect(G.hotelesBanco).toBe(11);
  });

  it('se puede hipotecar fuera del propio turno', () => {
    const c = cliente(2, (G) => {
      G.props[39].dueno = '1';
    });
    como(c, '1').hipotecar(39);
    expect(estado(c).G.props[39].hipotecada).toBe(true);
    expect(estado(c).G.jugadores['1'].dinero).toBe(DINERO_INICIAL + 200);
  });

  it('recibir una propiedad hipotecada en un intercambio cobra 10% de interés', () => {
    const c = cliente(2, (G) => {
      G.props[39] = { dueno: '1', casas: 0, hipotecada: true };
    });
    como(c, '0').proponerIntercambio({ para: '1', da: [], plataDa: 100, libresDa: 0, pide: [39], plataPide: 0, libresPide: 0 });
    como(c, '1').responderIntercambio(true);
    const G = estado(c).G;
    expect(G.props[39].dueno).toBe('0');
    expect(G.jugadores['0'].dinero).toBe(DINERO_INICIAL - 100 - 20);
  });
});

describe('partidas simuladas', () => {
  for (const n of [2, 3, 4, 6]) {
    it(`${n} jugadores: se juega completa sin trabas`, () => {
      const s = jugarSola(n, `sim-${n}`);
      expect(s.ctx.gameover).toBeDefined();
      expect(s.ctx.gameover.ganador ?? s.ctx.gameover.empate).toBeDefined();
      const total = Object.values(s.G.jugadores).filter((j) => !j.quebrado).length;
      expect(total).toBeGreaterThanOrEqual(1);
    });
  }
});
