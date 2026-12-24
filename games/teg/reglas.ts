/**
 * Reglas puras de Conquista (sin boardgame.io): se pueden testear por separado.
 */
import { CONTINENTES, IDS_PAISES, PAISES, paisesDeContinente, type ContinenteId, type Simbolo } from './datos';

// ---------- Colores ----------
export type ColorId = 'rojo' | 'azul' | 'verde' | 'amarillo' | 'violeta' | 'naranja';
export const COLORES: Array<{ id: ColorId; nombre: string; hex: string; texto: string }> = [
  { id: 'rojo', nombre: 'Rojo', hex: '#e53935', texto: '#fff' },
  { id: 'azul', nombre: 'Azul', hex: '#1e88e5', texto: '#fff' },
  { id: 'verde', nombre: 'Verde', hex: '#43a047', texto: '#fff' },
  { id: 'amarillo', nombre: 'Amarillo', hex: '#fdd835', texto: '#222' },
  { id: 'violeta', nombre: 'Violeta', hex: '#8e24aa', texto: '#fff' },
  { id: 'naranja', nombre: 'Naranja', hex: '#fb8c00', texto: '#222' },
];
export const infoColor = (c: ColorId) => COLORES.find((x) => x.id === c)!;

// ---------- Estado ----------
export interface Carta {
  pais: string;
  simbolo: Simbolo;
}

export type Objetivo =
  | { tipo: 'ocupar'; id: string; descripcion: string; requisitos: Partial<Record<ContinenteId, number | 'todo'>> }
  | { tipo: 'destruir'; id: string; descripcion: string; color: ColorId; victima: string | null };

export interface EstadoJugador {
  color: ColorId;
  eliminado: boolean;
  eliminadoPor: string | null;
  abandono: boolean;
  /** Secreto: solo lo ve el dueño (playerView). */
  cartas: Carta[];
  /** Público: cuántas cartas tiene. */
  cantidadCartas: number;
  /** Secreto: solo lo ve el dueño (playerView), salvo al terminar la partida. */
  objetivo: Objetivo | null;
  canjes: number;
  rondasIniciales: number;
}

export interface UltimoAtaque {
  id: number;
  desde: string;
  hacia: string;
  atacante: string;
  defensor: string;
  dadosAtaque: number[];
  dadosDefensa: number[];
  perdidasAtaque: number;
  perdidasDefensa: number;
  conquistado: boolean;
}

export type Etapa = 'colocacion' | 'incorporar' | 'atacar' | 'reagrupar';

export interface EstadoTEG {
  paises: Record<string, { dueno: string; ejercitos: number }>;
  jugadores: Record<string, EstadoJugador>;
  /** Secreto: nadie lo ve en el navegador. */
  mazo: Carta[];
  descarte: Carta[];
  cantidadMazo: number;
  etapa: Etapa;
  porColocar: number;
  conquistoEnTurno: boolean;
  conquista: { desde: string; hacia: string; maxExtra: number } | null;
  llegadosReagrupe: Record<string, number>;
  ultimoAtaque: UltimoAtaque | null;
  log: Array<{ n: number; texto: string }>;
  contadorLog: number;
}

// ---------- Ejércitos ----------
export const EJERCITOS_COLOCACION_INICIAL = [5, 3];
export const PAISES_OBJETIVO_COMUN = 30;

export function paisesDe(G: Pick<EstadoTEG, 'paises'>, jugador: string): string[] {
  return IDS_PAISES.filter((id) => G.paises[id]?.dueno === jugador);
}

export function continentesDe(G: Pick<EstadoTEG, 'paises'>, jugador: string): ContinenteId[] {
  return (Object.keys(CONTINENTES) as ContinenteId[]).filter((c) =>
    paisesDeContinente(c).every((id) => G.paises[id]?.dueno === jugador),
  );
}

/** Ejércitos a incorporar al empezar el turno: países/2 (mínimo 3) + bonus por continentes completos. */
export function calcularEjercitos(G: Pick<EstadoTEG, 'paises'>, jugador: string): number {
  const base = Math.max(3, Math.floor(paisesDe(G, jugador).length / 2));
  const bonus = continentesDe(G, jugador).reduce((s, c) => s + CONTINENTES[c].bonus, 0);
  return base + bonus;
}

