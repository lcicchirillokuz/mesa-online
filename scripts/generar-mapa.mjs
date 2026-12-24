/**
 * Genera games/teg/mapa-geo.ts: el mapa del mundo de Conquista con los 50 países
 * "tallados" como en el tablero clásico, a partir de datos de Natural Earth
 * (dominio público, vía el paquete npm `world-atlas`).
 *
 * Se corre UNA vez a mano (no en el build) y el resultado se guarda en el repo:
 *   node scripts/generar-mapa.mjs
 *
 * Pasos:
 *  1. Cada país real se asigna a un país del juego (tabla PAIS_REAL). Los países
 *     grandes (EE.UU., Canadá, Rusia, China) se cortan en cajas de longitud/latitud.
 *  2. Se "corre" el Pacífico: lo que está al oeste de 169° O pasa al otro lado, así
 *     Alaska queda en el borde izquierdo y Kamchatka/Japón en el derecho, como en el tablero.
 *  3. Proyección de Miller + una "lupa" suave sobre Europa y Medio Oriente (como el
 *     tablero, que dibuja Europa más grande para que entren los ejércitos).
 *  4. Se arma una topología (bordes compartidos), se simplifica sin abrir huecos
 *     entre vecinos y se escriben los caminos SVG, las costas, las fronteras internas,
 *     el lugar de la ficha de cada país y la grilla de meridianos/paralelos.
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import polylabel from 'polylabel';

const require = createRequire(import.meta.url);
const mundo = require('world-atlas/countries-50m.json');
const tc = require('topojson-client');
const ts = require('topojson-server');
const tsimp = require('topojson-simplify');
const pc = require('polygon-clipping');

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SALIDA = path.join(AQUI, '..', 'games', 'teg', 'mapa-geo.ts');

// ------------------------------------------------------------------ asignación
/** País real (nombre en Natural Earth 50m) → país del juego. */
const PAIS_REAL = {
  // América del Norte
  Greenland: 'groenlandia',
  Mexico: 'mexico', Guatemala: 'mexico', Belize: 'mexico', Honduras: 'mexico', 'El Salvador': 'mexico',
  Nicaragua: 'mexico', 'Costa Rica': 'mexico', Panama: 'mexico', Cuba: 'mexico', Jamaica: 'mexico',
  Haiti: 'mexico', 'Dominican Rep.': 'mexico', 'Puerto Rico': 'mexico', Bahamas: 'mexico',
  'Cayman Is.': 'mexico', 'Turks and Caicos Is.': 'mexico',
  'St. Pierre and Miquelon': 'terranova',
  // América del Sur
  Colombia: 'colombia', Venezuela: 'colombia', Ecuador: 'colombia', Guyana: 'colombia', Suriname: 'colombia',
  'Trinidad and Tobago': 'colombia', Aruba: 'colombia', 'Curaçao': 'colombia',
  Peru: 'peru', Bolivia: 'peru',
  Brazil: 'brasil', Uruguay: 'uruguay', Paraguay: 'argentina',
  Chile: 'chile', Argentina: 'argentina', 'Falkland Is.': 'argentina',
  // Europa
  Iceland: 'islandia',
  'United Kingdom': 'gran-bretana', Ireland: 'gran-bretana', 'Isle of Man': 'gran-bretana', 'Faeroe Is.': 'gran-bretana',
  Guernsey: 'gran-bretana', Jersey: 'gran-bretana',
  Spain: 'espana', Portugal: 'espana', Andorra: 'espana',
  France: 'francia', Monaco: 'francia',
  Italy: 'italia', 'San Marino': 'italia', Vatican: 'italia', Malta: 'italia',
  Germany: 'alemania', Netherlands: 'alemania', Belgium: 'alemania', Luxembourg: 'alemania', Switzerland: 'alemania',
  Austria: 'alemania', Liechtenstein: 'alemania', Denmark: 'alemania', Czechia: 'alemania',
  Poland: 'polonia', Slovakia: 'polonia', Hungary: 'polonia', Slovenia: 'alemania', Croatia: 'polonia',
  'Bosnia and Herz.': 'polonia', Serbia: 'polonia', Montenegro: 'polonia', Kosovo: 'polonia', Albania: 'polonia',
  Macedonia: 'polonia', Greece: 'polonia', Bulgaria: 'polonia', Romania: 'polonia', Moldova: 'polonia',
  Sweden: 'suecia', Norway: 'suecia', Finland: 'suecia', 'Åland': 'suecia',
  Estonia: 'rusia', Latvia: 'rusia', Lithuania: 'rusia', Belarus: 'rusia', Ukraine: 'rusia',
  // Asia
  Turkey: 'turquia', Cyprus: 'turquia', 'N. Cyprus': 'turquia', Georgia: 'turquia', Armenia: 'turquia',
  Israel: 'israel', Palestine: 'israel', Lebanon: 'israel', Syria: 'israel', Jordan: 'israel',
  'Saudi Arabia': 'arabia', Yemen: 'arabia', Oman: 'arabia', 'United Arab Emirates': 'arabia', Qatar: 'arabia',
  Bahrain: 'arabia', Kuwait: 'arabia',
  Iran: 'iran', Iraq: 'turquia', Afghanistan: 'iran', Pakistan: 'iran', Azerbaijan: 'iran', Tajikistan: 'iran',
  Kyrgyzstan: 'iran',
  Kazakhstan: 'aral', Uzbekistan: 'aral', Turkmenistan: 'aral',
  Mongolia: 'mongolia',
  India: 'india', Nepal: 'india', Bhutan: 'india', Bangladesh: 'india', 'Sri Lanka': 'india', 'Siachen Glacier': 'india',
  'North Korea': 'china', 'South Korea': 'china', Taiwan: 'china', 'Hong Kong': 'china', Macao: 'china',
  Japan: 'japon',
  Myanmar: 'malasia', Thailand: 'malasia', Laos: 'malasia', Cambodia: 'malasia', Vietnam: 'malasia', Singapore: 'malasia',
  // África
  Egypt: 'egipto', Libya: 'egipto',
  Morocco: 'sahara', 'W. Sahara': 'sahara', Algeria: 'sahara', Tunisia: 'sahara', Mauritania: 'sahara', Mali: 'sahara',
  Niger: 'sahara', Chad: 'sahara', Senegal: 'sahara', Gambia: 'sahara', 'Guinea-Bissau': 'sahara', Guinea: 'sahara',
  'Sierra Leone': 'sahara', Liberia: 'sahara', "Côte d'Ivoire": 'sahara', 'Burkina Faso': 'sahara', Ghana: 'sahara',
  Togo: 'sahara', Benin: 'sahara', Nigeria: 'sahara', 'Cabo Verde': 'sahara',
  Sudan: 'etiopia', 'S. Sudan': 'etiopia', Ethiopia: 'etiopia', Eritrea: 'etiopia', Djibouti: 'etiopia', Somalia: 'etiopia',
  Somaliland: 'etiopia', Kenya: 'etiopia', Uganda: 'etiopia', Rwanda: 'etiopia', Burundi: 'etiopia', Tanzania: 'etiopia',
  'Dem. Rep. Congo': 'zaire', Congo: 'zaire', Gabon: 'zaire', 'Eq. Guinea': 'zaire', Cameroon: 'zaire',
  'Central African Rep.': 'zaire', Angola: 'zaire', 'São Tomé and Principe': 'zaire',
  'South Africa': 'sudafrica', Namibia: 'sudafrica', Botswana: 'sudafrica', Zimbabwe: 'sudafrica', Mozambique: 'sudafrica',
  Malawi: 'sudafrica', Zambia: 'sudafrica', Lesotho: 'sudafrica', eSwatini: 'sudafrica',
  Madagascar: 'madagascar', Comoros: 'madagascar', Mauritius: 'madagascar', Seychelles: 'madagascar',
  // Oceanía
  Australia: 'australia', 'New Zealand': 'australia', 'New Caledonia': 'australia', Vanuatu: 'australia',
  Philippines: 'borneo', Brunei: 'borneo',
  'Papua New Guinea': 'java', 'Timor-Leste': 'java', 'Solomon Is.': 'java',
};

