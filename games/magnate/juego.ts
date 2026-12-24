/**
 * Magnate: la partida en boardgame.io. Todo se valida en el servidor
 * (movimientos con `client: false`) y el azar (dados y mazos) sale de `random`.
 *
 * Turno:
 *   tirar  → se mueve y se resuelve la casilla
 *   comprar → si cayó en una propiedad libre: comprar o no
 *   fin    → construir, vender, hipotecar y terminar el turno (o volver a tirar si sacó dobles)
 *   deuda  → si el dinero quedó negativo: vender/hipotecar hasta cubrirlo o declararse en quiebra
 */
import type { Ctx, Game } from 'boardgame.io';
import { INVALID_MOVE, Stage } from 'boardgame.io/core';
import {
  CASILLAS,
  COBRO_SALIDA,
  COLORES_JUGADOR,
  COMPRABLES,
  DINERO_INICIAL,
  MULTA_CARCEL,
  POS_CARCEL,
  TARJETAS,
  precioDe,
  type Mazo,
} from './datos';
import {
  alquiler,
  contarEdificios,
  costoDeshipotecar,
  estaActivo,
  estacionCercana,
  jugadoresActivos,
  ofertaValida,
  puedeConstruir,
  puedeDeshipotecar,
  puedeHipotecar,
  puedeVender,
  valorHipoteca,
  verificarVictoria,
  type Etapa,
  type EstadoMagnate,
  type Oferta,
} from './reglas';

/** Cantidad de rondas; al terminar la última gana el de mayor patrimonio. */
export const RONDAS_MAXIMAS = 30;

type Contexto = {
  G: EstadoMagnate;
  ctx: Ctx;
  events: any;
  random: any;
  playerID: string;
};

const MAX_LOG = 80;

function registrar(G: EstadoMagnate, texto: string) {
  G.contadorLog += 1;
  G.log.push({ n: G.contadorLog, texto });
  if (G.log.length > MAX_LOG) G.log.splice(0, G.log.length - MAX_LOG);
}

export const nombreJ = (G: EstadoMagnate, p: string) => {
  const c = COLORES_JUGADOR.find((x) => x.id === G.jugadores[p]?.color);
  return `${c?.nombre ?? 'Jugador'} (J${Number(p) + 1})`;
};
const nombreC = (pos: number) => CASILLAS[pos].nombre;
const plata = (n: number) => `$${n}`;

// ---------------------------------------------------------------- dinero

/** Paga `monto` de `de` a `a` (null = banco). El dinero puede quedar negativo: después hay que cubrirlo. */
function pagar(G: EstadoMagnate, de: string, a: string | null, monto: number) {
  if (monto <= 0) return;
  const j = G.jugadores[de];
  j.dinero -= monto;
  if (a !== null) G.jugadores[a].dinero += monto;
  if (j.dinero < 0) j.acreedor = a;
}

function cobrar(G: EstadoMagnate, p: string, monto: number) {
  G.jugadores[p].dinero += monto;
}

// ---------------------------------------------------------------- movimiento en el tablero

function enviarCarcel(G: EstadoMagnate, p: string) {
  const j = G.jugadores[p];
  j.pos = POS_CARCEL;
  j.enCarcel = true;
  j.intentosCarcel = 0;
  G.puedeTirarOtraVez = false;
  G.doblesSeguidos = 0;
  registrar(G, `${nombreJ(G, p)} va a la cárcel.`);
}

function irA(G: EstadoMagnate, p: string, destino: number, cobraSiPasa: boolean) {
  const j = G.jugadores[p];
  if (cobraSiPasa && destino < j.pos) {
    cobrar(G, p, COBRO_SALIDA);
    registrar(G, `${nombreJ(G, p)} pasa por la Salida y cobra ${plata(COBRO_SALIDA)}.`);
  }
  j.pos = destino;
}

function avanzar(G: EstadoMagnate, p: string, pasos: number) {
  const j = G.jugadores[p];
  const destino = (j.pos + pasos) % 40;
  if (j.pos + pasos >= 40) {
    cobrar(G, p, COBRO_SALIDA);
    registrar(G, `${nombreJ(G, p)} pasa por la Salida y cobra ${plata(COBRO_SALIDA)}.`);
  }
  j.pos = destino;
}

