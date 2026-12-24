import type { ModuloJuego } from '../tipos';
import { JuegoTateti } from './juego';

export const modulo: ModuloJuego = {
  meta: {
    id: 'tateti',
    nombre: 'Ta-te-ti',
    descripcion: 'El clásico tres en línea, para probar que todo anda.',
    minJugadores: 2,
    maxJugadores: 2,
  },
  juego: JuegoTateti,
  cargarTablero: () => import('./Tablero'),
};
