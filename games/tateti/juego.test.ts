import { describe, expect, it } from 'vitest';
import { Client } from 'boardgame.io/client';
import { JuegoTateti, ganadorTateti } from './juego';

describe('ta-te-ti', () => {
  it('detecta tres en línea', () => {
    expect(ganadorTateti(['0', '0', '0', null, null, null, null, null, null])).toBe('0');
    expect(ganadorTateti(['1', null, null, null, '1', null, null, null, '1'])).toBe('1');
    expect(ganadorTateti(Array(9).fill(null))).toBeNull();
  });

  it('partida completa con turnos alternados', () => {
    const c = Client({ game: JuegoTateti, numPlayers: 2, debug: false });
    c.start();
    const jugar = (celda: number) => {
      c.updatePlayerID(c.getState()!.ctx.currentPlayer);
      (c.moves as any).marcar(celda);
    };
    [0, 3, 1, 4].forEach(jugar);
    jugar(4); // ocupada: no hace nada
    expect(c.getState()!.ctx.currentPlayer).toBe('0');
    jugar(2);
    expect(c.getState()!.ctx.gameover).toMatchObject({ ganador: '0' });
  });

  it('si uno abandona gana el otro', () => {
    const c = Client({ game: JuegoTateti, numPlayers: 2, debug: false });
    c.start();
    c.updatePlayerID('1');
    (c.moves as any).abandonar();
    expect(c.getState()!.ctx.gameover).toMatchObject({ ganador: '0' });
  });
});