function sacarTarjeta(G: EstadoMagnate, mazo: Mazo): number {
  const idx = G.mazos[mazo].shift()!;
  const t = TARJETAS[mazo][idx];
  if (t.efecto.tipo !== 'libre') G.mazos[mazo].push(idx); // la de "salís libre" se la queda el jugador
  G.cantidadMazo[mazo] = G.mazos[mazo].length;
  return idx;
}

/** Resuelve la casilla en la que está el jugador. Puede encadenar (tarjetas que mueven). */
function resolverCasilla(G: EstadoMagnate, ctx: Ctx, p: string, profundidad = 0) {
  if (profundidad > 3) return;
  const j = G.jugadores[p];
  const pos = j.pos;
  const c = CASILLAS[pos];
  const suma = G.dados ? G.dados[0] + G.dados[1] : 7;

  switch (c.tipo) {
    case 'propiedad':
    case 'estacion':
    case 'servicio': {
      const e = G.props[pos];
      if (e.dueno === null) {
        G.etapa = 'comprar';
        return;
      }
      if (e.dueno === p) return;
      if (e.hipotecada) {
        registrar(G, `${nombreC(pos)} está hipotecada: no se paga alquiler.`);
        return;
      }
      const monto = alquiler(G, pos, suma);
      pagar(G, p, e.dueno, monto);
      registrar(G, `${nombreJ(G, p)} le paga ${plata(monto)} de alquiler a ${nombreJ(G, e.dueno)} por ${nombreC(pos)}.`);
      return;
    }
    case 'impuesto':
      pagar(G, p, null, c.monto);
      registrar(G, `${nombreJ(G, p)} paga ${plata(c.monto)} de ${c.nombre}.`);
      return;
    case 'irCarcel':
      enviarCarcel(G, p);
      return;
    case 'suerte':
    case 'comunidad': {
      const mazo: Mazo = c.tipo;
      const idx = sacarTarjeta(G, mazo);
      const t = TARJETAS[mazo][idx];
      G.ultimaTarjeta = { mazo, texto: t.texto, n: G.contadorLog + 1 };
      registrar(G, `${nombreJ(G, p)} saca ${mazo === 'suerte' ? 'Suerte' : 'Caja Comunitaria'}: "${t.texto}"`);
      const ef = t.efecto;
      switch (ef.tipo) {
        case 'ir':
          irA(G, p, ef.destino, true);
          resolverCasilla(G, ctx, p, profundidad + 1);
          return;
        case 'estacionCercana':
          irA(G, p, estacionCercana(pos), true);
          resolverCasilla(G, ctx, p, profundidad + 1);
          return;
        case 'atras':
          j.pos = (pos - ef.casillas + 40) % 40;
          resolverCasilla(G, ctx, p, profundidad + 1);
          return;
        case 'carcel':
          enviarCarcel(G, p);
          return;
        case 'cobrar':
          cobrar(G, p, ef.monto);
          return;
        case 'pagar':
          pagar(G, p, null, ef.monto);
          return;
        case 'pagarCada':
          for (const o of jugadoresActivos(G, ctx.playOrder)) if (o !== p) pagar(G, p, o, ef.monto);
          return;
        case 'cobrarCada':
          for (const o of jugadoresActivos(G, ctx.playOrder)) if (o !== p) pagar(G, o, p, ef.monto);
          return;
        case 'reparaciones': {
          const { casas, hoteles } = contarEdificios(G, p);
          const monto = casas * ef.casa + hoteles * ef.hotel;
          pagar(G, p, null, monto);
          if (monto > 0) registrar(G, `${nombreJ(G, p)} paga ${plata(monto)} de arreglos.`);
          return;
        }
        case 'libre':
          j.cartasLibre.push(mazo);
          return;
      }
      return;
    }
    default:
      return;
  }
}

/** Después de resolver: ¿sigue tirando, termina o tiene que cubrir una deuda? */
function seguir(G: EstadoMagnate, p: string) {
  if (G.etapa === 'comprar') return;
  const siguiente: Etapa = G.puedeTirarOtraVez && !G.jugadores[p].enCarcel ? 'tirar' : 'fin';
  if (G.jugadores[p].dinero < 0) {
    G.etapa = 'deuda';
    G.etapaTrasDeuda = siguiente;
  } else {
    G.etapa = siguiente;
  }
}

