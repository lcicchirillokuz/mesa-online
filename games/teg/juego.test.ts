import { describe, expect, it } from 'vitest';
import { Client } from 'boardgame.io/client';
import { JuegoConquista, disponiblesParaReagrupar } from './juego';
import { IDS_PAISES, PAISES } from './datos';
import { buscarCanje, type EstadoTEG } from './reglas';

type C = ReturnType<typeof crearCliente>;

function crearCliente(numPlayers: number, seed: string, juego = JuegoConquista) {
  return Client({ game: { ...juego, seed }, numPlayers, debug: false });
}

/** Estado completo (sin playerView), como lo ve el servidor. */
const completo = (c: C) => c.store.getState() as any as { G: EstadoTEG; ctx: any; _stateID: number };

function mover(c: C, nombre: string, ...args: any[]) {
  const antes = completo(c)._stateID;
  c.updatePlayerID(completo(c).ctx.currentPlayer);
  (c.moves as any)[nombre](...args);
  return completo(c)._stateID !== antes;
}

/** Bot sencillo: juega un turno completo. Devuelve cuántos movimientos válidos hizo. */
function jugarTurno(c: C): number {
  let hechos = 0;
  const yo = () => completo(c).ctx.currentPlayer as string;
  const G = () => completo(c).G;
  const mios = () => IDS_PAISES.filter((id) => G().paises[id].dueno === yo());
  const frontera = (id: string) => PAISES[id].limitrofes.some((v) => G().paises[v].dueno !== yo());
  const hacer = (n: string, ...a: any[]) => {
    const ok = mover(c, n, ...a);
    if (!ok) throw new Error(`Movimiento inválido inesperado: ${n}(${JSON.stringify(a)}) etapa=${G().etapa}`);
    hechos++;
  };
  const yoInicial = yo();

  if (G().etapa === 'colocacion') {
    const destino = mios().find(frontera) ?? mios()[0];
    hacer('colocar', destino, G().porColocar);
    return hechos;
  }
  if (G().etapa === 'incorporar') {
    let canje = buscarCanje(G().jugadores[yo()].cartas);
    while (canje) {
      hacer('canjear', canje);
      canje = buscarCanje(G().jugadores[yo()].cartas);
    }
    const destino = [...mios()].filter(frontera).sort((a, b) => G().paises[b].ejercitos - G().paises[a].ejercitos)[0] ?? mios()[0];
    if (G().porColocar > 0) hacer('colocar', destino, G().porColocar);
    if (G().etapa === 'incorporar') hacer('terminarIncorporacion');
  }
  // Ataca mientras tenga ventaja o al menos 4 ejércitos (agresivo para que la partida termine).
  for (let i = 0; i < 200 && G().etapa === 'atacar' && !completo(c).ctx.gameover; i++) {
    let mejor: [string, string] | null = null;
    let dif = -Infinity;
    for (const o of mios()) {
      const eo = G().paises[o].ejercitos;
      if (eo < 2) continue;
      for (const d of PAISES[o].limitrofes) {
        if (G().paises[d].dueno === yo()) continue;
        const x = eo - G().paises[d].ejercitos;
        if ((x > 0 || eo >= 4) && x > dif) { dif = x; mejor = [o, d]; }
      }
    }
    if (!mejor) break;
    hacer('atacar', mejor[0], mejor[1]);
    const cq = G().conquista;
    if (cq && !completo(c).ctx.gameover) hacer('moverTrasConquista', cq.maxExtra);
  }
  if (completo(c).ctx.gameover || yo() !== yoInicial) return hechos;
  if (G().etapa === 'atacar') hacer('terminarAtaque');
  // Reagrupe: los países interiores mandan sus ejércitos un paso hacia la frontera.
  const dist: Record<string, number> = {};
  const cola = mios().filter(frontera);
  cola.forEach((id) => (dist[id] = 0));
  while (cola.length) {
    const p = cola.shift()!;
    for (const v of PAISES[p].limitrofes)
      if (G().paises[v].dueno === yo() && dist[v] === undefined) { dist[v] = dist[p] + 1; cola.push(v); }
  }
  for (const id of mios().sort((a, b) => (dist[b] ?? 0) - (dist[a] ?? 0))) {
    if (!dist[id]) continue;
    const disp = disponiblesParaReagrupar(G(), id);
    const vecino = PAISES[id].limitrofes.find((v) => G().paises[v].dueno === yo() && dist[v] === dist[id] - 1);
    if (disp > 0 && vecino) hacer('reagrupar', id, vecino, disp);
  }
  hacer('terminarTurno');
  return hechos;
}