// ---------- Dados ----------
export function cantidadDadosAtaque(ejercitos: number) {
  return Math.min(3, ejercitos - 1);
}
export function cantidadDadosDefensa(ejercitos: number) {
  return Math.min(3, ejercitos);
}

/** Compara el dado más alto con el más alto, etc. Empate gana el defensor. */
export function resolverDados(ataque: number[], defensa: number[]) {
  const a = [...ataque].sort((x, y) => y - x);
  const d = [...defensa].sort((x, y) => y - x);
  let perdidasAtaque = 0;
  let perdidasDefensa = 0;
  for (let i = 0; i < Math.min(a.length, d.length); i++) {
    if (a[i] > d[i]) perdidasDefensa++;
    else perdidasAtaque++;
  }
  return { ataque: a, defensa: d, perdidasAtaque, perdidasDefensa };
}

// ---------- Cartas ----------
export function crearMazo(): Carta[] {
  return IDS_PAISES.map((id) => ({ pais: id, simbolo: PAISES[id].simbolo }));
}

/** 3 cartas del mismo símbolo o 3 distintos. El comodín reemplaza a cualquiera. */
export function esCanjeValido(simbolos: Simbolo[]): boolean {
  if (simbolos.length !== 3) return false;
  const normales = simbolos.filter((s) => s !== 'comodin');
  if (normales.length < 3) return true; // con al menos un comodín siempre se puede completar
  const distintos = new Set(normales).size;
  return distintos === 1 || distintos === 3;
}

/** Valor del canje número n (1, 2, 3...): 4, 7, 10 y después +5 cada vez. */
export function valorCanje(n: number): number {
  if (n <= 3) return 3 * n + 1;
  return 10 + 5 * (n - 3);
}

/** Busca un trío canjeable en la mano (devuelve índices) o null. */
export function buscarCanje(cartas: Carta[]): number[] | null {
  for (let i = 0; i < cartas.length; i++)
    for (let j = i + 1; j < cartas.length; j++)
      for (let k = j + 1; k < cartas.length; k++)
        if (esCanjeValido([cartas[i].simbolo, cartas[j].simbolo, cartas[k].simbolo])) return [i, j, k];
  return null;
}

// ---------- Objetivos ----------
type ObjetivoOcupar = Extract<Objetivo, { tipo: 'ocupar' }>;
export const OBJETIVOS_OCUPAR: ObjetivoOcupar[] = [
  { tipo: 'ocupar', id: 'o1', descripcion: 'Ocupar África, 5 países de América del Norte y 4 países de Europa.', requisitos: { africa: 'todo', americaNorte: 5, europa: 4 } },
  { tipo: 'ocupar', id: 'o2', descripcion: 'Ocupar América del Sur, 7 países de Europa y 3 países de Asia.', requisitos: { americaSur: 'todo', europa: 7, asia: 3 } },
  { tipo: 'ocupar', id: 'o3', descripcion: 'Ocupar Asia y 2 países de América del Sur.', requisitos: { asia: 'todo', americaSur: 2 } },
  { tipo: 'ocupar', id: 'o4', descripcion: 'Ocupar Europa, 4 países de Asia y 2 países de América del Sur.', requisitos: { europa: 'todo', asia: 4, americaSur: 2 } },
  { tipo: 'ocupar', id: 'o5', descripcion: 'Ocupar América del Norte, 2 países de Oceanía y 4 países de Asia.', requisitos: { americaNorte: 'todo', oceania: 2, asia: 4 } },
  { tipo: 'ocupar', id: 'o6', descripcion: 'Ocupar 2 países de Oceanía, 2 de África, 2 de América del Sur, 3 de Europa, 4 de América del Norte y 3 de Asia.', requisitos: { oceania: 2, africa: 2, americaSur: 2, europa: 3, americaNorte: 4, asia: 3 } },
  { tipo: 'ocupar', id: 'o7', descripcion: 'Ocupar Oceanía, América del Norte y 2 países de Europa.', requisitos: { oceania: 'todo', americaNorte: 'todo', europa: 2 } },
  { tipo: 'ocupar', id: 'o8', descripcion: 'Ocupar América del Sur, África y 4 países de Asia.', requisitos: { americaSur: 'todo', africa: 'todo', asia: 4 } },
  { tipo: 'ocupar', id: 'o9', descripcion: 'Ocupar Oceanía, África y 5 países de América del Norte.', requisitos: { oceania: 'todo', africa: 'todo', americaNorte: 5 } },
];

