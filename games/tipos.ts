/**
 * Interfaz común que tiene que exportar cada módulo de juego (games/<id>/index.ts).
 * Ver PLAN.md para el detalle.
 */
import type { Game } from 'boardgame.io';
import type { BoardProps } from 'boardgame.io/react';
import type { ComponentType } from 'react';

export interface MetaJuego {
  /** Identificador único. Tiene que coincidir con `juego.name` y con el nombre de la carpeta. */
  id: string;
  /** Nombre que se muestra en la pantalla. */
  nombre: string;
  /** Una línea explicando de qué se trata. */
  descripcion: string;
  minJugadores: number;
  maxJugadores: number;
}

export interface ModuloJuego {
  meta: MetaJuego;
  /** Definición de boardgame.io (reglas). Corre en el servidor: no puede importar React. */
  juego: Game<any>;
  /**
   * Carga diferida del componente de React que dibuja el tablero.
   * Se hace con import() para que el servidor nunca ejecute código de interfaz
   * y para que el navegador solo descargue el tablero del juego que se está jugando.
   */
  cargarTablero: () => Promise<{ default: ComponentType<BoardProps<any>> }>;
}

/**
 * Convención opcional: si el juego define un movimiento llamado `abandonar`
 * que cualquier jugador puede hacer en cualquier momento, el botón
 * "Abandonar partida" de la plataforma lo llama antes de salir de la sala.
 */
export const MOVIMIENTO_ABANDONAR = 'abandonar';
