/**
 * Dónde cae cada casilla en el tablero (compartido por el tablero 3D y el 2D).
 * Unidades del tablero: un cuadrado de LADO × LADO, con (0,0) arriba a la izquierda.
 * La Salida está abajo a la derecha y se avanza en sentido horario visto desde arriba
 * (abajo de derecha a izquierda, después la izquierda hacia arriba, etc.).
 */
export const LADO = 11;
/** Las esquinas miden 1,55 veces una casilla común. */
export const ESQUINA = (LADO * 1.55) / (2 * 1.55 + 9);
export const CELDA = (LADO - 2 * ESQUINA) / 9;

export type Lado = 'abajo' | 'izq' | 'arriba' | 'der' | 'esquina';

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  lado: Lado;
}

/** Comienzo de la columna/fila k (1 a 11). */
function inicio(k: number): number {
  if (k === 1) return 0;
  if (k === 11) return LADO - ESQUINA;
  return ESQUINA + (k - 2) * CELDA;
}
function ancho(k: number): number {
  return k === 1 || k === 11 ? ESQUINA : CELDA;
}

/** Fila y columna (1 a 11) de cada casilla. */
export function filaCol(i: number): { fila: number; col: number; lado: Lado } {
  if (i % 10 === 0) {
    const esquinas = [
      { fila: 11, col: 11 },
      { fila: 11, col: 1 },
      { fila: 1, col: 1 },
      { fila: 1, col: 11 },
    ];
    return { ...esquinas[i / 10], lado: 'esquina' };
  }
  if (i < 10) return { fila: 11, col: 11 - i, lado: 'abajo' };
  if (i < 20) return { fila: 11 - (i - 10), col: 1, lado: 'izq' };
  if (i < 30) return { fila: 1, col: 1 + (i - 20), lado: 'arriba' };
  return { fila: 1 + (i - 30), col: 11, lado: 'der' };
}

export function rectCasilla(i: number): Rect {
  const { fila, col, lado } = filaCol(i);
  const x0 = inicio(col);
  const z0 = inicio(fila);
  return { x0, z0, x1: x0 + ancho(col), z1: z0 + ancho(fila), lado };
}

/** Qué casilla hay en el punto (x, z) del tablero, o null si es el centro o afuera. */
export function casillaEn(x: number, z: number): number | null {
  if (x < 0 || z < 0 || x > LADO || z > LADO) return null;
  for (let i = 0; i < 40; i++) {
    const r = rectCasilla(i);
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return i;
  }
  return null;
}

/** Ángulo (en radianes, sentido antihorario visto desde arriba) para que el texto se lea desde afuera. */
export function anguloTexto(lado: Lado, i: number): number {
  if (lado === 'esquina') return [-Math.PI / 4, Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4][i / 10];
  return { abajo: 0, izq: Math.PI / 2, arriba: Math.PI, der: -Math.PI / 2, esquina: 0 }[lado];
}
