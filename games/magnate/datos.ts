/**
 * Magnate: el tablero de 40 casillas, los grupos de color y las tarjetas.
 * Inspirado en el clásico juego de comprar propiedades ("Monopoly" es una marca
 * registrada; por eso en pantalla el juego se llama Magnate). Los nombres son
 * barrios y lugares de Buenos Aires.
 */

export type Grupo =
  | 'marron'
  | 'celeste'
  | 'rosa'
  | 'naranja'
  | 'rojo'
  | 'amarillo'
  | 'verde'
  | 'azul';

export type Casilla =
  | { tipo: 'salida'; nombre: string }
  | { tipo: 'propiedad'; nombre: string; grupo: Grupo; precio: number; precioCasa: number; alquileres: number[] }
  | { tipo: 'estacion'; nombre: string; precio: number }
  | { tipo: 'servicio'; nombre: string; precio: number }
  | { tipo: 'impuesto'; nombre: string; monto: number }
  | { tipo: 'suerte'; nombre: string }
  | { tipo: 'comunidad'; nombre: string }
  | { tipo: 'carcel'; nombre: string }
  | { tipo: 'descanso'; nombre: string }
  | { tipo: 'irCarcel'; nombre: string };

const P = (nombre: string, grupo: Grupo, precio: number, precioCasa: number, alquileres: number[]): Casilla => ({
  tipo: 'propiedad',
  nombre,
  grupo,
  precio,
  precioCasa,
  alquileres,
});

/** alquileres = [sin casas, 1 casa, 2, 3, 4, hotel] */
export const CASILLAS: Casilla[] = [
  { tipo: 'salida', nombre: 'Salida' },
  P('Villa Lugano', 'marron', 60, 50, [2, 10, 30, 90, 160, 250]),
  { tipo: 'comunidad', nombre: 'Caja Comunitaria' },
  P('Mataderos', 'marron', 60, 50, [4, 20, 60, 180, 320, 450]),
  { tipo: 'impuesto', nombre: 'Impuesto a las Ganancias', monto: 200 },
  { tipo: 'estacion', nombre: 'Estación Constitución', precio: 200 },
  P('Pompeya', 'celeste', 100, 50, [6, 30, 90, 270, 400, 550]),
  { tipo: 'suerte', nombre: 'Suerte' },
  P('Parque Patricios', 'celeste', 100, 50, [6, 30, 90, 270, 400, 550]),
  P('Boedo', 'celeste', 120, 50, [8, 40, 100, 300, 450, 600]),
  { tipo: 'carcel', nombre: 'Cárcel (de visita)' },
  P('Floresta', 'rosa', 140, 100, [10, 50, 150, 450, 625, 750]),
  { tipo: 'servicio', nombre: 'Compañía de Luz', precio: 150 },
  P('Flores', 'rosa', 140, 100, [10, 50, 150, 450, 625, 750]),
  P('Caballito', 'rosa', 160, 100, [12, 60, 180, 500, 700, 900]),
  { tipo: 'estacion', nombre: 'Estación Once', precio: 200 },
  P('Almagro', 'naranja', 180, 100, [14, 70, 200, 550, 750, 950]),
  { tipo: 'comunidad', nombre: 'Caja Comunitaria' },
  P('Villa Crespo', 'naranja', 180, 100, [14, 70, 200, 550, 750, 950]),
  P('Chacarita', 'naranja', 200, 100, [16, 80, 220, 600, 800, 1000]),
  { tipo: 'descanso', nombre: 'Descanso' },
  P('Saavedra', 'rojo', 220, 150, [18, 90, 250, 700, 875, 1050]),
  { tipo: 'suerte', nombre: 'Suerte' },
  P('Villa Urquiza', 'rojo', 220, 150, [18, 90, 250, 700, 875, 1050]),
  P('Colegiales', 'rojo', 240, 150, [20, 100, 300, 750, 925, 1100]),
  { tipo: 'estacion', nombre: 'Estación Federico Lacroze', precio: 200 },
  P('Coghlan', 'amarillo', 260, 150, [22, 110, 330, 800, 975, 1150]),
  P('Núñez', 'amarillo', 260, 150, [22, 110, 330, 800, 975, 1150]),
  { tipo: 'servicio', nombre: 'Aguas Corrientes', precio: 150 },
  P('Belgrano', 'amarillo', 280, 150, [24, 120, 360, 850, 1025, 1200]),
  { tipo: 'irCarcel', nombre: 'Vaya a la cárcel' },
  P('Palermo', 'verde', 300, 200, [26, 130, 390, 900, 1100, 1275]),
  P('Recoleta', 'verde', 300, 200, [26, 130, 390, 900, 1100, 1275]),
  { tipo: 'comunidad', nombre: 'Caja Comunitaria' },
  P('Retiro', 'verde', 320, 200, [28, 150, 450, 1000, 1200, 1400]),
  { tipo: 'estacion', nombre: 'Estación Retiro', precio: 200 },
  { tipo: 'suerte', nombre: 'Suerte' },
  P('Barrio Parque', 'azul', 350, 200, [35, 175, 500, 1100, 1300, 1500]),
  { tipo: 'impuesto', nombre: 'Impuesto al Lujo', monto: 100 },
  P('Puerto Madero', 'azul', 400, 200, [50, 200, 600, 1400, 1700, 2000]),
];