const caja = (oeste, sur, este, norte) => [[[oeste, sur], [este, sur], [este, norte], [oeste, norte], [oeste, sur]]];
const TODO = [-400, -90, 400, 90];

/**
 * Países reales que se cortan en varios países del juego. Cada corte es [país, caja];
 * se aplican en orden y cada uno se queda con lo que no tomaron los anteriores.
 * Longitudes ya "corridas" (lo que estaba al oeste de -169 suma 360).
 */
const CORTES = {
  'United States of America': [
    ['alaska', caja(-200, 50, -129.9, 90)],
    ['oregon', caja(-129.9, 41.5, -103, 50)],
    ['california', caja(-129.9, 20, -93.6, 41.5)],
    ['nueva-york', caja(...TODO)],
  ],
  Canada: [
    ['oregon', caja(-150, 40, -120, 60)],
    ['yukon', caja(-150, 60, -102, 90)],
    ['labrador', caja(-79.6, 52, -40, 90)],
    ['terranova', caja(-90, 40, -40, 52)],
    ['canada', caja(...TODO)],
  ],
  Russia: [
    ['rusia', caja(-30, 0, 60, 90)],
    ['aral', caja(60, 0, 80, 55)],
    ['aral', caja(60, 55, 74, 90)],
    ['mongolia', caja(84, 0, 110, 52)],
    ['taimir', caja(88, 66, 122, 90)],
    ['tartaria', caja(74, 55, 90, 90)],
    ['kamchatka', caja(130, 0, 200, 90)],
    ['siberia', caja(...TODO)],
  ],
  China: [
    ['gobi', caja(70, 36.5, 100, 60)],
    ['gobi', caja(100, 38.5, 112, 60)],
    ['china', caja(...TODO)],
  ],
  Malaysia: [
    ['borneo', caja(108, -10, 130, 10)],
    ['malasia', caja(...TODO)],
  ],
};

