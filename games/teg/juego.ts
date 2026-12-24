/**
 * Conquista: reglas para boardgame.io. Todo se valida en el servidor
 * (movimientos con `client: false`), el azar sale de `random` (sembrado por el
 * servidor) y la información secreta se oculta con `playerView`.
 */
import type { Ctx, Game } from 'boardgame.io';
import { INVALID_MOVE, Stage } from 'boardgame.io/core';
import { IDS_PAISES, PAISES, sonLimitrofes } from './datos';
import {
  COLORES,
  EJERCITOS_COLOCACION_INICIAL,
  OBJETIVOS_OCUPAR,
  cumpleObjetivoSecreto,
  buscarCanje,
  calcularEjercitos,
  cantidadDadosAtaque,
  cantidadDadosDefensa,
  crearMazo,
  esCanjeValido,
  infoColor,
  jugadoresActivos,
  paisesDe,
  resolverDados,
  valorCanje,
  verificarVictoria,
  type EstadoTEG,
  type Objetivo,
} from './reglas';

type Contexto = {
  G: EstadoTEG;
  ctx: Ctx;
  events: any;
  random: any;
  playerID: string;
};

const MAX_LOG = 80;

function registrar(G: EstadoTEG, texto: string) {
  G.contadorLog += 1;
  G.log.push({ n: G.contadorLog, texto });
  if (G.log.length > MAX_LOG) G.log.splice(0, G.log.length - MAX_LOG);
}

const nombreJ = (G: EstadoTEG, p: string) => `${infoColor(G.jugadores[p].color).nombre} (J${Number(p) + 1})`;
const nombreP = (id: string) => PAISES[id]?.nombre ?? id;

function esEnteroPositivo(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n > 0;
}

function sincronizarCartas(G: EstadoTEG) {
  for (const j of Object.values(G.jugadores)) j.cantidadCartas = j.cartas.length;
  G.cantidadMazo = G.mazo.length;
}

/** Índice (en playOrder) del próximo jugador activo después de `desde`. */
function siguienteActivo(G: EstadoTEG, ctx: Ctx, desde: number): number {
  const n = ctx.playOrder.length;
  for (let k = 1; k <= n; k++) {
    const i = (desde + k) % n;
    const p = ctx.playOrder[i];
    if (!G.jugadores[p].eliminado && !G.jugadores[p].abandono) return i;
  }
  return desde; // nadie más activo: la partida ya terminó por endIf
}

const ordenSaltandoInactivos = {
  first: ({ G, ctx }: { G: EstadoTEG; ctx: Ctx }) => siguienteActivo(G, ctx, ctx.playOrder.length - 1),
  next: ({ G, ctx }: { G: EstadoTEG; ctx: Ctx }) => siguienteActivo(G, ctx, ctx.playOrderPos),
};

// ---------------------------------------------------------------- movimientos

function colocar({ G, ctx, events, playerID }: Contexto, pais: string, cantidad = 1) {
  if (playerID !== ctx.currentPlayer) return INVALID_MOVE;
  if (G.etapa !== 'colocacion' && G.etapa !== 'incorporar') return INVALID_MOVE;
  if (!esEnteroPositivo(cantidad) || cantidad > G.porColocar) return INVALID_MOVE;
  if (G.paises[pais]?.dueno !== playerID) return INVALID_MOVE;

  G.paises[pais].ejercitos += cantidad;
  G.porColocar -= cantidad;
  registrar(G, `${nombreJ(G, playerID)} puso ${cantidad} en ${nombreP(pais)}.`);

  if (G.porColocar === 0) {
    if (G.etapa === 'colocacion') {
      G.jugadores[playerID].rondasIniciales += 1;
      const faltan = jugadoresActivos(G, ctx.playOrder).some(
        (p) => G.jugadores[p].rondasIniciales < EJERCITOS_COLOCACION_INICIAL.length,
      );
      if (faltan) events.endTurn();
      else {
        registrar(G, 'Termina la colocación inicial. ¡Empieza la guerra!');
        events.endPhase();
      }
    } else if (!buscarCanje(G.jugadores[playerID].cartas)) {
      // Sin canje posible: pasa solo a la etapa de ataque.
      G.etapa = 'atacar';
    }
  }
}

function terminarIncorporacion({ G, ctx, playerID }: Contexto) {
  if (playerID !== ctx.currentPlayer || G.etapa !== 'incorporar' || G.porColocar > 0) return INVALID_MOVE;
  G.etapa = 'atacar';
}

