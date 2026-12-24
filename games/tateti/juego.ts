import type { Game } from 'boardgame.io';
import { INVALID_MOVE, Stage } from 'boardgame.io/core';

export interface EstadoTateti {
  celdas: Array<string | null>;
  abandono: string | null;
}

const LINEAS = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function ganadorTateti(celdas: Array<string | null>): string | null {
  for (const [a, b, c] of LINEAS) {
    if (celdas[a] !== null && celdas[a] === celdas[b] && celdas[a] === celdas[c]) return celdas[a];
  }
  return null;
}

const abandonar = {
  move: ({ G, playerID }: { G: EstadoTateti; playerID: string }) => {
    if (G.abandono !== null) return INVALID_MOVE;
    G.abandono = playerID;
  },
  client: false,
};

export const JuegoTateti: Game<EstadoTateti> = {
  name: 'tateti',
  minPlayers: 2,
  maxPlayers: 2,
  setup: () => ({ celdas: Array(9).fill(null), abandono: null }),
  turn: {
    activePlayers: { currentPlayer: Stage.NULL, others: 'espera' },
    stages: { espera: { moves: { abandonar } } },
  },
  moves: {
    marcar: {
      move: ({ G, ctx, playerID, events }, celda: number) => {
        if (playerID !== ctx.currentPlayer) return INVALID_MOVE;
        if (!Number.isInteger(celda) || celda < 0 || celda > 8 || G.celdas[celda] !== null) return INVALID_MOVE;
        G.celdas[celda] = playerID;
        events.endTurn();
      },
      client: false,
    },
    abandonar,
  },
  endIf: ({ G, ctx }) => {
    if (G.abandono !== null) {
      return { ganador: ctx.playOrder.find((p) => p !== G.abandono), motivo: 'El rival abandonó la partida.' };
    }
    const g = ganadorTateti(G.celdas);
    if (g !== null) return { ganador: g, motivo: 'Hizo tres en línea.' };
    if (G.celdas.every((c) => c !== null)) return { empate: true, motivo: 'Tablero lleno.' };
  },
};