/** Reglas por pedazo de tierra (isla o territorio de ultramar), por su centro [lon, lat]. */
function reglaPedazo(paisReal, [lon, lat]) {
  switch (paisReal) {
    case 'Indonesia':
      if (lon < 106.2 && lat > -6.2) return 'sumatra';
      if (lon >= 108 && lon < 119.6 && lat > -4.6) return 'borneo';
      if (lon >= 119.6 && lon < 125.6 && lat > -6.5) return 'borneo'; // Célebes
      return 'java'; // Java, islas de la Sonda, Molucas y Nueva Guinea
    case 'France':
      if (lon < -40 && lat < 10 && lat > 0) return 'colombia'; // Guayana Francesa
      if (lon < -40) return 'mexico'; // Antillas
      if (lon > 40 && lat < 0) return 'madagascar'; // Reunión, Mayotte
      if (lon > 100) return null;
      return 'francia';
    case 'Netherlands':
      return lon < -40 ? 'colombia' : 'alemania';
    case 'United Kingdom':
      return lon < -30 || lat < 40 ? null : 'gran-bretana';
    case 'Spain':
      return lat < 30 ? 'sahara' : lon > -6 || lat > 35.5 ? 'espana' : 'sahara'; // Canarias / Ceuta-Melilla
    case 'Portugal':
      return lon < -20 ? (lat < 35 ? 'sahara' : null) : 'espana'; // Madeira al Sahara, Azores fuera
    case 'Norway':
      return lat < 0 ? null : 'suecia';
    case 'Chile':
      return lon < -80 ? null : 'chile';
    case 'Ecuador':
      return 'colombia';
    case 'United States of America':
      if (lat < 25 && lon < -140) return null; // Hawái
      if (lon > 0) return null; // Aleutianas del otro lado del mapa
      if (lon < -169) return null;
      return 'cortar';
    case 'Canada':
      if (lon > -60 && lon < -52 && lat > 46 && lat < 52) return 'terranova'; // isla de Terranova
      if (lat >= 60 && lon >= -95) return 'labrador'; // Baffin y las islas árticas del este
      return 'cortar';
    case 'Australia':
      return lon > 155 && lat > -30 ? null : 'australia';
    default:
      return 'cortar';
  }
}