function canjear({ G, ctx, playerID }: Contexto, indices: number[]) {
  if (playerID !== ctx.currentPlayer || G.etapa !== 'incorporar') return INVALID_MOVE;
  const j = G.jugadores[playerID];
  if (!Array.isArray(indices) || indices.length !== 3 || new Set(indices).size !== 3) return INVALID_MOVE;
  if (indices.some((i) => !Number.isInteger(i) || i < 0 || i >= j.cartas.length)) return INVALID_MOVE;
  const cartas = indices.map((i) => j.cartas[i]);
  if (!esCanjeValido(cartas.map((c) => c.simbolo))) return INVALID_MOVE;

  j.canjes += 1;
  const valor = valorCanje(j.canjes);
  G.porColocar += valor;
  j.cartas = j.cartas.filter((_, i) => !indices.includes(i));
  G.descarte.push(...cartas);
  sincronizarCartas(G);
  registrar(G, `${nombreJ(G, playerID)} canjeó 3 tarjetas (canje nº ${j.canjes}) y recibe ${valor} ejércitos.`);
}

function atacar({ G, ctx, random, playerID }: Contexto, desde: string, hacia: string) {
  if (playerID !== ctx.currentPlayer || G.etapa !== 'atacar') return INVALID_MOVE;
  const o = G.paises[desde];
  const d = G.paises[hacia];
  if (!o || !d || o.dueno !== playerID || d.dueno === playerID) return INVALID_MOVE;
  if (o.ejercitos < 2 || !sonLimitrofes(desde, hacia)) return INVALID_MOVE;

  G.conquista = null;
  const defensor = d.dueno;
  const dadosA: number[] = Array.from({ length: cantidadDadosAtaque(o.ejercitos) }, () => random.D6());
  const dadosD: number[] = Array.from({ length: cantidadDadosDefensa(d.ejercitos) }, () => random.D6());
  const r = resolverDados(dadosA, dadosD);
  o.ejercitos -= r.perdidasAtaque;
  d.ejercitos -= r.perdidasDefensa;

  let conquistado = false;
  if (d.ejercitos <= 0) {
    conquistado = true;
    d.dueno = playerID;
    d.ejercitos = 1;
    o.ejercitos -= 1;
    G.conquistoEnTurno = true;
    const maxExtra = Math.min(2, o.ejercitos - 1);
    G.conquista = maxExtra > 0 ? { desde, hacia, maxExtra } : null;
  }

  G.ultimoAtaque = {
    id: (G.ultimoAtaque?.id ?? 0) + 1,
    desde,
    hacia,
    atacante: playerID,
    defensor,
    dadosAtaque: r.ataque,
    dadosDefensa: r.defensa,
    perdidasAtaque: r.perdidasAtaque,
    perdidasDefensa: r.perdidasDefensa,
    conquistado,
  };
  registrar(
    G,
    `${nombreJ(G, playerID)} atacó ${nombreP(hacia)} desde ${nombreP(desde)}: [${r.ataque.join(' ')}] contra [${r.defensa.join(' ')}]. ` +
      `Pierde ${r.perdidasAtaque}, el defensor pierde ${r.perdidasDefensa}.` +
      (conquistado ? ` ¡Conquistó ${nombreP(hacia)}!` : ''),
  );

  if (conquistado && paisesDe(G, defensor).length === 0) {
    const v = G.jugadores[defensor];
    v.eliminado = true;
    v.eliminadoPor = playerID;
    G.jugadores[playerID].cartas.push(...v.cartas);
    v.cartas = [];
    sincronizarCartas(G);
    registrar(G, `${nombreJ(G, defensor)} quedó eliminado por ${nombreJ(G, playerID)}, que se queda con sus tarjetas.`);
  }
}

function moverTrasConquista({ G, ctx, playerID }: Contexto, cantidad: number) {
  if (playerID !== ctx.currentPlayer || G.etapa !== 'atacar' || !G.conquista) return INVALID_MOVE;
  const { desde, hacia, maxExtra } = G.conquista;
  if (!esEnteroPositivo(cantidad) || cantidad > maxExtra) return INVALID_MOVE;
  if (G.paises[desde].dueno !== playerID || G.paises[hacia].dueno !== playerID) return INVALID_MOVE;
  if (G.paises[desde].ejercitos - cantidad < 1) return INVALID_MOVE;
  G.paises[desde].ejercitos -= cantidad;
  G.paises[hacia].ejercitos += cantidad;
  G.conquista = null;
  registrar(G, `${nombreJ(G, playerID)} pasó ${cantidad} ejército(s) más a ${nombreP(hacia)}.`);
}

