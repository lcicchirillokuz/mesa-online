import type { BoardProps } from 'boardgame.io/react';
import type { EstadoTateti } from './juego';
import './tablero.css';

const SIMBOLO = ['✕', '◯'];
const LINEAS = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

/** Dibujo de la cruz o el círculo (SVG, con animación de trazo). */
function Marca({ jugador }: { jugador: string }) {
  return jugador === '0' ? (
    <svg viewBox="0 0 100 100" className="marca-x" aria-label="✕">
      <path d="M24 24L76 76" />
      <path d="M76 24L24 76" />
    </svg>
  ) : (
    <svg viewBox="0 0 100 100" className="marca-o" aria-label="◯">
      <circle cx="50" cy="50" r="27" />
    </svg>
  );
}

export default function TableroTateti({ G, ctx, moves, playerID, matchData }: BoardProps<EstadoTateti>) {
  const nombre = (id: string) => matchData?.find((m) => String(m.id) === id)?.name ?? `Jugador ${Number(id) + 1}`;
  const miTurno = ctx.currentPlayer === playerID && !ctx.gameover;
  const linea = LINEAS.find(([a, b, c]) => G.celdas[a] !== null && G.celdas[a] === G.celdas[b] && G.celdas[a] === G.celdas[c]);
  return (
    <div className="tateti">
      <p className={'estado' + (miTurno ? ' mio' : '')}>
        {ctx.gameover
          ? 'Partida terminada.'
          : miTurno
            ? `Te toca: jugás con ${SIMBOLO[Number(playerID)]}`
            : `Le toca a ${nombre(ctx.currentPlayer)} (${SIMBOLO[Number(ctx.currentPlayer)]})`}
      </p>
      <div className="grilla">
        {G.celdas.map((c, i) => (
          <button
            key={i}
            className={'celda' + (linea?.includes(i) ? ' ganadora' : '')}
            disabled={!miTurno || c !== null}
            onClick={() => moves.marcar(i)}
            aria-label={c !== null ? SIMBOLO[Number(c)] : `Casilla ${i + 1}`}
          >
            {c !== null && <Marca jugador={c} />}
          </button>
        ))}
      </div>
      <p className="jugadores-tateti">
        <span className="jx">✕ {nombre('0')}</span>
        <span className="vs">vs</span>
        <span className="jo">◯ {nombre('1')}</span>
      </p>
    </div>
  );
}
