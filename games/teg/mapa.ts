/** Posiciones del mapa esquemático (viewBox 1000 x 572), ubicadas a grandes rasgos según la geografía. */
export const POSICIONES: Record<string, [number, number]> = {
  'alaska': [50, 142],
  'yukon': [120, 104],
  'canada': [190, 77],
  'groenlandia': [360, 112],
  'labrador': [278, 62],
  'terranova': [252, 120],
  'nueva-york': [205, 182],
  'oregon': [110, 187],
  'california': [130, 250],
  'mexico': [190, 307],
  'colombia': [240, 357],
  'peru': [225, 422],
  'brasil': [305, 397],
  'chile': [185, 487],
  'argentina': [250, 487],
  'uruguay': [318, 462],
  'islandia': [425, 127],
  'gran-bretana': [430, 194],
  'suecia': [520, 82],
  'rusia': [595, 137],
  'alemania': [512, 192],
  'polonia': [578, 207],
  'francia': [462, 254],
  'espana': [400, 294],
  'italia': [525, 280],
  'sahara': [440, 377],
  'egipto': [545, 352],
  'etiopia': [520, 432],
  'zaire': [450, 452],
  'sudafrica': [495, 522],
  'madagascar': [600, 482],
  'aral': [665, 92],
  'tartaria': [738, 64],
  'taimir': [812, 64],
  'siberia': [795, 132],
  'kamchatka': [890, 84],
  'japon': [955, 157],
  'mongolia': [725, 157],
  'iran': [690, 220],
  'gobi': [770, 250],
  'china': [855, 180],
  'india': [795, 314],
  'malasia': [878, 284],
  'turquia': [640, 277],
  'israel': [625, 357],
  'arabia': [692, 367],
  'sumatra': [790, 394],
  'borneo': [890, 367],
  'java': [955, 427],
  'australia': [880, 477],
};

export const ANCHO_MAPA = 1000;
export const ALTO_MAPA = 572;

/** Conexiones marítimas que "dan la vuelta al mundo": se dibujan saliendo por los bordes. */
export const CONEXIONES_VUELTA = [
  ['alaska', 'kamchatka'],
  ['australia', 'chile'],
];

export const COLOR_CONTINENTE: Record<string, string> = {
  americaNorte: '#f4d58d',
  americaSur: '#b5e48c',
  europa: '#a9def9',
  asia: '#f9c6c9',
  africa: '#f6bd60',
  oceania: '#cdb4db',
};

/** Dónde va el cartel de cada continente. */
export const ETIQUETA_CONTINENTE: Record<string, [number, number]> = {
  americaNorte: [20, 24],
  americaSur: [30, 552],
  europa: [370, 40],
  asia: [628, 24],
  africa: [355, 552],
  oceania: [760, 545],
};

/** Países cuyo nombre va arriba del hexágono (para que no se pisen en zonas apretadas). */
export const NOMBRE_ARRIBA = new Set([
  'labrador', 'tartaria', 'taimir', 'kamchatka', 'aral', 'suecia', 'canada', 'yukon',
  'islandia', 'alemania', 'rusia', 'mongolia', 'groenlandia', 'alaska',
]);