function terminarAtaque({ G, ctx, playerID }: Contexto) {
  if (playerID !== ctx.currentPlayer || G.etapa !== 'atacar') return INVALID_MOVE;
  G.conquista = null;
  G.etapa = 'reagrupar';
}

/** Cuántos ejércitos se pueden mover desde un país en el reagrupe. */
export function disponiblesParaReagrupar(G: EstadoTEG, pais: string): number {
  const p = G.paises[pais];
  if (!p) return 0;
  const llegados = G.llegadosReagrupe[pais] ?? 0;
  return Math.max(0, Math.min(p.ejercitos - 1, p.ejercitos - llegados));
}

function reagrupar({ G, ctx, playerID }: Contexto, desde: string, hacia: string, cantidad: number) {
  if (playerID !== ctx.currentPlayer) return INVALID_MOVE;
  if (G.etapa !== 'reagrupar' && G.etapa !== 'atacar') return INVALID_MOVE;
  if (desde === hacia || !sonLimitrofes(desde, hacia)) return INVALID_MOVE;
  if (G.paises[desde]?.dueno !== playerID || G.paises[hacia]?.dueno !== playerID) return INVALID_MOVE;
  if (!esEnteroPositivo(cantidad) || cantidad > disponiblesParaReagrupar(G, desde)) return INVALID_MOVE;
  G.etapa = 'reagrupar';
  G.conquista = null;
  G.paises[desde].ejercitos -= cantidad;
  G.paises[hacia].ejercitos += cantidad;
  G.llegadosReagrupe[hacia] = (G.llegadosReagrupe[hacia] ?? 0) + cantidad;
  registrar(G, `${nombreJ(G, playerID)} movió ${cantidad} de ${nombreP(desde)} a ${nombreP(hacia)}.`);
}

function robarCarta(G: EstadoTEG, random: any, jugador: string) {
  if (G.mazo.length === 0 && G.descarte.length > 0) {
    G.mazo = random.Shuffle(G.descarte);
    G.descarte = [];
    registrar(G, 'Se mezclaron las tarjetas usadas para armar un mazo nuevo.');
  }
  const carta = G.mazo.pop();
  if (carta) {
    G.jugadores[jugador].cartas.push(carta);
    registrar(G, `${nombreJ(G, jugador)} conquistó al menos un país y toma una tarjeta.`);
  } else {
    registrar(G, 'No quedan tarjetas en el mazo.');
  }
  sincronizarCartas(G);
}

function terminarTurno({ G, ctx, events, random, playerID }: Contexto) {
  if (playerID !== ctx.currentPlayer) return INVALID_MOVE;
  if (G.etapa !== 'atacar' && G.etapa !== 'reagrupar') return INVALID_MOVE;
  if (G.conquistoEnTurno) robarCarta(G, random, playerID);
  G.conquista = null;
  events.endTurn();
}

function abandonar({ G, ctx, events, playerID }: Contexto) {
  const j = G.jugadores[playerID];
  if (!j || j.abandono || j.eliminado) return INVALID_MOVE;
  j.abandono = true;
  registrar(G, `${nombreJ(G, playerID)} abandonó la partida. Sus países quedan en el mapa pero ya no juega.`);
  if (playerID === ctx.currentPlayer) {
    G.conquista = null;
    if (ctx.phase === 'colocacion') {
      const faltan = jugadoresActivos(G, ctx.playOrder).some(
        (p) => G.jugadores[p].rondasIniciales < EJERCITOS_COLOCACION_INICIAL.length,
      );
      if (!faltan) {
        events.endPhase();
        return;
      }
    }
    events.endTurn();
  }
}

const sv = <F extends (...a: any[]) => any>(move: F) => ({ move, client: false as const });

const movimientosColocacion = { colocar: sv(colocar), abandonar: sv(abandonar) };
const movimientosJuego = {
  colocar: sv(colocar),
  canjear: sv(canjear),
  terminarIncorporacion: sv(terminarIncorporacion),
  atacar: sv(atacar),
  moverTrasConquista: sv(moverTrasConquista),
  terminarAtaque: sv(terminarAtaque),
  reagrupar: sv(reagrupar),
  terminarTurno: sv(terminarTurno),
  abandonar: sv(abandonar),
};