function salirDeDeudaSiCorresponde(G: EstadoMagnate, p: string) {
  if (G.etapa === 'deuda' && G.jugadores[p].dinero >= 0) {
    G.etapa = G.etapaTrasDeuda;
    G.jugadores[p].acreedor = null;
    registrar(G, `${nombreJ(G, p)} cubrió su deuda.`);
  }
}

// ---------------------------------------------------------------- movimientos

const esMiTurno = (ctx: Ctx, playerID: string) => playerID === ctx.currentPlayer;
const esPos = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 40;

function tirarDados({ G, ctx, random, playerID }: Contexto) {
  if (!esMiTurno(ctx, playerID) || G.etapa !== 'tirar') return INVALID_MOVE;
  const j = G.jugadores[playerID];
  const [a, b] = random.Die(6, 2) as number[];
  G.dados = [a, b];
  G.ultimaTarjeta = null;
  const dobles = a === b;

  if (j.enCarcel) {
    if (dobles) {
      j.enCarcel = false;
      j.intentosCarcel = 0;
      registrar(G, `${nombreJ(G, playerID)} saca dobles (${a} y ${b}) y sale de la cárcel.`);
    } else {
      j.intentosCarcel += 1;
      if (j.intentosCarcel < 3) {
        registrar(G, `${nombreJ(G, playerID)} saca ${a} y ${b}: sigue en la cárcel (intento ${j.intentosCarcel} de 3).`);
        G.puedeTirarOtraVez = false;
        G.etapa = 'fin';
        return;
      }
      pagar(G, playerID, null, MULTA_CARCEL);
      j.enCarcel = false;
      j.intentosCarcel = 0;
      registrar(G, `${nombreJ(G, playerID)} no sacó dobles en 3 intentos: paga ${plata(MULTA_CARCEL)} y sale.`);
    }
    G.puedeTirarOtraVez = false; // salir de la cárcel no da otro tiro
  } else if (dobles) {
    G.doblesSeguidos += 1;
    if (G.doblesSeguidos >= 3) {
      registrar(G, `${nombreJ(G, playerID)} sacó dobles tres veces seguidas.`);
      enviarCarcel(G, playerID);
      G.etapa = 'fin';
      return;
    }
    G.puedeTirarOtraVez = true;
  } else {
    G.puedeTirarOtraVez = false;
  }

  avanzar(G, playerID, a + b);
  registrar(G, `${nombreJ(G, playerID)} saca ${a} y ${b}${dobles ? ' (¡dobles!)' : ''} y cae en ${nombreC(j.pos)}.`);
  resolverCasilla(G, ctx, playerID);
  seguir(G, playerID);
}

function pagarCarcel({ G, ctx, playerID }: Contexto) {
  if (!esMiTurno(ctx, playerID) || G.etapa !== 'tirar') return INVALID_MOVE;
  const j = G.jugadores[playerID];
  if (!j.enCarcel || j.dinero < MULTA_CARCEL) return INVALID_MOVE;
  pagar(G, playerID, null, MULTA_CARCEL);
  j.enCarcel = false;
  j.intentosCarcel = 0;
  registrar(G, `${nombreJ(G, playerID)} paga ${plata(MULTA_CARCEL)} y sale de la cárcel.`);
}

function usarTarjetaLibre({ G, ctx, playerID }: Contexto) {
  if (!esMiTurno(ctx, playerID) || G.etapa !== 'tirar') return INVALID_MOVE;
  const j = G.jugadores[playerID];
  if (!j.enCarcel || j.cartasLibre.length === 0) return INVALID_MOVE;
  const mazo = j.cartasLibre.pop()!;
  const idx = TARJETAS[mazo].findIndex((t) => t.efecto.tipo === 'libre');
  G.mazos[mazo].push(idx);
  G.cantidadMazo[mazo] = G.mazos[mazo].length;
  j.enCarcel = false;
  j.intentosCarcel = 0;
  registrar(G, `${nombreJ(G, playerID)} usa su tarjeta y sale libre de la cárcel.`);
}

function comprar({ G, ctx, playerID }: Contexto) {
  if (!esMiTurno(ctx, playerID) || G.etapa !== 'comprar') return INVALID_MOVE;
  const j = G.jugadores[playerID];
  const pos = j.pos;
  const precio = precioDe(pos);
  if (G.props[pos]?.dueno !== null || j.dinero < precio) return INVALID_MOVE;
  j.dinero -= precio;
  G.props[pos].dueno = playerID;
  registrar(G, `${nombreJ(G, playerID)} compra ${nombreC(pos)} por ${plata(precio)}.`);
  G.etapa = 'fin';
  seguir(G, playerID);
}

