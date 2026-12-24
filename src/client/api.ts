import { LobbyClient } from 'boardgame.io/client';
import type { Sesion } from './sesion';

/** El cliente siempre habla con el mismo origen (en desarrollo, Vite hace de proxy). */
export const SERVIDOR = window.location.origin;
export const lobby = new LobbyClient({ server: SERVIDOR });

export interface InfoSala {
  codigo: string;
  juego: string;
  numJugadores: number;
  iniciada: boolean;
  terminada: boolean;
  jugadores: Array<{ id: string; nombre: string | null }>;
}

async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(cuerpo.error || `Error ${r.status}`);
  return cuerpo as T;
}

export const normalizarCodigo = (c: string) => c.trim().toUpperCase().replace(/[^A-Z]/g, '');

export async function infoSala(codigo: string): Promise<InfoSala | null> {
  const r = await fetch(`/api/salas/${normalizarCodigo(codigo)}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('No se pudo consultar la sala.');
  return r.json();
}

export async function crearSala(juego: string, numJugadores: number, nombre: string): Promise<Sesion> {
  const { matchID } = await lobby.createMatch(juego, { numPlayers: numJugadores, unlisted: true });
  const { playerID, playerCredentials } = await lobby.joinMatch(juego, matchID, { playerID: '0', playerName: nombre });
  return { codigo: matchID, juego, playerID, credentials: playerCredentials, nombre };
}

export async function unirseSala(codigoCrudo: string, nombre: string): Promise<Sesion> {
  const codigo = normalizarCodigo(codigoCrudo);
  if (codigo.length !== 5) throw new Error('El código tiene 5 letras.');
  const sala = await infoSala(codigo);
  if (!sala) throw new Error('No existe una sala con ese código.');
  if (sala.iniciada) throw new Error('Esa partida ya empezó.');
  const libre = sala.jugadores.find((j) => !j.nombre);
  if (!libre) throw new Error('La sala está llena.');
  try {
    const { playerID, playerCredentials } = await lobby.joinMatch(sala.juego, codigo, { playerID: libre.id, playerName: nombre });
    return { codigo, juego: sala.juego, playerID, credentials: playerCredentials, nombre };
  } catch (e: any) {
    throw new Error(e?.details?.error || 'No se pudo entrar a la sala (¿se llenó recién?). Probá de nuevo.');
  }
}

export async function salirDeSala(s: Sesion) {
  try {
    await lobby.leaveMatch(s.juego, s.codigo, { playerID: s.playerID, credentials: s.credentials });
  } catch {
    /* si la sala ya no existe, no importa */
  }
}

export function iniciarSala(s: Sesion) {
  return pedir<InfoSala>(`/api/salas/${s.codigo}/iniciar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerID: s.playerID, credentials: s.credentials }),
  });
}