export function objetivosDestruir(): Objetivo[] {
  return COLORES.map((c) => ({
    tipo: 'destruir' as const,
    id: `d-${c.id}`,
    descripcion: `Destruir al ejército ${c.nombre}.`,
    color: c.id,
    victima: null,
  }));
}

/**
 * Resuelve a quién tiene que destruir cada jugador. Si el color no está en juego
 * o es el propio, la víctima pasa a ser el jugador siguiente en el orden de turnos.
 */
export function resolverDestruir(obj: Objetivo, yo: string, G: Pick<EstadoTEG, 'jugadores'>, orden: string[]): Objetivo {
  if (obj.tipo !== 'destruir') return obj;
  let victima = orden.find((p) => G.jugadores[p].color === obj.color && p !== yo) ?? null;
  if (!victima) {
    const i = orden.indexOf(yo);
    victima = orden[(i + 1) % orden.length];
  }
  const c = infoColor(G.jugadores[victima].color);
  return { ...obj, color: c.id, victima, descripcion: `Destruir al ejército ${c.nombre}.` };
}

export function cumpleObjetivoSecreto(G: Pick<EstadoTEG, 'paises' | 'jugadores'>, jugador: string): boolean {
  const obj = G.jugadores[jugador]?.objetivo;
  if (!obj) return false;
  if (obj.tipo === 'destruir') {
    if (!obj.victima) return false;
    const v = G.jugadores[obj.victima];
    return !!v && v.eliminado && v.eliminadoPor === jugador;
  }
  return (Object.entries(obj.requisitos) as Array<[ContinenteId, number | 'todo']>).every(([c, req]) => {
    const ids = paisesDeContinente(c);
    const mios = ids.filter((id) => G.paises[id]?.dueno === jugador).length;
    return req === 'todo' ? mios === ids.length : mios >= req;
  });
}

export function cumpleObjetivoComun(G: Pick<EstadoTEG, 'paises'>, jugador: string): boolean {
  return paisesDe(G, jugador).length >= PAISES_OBJETIVO_COMUN;
}

export function jugadoresActivos(G: Pick<EstadoTEG, 'jugadores'>, orden: string[]): string[] {
  return orden.filter((p) => !G.jugadores[p].eliminado && !G.jugadores[p].abandono);
}

export interface ResultadoFinal {
  ganador?: string;
  empate?: boolean;
  motivo: string;
}

/** Devuelve el resultado si la partida terminó. Solo gana quien está jugando su turno (o el último en pie). */
export function verificarVictoria(
  G: Pick<EstadoTEG, 'paises' | 'jugadores'>,
  orden: string[],
  jugadorEnTurno: string,
  enJuego: boolean,
): ResultadoFinal | undefined {
  const activos = jugadoresActivos(G, orden);
  if (activos.length === 0) return { empate: true, motivo: 'Todos abandonaron la partida.' };
  if (activos.length === 1 && orden.length > 1) return { ganador: activos[0], motivo: 'Es el último jugador en pie.' };
  if (!enJuego || !activos.includes(jugadorEnTurno)) return undefined;
  if (cumpleObjetivoSecreto(G, jugadorEnTurno))
    return { ganador: jugadorEnTurno, motivo: `Cumplió su objetivo secreto: ${G.jugadores[jugadorEnTurno].objetivo!.descripcion}` };
  if (cumpleObjetivoComun(G, jugadorEnTurno))
    return { ganador: jugadorEnTurno, motivo: `Cumplió el objetivo común: ocupar ${PAISES_OBJETIVO_COMUN} países.` };
  return undefined;
}