function noComprar({ G, ctx, playerID }: Contexto) {
  if (!esMiTurno(ctx, playerID) || G.etapa !== 'comprar') return INVALID_MOVE;
  registrar(G, `${nombreJ(G, playerID)} no compra ${nombreC(G.jugadores[playerID].pos)}.`);
  G.etapa = 'fin';
  seguir(G, playerID);
}

/** Construir, vender, hipotecar y deshipotecar: en tu turno, salvo mientras decidís una compra. */
const puedeAdministrar = (G: EstadoMagnate, ctx: Ctx, playerID: string) =>
  esMiTurno(ctx, playerID) && G.etapa !== 'comprar';

function construir({ G, ctx, playerID }: Contexto, pos: number) {
  if (!puedeAdministrar(G, ctx, playerID) || G.etapa === 'deuda' || !esPos(pos)) return INVALID_MOVE;
  if (!puedeConstruir(G, playerID, pos)) return INVALID_MOVE;
  const c = CASILLAS[pos];
  if (c.tipo !== 'propiedad') return INVALID_MOVE;
  G.jugadores[playerID].dinero -= c.precioCasa;
  G.props[pos].casas += 1;
  const n = G.props[pos].casas;
  registrar(G, `${nombreJ(G, playerID)} construye ${n === 5 ? 'un hotel' : `una casa (${n})`} en ${c.nombre}.`);
}

function venderCasa({ G, ctx, playerID }: Contexto, pos: number) {
  if (!puedeAdministrar(G, ctx, playerID) || !esPos(pos)) return INVALID_MOVE;
  if (!puedeVender(G, playerID, pos)) return INVALID_MOVE;
  const c = CASILLAS[pos];
  if (c.tipo !== 'propiedad') return INVALID_MOVE;
  const recibe = Math.floor(c.precioCasa / 2);
  G.jugadores[playerID].dinero += recibe;
  G.props[pos].casas -= 1;
  registrar(G, `${nombreJ(G, playerID)} vende ${G.props[pos].casas === 4 ? 'el hotel' : 'una casa'} de ${c.nombre} por ${plata(recibe)}.`);
  salirDeDeudaSiCorresponde(G, playerID);
}

function hipotecar({ G, ctx, playerID }: Contexto, pos: number) {
  if (!puedeAdministrar(G, ctx, playerID) || !esPos(pos)) return INVALID_MOVE;
  if (!puedeHipotecar(G, playerID, pos)) return INVALID_MOVE;
  const v = valorHipoteca(pos);
  G.props[pos].hipotecada = true;
  G.jugadores[playerID].dinero += v;
  registrar(G, `${nombreJ(G, playerID)} hipoteca ${nombreC(pos)} y recibe ${plata(v)}.`);
  salirDeDeudaSiCorresponde(G, playerID);
}

function deshipotecar({ G, ctx, playerID }: Contexto, pos: number) {
  if (!puedeAdministrar(G, ctx, playerID) || G.etapa === 'deuda' || !esPos(pos)) return INVALID_MOVE;
  if (!puedeDeshipotecar(G, playerID, pos)) return INVALID_MOVE;
  const costo = costoDeshipotecar(pos);
  G.props[pos].hipotecada = false;
  G.jugadores[playerID].dinero -= costo;
  registrar(G, `${nombreJ(G, playerID)} levanta la hipoteca de ${nombreC(pos)} por ${plata(costo)}.`);
}

function terminarTurno({ G, ctx, events, playerID }: Contexto) {
  if (!esMiTurno(ctx, playerID) || G.etapa !== 'fin') return INVALID_MOVE;
  G.oferta = null;
  events.endTurn();
}

// ---------------------------------------------------------------- intercambios

const describirLado = (pos: number[], plataN: number) => {
  const partes = pos.map(nombreC);
  if (plataN > 0) partes.push(plata(plataN));
  return partes.length ? partes.join(', ') : 'nada';
};