// ------------------------------------------------------------------ geometría
const CORTE_PACIFICO = -169; // longitud del borde izquierdo del mapa
const LAT_MIN = -56.5;
const LAT_MAX = 84;

function anillosDe(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') return [geom.coordinates];
  if (geom.type === 'MultiPolygon') return geom.coordinates;
  return [];
}

function centro(poligono) {
  const anillo = poligono[0];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of anillo) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return [(minX + maxX) / 2, (minY + maxY) / 2];
}

function correrPacifico(poligono) {
  // 1) "desenrollar" los anillos que cruzan el antimeridiano (saltos de ±360°)
  const desenrollado = poligono.map((anillo) => {
    let ajuste = 0;
    return anillo.map(([x, y], i) => {
      if (i > 0) {
        const previo = anillo[i - 1][0];
        if (x - previo > 180) ajuste -= 360;
        else if (previo - x > 180) ajuste += 360;
      }
      return [x + ajuste, y];
    });
  });
  // 2) lo que queda al oeste del corte pasa al otro lado del mapa
  const [cx] = centro(desenrollado);
  if (cx < CORTE_PACIFICO) return desenrollado.map((r) => r.map(([x, y]) => [x + 360, y]));
  if (cx > CORTE_PACIFICO + 360) return desenrollado.map((r) => r.map(([x, y]) => [x - 360, y]));
  return desenrollado;
}

const porPais = {}; // id del juego -> lista de multipolígonos (lon/lat)
const agregar = (id, mp) => {
  if (!mp || !mp.length) return;
  (porPais[id] ??= []).push(mp);
};
const sinAsignar = new Set();

const paises = tc.feature(mundo, mundo.objects.countries).features;
for (const f of paises) {
  const nombre = f.properties.name;
  const cortes = CORTES[nombre];
  const base = PAIS_REAL[nombre];
  if (!cortes && !base && !['Indonesia', 'France', 'Netherlands', 'United Kingdom', 'Spain', 'Portugal', 'Norway', 'Chile', 'Ecuador', 'Australia'].includes(nombre)) {
    sinAsignar.add(nombre);
    continue;
  }
  const paraCortar = [];
  for (let pol of anillosDe(f.geometry)) {
    pol = correrPacifico(pol);
    const c = centro(pol);
    let destino = reglaPedazo(nombre, c);
    if (destino === null) continue;
    if (destino === 'cortar') {
      if (cortes) { paraCortar.push(pol); continue; }
      destino = base;
    }
    if (!destino) continue;
    agregar(destino, [pol]);
  }
  if (cortes && paraCortar.length) {
    let resto = paraCortar;
    for (const [id, c] of cortes) {
      if (!resto.length) break;
      const parte = pc.intersection(resto, c);
      agregar(id, parte);
      resto = pc.difference(resto, c);
    }
  }
}

// Recorte al marco del mapa
const MARCO = caja(CORTE_PACIFICO, LAT_MIN, CORTE_PACIFICO + 360, LAT_MAX);
const territorios = {};
for (const [id, partes] of Object.entries(porPais)) {
  const unido = pc.union(...partes);
  territorios[id] = pc.intersection(unido, MARCO);
}

// ------------------------------------------------------------------ proyección
const rad = Math.PI / 180;
const millerY = (lat) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * rad)) / rad; // en "grados"
const LUPAS = [
  // [lon, lat, radio (grados), aumento]
  { lon: 12, lat: 49, r: 18, a: 1.25 },
  { lon: 36, lat: 33, r: 8, a: 0.6 },
  { lon: -86, lat: 14, r: 7, a: 0.25 },
];
const lupas = LUPAS.map((l) => ({ ...l, x: l.lon, y: millerY(l.lat) }));
function proyectar([lon, lat]) {
  let x = lon;
  let y = millerY(lat);
  for (const l of lupas) {
    const dx = x - l.x, dy = y - l.y;
    const d2 = (dx * dx + dy * dy) / (l.r * l.r);
    const f = 1 + l.a * Math.exp(-d2);
    x = l.x + dx * f;
    y = l.y + dy * f;
  }
  return [x, -y];
}