function verificarInvariantes(c: C) {
  const { G } = completo(c);
  for (const id of IDS_PAISES) {
    expect(G.paises[id].ejercitos).toBeGreaterThanOrEqual(1);
    expect(G.jugadores[G.paises[id].dueno]).toBeDefined();
  }
  for (const [p, j] of Object.entries(G.jugadores)) {
    const tiene = IDS_PAISES.some((id) => G.paises[id].dueno === p);
    expect(tiene).toBe(!j.eliminado);
    expect(j.cantidadCartas).toBe(j.cartas.length);
  }
  const total = G.mazo.length + G.descarte.length + Object.values(G.jugadores).reduce((s, j) => s + j.cartas.length, 0);
  expect(total).toBe(50);
}

function simular(numPlayers: number, seed: string, maxTurnos = 1500) {
  const c = crearCliente(numPlayers, seed);
  c.start();
  let turnos = 0;
  while (!completo(c).ctx.gameover && turnos < maxTurnos) {
    const antes = completo(c)._stateID;
    jugarTurno(c);
    expect(completo(c)._stateID, 'el turno no avanzó (deadlock)').not.toBe(antes);
    verificarInvariantes(c);
    turnos++;
  }
  return { c, turnos, gameover: completo(c).ctx.gameover };
}

export { simular, completo };
describe('partida simulada', () => {
  it('3 jugadores: la colocación inicial avanza y se llega a un ganador sin trabarse', () => {
    const { gameover, turnos, c } = simular(3, 'semilla-3');
    expect(gameover?.ganador).toBeDefined();
    expect(turnos).toBeGreaterThan(6);
  });

  it.each([2, 4, 5, 6])('%i jugadores: termina sin trabarse', (n) => {
    const { gameover } = simular(n, `semilla-${n}`);
    expect(gameover).toBeDefined();
  });

  it('varias semillas con 3 jugadores', () => {
    for (let s = 0; s < 8; s++) expect(simular(3, `s${s}`).gameover).toBeDefined();
  });
});

