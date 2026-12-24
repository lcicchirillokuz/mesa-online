/**
 * Datos del tablero clásico: 50 países, 6 continentes y sus fronteras.
 *
 * Fuente de las fronteras y los símbolos de las tarjetas: la configuración del
 * "TEG clásico" de un clon libre (github.com/Dam14n/TEG, paises.py), contrastada
 * con el tablero original. Las conexiones marítimas son las líneas punteadas del
 * tablero. Las fronteras marcadas "DUDOSA" cambian según la edición del tablero.
 */

export type ContinenteId = 'americaNorte' | 'americaSur' | 'europa' | 'asia' | 'africa' | 'oceania';
export type Simbolo = 'galeon' | 'canon' | 'globo' | 'comodin';

export interface Continente {
  id: ContinenteId;
  nombre: string;
  bonus: number;
}

export const CONTINENTES: Record<ContinenteId, Continente> = {
  asia: { id: 'asia', nombre: 'Asia', bonus: 7 },
  europa: { id: 'europa', nombre: 'Europa', bonus: 5 },
  americaNorte: { id: 'americaNorte', nombre: 'América del Norte', bonus: 5 },
  americaSur: { id: 'americaSur', nombre: 'América del Sur', bonus: 3 },
  africa: { id: 'africa', nombre: 'África', bonus: 3 },
  oceania: { id: 'oceania', nombre: 'Oceanía', bonus: 2 },
};

export const NOMBRE_SIMBOLO: Record<Simbolo, string> = {
  galeon: 'Galeón',
  canon: 'Cañón',
  globo: 'Globo',
  comodin: 'Comodín',
};