// densificar (para que los bordes rectos de las cajas se curven con la lupa)
// Los bordes rectos (horizontales o verticales, los de las cajas de corte) reciben un punto
// en cada grado entero: así los dos vecinos tienen exactamente los mismos puntos y la topología
// reconoce el borde como compartido (sin huecos al simplificar).
function densificar(anillo) {
  const r = [];
  for (let i = 0; i < anillo.length - 1; i++) {
    const [x1, y1] = anillo[i], [x2, y2] = anillo[i + 1];
    r.push([x1, y1]);
    if (y1 === y2 && Math.abs(x2 - x1) > 1) {
      const pasos = [];
      for (let x = Math.ceil(Math.min(x1, x2)); x < Math.max(x1, x2); x++) if (x !== x1 && x !== x2) pasos.push(x);
      if (x2 < x1) pasos.reverse();
      for (const x of pasos) r.push([x, y1]);
    } else if (x1 === x2 && Math.abs(y2 - y1) > 1) {
      const pasos = [];
      for (let y = Math.ceil(Math.min(y1, y2)); y < Math.max(y1, y2); y++) if (y !== y1 && y !== y2) pasos.push(y);
      if (y2 < y1) pasos.reverse();
      for (const y of pasos) r.push([x1, y]);
    }
  }
  r.push(anillo[anillo.length - 1]);
  return r;
}

// marco proyectado → escala a viewBox
const ANCHO = 2000;
const MARGEN = 18;
const [x0] = proyectar([CORTE_PACIFICO, 0]);
const [x1] = proyectar([CORTE_PACIFICO + 360, 0]);
const [, yArriba] = proyectar([0, LAT_MAX]);
const [, yAbajo] = proyectar([0, LAT_MIN]);
const escala = (ANCHO - 2 * MARGEN) / (x1 - x0);
const ALTO = Math.round((yAbajo - yArriba) * escala + 2 * MARGEN);
const aPantalla = ([x, y]) => [MARGEN + (x - x0) * escala, MARGEN + (y - yArriba) * escala];
const proy = (p) => aPantalla(proyectar(p));

const geometrias = [];
for (const [id, mp] of Object.entries(territorios)) {
  const coords = mp.map((pol) => pol.map((anillo) => densificar(anillo).map(proy)));
  geometrias.push({ type: 'Feature', id, properties: {}, geometry: { type: 'MultiPolygon', coordinates: coords } });
}

// ------------------------------------------------------------------ topología + simplificación
let topo = ts.topology({ paises: { type: 'FeatureCollection', features: geometrias } }, 1e5);
topo = tsimp.presimplify(topo);
const UMBRAL = Number(process.env.UMBRAL ?? 0.6); // área mínima del triángulo (en px² del viewBox)
topo = tsimp.simplify(topo, UMBRAL);
// sacar islitas que quedaron casi vacías
topo = tsimp.filter(topo, tsimp.filterWeight(topo, 4));

const feats = tc.feature(topo, topo.objects.paises).features;