function proponerIntercambio({ G, ctx, playerID }: Contexto, o: Omit<Oferta, 'de'>) {
  if (!esMiTurno(ctx, playerID) || G.etapa === 'comprar' || !o || typeof o !== 'object') return INVALID_MOVE;
  const oferta: Oferta = {
    de: playerID,
    para: String(o.para),
    da: o.da,
    plataDa: o.plataDa,
    pide: o.pide,
    plataPide: o.plataPide,
  };
  if (!ofertaValida(G, oferta)) return INVALID_MOVE;
  G.oferta = oferta;
  registrar(
    G,
    `${nombreJ(G, playerID)} le propone a ${nombreJ(G, oferta.para)}: da ${describirLado(oferta.da, oferta.plataDa)} a cambio de ${describirLado(oferta.pide, oferta.plataPide)}.`,
  );
}

function cancelarIntercambio({ G, ctx, playerID }: Contexto) {
  if (!esMiTurno(ctx, playerID) || !G.oferta) return INVALID_MOVE;
  G.oferta = null;
  registrar(G, `${nombreJ(G, playerID)} retira su propuesta.`);
}

function responderIntercambio({ G, ctx, playerID }: Contexto, acepta: boolean) {
  const o = G.oferta;
  if (!o || o.para !== playerID) return INVALID_MOVE;
  G.oferta = null;
  if (!acepta) {
    registrar(G, `${nombreJ(G, playerID)} rechaza la propuesta.`);
    return;
  }
  if (!ofertaValida(G, o)) {
    registrar(G, 'La propuesta ya no se puede hacer (cambió algo en el medio).');
    return;
  }
  for (const pos of o.da) G.props[pos].dueno = o.para;
  for (const pos of o.pide) G.props[pos].dueno = o.de;
  G.jugadores[o.de].dinero += o.plataPide - o.plataDa;
  G.jugadores[o.para].dinero += o.plataDa - o.plataPide;
  registrar(G, `${nombreJ(G, playerID)} acepta el intercambio con ${nombreJ(G, o.de)}.`);
  salirDeDeudaSiCorresponde(G, o.de);
}

/** Deja al jugador fuera. Sus propiedades van al acreedor (si es un jugador) o vuelven al banco. */
function quebrar(G: EstadoMagnate, ctx: Ctx, p: string, acreedor: string | null) {
  const j = G.jugadores[p];
  for (const pos of COMPRABLES) {
    const e = G.props[pos];
    if (e.dueno !== p) continue;
    e.casas = 0;
    if (acreedor !== null && estaActivo(G.jugadores[acreedor])) {
      e.dueno = acreedor;
    } else {
      e.dueno = null;
      e.hipotecada = false;
    }
  }
  for (const mazo of j.cartasLibre) {
    if (acreedor !== null && estaActivo(G.jugadores[acreedor])) {
      G.jugadores[acreedor].cartasLibre.push(mazo);
    } else {
      const idx = TARJETAS[mazo].findIndex((t) => t.efecto.tipo === 'libre');
      G.mazos[mazo].push(idx);
      G.cantidadMazo[mazo] = G.mazos[mazo].length;
    }
  }
  j.cartasLibre = [];
  j.dinero = 0;
  j.acreedor = null;
}

function declararQuiebra({ G, ctx, events, playerID }: Contexto) {
  if (!esMiTurno(ctx, playerID) || G.etapa !== 'deuda') return INVALID_MOVE;
  const j = G.jugadores[playerID];
  const acreedor = j.acreedor;
  G.oferta = null;
  quebrar(G, ctx, playerID, acreedor);
  j.quebrado = true;
  registrar(
    G,
    `${nombreJ(G, playerID)} se declara en quiebra. ${acreedor !== null ? `Sus propiedades pasan a ${nombreJ(G, acreedor)}.` : 'Sus propiedades vuelven al banco.'}`,
  );
  if (jugadoresActivos(G, ctx.playOrder).length > 1) events.endTurn();
}

function abandonar({ G, ctx, events, playerID }: Contexto) {
  const j = G.jugadores[playerID];
  if (!j || !estaActivo(j)) return INVALID_MOVE;
  if (G.oferta && (G.oferta.de === playerID || G.oferta.para === playerID)) G.oferta = null;
  quebrar(G, ctx, playerID, null);
  j.abandono = true;
  registrar(G, `${nombreJ(G, playerID)} abandonó la partida. Sus propiedades vuelven al banco.`);
  if (playerID === ctx.currentPlayer && jugadoresActivos(G, ctx.playOrder).length > 1) events.endTurn();
}

// ---------------------------------------------------------------- turnos