describe('movimientos', () => {
  it('la colocación inicial da 5 y después 3 ejércitos y pasa a la fase de juego', () => {
    const c = crearCliente(3, 'col');
    c.start();
    expect(completo(c).ctx.phase).toBe('colocacion');
    expect(completo(c).G.porColocar).toBe(5);
    for (let i = 0; i < 3; i++) jugarTurno(c);
    expect(completo(c).G.porColocar).toBe(3);
    for (let i = 0; i < 3; i++) jugarTurno(c);
    expect(completo(c).ctx.phase).toBe('juego');
    expect(completo(c).G.etapa).toBe('incorporar');
    expect(completo(c).ctx.currentPlayer).toBe('0');
  });

  it('rechaza movimientos inválidos y de otros jugadores', () => {
    const c = crearCliente(2, 'inv');
    c.start();
    const G = completo(c).G;
    const ajeno = IDS_PAISES.find((id) => G.paises[id].dueno === '1')!;
    const propio = IDS_PAISES.find((id) => G.paises[id].dueno === '0')!;
    expect(mover(c, 'colocar', ajeno, 1)).toBe(false);
    expect(mover(c, 'colocar', propio, 6)).toBe(false);
    expect(mover(c, 'colocar', propio, 0)).toBe(false);
    // el jugador 1 no puede colocar en el turno del 0
    c.updatePlayerID('1');
    const antes = completo(c)._stateID;
    (c.moves as any).colocar(ajeno, 1);
    expect(completo(c)._stateID).toBe(antes);
  });

  it('playerView oculta cartas y objetivos ajenos y el mazo', () => {
    const c = crearCliente(3, 'pv');
    c.start();
    c.updatePlayerID('1');
    const visto = c.getState()!.G as EstadoTEG;
    expect(visto.jugadores['1'].objetivo).not.toBeNull();
    expect(visto.jugadores['0'].objetivo).toBeNull();
    expect(visto.jugadores['2'].objetivo).toBeNull();
    expect(visto.mazo).toEqual([]);
    expect(visto.cantidadMazo).toBe(50);
  });

  it('abandonar fuera de turno: se saltean sus turnos', () => {
    const c = crearCliente(3, 'ab');
    c.start();
    c.updatePlayerID('1');
    (c.moves as any).abandonar();
    expect(completo(c).G.jugadores['1'].abandono).toBe(true);
    jugarTurno(c); // juega el 0
    expect(completo(c).ctx.currentPlayer).toBe('2');
    // si abandona otro más, gana el que queda
    c.updatePlayerID('0');
    (c.moves as any).abandonar();
    expect(completo(c).ctx.gameover?.ganador).toBe('2');
  });

  it('mazo vacío: se mezclan las usadas; al eliminar a alguien se queda con sus cartas y se saltea su turno', () => {
    // Partida armada a mano, directamente en la fase de juego.
    const juego = {
      ...JuegoConquista,
      setup: (ctx: any) => {
        const G = JuegoConquista.setup!(ctx) as EstadoTEG;
        IDS_PAISES.forEach((id, i) => (G.paises[id] = { dueno: i % 2 ? '0' : '2', ejercitos: 1 }));
        G.paises['argentina'] = { dueno: '0', ejercitos: 40 };
        G.paises['chile'] = { dueno: '1', ejercitos: 1 };
        G.jugadores['1'].cartas = [{ pais: 'peru', simbolo: 'galeon' }];
        G.jugadores['0'].objetivo = { tipo: 'ocupar', id: 'x', descripcion: 'imposible', requisitos: { asia: 99 } };
        G.descarte = G.mazo.filter((k) => k.pais !== 'peru');
        G.mazo = [];
        G.cantidadMazo = 0;
        for (const j of Object.values(G.jugadores)) { j.rondasIniciales = 2; j.cantidadCartas = j.cartas.length; }
        return G;
      },
      phases: {
        ...JuegoConquista.phases,
        colocacion: { ...JuegoConquista.phases!.colocacion, start: false },
        juego: { ...JuegoConquista.phases!.juego, start: true },
      },
    };
    const c = crearCliente(3, 'mazo', juego as any);
    c.start();
    const G = () => completo(c).G;
    expect(completo(c).ctx.gameover).toBeUndefined();
    expect(G().etapa).toBe('incorporar');
    expect(mover(c, 'colocar', 'argentina', G().porColocar)).toBe(true);
    expect(G().etapa).toBe('atacar'); // sin canje posible pasa solo a atacar
    let intentos = 0;
    while (G().paises['chile'].dueno !== '0' && intentos++ < 50) expect(mover(c, 'atacar', 'argentina', 'chile')).toBe(true);
    expect(G().jugadores['1'].eliminado).toBe(true);
    expect(G().jugadores['1'].eliminadoPor).toBe('0');
    expect(G().jugadores['0'].cartas.map((k) => k.pais)).toContain('peru');
    expect(mover(c, 'terminarTurno')).toBe(true);
    expect(G().log.some((l) => l.texto.includes('Se mezclaron'))).toBe(true);
    expect(G().jugadores['0'].cartas.length).toBe(2);
    expect(G().mazo.length).toBe(48);
    expect(completo(c).ctx.currentPlayer).toBe('2');
    verificarInvariantes(c);
  });

  it('canjear suma 4, 7, 10 ejércitos y devuelve las cartas al descarte', () => {
    const juego = {
      ...JuegoConquista,
      setup: (ctx: any) => {
        const G = JuegoConquista.setup!(ctx) as EstadoTEG;
        const mano = G.mazo.splice(0, 0);
        const tomar = (pais: string) => { const i = G.mazo.findIndex((k) => k.pais === pais); mano.push(...G.mazo.splice(i, 1)); };
        ['alaska', 'alemania', 'borneo', 'chile', 'colombia', 'egipto', 'arabia', 'aral', 'australia'].forEach(tomar);
        G.jugadores['0'].cartas = mano; // 3 galeones, 3 globos, 3 cañones
        for (const j of Object.values(G.jugadores)) { j.rondasIniciales = 2; j.cantidadCartas = j.cartas.length; }
        G.cantidadMazo = G.mazo.length;
        return G;
      },
      phases: {
        ...JuegoConquista.phases,
        colocacion: { ...JuegoConquista.phases!.colocacion, start: false },
        juego: { ...JuegoConquista.phases!.juego, start: true },
      },
    };
    const c = crearCliente(2, 'canje', juego as any);
    c.start();
    const G = () => completo(c).G;
    const base = G().porColocar;
    expect(mover(c, 'canjear', [0, 1, 3])).toBe(false); // galeón, galeón, globo: inválido
    expect(mover(c, 'canjear', [0, 1, 2])).toBe(true);
    expect(G().porColocar).toBe(base + 4);
    expect(mover(c, 'canjear', [0, 3, 4])).toBe(false); // ahora: globo, globo, cañón... inválido
    expect(mover(c, 'canjear', [0, 1, 2])).toBe(true);
    expect(G().porColocar).toBe(base + 4 + 7);
    expect(mover(c, 'canjear', [0, 1, 2])).toBe(true);
    expect(G().porColocar).toBe(base + 4 + 7 + 10);
    expect(G().jugadores['0'].cartas.length).toBe(0);
    expect(G().descarte.length).toBe(9);
    expect(G().jugadores['0'].canjes).toBe(3);
  });
});