export const PAISES_RAW: Array<{ id: string; nombre: string; continente: ContinenteId; simbolo: Simbolo }> = [
  // africa
  { id: 'egipto', nombre: 'Egipto', continente: 'africa', simbolo: 'globo' },
  { id: 'etiopia', nombre: 'Etiopía', continente: 'africa', simbolo: 'globo' },
  { id: 'madagascar', nombre: 'Madagascar', continente: 'africa', simbolo: 'galeon' },
  { id: 'sahara', nombre: 'Sahara', continente: 'africa', simbolo: 'canon' },
  { id: 'sudafrica', nombre: 'Sudáfrica', continente: 'africa', simbolo: 'canon' },
  { id: 'zaire', nombre: 'Zaire', continente: 'africa', simbolo: 'galeon' },
  // americaSur
  { id: 'argentina', nombre: 'Argentina', continente: 'americaSur', simbolo: 'comodin' },
  { id: 'brasil', nombre: 'Brasil', continente: 'americaSur', simbolo: 'galeon' },
  { id: 'chile', nombre: 'Chile', continente: 'americaSur', simbolo: 'globo' },
  { id: 'colombia', nombre: 'Colombia', continente: 'americaSur', simbolo: 'globo' },
  { id: 'peru', nombre: 'Perú', continente: 'americaSur', simbolo: 'galeon' },
  { id: 'uruguay', nombre: 'Uruguay', continente: 'americaSur', simbolo: 'globo' },
  // americaNorte
  { id: 'alaska', nombre: 'Alaska', continente: 'americaNorte', simbolo: 'galeon' },
  { id: 'california', nombre: 'California', continente: 'americaNorte', simbolo: 'canon' },
  { id: 'canada', nombre: 'Canadá', continente: 'americaNorte', simbolo: 'canon' },
  { id: 'groenlandia', nombre: 'Groenlandia', continente: 'americaNorte', simbolo: 'galeon' },
  { id: 'labrador', nombre: 'Labrador', continente: 'americaNorte', simbolo: 'canon' },
  { id: 'nueva-york', nombre: 'Nueva York', continente: 'americaNorte', simbolo: 'galeon' },
  { id: 'mexico', nombre: 'México', continente: 'americaNorte', simbolo: 'canon' },
  { id: 'oregon', nombre: 'Oregón', continente: 'americaNorte', simbolo: 'canon' },
  { id: 'terranova', nombre: 'Terranova', continente: 'americaNorte', simbolo: 'canon' },
  { id: 'yukon', nombre: 'Yukón', continente: 'americaNorte', simbolo: 'globo' },
  // asia
  { id: 'arabia', nombre: 'Arabia', continente: 'asia', simbolo: 'canon' },
  { id: 'aral', nombre: 'Aral', continente: 'asia', simbolo: 'canon' },
  { id: 'china', nombre: 'China', continente: 'asia', simbolo: 'galeon' },
  { id: 'gobi', nombre: 'Gobi', continente: 'asia', simbolo: 'globo' },
  { id: 'india', nombre: 'India', continente: 'asia', simbolo: 'globo' },
  { id: 'iran', nombre: 'Irán', continente: 'asia', simbolo: 'globo' },
  { id: 'israel', nombre: 'Israel', continente: 'asia', simbolo: 'galeon' },
  { id: 'japon', nombre: 'Japón', continente: 'asia', simbolo: 'canon' },
  { id: 'kamchatka', nombre: 'Kamchatka', continente: 'asia', simbolo: 'globo' },
  { id: 'malasia', nombre: 'Malasia', continente: 'asia', simbolo: 'canon' },
  { id: 'mongolia', nombre: 'Mongolia', continente: 'asia', simbolo: 'galeon' },
  { id: 'siberia', nombre: 'Siberia', continente: 'asia', simbolo: 'galeon' },
  { id: 'taimir', nombre: 'Taimir', continente: 'asia', simbolo: 'comodin' },
  { id: 'tartaria', nombre: 'Tartaria', continente: 'asia', simbolo: 'canon' },
  { id: 'turquia', nombre: 'Turquía', continente: 'asia', simbolo: 'galeon' },
  // europa
  { id: 'alemania', nombre: 'Alemania', continente: 'europa', simbolo: 'galeon' },
  { id: 'espana', nombre: 'España', continente: 'europa', simbolo: 'globo' },
  { id: 'francia', nombre: 'Francia', continente: 'europa', simbolo: 'globo' },
  { id: 'gran-bretana', nombre: 'Gran Bretaña', continente: 'europa', simbolo: 'galeon' },
  { id: 'islandia', nombre: 'Islandia', continente: 'europa', simbolo: 'galeon' },
  { id: 'italia', nombre: 'Italia', continente: 'europa', simbolo: 'globo' },
  { id: 'polonia', nombre: 'Polonia', continente: 'europa', simbolo: 'canon' },
  { id: 'rusia', nombre: 'Rusia', continente: 'europa', simbolo: 'globo' },
  { id: 'suecia', nombre: 'Suecia', continente: 'europa', simbolo: 'galeon' },
  // oceania
  { id: 'australia', nombre: 'Australia', continente: 'oceania', simbolo: 'canon' },
  { id: 'borneo', nombre: 'Borneo', continente: 'oceania', simbolo: 'galeon' },
  { id: 'java', nombre: 'Java', continente: 'oceania', simbolo: 'canon' },
  { id: 'sumatra', nombre: 'Sumatra', continente: 'oceania', simbolo: 'globo' },
];

