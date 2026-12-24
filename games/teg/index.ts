import type { ModuloJuego } from '../tipos';
import { JuegoConquista } from './juego';

export const modulo: ModuloJuego = {
  meta: {
    id: 'teg',
    nombre: 'Conquista',
    descripcion: 'Estrategia de conquista mundial: 50 países, dados, tarjetas y objetivos secretos.',
    minJugadores: 2,
    maxJugadores: 6,
  },
  juego: JuegoConquista,
  cargarTablero: () => import('./Tablero'),
};
