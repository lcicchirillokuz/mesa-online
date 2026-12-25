/**
 * Magnate: reglas puras (sin boardgame.io), fáciles de testear.
 */
import {
  ALQUILER_ESTACION,
  CASILLAS,
  ESTACIONES,
  MULTIPLICADOR_SERVICIO,
  POS_GRUPO,
  SERVICIOS,
  precioDe,
  type Grupo,
  type Mazo,
} from './datos';

export type Etapa = 'tirar' | 'comprar' | 'subasta' | 'fin' | 'deuda';

export interface JugadorMagnate {
  color: string;
  dinero: number;
  pos: number;
  enCarcel: boolean;
  intentosCarcel: number;
  cartasLibre: Mazo[];
  quebrado: boolean;
  abandono: boolean;
  /** A quién le debe cuando su dinero queda negativo (null = el banco). */
  acreedor: string | null;
}

export interface EstadoPropiedad {
  dueno: string | null;
  /** 0 a 4 casas; 5 = hotel. */
  casas: number;
  hipotecada: boolean;
}

export interface Oferta {
  de: string;
  para: string;
  /** Propiedades que da quien propone. */
  da: number[];
  plataDa: number;
  /** Cantidad de tarjetas "Salís libre de la cárcel" que da. */
  libresDa: number;
  /** Propiedades que pide a cambio. */
  pide: number[];
  plataPide: number;
  libresPide: number;
}

export interface EstadoMagnate {
  jugadores: Record<string, JugadorMagnate>;
  props: Record<number, EstadoPropiedad>;
  mazos: Record<Mazo, number[]>;
  cantidadMazo: Record<Mazo, number>;
  etapa: Etapa;
  /** Etapa a la que se vuelve al salir de la deuda. */
  etapaTrasDeuda: Etapa;
  dados: [number, number] | null;
  /** Cuántas veces se tiraron los dados en la partida (para animar). */
  tiradas: number;
  doblesSeguidos: number;
  puedeTirarOtraVez: boolean;
  /** La última tarjeta sacada; `jugador` es quien la sacó. */
  ultimaTarjeta: { mazo: Mazo; texto: string; n: number; jugador?: string } | null;
  log: { n: number; texto: string }[];
  contadorLog: number;
  /** Intercambio propuesto por el jugador en turno, esperando respuesta. */
  oferta: Oferta | null;
  /** Ronda actual (sube cuando le vuelve a tocar al primero que sigue en pie). */
  ronda: number;
  /** Si es mayor que 0, al terminar esa ronda gana el de mayor patrimonio. 0 = reglas clásicas, sin límite. */
  rondaMax: number;
  /** Subasta en curso (cuando alguien no compra, o propiedades de un jugador quebrado con el banco). */
  subasta: Subasta | null;
  /** Propiedades que esperan su subasta. */
  colaSubastas: number[];
  /** Etapa a la que vuelve el jugador en turno cuando terminan las subastas. */
  etapaTrasSubasta: Etapa;
  /** Casas y hoteles que le quedan al banco (32 y 12 en el juego clásico). */
  casasBanco: number;
  hotelesBanco: number;
}

export interface Subasta {
  pos: number;
  mejor: number;
  ganador: string | null;
  /** Los que ya se retiraron (o no juegan más). */
  fuera: string[];
}

export const estaActivo = (j: JugadorMagnate) => !j.quebrado && !j.abandono;

export function jugadoresActivos(G: EstadoMagnate, orden: string[]): string[] {
  return orden.filter((p) => estaActivo(G.jugadores[p]));
}

/** ¿El jugador tiene todas las propiedades del grupo? */
export function tieneGrupo(G: EstadoMagnate, p: string, grupo: Grupo): boolean {
  return POS_GRUPO[grupo].every((i) => G.props[i].dueno === p);
}

export function grupoDe(pos: number): Grupo | null {
  const c = CASILLAS[pos];
  return c.tipo === 'propiedad' ? c.grupo : null;
}

/** Alquiler que se paga al caer en `pos`. `sumaDados` se usa para los servicios. */
export function alquiler(G: EstadoMagnate, pos: number, sumaDados: number): number {
  const c = CASILLAS[pos];
  const e = G.props[pos];
  if (!e || e.dueno === null || e.hipotecada) return 0;
  if (c.tipo === 'propiedad') {
    if (e.casas > 0) return c.alquileres[e.casas];
    const grupoSinHipotecas = POS_GRUPO[c.grupo].every((i) => G.props[i].dueno === e.dueno);
    return grupoSinHipotecas ? c.alquileres[0] * 2 : c.alquileres[0];
  }
  if (c.tipo === 'estacion') {
    const n = ESTACIONES.filter((i) => G.props[i].dueno === e.dueno).length;
    return ALQUILER_ESTACION[n];
  }
  if (c.tipo === 'servicio') {
    const n = SERVICIOS.filter((i) => G.props[i].dueno === e.dueno).length;
    return MULTIPLICADOR_SERVICIO[n] * sumaDados;
  }
  return 0;
}

/** Se construye parejo: una casa más solo donde hay menos (o igual) que en el resto del grupo. */
export function puedeConstruir(G: EstadoMagnate, p: string, pos: number): boolean {
  const c = CASILLAS[pos];
  if (c.tipo !== 'propiedad') return false;
  const e = G.props[pos];
  if (e.dueno !== p || e.casas >= 5) return false;
  if (!tieneGrupo(G, p, c.grupo)) return false;
  const grupo = POS_GRUPO[c.grupo];
  if (grupo.some((i) => G.props[i].hipotecada)) return false;
  const minimo = Math.min(...grupo.map((i) => G.props[i].casas));
  if (e.casas > minimo) return false;
  if (e.casas === 4 ? G.hotelesBanco < 1 : G.casasBanco < 1) return false;
  return G.jugadores[p].dinero >= c.precioCasa;
}