const f1 = (n) => {
  const s = (Math.round(n * 10) / 10).toFixed(1);
  return s.endsWith('.0') ? s.slice(0, -2) : s;
};
function camino(multi) {
  let d = '';
  for (const pol of multi) {
    for (const anillo of pol) {
      let [px, py] = [Math.round(anillo[0][0] * 10), Math.round(anillo[0][1] * 10)];
      d += `M${f1(px / 10)} ${f1(py / 10)}`;
      let tramo = '';
      for (let i = 1; i < anillo.length - 1; i++) {
        const qx = Math.round(anillo[i][0] * 10), qy = Math.round(anillo[i][1] * 10);
        const dx = qx - px, dy = qy - py;
        if (dx === 0 && dy === 0) continue;
        const sx = f1(dx / 10), sy = f1(dy / 10);
        for (const n of [sx, sy]) tramo += (tramo && !n.startsWith('-') ? ' ' : '') + n;
        px = qx; py = qy;
      }
      d += 'l' + tramo + 'z';
    }
  }
  return d;
}
function caminoLineas(mls) {
  const lineas = mls.type === 'MultiLineString' ? mls.coordinates : [mls.coordinates];
  return lineas.map((l) => 'M' + l.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L')).join('');
}

const area = (anillo) => {
  let s = 0;
  for (let i = 0; i < anillo.length - 1; i++) s += anillo[i][0] * anillo[i + 1][1] - anillo[i + 1][0] * anillo[i][1];
  return Math.abs(s / 2);
};

const IDS = Object.keys(PAISES_DEL_JUEGO());
function PAISES_DEL_JUEGO() {
  // lista fija de ids (copiada de datos.ts para no depender de TypeScript acá)
  return Object.fromEntries(
    ['egipto', 'etiopia', 'madagascar', 'sahara', 'sudafrica', 'zaire', 'argentina', 'brasil', 'chile', 'colombia', 'peru',
      'uruguay', 'alaska', 'california', 'canada', 'groenlandia', 'labrador', 'nueva-york', 'mexico', 'oregon', 'terranova',
      'yukon', 'arabia', 'aral', 'china', 'gobi', 'india', 'iran', 'israel', 'japon', 'kamchatka', 'malasia', 'mongolia',
      'siberia', 'taimir', 'tartaria', 'turquia', 'alemania', 'espana', 'francia', 'gran-bretana', 'islandia', 'italia',
      'polonia', 'rusia', 'suecia', 'australia', 'borneo', 'java', 'sumatra'].map((id) => [id, true]),
  );
}

/** Ajustes a mano del lugar de la ficha ([lon, lat]) donde el centro automático no queda bien. */
const FICHA_MANUAL = {
  java: [114, -7.8],
  'gran-bretana': [-2.2, 53.2],
  islandia: [-18.8, 64.9],
  japon: [138.6, 36.6],
  madagascar: [46.8, -19.5],
  sumatra: [101.8, -0.6],
  borneo: [114.2, 0.4],
  terranova: [-76, 47.3],
  chile: [-69.9, -24],
  argentina: [-67.8, -41.5],
  peru: [-74.2, -10.5],
  uruguay: [-56, -32.6],
  california: [-113, 37.6],
  'nueva-york': [-84.5, 39.5],
  turquia: [34.5, 39.2],
  italia: [12.9, 42.9],
  israel: [36.8, 32.2],
  alemania: [10.2, 50.6],
  polonia: [20.5, 51.3],
  francia: [2.4, 46.7],
  espana: [-4, 40.2],
  mexico: [-101.5, 22.5],
  labrador: [-71.5, 56.5],
  suecia: [16.5, 63.8],
};

const salida = {};
for (const f of feats) {
  const id = f.id;
  const multi = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  // ficha: polo de inaccesibilidad del pedazo más grande
  let mayor = multi[0];
  for (const p of multi) if (area(p[0]) > area(mayor[0])) mayor = p;
  let ficha = polylabel(mayor, 0.5);
  if (FICHA_MANUAL[id]) ficha = proy(FICHA_MANUAL[id]);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const pol of multi) for (const [x, y] of pol[0]) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  salida[id] = {
    d: camino(multi),
    ficha: [Math.round(ficha[0]), Math.round(ficha[1])],
    caja: [Math.round(minX), Math.round(minY), Math.round(maxX - minX), Math.round(maxY - minY)],
  };
}

const faltan = IDS.filter((id) => !salida[id] || !salida[id].d);
if (faltan.length) throw new Error('Países sin forma: ' + faltan.join(', '));
const sobran = Object.keys(salida).filter((id) => !IDS.includes(id));
if (sobran.length) throw new Error('Ids desconocidos: ' + sobran.join(', '));

