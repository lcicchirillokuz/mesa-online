import type { ModuloJuego } from '../tipos';
import { JuegoMagnate } from './juego';

export const modulo: ModuloJuego = {
  meta: {
    id: 'magnate',
    nombre: 'Magnate',
    descripcion: 'Comprá barrios de Buenos Aires, construí casas y hoteles, y fundí a tus amigos.',
    minJugadores: 2,
    maxJugadores: 6,
  },
  juego: JuegoMagnate,
  cargarTablero: () => import('./Tablero'),
};