/** Los que no están en turno quedan en la etapa "espera", donde solo pueden abandonar. */
const turnoBase = {
  order: ordenSaltandoInactivos,
  activePlayers: { currentPlayer: Stage.NULL, others: 'espera' },
  stages: { espera: { moves: { abandonar: sv(abandonar) } } },
};

// ---------------------------------------------------------------- juego

export const JuegoConquista: Game<EstadoTEG> = {
  name: 'teg',
  minPlayers: 2,
  maxPlayers: 6,

  setup: ({ ctx, random }) => {
    const orden = ctx.playOrder;
    const G: EstadoTEG = {
      paises: {},
      jugadores: {},
      mazo: random.Shuffle(crearMazo()),
      descarte: [],
      cantidadMazo: 0,
      etapa: 'colocacion',
      porColocar: 0,
      conquistoEnTurno: false,
      conquista: null,
      llegadosReagrupe: {},
      ultimoAtaque: null,
      log: [],
      contadorLog: 0,
    };
    orden.forEach((p, i) => {
      G.jugadores[p] = {
        color: COLORES[i].id,
        eliminado: false,
        eliminadoPor: null,
        abandono: false,
        cartas: [],
        cantidadCartas: 0,
        objetivo: null,
        canjes: 0,
        rondasIniciales: 0,
      };
    });
    // Reparto al azar de los 50 países, 1 ejército en cada uno.
    random.Shuffle(IDS_PAISES).forEach((id: string, i: number) => {
      G.paises[id] = { dueno: orden[i % orden.length], ejercitos: 1 };
    });
    // Objetivos secretos al azar (sin repetir): solo de ocupación.
    // Se evita dar un objetivo que ya se cumple con el reparto inicial (pasa con 2 jugadores).
    const pool: Objetivo[] = random.Shuffle([...OBJETIVOS_OCUPAR]);
    orden.forEach((p) => {
      G.jugadores[p].objetivo = pool[0];
      let i = pool.findIndex((o) => { G.jugadores[p].objetivo = o; return !cumpleObjetivoSecreto(G, p); });
      if (i < 0) i = 0;
      G.jugadores[p].objetivo = pool.splice(i, 1)[0];
    });
    G.cantidadMazo = G.mazo.length;
    registrar(G, 'Se repartieron los países. Colocación inicial: cada jugador pone 5 ejércitos y después 3.');
    return G;
  },

  phases: {
    colocacion: {
      start: true,
      next: 'juego',
      moves: movimientosColocacion,
      turn: {
        ...turnoBase,
        onBegin: ({ G, ctx }) => {
          const j = G.jugadores[ctx.currentPlayer];
          G.etapa = 'colocacion';
          G.porColocar = EJERCITOS_COLOCACION_INICIAL[Math.min(j.rondasIniciales, EJERCITOS_COLOCACION_INICIAL.length - 1)];
        },
      },
    },
    juego: {
      moves: movimientosJuego,
      turn: {
        ...turnoBase,
        onBegin: ({ G, ctx }) => {
          const p = ctx.currentPlayer;
          G.etapa = 'incorporar';
          G.porColocar = calcularEjercitos(G, p);
          G.conquistoEnTurno = false;
          G.conquista = null;
          G.llegadosReagrupe = {};
          registrar(G, `Turno de ${nombreJ(G, p)}: incorpora ${G.porColocar} ejércitos.`);
        },
      },
    },
  },

  endIf: ({ G, ctx }) => verificarVictoria(G, ctx.playOrder, ctx.currentPlayer, ctx.phase === 'juego'),

  onEnd: ({ G, ctx }) => {
    const r = ctx.gameover;
    if (r?.ganador !== undefined) registrar(G, `¡Ganó ${nombreJ(G, r.ganador)}! ${r.motivo}`);
  },

  playerView: ({ G, ctx, playerID }) => {
    const terminado = !!ctx.gameover;
    const jugadores: EstadoTEG['jugadores'] = {};
    for (const [p, j] of Object.entries(G.jugadores)) {
      jugadores[p] =
        p === playerID ? j : { ...j, cartas: [], objetivo: terminado ? j.objetivo : null };
    }
    return { ...G, mazo: [], descarte: [], jugadores };
  },
};