// continentes (para los bordes entre continentes)
const CONT = {};
for (const id of ['egipto', 'etiopia', 'madagascar', 'sahara', 'sudafrica', 'zaire']) CONT[id] = 'africa';
for (const id of ['argentina', 'brasil', 'chile', 'colombia', 'peru', 'uruguay']) CONT[id] = 'americaSur';
for (const id of ['alaska', 'california', 'canada', 'groenlandia', 'labrador', 'nueva-york', 'mexico', 'oregon', 'terranova', 'yukon']) CONT[id] = 'americaNorte';
for (const id of ['arabia', 'aral', 'china', 'gobi', 'india', 'iran', 'israel', 'japon', 'kamchatka', 'malasia', 'mongolia', 'siberia', 'taimir', 'tartaria', 'turquia']) CONT[id] = 'asia';
for (const id of ['alemania', 'espana', 'francia', 'gran-bretana', 'islandia', 'italia', 'polonia', 'rusia', 'suecia']) CONT[id] = 'europa';
for (const id of ['australia', 'borneo', 'java', 'sumatra']) CONT[id] = 'oceania';

const obj = topo.objects.paises;
const costas = caminoLineas(tc.mesh(topo, obj, (a, b) => a === b));
const internas = caminoLineas(tc.mesh(topo, obj, (a, b) => a !== b && CONT[a.id] === CONT[b.id]));
const entreContinentes = caminoLineas(tc.mesh(topo, obj, (a, b) => a !== b && CONT[a.id] !== CONT[b.id]));

// pares que comparten frontera en el dibujo
const vecinos = tc.neighbors(obj.geometries);
const tocan = new Set();
obj.geometries.forEach((g, i) => vecinos[i].forEach((j) => tocan.add([g.id, obj.geometries[j].id].sort().join('|'))));

// grilla (cada 15°)
const grilla = [];
for (let lon = -165; lon <= 190; lon += 15) {
  const pts = [];
  for (let lat = LAT_MIN; lat <= LAT_MAX; lat += 2) pts.push(proy([lon, lat]));
  grilla.push('M' + pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L'));
}
for (let lat = -45; lat <= 75; lat += 15) {
  const pts = [];
  for (let lon = CORTE_PACIFICO; lon <= CORTE_PACIFICO + 360; lon += 2) pts.push(proy([lon, lat]));
  grilla.push('M' + pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L'));
}
const ecuador = [];
for (let lon = CORTE_PACIFICO; lon <= CORTE_PACIFICO + 360; lon += 2) ecuador.push(proy([lon, 0]));

const ts_ = `/**
 * Mapa del mundo de Conquista — ARCHIVO GENERADO por scripts/generar-mapa.mjs, no editar a mano.
 * Formas de Natural Earth (dominio público) vía el paquete world-atlas; proyección de Miller
 * con el Pacífico cortado como en el tablero clásico y una lupa suave sobre Europa.
 */
export const ANCHO_MAPA = ${ANCHO};
export const ALTO_MAPA = ${ALTO};

export interface FormaPais {
  /** Camino SVG del país (todas sus islas). */
  d: string;
  /** Dónde va la ficha de ejércitos. */
  ficha: [number, number];
  /** Caja que lo contiene: [x, y, ancho, alto]. */
  caja: [number, number, number, number];
}

export const FORMAS: Record<string, FormaPais> = ${JSON.stringify(salida)};

/** Líneas de costa (borde exterior de la tierra). */
export const COSTAS = ${JSON.stringify(costas)};
/** Fronteras entre países del mismo continente. */
export const FRONTERAS_INTERNAS = ${JSON.stringify(internas)};
/** Fronteras entre continentes. */
export const FRONTERAS_CONTINENTES = ${JSON.stringify(entreContinentes)};
/** Meridianos y paralelos cada 15°. */
export const GRILLA = ${JSON.stringify(grilla.join(''))};
export const ECUADOR = ${JSON.stringify('M' + ecuador.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L'))};
/** Pares de países (ordenados, "a|b") que comparten frontera en el dibujo. */
export const SE_TOCAN = new Set<string>(${JSON.stringify([...tocan].sort())});
`;
writeFileSync(SALIDA, ts_);
console.log('escrito', SALIDA, (ts_.length / 1024).toFixed(0) + ' KB', `viewBox ${ANCHO}x${ALTO}`);
console.log('sin asignar (se descartan):', [...sinAsignar].sort().join(', '));