function siguienteActivo(G: EstadoMagnate, ctx: Ctx, desde: number): number {
  const n = ctx.playOrder.length;
  for (let k = 1; k <= n; k++) {
    const i = (desde + k) % n;
    if (estaActivo(G.jugadores[ctx.playOrder[i]])) return i;
  }
  return desde;
}

const sv = <F extends (...a: any[]) => any>(move: F) => ({ move, client: false as const });

export const JuegoMagnate: Game<EstadoMagnate> = {
  name: 'magnate',
  minPlayers: 2,
  maxPlayers: 6,

  setup: ({ ctx, random }) => {
    const G: EstadoMagnate = {
      jugadores: {},
      props: {},
      mazos: {
        suerte: random.Shuffle(TARJETAS.suerte.map((_, i) => i)),
        comunidad: random.Shuffle(TARJETAS.comunidad.map((_, i) => i)),
      },
      cantidadMazo: { suerte: TARJETAS.suerte.length, comunidad: TARJETAS.comunidad.length },
      etapa: 'tirar',
      etapaTrasDeuda: 'fin',
      dados: null,
      doblesSeguidos: 0,
      puedeTirarOtraVez: false,
      ultimaTarjeta: null,
      log: [],
      contadorLog: 0,
      oferta: null,
      ronda: 1,
      rondaMax: RONDAS_MAXIMAS,
    };
    ctx.playOrder.forEach((p, i) => {
      G.jugadores[p] = {
        color: COLORES_JUGADOR[i % COLORES_JUGADOR.length].id,
        dinero: DINERO_INICIAL,
        pos: 0,
        enCarcel: false,
        intentosCarcel: 0,
        cartasLibre: [],
        quebrado: false,
        abandono: false,
        acreedor: null,
      };
    });
    for (const pos of COMPRABLES) G.props[pos] = { dueno: null, casas: 0, hipotecada: false };
    registrar(G, `¡Empieza la partida! Cada jugador arranca con ${plata(DINERO_INICIAL)}.`);
    return G;
  },

  moves: {
    tirarDados: sv(tirarDados),
    pagarCarcel: sv(pagarCarcel),
    usarTarjetaLibre: sv(usarTarjetaLibre),
    comprar: sv(comprar),
    noComprar: sv(noComprar),
    construir: sv(construir),
    venderCasa: sv(venderCasa),
    hipotecar: sv(hipotecar),
    deshipotecar: sv(deshipotecar),
    terminarTurno: sv(terminarTurno),
    declararQuiebra: sv(declararQuiebra),
    proponerIntercambio: sv(proponerIntercambio),
    cancelarIntercambio: sv(cancelarIntercambio),
    responderIntercambio: sv(responderIntercambio),
    abandonar: sv(abandonar),
  },

  turn: {
    order: {
      first: ({ G, ctx }) => siguienteActivo(G, ctx, ctx.playOrder.length - 1),
      next: ({ G, ctx }) => siguienteActivo(G, ctx, ctx.playOrderPos),
    },
    activePlayers: { currentPlayer: Stage.NULL, others: 'espera' },
    stages: { espera: { moves: { abandonar: sv(abandonar), responderIntercambio: sv(responderIntercambio) } } },
    onBegin: ({ G, ctx }) => {
      const p = ctx.currentPlayer;
      G.oferta = null;
      // Arranca una ronda nueva cuando le vuelve a tocar al primero de los que siguen en pie.
      if (ctx.turn > 1 && p === jugadoresActivos(G, ctx.playOrder)[0]) G.ronda += 1;
      G.doblesSeguidos = 0;
      G.puedeTirarOtraVez = false;
      G.dados = null;
      // Si en el turno de otro quedó con dinero negativo (p. ej. "cobrás $10 de cada jugador"), primero lo cubre.
      if (G.jugadores[p].dinero < 0) {
        G.etapa = 'deuda';
        G.etapaTrasDeuda = 'tirar';
      } else {
        G.etapa = 'tirar';
      }
    },
  },

  endIf: ({ G, ctx }) => verificarVictoria(G, ctx.playOrder),

  onEnd: ({ G, ctx }) => {
    const r = ctx.gameover;
    if (r?.ganador !== undefined) registrar(G, `¡Ganó ${nombreJ(G, r.ganador)}! ${r.motivo}`);
  },

  // El orden de los mazos es lo único secreto.
  playerView: ({ G }) => ({ ...G, mazos: { suerte: [], comunidad: [] } }),
};
