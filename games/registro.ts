/**
 * Registro de juegos. Para agregar uno nuevo: crear games/<id>/ con su index.ts
 * y sumar una línea acá. No hace falta tocar ningún otro juego.
 */
import type { ModuloJuego } from './tipos';
import { modulo as tateti } from './tateti';
import { modulo as teg } from './teg';
import { modulo as magnate } from './magnate';

export const JUEGOS: ModuloJuego[] = [teg, magnate, tateti];

export function buscarJuego(id: string): ModuloJuego | undefined {
  return JUEGOS.find((j) => j.meta.id === id);
}