/** Se vende parejo: solo desde la que más casas tiene. */
export function puedeVender(G: EstadoMagnate, p: string, pos: number): boolean {
  const c = CASILLAS[pos];
  if (c.tipo !== 'propiedad') return false;
  const e = G.props[pos];
  if (e.dueno !== p || e.casas === 0) return false;
  const maximo = Math.max(...POS_GRUPO[c.grupo].map((i) => G.props[i].casas));
  return e.casas === maximo;
}

export function valorHipoteca(pos: number): number {
  return Math.floor(precioDe(pos) / 2);
}

export function costoDeshipotecar(pos: number): number {
  return Math.ceil(valorHipoteca(pos) * 1.1);
}

export function puedeHipotecar(G: EstadoMagnate, p: string, pos: number): boolean {
  const e = G.props[pos];
  if (!e || e.dueno !== p || e.hipotecada) return false;
  const g = grupoDe(pos);
  if (g && POS_GRUPO[g].some((i) => G.props[i].casas > 0)) return false;
  return true;
}

export function puedeDeshipotecar(G: EstadoMagnate, p: string, pos: number): boolean {
  const e = G.props[pos];
  return !!e && e.dueno === p && e.hipotecada && G.jugadores[p].dinero >= costoDeshipotecar(pos);
}

/** Casas y hoteles de un jugador (para las tarjetas de reparaciones). */
export function contarEdificios(G: EstadoMagnate, p: string): { casas: number; hoteles: number } {
  let casas = 0;
  let hoteles = 0;
  for (const e of Object.values(G.props)) {
    if (e.dueno !== p) continue;
    if (e.casas === 5) hoteles += 1;
    else casas += e.casas;
  }
  return { casas, hoteles };
}

/** Patrimonio: dinero + precio de propiedades (mitad si hipotecadas) + casas. */
export function patrimonio(G: EstadoMagnate, p: string): number {
  let total = G.jugadores[p].dinero;
  for (const [k, e] of Object.entries(G.props)) {
    if (e.dueno !== p) continue;
    const pos = Number(k);
    total += e.hipotecada ? valorHipoteca(pos) : precioDe(pos);
    const c = CASILLAS[pos];
    if (c.tipo === 'propiedad') total += e.casas * c.precioCasa;
  }
  return total;
}

/** Estación más cercana hacia adelante. */
export function cercana(pos: number, tipo: 'estacion' | 'servicio'): number {
  for (let k = 1; k <= 40; k++) {
    const i = (pos + k) % 40;
    if (CASILLAS[i].tipo === tipo) return i;
  }
  return pos;
}

/** Participantes que siguen en la subasta. */
export function enSubasta(G: EstadoMagnate, orden: string[]): string[] {
  const s = G.subasta;
  if (!s) return [];
  return jugadoresActivos(G, orden).filter((p) => !s.fuera.includes(p));
}

/** ¿Se puede pasar esta propiedad a otro? (no si su grupo tiene casas) */
export function sePuedeIntercambiar(G: EstadoMagnate, p: string, pos: number): boolean {
  const e = G.props[pos];
  if (!e || e.dueno !== p) return false;
  const g = grupoDe(pos);
  return !(g && POS_GRUPO[g].some((i) => G.props[i].casas > 0));
}

const montoValido = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;
const listaValida = (l: unknown): l is number[] =>
  Array.isArray(l) && l.length <= 28 && new Set(l).size === l.length && l.every((x) => Number.isInteger(x));

/** Valida una oferta contra el estado actual (se vuelve a validar al aceptarla). */
export function ofertaValida(G: EstadoMagnate, o: Oferta): boolean {
  if (!o || o.de === o.para) return false;
  const de = G.jugadores[o.de];
  const para = G.jugadores[o.para];
  if (!de || !para || !estaActivo(de) || !estaActivo(para)) return false;
  if (!listaValida(o.da) || !listaValida(o.pide) || !montoValido(o.plataDa) || !montoValido(o.plataPide)) return false;
  if (!montoValido(o.libresDa) || !montoValido(o.libresPide)) return false;
  if (o.libresDa > de.cartasLibre.length || o.libresPide > para.cartasLibre.length) return false;
  if (o.da.length + o.pide.length + o.plataDa + o.plataPide + o.libresDa + o.libresPide === 0) return false;
  if (!o.da.every((pos) => sePuedeIntercambiar(G, o.de, pos))) return false;
  if (!o.pide.every((pos) => sePuedeIntercambiar(G, o.para, pos))) return false;
  if (o.plataDa > Math.max(0, de.dinero) || o.plataPide > Math.max(0, para.dinero)) return false;
  return true;
}

export function verificarVictoria(G: EstadoMagnate, orden: string[]) {
  const activos = jugadoresActivos(G, orden);
  if (G.rondaMax > 0 && G.ronda > G.rondaMax && activos.length > 1) {
    const ganador = [...activos].sort((a, b) => patrimonio(G, b) - patrimonio(G, a))[0];
    return { ganador, motivo: `Se jugaron las ${G.rondaMax} rondas: tiene el mayor patrimonio ($${patrimonio(G, ganador)}).` };
  }
  if (activos.length === 1) {
    return { ganador: activos[0], motivo: 'Es el último que queda en pie: ¡el magnate de la ciudad!' };
  }
  if (activos.length === 0) return { empate: true, motivo: 'No quedó nadie en pie.' };
  return undefined;
}