export const TOTAL_CASILLAS = CASILLAS.length; // 40
export const POS_CARCEL = 10;
export const DINERO_INICIAL = 1500;
export const COBRO_SALIDA = 200;
export const MULTA_CARCEL = 50;
export const ALQUILER_ESTACION = [0, 25, 50, 100, 200];
export const MULTIPLICADOR_SERVICIO = [0, 4, 10];

export const COLOR_GRUPO: Record<Grupo, string> = {
  marron: '#8b5a2b',
  celeste: '#7dd3fc',
  rosa: '#e879a9',
  naranja: '#f59e0b',
  rojo: '#ef4444',
  amarillo: '#facc15',
  verde: '#22c55e',
  azul: '#2563eb',
};

/** Posiciones de cada grupo de color. */
export const POS_GRUPO: Record<Grupo, number[]> = (() => {
  const r = {} as Record<Grupo, number[]>;
  CASILLAS.forEach((c, i) => {
    if (c.tipo === 'propiedad') (r[c.grupo] ??= []).push(i);
  });
  return r;
})();

/** Casillas que se pueden comprar. */
export const COMPRABLES: number[] = CASILLAS.flatMap((c, i) =>
  c.tipo === 'propiedad' || c.tipo === 'estacion' || c.tipo === 'servicio' ? [i] : [],
);
export const ESTACIONES = COMPRABLES.filter((i) => CASILLAS[i].tipo === 'estacion');
export const SERVICIOS = COMPRABLES.filter((i) => CASILLAS[i].tipo === 'servicio');

export function precioDe(pos: number): number {
  const c = CASILLAS[pos];
  return c.tipo === 'propiedad' || c.tipo === 'estacion' || c.tipo === 'servicio' ? c.precio : 0;
}

// ---------------------------------------------------------------- tarjetas

export type EfectoTarjeta =
  | { tipo: 'ir'; destino: number }
  | { tipo: 'estacionCercana' }
  | { tipo: 'servicioCercano' }
  | { tipo: 'atras'; casillas: number }
  | { tipo: 'carcel' }
  | { tipo: 'cobrar'; monto: number }
  | { tipo: 'pagar'; monto: number }
  | { tipo: 'pagarCada'; monto: number }
  | { tipo: 'cobrarCada'; monto: number }
  | { tipo: 'reparaciones'; casa: number; hotel: number }
  | { tipo: 'libre' };

export interface Tarjeta {
  texto: string;
  efecto: EfectoTarjeta;
}

export type Mazo = 'suerte' | 'comunidad';

