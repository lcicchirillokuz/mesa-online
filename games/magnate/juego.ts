/**
 * Magnate: la partida en boardgame.io, con las reglas oficiales del juego clásico
 * de comprar propiedades. Todo se valida en el servidor (`client: false`) y el
 * azar (dados y mazos) sale de `random`.
 *
 * Turno del jugador:
 *   tirar   → se mueve y se resuelve la casilla
 *   comprar → cayó en una propiedad libre: comprarla o mandarla a subasta
 *   subasta → todos los que siguen en pie pujan; gana la oferta más alta
 *   fin     → terminar el turno (o volver a tirar si sacó dobles)
 *   deuda   → quedó en negativo: vender, hipotecar o intercambiar hasta cubrirlo, o quebrar
 *
 * Como en las reglas oficiales, construir, vender casas, hipotecar y levantar
 * hipotecas se puede hacer en cualquier momento (también en el turno de otro),
 * salvo durante una subasta.
 */
import type { Ctx, Game } from 'boardgame.io';
import { INVALID_MOVE, Stage } from 'boardgame.io/core';
import {
  CASAS_BANCO,
  CASILLAS,
  COBRO_SALIDA,
  COLORES_JUGADOR,
  COMPRABLES,
  DINERO_INICIAL,
  HOTELES_BANCO,
  MULTA_CARCEL,
  POS_CARCEL,
  TARJETAS,
  precioDe,
  type Mazo,
} from './datos';
import {
  alquiler,
  cercana,
  contarEdificios,
  costoDeshipotecar,
  enSubasta,
  estaActivo,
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
const interes = (pos: number) => Math.ceil(valorHipoteca(pos) * 0.1);

// ---------------------------------------------------------------- dinero

/** Paga `monto` de `de` a `a` (null = banco). El dinero puede quedar negativo: después hay que cubrirlo. */
function pagar(G: EstadoMagnate, de: string, a: string | null, monto: number) {
  if (monto <= 0) return;
  const j = G.jugadores[de];
  j.dinero -= monto;
  if (a !== null) G.jugadores[a].dinero += monto;
  if (j.dinero < 0) j.acreedor = a;
}

const cobrar = (G: EstadoMagnate, p: string, monto: number) => {
  G.jugadores[p].dinero += monto;
};

/** Recibir una propiedad hipotecada obliga a pagar enseguida el 10% de interés al banco. */
function recibirPropiedad(G: EstadoMagnate, pos: number, nuevo: string) {
  G.props[pos].dueno = nuevo;
  if (G.props[pos].hipotecada) {
    pagar(G, nuevo, null, interes(pos));
    registrar(G, `${nombreJ(G, nuevo)} recibe ${nombreC(pos)} hipotecada y paga ${plata(interes(pos))} de interés.`);
  }
}

// ---------------------------------------------------------------- tablero

function enviarCarcel(G: EstadoMagnate, p: string) {
  const j = G.jugadores[p];
  j.pos = POS_CARCEL;
  j.enCarcel = true;
  j.intentosCarcel = 0;
  G.puedeTirarOtraVez = false;
  G.doblesSeguidos = 0;
  registrar(G, `${nombreJ(G, p)} va a la cárcel.`);
}

/** Mover hacia adelante hasta `destino`, cobrando si pasa por la Salida. */
function avanzarHasta(G: EstadoMagnate, p: string, destino: number) {
  const j = G.jugadores[p];
  if (destino <= j.pos) {
    cobrar(G, p, COBRO_SALIDA);
    registrar(G, `${nombreJ(G, p)} pasa por la Salida y cobra ${plata(COBRO_SALIDA)}.`);
  }
  j.pos = destino;
}

function sacarTarjeta(G: EstadoMagnate, mazo: Mazo): number {
  const idx = G.mazos[mazo].shift()!;
  if (TARJETAS[mazo][idx].efecto.tipo !== 'libre') G.mazos[mazo].push(idx); // la de "salís libre" se la queda el jugador
  G.cantidadMazo[mazo] = G.mazos[mazo].length;
  return idx;
}

function devolverLibre(G: EstadoMagnate, mazo: Mazo) {
  G.mazos[mazo].push(TARJETAS[mazo].findIndex((t) => t.efecto.tipo === 'libre'));
  G.cantidadMazo[mazo] = G.mazos[mazo].length;
}

type Modificador = null | 'estacionDoble' | 'servicio10';

/** Resuelve la casilla en la que está el jugador. Puede encadenar (tarjetas que mueven). */
function resolverCasilla(G: EstadoMagnate, ctx: Ctx, random: any, p: string, mod: Modificador = null, profundidad = 0) {
  if (profundidad > 4) return;
  const j = G.jugadores[p];
  const pos = j.pos;
  const c = CASILLAS[pos];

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
      let monto: number;
      if (mod === 'servicio10') {
        const [a, b] = random.Die(6, 2) as number[];
        monto = 10 * (a + b);
        registrar(G, `${nombreJ(G, p)} tira ${a} y ${b} para el servicio: 10 × ${a + b}.`);
      } else {
        const suma = G.dados ? G.dados[0] + G.dados[1] : 0;
        monto = alquiler(G, pos, suma) * (mod === 'estacionDoble' ? 2 : 1);
      }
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
      G.ultimaTarjeta = { mazo, texto: t.texto, n: G.contadorLog + 1, jugador: p };
      registrar(G, `${nombreJ(G, p)} saca ${mazo === 'suerte' ? 'Suerte' : 'Caja Comunitaria'}: "${t.texto}"`);
      const ef = t.efecto;
      switch (ef.tipo) {
        case 'ir':
          avanzarHasta(G, p, ef.destino);
          resolverCasilla(G, ctx, random, p, null, profundidad + 1);
          return;
        case 'estacionCercana':
          avanzarHasta(G, p, cercana(pos, 'estacion'));
          resolverCasilla(G, ctx, random, p, 'estacionDoble', profundidad + 1);
          return;
        case 'servicioCercano':
          avanzarHasta(G, p, cercana(pos, 'servicio'));
          resolverCasilla(G, ctx, random, p, 'servicio10', profundidad + 1);
          return;
        case 'atras':
          j.pos = (pos - ef.casillas + 40) % 40;
          resolverCasilla(G, ctx, random, p, null, profundidad + 1);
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
  if (G.etapa === 'comprar' || G.etapa === 'subasta') return;
  const siguiente: Etapa = G.puedeTirarOtraVez && !G.jugadores[p].enCarcel ? 'tirar' : 'fin';
  if (G.jugadores[p].dinero < 0) {
    G.etapa = 'deuda';
    G.etapaTrasDeuda = siguiente;
  } else {
    G.etapa = siguiente;
  }
}

function salirDeDeudaSiCorresponde(G: EstadoMagnate, ctx: Ctx, p: string) {
  const j = G.jugadores[p];
  if (j.dinero < 0) return;
  j.acreedor = null;
  if (p === ctx.currentPlayer && G.etapa === 'deuda') {
    G.etapa = G.etapaTrasDeuda;
    registrar(G, `${nombreJ(G, p)} cubrió su deuda.`);
  }
}

// ---------------------------------------------------------------- subastas

function iniciarSubasta(G: EstadoMagnate, ctx: Ctx, pos: number) {
  G.subasta = { pos, mejor: 0, ganador: null, fuera: [] };
  registrar(G, `Se subasta ${nombreC(pos)} (vale ${plata(precioDe(pos))}). Pujan todos.`);
}

/** Si la subasta terminó, adjudica y sigue con la próxima de la cola o con el turno. */
function revisarSubasta(G: EstadoMagnate, ctx: Ctx, events: any) {
  const s = G.subasta;
  if (!s) return;
  const quedan = enSubasta(G, ctx.playOrder);
  const termino = quedan.length === 0 || (quedan.length === 1 && quedan[0] === s.ganador);
  if (!termino) return;
  if (s.ganador !== null && estaActivo(G.jugadores[s.ganador])) {
    G.jugadores[s.ganador].dinero -= s.mejor;
    G.props[s.pos].dueno = s.ganador;
    registrar(G, `${nombreJ(G, s.ganador)} gana la subasta de ${nombreC(s.pos)} por ${plata(s.mejor)}.`);
  } else {
    registrar(G, `Nadie pujó por ${nombreC(s.pos)}: sigue siendo del banco.`);
  }
  G.subasta = null;
  const proxima = G.colaSubastas.shift();
  if (proxima !== undefined) {
    iniciarSubasta(G, ctx, proxima);
    return;
  }
  const p = ctx.currentPlayer;
  if (!estaActivo(G.jugadores[p])) {
    if (jugadoresActivos(G, ctx.playOrder).length > 1) events.endTurn();
    return;
  }
  if (G.etapa === 'subasta') {
    G.etapa = G.etapaTrasSubasta;
    seguir(G, p);
  }
}

function pujar({ G, ctx, events, playerID }: Contexto, monto: number) {
  const s = G.subasta;
  const j = G.jugadores[playerID];
  if (!s || !j || !estaActivo(j) || s.fuera.includes(playerID)) return INVALID_MOVE;
  if (typeof monto !== 'number' || !Number.isInteger(monto) || monto <= s.mejor || monto > j.dinero) return INVALID_MOVE;
  s.mejor = monto;
  s.ganador = playerID;
  registrar(G, `${nombreJ(G, playerID)} ofrece ${plata(monto)}.`);
  revisarSubasta(G, ctx, events);
}

function retirarse({ G, ctx, events, playerID }: Contexto) {
  const s = G.subasta;
  if (!s || s.fuera.includes(playerID) || s.ganador === playerID || !estaActivo(G.jugadores[playerID])) return INVALID_MOVE;
  s.fuera.push(playerID);
  registrar(G, `${nombreJ(G, playerID)} no puja más.`);
  revisarSubasta(G, ctx, events);
}

// ---------------------------------------------------------------- movimientos del turno

const esMiTurno = (ctx: Ctx, playerID: string) => playerID === ctx.currentPlayer;
const esPos = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 40;

function tirarDados({ G, ctx, random, playerID }: Contexto) {
  if (!esMiTurno(ctx, playerID) || G.etapa !== 'tirar') return INVALID_MOVE;
  const j = G.jugadores[playerID];
  const [a, b] = random.Die(6, 2) as number[];
  G.dados = [a, b];
  G.tiradas += 1;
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
    G.puedeTirarOtraVez = false; // salir de la cárcel con dobles no da otro tiro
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

  const desde = j.pos;
  const hasta = (desde + a + b) % 40;
  if (desde + a + b >= 40) {
    cobrar(G, playerID, COBRO_SALIDA);
    registrar(G, `${nombreJ(G, playerID)} pasa por la Salida y cobra ${plata(COBRO_SALIDA)}.`);
  }
  j.pos = hasta;
  registrar(G, `${nombreJ(G, playerID)} saca ${a} y ${b}${dobles ? ' (¡dobles!)' : ''} y cae en ${nombreC(hasta)}.`);
  resolverCasilla(G, ctx, random, playerID);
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
  devolverLibre(G, j.cartasLibre.pop()!);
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

/** No comprar: la propiedad sale a subasta entre todos (también quien no la quiso comprar). */
function noComprar({ G, ctx, playerID }: Contexto) {
  if (!esMiTurno(ctx, playerID) || G.etapa !== 'comprar') return INVALID_MOVE;
  registrar(G, `${nombreJ(G, playerID)} no compra ${nombreC(G.jugadores[playerID].pos)}.`);
  G.etapa = 'subasta';
  G.etapaTrasSubasta = 'fin';
  iniciarSubasta(G, ctx, G.jugadores[playerID].pos);
}

function terminarTurno({ G, ctx, events, playerID }: Contexto) {
  if (!esMiTurno(ctx, playerID) || G.etapa !== 'fin') return INVALID_MOVE;
  G.oferta = null;
  events.endTurn();
}

// ---------------------------------------------------------------- administrar (en cualquier momento)

const puedeAdministrar = (G: EstadoMagnate, playerID: string) =>
  !!G.jugadores[playerID] && estaActivo(G.jugadores[playerID]) && G.subasta === null;

function construir({ G, playerID }: Contexto, pos: number) {
  if (!puedeAdministrar(G, playerID) || !esPos(pos) || !puedeConstruir(G, playerID, pos)) return INVALID_MOVE;
  const c = CASILLAS[pos];
  if (c.tipo !== 'propiedad') return INVALID_MOVE;
  const e = G.props[pos];
  G.jugadores[playerID].dinero -= c.precioCasa;
  if (e.casas === 4) {
    G.hotelesBanco -= 1;
    G.casasBanco += 4; // las 4 casas vuelven al banco
  } else {
    G.casasBanco -= 1;
  }
  e.casas += 1;
  registrar(G, `${nombreJ(G, playerID)} construye ${e.casas === 5 ? 'un hotel' : `una casa (${e.casas})`} en ${c.nombre}.`);
}

function venderCasa({ G, ctx, playerID }: Contexto, pos: number) {
  if (!puedeAdministrar(G, playerID) || !esPos(pos) || !puedeVender(G, playerID, pos)) return INVALID_MOVE;
  const c = CASILLAS[pos];
  if (c.tipo !== 'propiedad') return INVALID_MOVE;
  const e = G.props[pos];
  const mitad = Math.floor(c.precioCasa / 2);
  if (e.casas === 5) {
    // El hotel se cambia por 4 casas; si el banco no tiene tantas, se vende también lo que falte.
    const casas = Math.min(4, G.casasBanco);
    G.hotelesBanco += 1;
    G.casasBanco -= casas;
    e.casas = casas;
    const recibe = mitad * (5 - casas);
    G.jugadores[playerID].dinero += recibe;
    registrar(G, `${nombreJ(G, playerID)} vende el hotel de ${c.nombre} por ${plata(recibe)}${casas < 4 ? ` (quedan ${casas} casas: el banco no tenía más)` : ''}.`);
  } else {
    e.casas -= 1;
    G.casasBanco += 1;
    G.jugadores[playerID].dinero += mitad;
    registrar(G, `${nombreJ(G, playerID)} vende una casa de ${c.nombre} por ${plata(mitad)}.`);
  }
  salirDeDeudaSiCorresponde(G, ctx, playerID);
}

function hipotecar({ G, ctx, playerID }: Contexto, pos: number) {
  if (!puedeAdministrar(G, playerID) || !esPos(pos) || !puedeHipotecar(G, playerID, pos)) return INVALID_MOVE;
  const v = valorHipoteca(pos);
  G.props[pos].hipotecada = true;
  G.jugadores[playerID].dinero += v;
  registrar(G, `${nombreJ(G, playerID)} hipoteca ${nombreC(pos)} y recibe ${plata(v)}.`);
  salirDeDeudaSiCorresponde(G, ctx, playerID);
}

function deshipotecar({ G, playerID }: Contexto, pos: number) {
  if (!puedeAdministrar(G, playerID) || !esPos(pos) || !puedeDeshipotecar(G, playerID, pos)) return INVALID_MOVE;
  const costo = costoDeshipotecar(pos);
  G.props[pos].hipotecada = false;
  G.jugadores[playerID].dinero -= costo;
  registrar(G, `${nombreJ(G, playerID)} levanta la hipoteca de ${nombreC(pos)} por ${plata(costo)}.`);
}

// ---------------------------------------------------------------- intercambios

const describirLado = (pos: number[], plataN: number, libres: number) => {
  const partes = pos.map(nombreC);
  if (plataN > 0) partes.push(plata(plataN));
  if (libres > 0) partes.push(libres === 1 ? 'tarjeta "Salís libre"' : `${libres} tarjetas "Salís libre"`);
  return partes.length ? partes.join(', ') : 'nada';
};

function proponerIntercambio({ G, ctx, playerID }: Contexto, o: Omit<Oferta, 'de'>) {
  if (!esMiTurno(ctx, playerID) || G.subasta || G.etapa === 'comprar' || !o || typeof o !== 'object') return INVALID_MOVE;
  const oferta: Oferta = {
    de: playerID,
    para: String(o.para),
    da: o.da,
    plataDa: o.plataDa,
    libresDa: o.libresDa ?? 0,
    pide: o.pide,
    plataPide: o.plataPide,
    libresPide: o.libresPide ?? 0,
  };
  if (!ofertaValida(G, oferta)) return INVALID_MOVE;
  G.oferta = oferta;
  registrar(
    G,
    `${nombreJ(G, playerID)} le propone a ${nombreJ(G, oferta.para)}: da ${describirLado(oferta.da, oferta.plataDa, oferta.libresDa)} a cambio de ${describirLado(oferta.pide, oferta.plataPide, oferta.libresPide)}.`,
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
  G.jugadores[o.de].dinero += o.plataPide - o.plataDa;
  G.jugadores[o.para].dinero += o.plataDa - o.plataPide;
  const pasar = (de: string, a: string, n: number) => {
    for (let k = 0; k < n; k++) G.jugadores[a].cartasLibre.push(G.jugadores[de].cartasLibre.pop()!);
  };
  pasar(o.de, o.para, o.libresDa);
  pasar(o.para, o.de, o.libresPide);
  registrar(G, `${nombreJ(G, playerID)} acepta el intercambio con ${nombreJ(G, o.de)}.`);
  for (const pos of o.da) recibirPropiedad(G, pos, o.para);
  for (const pos of o.pide) recibirPropiedad(G, pos, o.de);
  salirDeDeudaSiCorresponde(G, ctx, o.de);
  salirDeDeudaSiCorresponde(G, ctx, o.para);
  if (G.jugadores[o.de].dinero < 0 && o.de === ctx.currentPlayer && G.etapa !== 'deuda') {
    G.etapaTrasDeuda = G.etapa;
    G.etapa = 'deuda';
  }
}

// ---------------------------------------------------------------- quiebra y abandono

/**
 * Deja al jugador fuera. Con un jugador como acreedor, este se queda con todo:
 * su plata (las casas se venden al banco a mitad de precio) y sus propiedades,
 * pagando el 10% de interés por las hipotecadas. Con el banco, las propiedades
 * se subastan.
 */
function quebrar(G: EstadoMagnate, ctx: Ctx, p: string, acreedor: string | null) {
  const j = G.jugadores[p];
  if (G.oferta && (G.oferta.de === p || G.oferta.para === p)) G.oferta = null;
  // las casas y hoteles vuelven al banco a mitad de precio
  for (const pos of COMPRABLES) {
    const e = G.props[pos];
    const c = CASILLAS[pos];
    if (e.dueno !== p || e.casas === 0 || c.tipo !== 'propiedad') continue;
    j.dinero += Math.floor(c.precioCasa / 2) * e.casas;
    if (e.casas === 5) G.hotelesBanco += 1;
    else G.casasBanco += e.casas;
    e.casas = 0;
  }
  const aJugador = acreedor !== null && acreedor !== p && estaActivo(G.jugadores[acreedor]);
  if (aJugador) {
    // El acreedor ya cobró la deuda completa al quedar `p` en negativo; en realidad le corresponde lo que `p` tenía.
    G.jugadores[acreedor!].dinero += j.dinero;
    for (const mazo of j.cartasLibre) G.jugadores[acreedor!].cartasLibre.push(mazo);
    for (const pos of COMPRABLES) if (G.props[pos].dueno === p) recibirPropiedad(G, pos, acreedor!);
  } else {
    for (const mazo of j.cartasLibre) devolverLibre(G, mazo);
    for (const pos of COMPRABLES) {
      const e = G.props[pos];
      if (e.dueno !== p) continue;
      e.dueno = null;
      e.hipotecada = false;
      G.colaSubastas.push(pos);
    }
  }
  j.cartasLibre = [];
  j.dinero = 0;
  j.acreedor = null;
  return aJugador;
}

/** Después de que `p` queda fuera: sacarlo de la subasta, arrancar las del banco y pasar el turno si era suyo. */
function trasQuedarFuera(G: EstadoMagnate, ctx: Ctx, events: any, p: string) {
  if (jugadoresActivos(G, ctx.playOrder).length <= 1) {
    G.subasta = null;
    G.colaSubastas = [];
    return;
  }
  if (G.subasta) {
    if (G.subasta.ganador === p) {
      G.subasta.ganador = null;
      G.subasta.mejor = 0;
    }
    revisarSubasta(G, ctx, events);
    return;
  }
  const proxima = G.colaSubastas.shift();
  if (proxima !== undefined) {
    iniciarSubasta(G, ctx, proxima);
    return; // el turno pasa cuando terminan las subastas
  }
  if (p === ctx.currentPlayer) events.endTurn();
}

function declararQuiebra({ G, ctx, events, playerID }: Contexto) {
  const j = G.jugadores[playerID];
  if (!j || !estaActivo(j) || j.dinero >= 0 || G.subasta) return INVALID_MOVE;
  const acreedor = j.acreedor;
  const aJugador = quebrar(G, ctx, playerID, acreedor);
  j.quebrado = true;
  registrar(
    G,
    `${nombreJ(G, playerID)} se declara en quiebra. ${aJugador ? `Todo lo suyo pasa a ${nombreJ(G, acreedor!)}.` : 'Sus propiedades vuelven al banco y se subastan.'}`,
  );
  trasQuedarFuera(G, ctx, events, playerID);
}

function abandonar({ G, ctx, events, playerID }: Contexto) {
  const j = G.jugadores[playerID];
  if (!j || !estaActivo(j)) return INVALID_MOVE;
  quebrar(G, ctx, playerID, null);
  j.abandono = true;
  registrar(G, `${nombreJ(G, playerID)} abandonó la partida. Sus propiedades vuelven al banco y se subastan.`);
  trasQuedarFuera(G, ctx, events, playerID);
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

/** Lo que cualquiera puede hacer en cualquier momento, también fuera de su turno. */
const movimientosSiempre = {
  construir: sv(construir),
  venderCasa: sv(venderCasa),
  hipotecar: sv(hipotecar),
  deshipotecar: sv(deshipotecar),
  pujar: sv(pujar),
  retirarse: sv(retirarse),
  responderIntercambio: sv(responderIntercambio),
  declararQuiebra: sv(declararQuiebra),
  abandonar: sv(abandonar),
};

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
      tiradas: 0,
      doblesSeguidos: 0,
      puedeTirarOtraVez: false,
      ultimaTarjeta: null,
      log: [],
      contadorLog: 0,
      oferta: null,
      ronda: 1,
      rondaMax: 0,
      subasta: null,
      colaSubastas: [],
      etapaTrasSubasta: 'fin',
      casasBanco: CASAS_BANCO,
      hotelesBanco: HOTELES_BANCO,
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
    ...movimientosSiempre,
    tirarDados: sv(tirarDados),
    pagarCarcel: sv(pagarCarcel),
    usarTarjetaLibre: sv(usarTarjetaLibre),
    comprar: sv(comprar),
    noComprar: sv(noComprar),
    terminarTurno: sv(terminarTurno),
    proponerIntercambio: sv(proponerIntercambio),
    cancelarIntercambio: sv(cancelarIntercambio),
  },

  turn: {
    order: {
      first: ({ G, ctx }) => siguienteActivo(G, ctx, ctx.playOrder.length - 1),
      next: ({ G, ctx }) => siguienteActivo(G, ctx, ctx.playOrderPos),
    },
    activePlayers: { currentPlayer: Stage.NULL, others: 'espera' },
    stages: { espera: { moves: movimientosSiempre } },
    onBegin: ({ G, ctx }) => {
      const p = ctx.currentPlayer;
      G.oferta = null;
      if (ctx.turn > 1 && p === jugadoresActivos(G, ctx.playOrder)[0]) G.ronda += 1;
      G.doblesSeguidos = 0;
      G.puedeTirarOtraVez = false;
      G.dados = null;
      // Si fuera de su turno quedó con dinero negativo (p. ej. "cobrá $10 de cada jugador"), primero lo cubre.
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