/** Fronteras (no dirigidas). `mar: true` = conexión marítima (línea punteada en el tablero). */
export const FRONTERAS: Array<[string, string, { mar?: boolean }?]> = [
  ['alaska', 'kamchatka', { mar: true }],
  ['alaska', 'oregon'],
  ['alaska', 'yukon'],
  ['alemania', 'francia'],
  ['alemania', 'gran-bretana', { mar: true }], // DUDOSA: según la edición del tablero
  ['alemania', 'italia'],
  ['alemania', 'polonia'],
  ['arabia', 'israel'],
  ['arabia', 'turquia'],
  ['aral', 'iran'],
  ['aral', 'mongolia'],
  ['aral', 'rusia'],
  ['aral', 'siberia'],
  ['aral', 'tartaria'],
  ['argentina', 'brasil'],
  ['argentina', 'chile'],
  ['argentina', 'peru'],
  ['argentina', 'uruguay'],
  ['australia', 'borneo', { mar: true }],
  ['australia', 'chile', { mar: true }],
  ['australia', 'java', { mar: true }],
  ['australia', 'sumatra', { mar: true }],
  ['borneo', 'malasia', { mar: true }],
  ['brasil', 'colombia'],
  ['brasil', 'peru'],
  ['brasil', 'sahara', { mar: true }],
  ['brasil', 'uruguay'],
  ['california', 'mexico'],
  ['california', 'nueva-york'],
  ['california', 'oregon'],
  ['canada', 'nueva-york'],
  ['canada', 'oregon'],
  ['canada', 'terranova'],
  ['canada', 'yukon'],
  ['chile', 'peru'],
  ['china', 'gobi'],
  ['china', 'india'],
  ['china', 'iran'],
  ['china', 'japon', { mar: true }],
  ['china', 'kamchatka'],
  ['china', 'malasia'],
  ['china', 'mongolia'],
  ['china', 'siberia'],
  ['colombia', 'mexico'], // DUDOSA: unión por Centroamérica
  ['colombia', 'peru'],
  ['egipto', 'etiopia'],
  ['egipto', 'israel'],
  ['egipto', 'madagascar', { mar: true }],
  ['egipto', 'polonia', { mar: true }], // DUDOSA: en algunas ediciones no figura
  ['egipto', 'sahara'],
  ['egipto', 'turquia', { mar: true }], // DUDOSA: cruce del Mediterráneo, según la edición
  ['espana', 'francia'],
  ['espana', 'gran-bretana', { mar: true }],
  ['espana', 'sahara'],
  ['etiopia', 'sahara'],
  ['etiopia', 'sudafrica'],
  ['etiopia', 'zaire'],
  ['francia', 'italia'],
  ['gobi', 'iran'],
  ['gobi', 'mongolia'],
  ['gran-bretana', 'islandia', { mar: true }],
  ['groenlandia', 'islandia', { mar: true }],
  ['groenlandia', 'labrador', { mar: true }], // DUDOSA: según la edición
  ['groenlandia', 'nueva-york', { mar: true }],
  ['india', 'iran'],
  ['india', 'malasia'],
  ['india', 'sumatra', { mar: true }],
  ['iran', 'mongolia'],
  ['iran', 'rusia'],
  ['iran', 'turquia'],
  ['islandia', 'suecia', { mar: true }],
  ['israel', 'turquia'],
  ['japon', 'kamchatka', { mar: true }],
  ['kamchatka', 'siberia'],
  ['labrador', 'terranova'],
  ['madagascar', 'zaire', { mar: true }],
  ['mongolia', 'siberia'],
  ['nueva-york', 'oregon'],
  ['nueva-york', 'terranova'],
  ['oregon', 'yukon'],
  ['polonia', 'rusia'],
  ['polonia', 'turquia'],
  ['rusia', 'suecia'],
  ['rusia', 'turquia'],
  ['sahara', 'zaire'],
  ['siberia', 'taimir'],
  ['siberia', 'tartaria'],
  ['sudafrica', 'zaire'],
  ['taimir', 'tartaria'],
];

export interface Pais {
  id: string;
  nombre: string;
  continente: ContinenteId;
  simbolo: Simbolo;
  limitrofes: string[];
}

function construirPaises(): Record<string, Pais> {
  const r: Record<string, Pais> = {};
  for (const p of PAISES_RAW) r[p.id] = { ...p, limitrofes: [] };
  for (const [a, b] of FRONTERAS) {
    if (!r[a] || !r[b]) throw new Error(`Frontera con país inexistente: ${a} - ${b}`);
    r[a].limitrofes.push(b);
    r[b].limitrofes.push(a);
  }
  return r;
}

export const PAISES: Record<string, Pais> = construirPaises();
export const IDS_PAISES: string[] = PAISES_RAW.map((p) => p.id);

export function sonLimitrofes(a: string, b: string): boolean {
  return PAISES[a]?.limitrofes.includes(b) ?? false;
}

export function paisesDeContinente(c: ContinenteId): string[] {
  return IDS_PAISES.filter((id) => PAISES[id].continente === c);
}
