import type { BoardProps } from 'boardgame.io/react';
import type { EstadoTateti } from './juego';
import './tablero.css';

const SIMBOLO = ['✕', '◯'];

export default function TableroTateti({ G, ctx, moves, playerID, matchData }: BoardProps<EstadoTateti>) {
  const nombre = (id: string) => matchData?.find((m) => String(m.id) === id)?.name ?? `Jugador ${Number(id) + 1}`;
  const miTurno = ctx.currentPlayer === playerID && !ctx.gameover;
  return (
    <div className="tateti">
      <p className="estado">
        {ctx.gameover
          ? 'Partida terminada.'
          : miTurno
            ? `Te toca: jugás con ${SIMBOLO[Number(playerID)]}`
            : `Le toca a ${nombre(ctx.currentPlayer)} (${SIMBOLO[Number(ctx.currentPlayer)]})`}
      </p>
      <div className="grilla">
        {G.celdas.map((c, i) => (
          <button key={i} className="celda" disabled={!miTurno || c !== null} onClick={() => moves.marcar(i)}>
            {c !== null ? SIMBOLO[Number(c)] : ''}
          </button>
        ))}
      </div>
      <p className="tenue">
        {nombre('0')} juega con ✕ · {nombre('1')} juega con ◯
      </p>
    </div>
  );
}