/** Las 16 tarjetas de cada mazo del juego clásico, con los nombres de este tablero. */
export const TARJETAS: Record<Mazo, Tarjeta[]> = {
  suerte: [
    { texto: 'Avanzá hasta Puerto Madero.', efecto: { tipo: 'ir', destino: 39 } },
    { texto: 'Avanzá hasta la Salida. Cobrá $200.', efecto: { tipo: 'ir', destino: 0 } },
    { texto: 'Avanzá hasta Colegiales. Si pasás por la Salida, cobrá $200.', efecto: { tipo: 'ir', destino: 24 } },
    { texto: 'Avanzá hasta Floresta. Si pasás por la Salida, cobrá $200.', efecto: { tipo: 'ir', destino: 11 } },
    { texto: 'Avanzá hasta la estación más cercana. Si tiene dueño, pagale el doble del alquiler. Si no, podés comprarla.', efecto: { tipo: 'estacionCercana' } },
    { texto: 'Avanzá hasta la estación más cercana. Si tiene dueño, pagale el doble del alquiler. Si no, podés comprarla.', efecto: { tipo: 'estacionCercana' } },
    { texto: 'Avanzá hasta el servicio más cercano. Si tiene dueño, tirá los dados y pagale 10 veces lo que salga. Si no, podés comprarlo.', efecto: { tipo: 'servicioCercano' } },
    { texto: 'El banco te paga un dividendo de $50.', efecto: { tipo: 'cobrar', monto: 50 } },
    { texto: 'Salís libre de la cárcel. Guardá esta tarjeta hasta usarla o venderla.', efecto: { tipo: 'libre' } },
    { texto: 'Retrocedé 3 casillas.', efecto: { tipo: 'atras', casillas: 3 } },
    { texto: 'Andá a la cárcel. Directo, sin pasar por la Salida y sin cobrar $200.', efecto: { tipo: 'carcel' } },
    { texto: 'Arreglos generales en tus propiedades: pagá $25 por cada casa y $100 por cada hotel.', efecto: { tipo: 'reparaciones', casa: 25, hotel: 100 } },
    { texto: 'Multa por exceso de velocidad: $15.', efecto: { tipo: 'pagar', monto: 15 } },
    { texto: 'Hacé un viaje hasta la Estación Constitución. Si pasás por la Salida, cobrá $200.', efecto: { tipo: 'ir', destino: 5 } },
    { texto: 'Te eligieron presidente del directorio. Pagale $50 a cada jugador.', efecto: { tipo: 'pagarCada', monto: 50 } },
    { texto: 'Venció tu préstamo para construir. Cobrá $150.', efecto: { tipo: 'cobrar', monto: 150 } },
  ],
  comunidad: [
    { texto: 'Avanzá hasta la Salida. Cobrá $200.', efecto: { tipo: 'ir', destino: 0 } },
    { texto: 'Error del banco a tu favor. Cobrá $200.', efecto: { tipo: 'cobrar', monto: 200 } },
    { texto: 'Honorarios del médico. Pagá $50.', efecto: { tipo: 'pagar', monto: 50 } },
    { texto: 'Por la venta de acciones cobrás $50.', efecto: { tipo: 'cobrar', monto: 50 } },
    { texto: 'Salís libre de la cárcel. Guardá esta tarjeta hasta usarla o venderla.', efecto: { tipo: 'libre' } },
    { texto: 'Andá a la cárcel. Directo, sin pasar por la Salida y sin cobrar $200.', efecto: { tipo: 'carcel' } },
    { texto: 'Venció tu fondo de vacaciones. Cobrá $100.', efecto: { tipo: 'cobrar', monto: 100 } },
    { texto: 'Devolución de impuestos. Cobrá $20.', efecto: { tipo: 'cobrar', monto: 20 } },
    { texto: 'Es tu cumpleaños. Cobrá $10 de cada jugador.', efecto: { tipo: 'cobrarCada', monto: 10 } },
    { texto: 'Venció tu seguro de vida. Cobrá $100.', efecto: { tipo: 'cobrar', monto: 100 } },
    { texto: 'Gastos de hospital. Pagá $100.', efecto: { tipo: 'pagar', monto: 100 } },
    { texto: 'Cuota del colegio. Pagá $50.', efecto: { tipo: 'pagar', monto: 50 } },
    { texto: 'Honorarios por una consultoría. Cobrá $25.', efecto: { tipo: 'cobrar', monto: 25 } },
    { texto: 'Te toca arreglar la calle: pagá $40 por cada casa y $115 por cada hotel.', efecto: { tipo: 'reparaciones', casa: 40, hotel: 115 } },
    { texto: 'Ganaste el segundo premio en un concurso de belleza. Cobrá $10.', efecto: { tipo: 'cobrar', monto: 10 } },
    { texto: 'Heredás $100.', efecto: { tipo: 'cobrar', monto: 100 } },
  ],
};

export const CASAS_BANCO = 32;
export const HOTELES_BANCO = 12;

export const COLORES_JUGADOR = [
  { id: 'rojo', nombre: 'Rojo', hex: '#ef4444' },
  { id: 'azul', nombre: 'Azul', hex: '#3b82f6' },
  { id: 'verde', nombre: 'Verde', hex: '#22c55e' },
  { id: 'amarillo', nombre: 'Amarillo', hex: '#eab308' },
  { id: 'violeta', nombre: 'Violeta', hex: '#a855f7' },
  { id: 'naranja', nombre: 'Naranja', hex: '#f97316' },
];
