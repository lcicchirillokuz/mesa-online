/**
 * Dibuja la cara de arriba del tablero en un canvas 2D (se usa como textura en el 3D).
 * Se dibuja una sola vez: lo que cambia (dueños, casas, fichas) son objetos 3D encima.
 */
import { CASILLAS, COLOR_GRUPO, precioDe } from './datos';
import { LADO, anguloTexto, rectCasilla } from './disposicion';

const ICONO: Partial<Record<string, string>> = {
  salida: '⬅',
  estacion: '🚆',
  servicio: '💡',
  impuesto: '💸',
  suerte: '?',
  comunidad: '📦',
  carcel: '🔒',
  descanso: '🅿',
  irCarcel: '👮',
};

/** Parte el texto en renglones que entren en `ancho`. */
function renglones(ctx: CanvasRenderingContext2D, texto: string, ancho: number): string[] {
  const palabras = texto.split(' ');
  const r: string[] = [];
  let linea = '';
  for (const p of palabras) {
    const prueba = linea ? linea + ' ' + p : p;
    if (ctx.measureText(prueba).width > ancho && linea) {
      r.push(linea);
      linea = p;
    } else linea = prueba;
  }
  if (linea) r.push(linea);
  return r;
}

export function dibujarTablero(tam = 2048): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = tam;
  const ctx = cv.getContext('2d')!;
  const k = tam / LADO;

  // fondo (centro)
  const g = ctx.createRadialGradient(tam / 2, tam / 2, tam * 0.05, tam / 2, tam / 2, tam * 0.6);
  g.addColorStop(0, '#d9efe0');
  g.addColorStop(1, '#b7dcc4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, tam, tam);

  for (let i = 0; i < 40; i++) {
    const c = CASILLAS[i];
    const r = rectCasilla(i);
    const x = r.x0 * k;
    const y = r.z0 * k;
    const w = (r.x1 - r.x0) * k;
    const h = (r.z1 - r.z0) * k;

    ctx.fillStyle = c.tipo === 'carcel' || c.tipo === 'irCarcel' ? '#f6e3d3' : r.lado === 'esquina' ? '#e4f2e8' : '#f7f2e4';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#2c3a33';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);

    // dibujamos en coordenadas "de la casilla", rotadas para leerse desde afuera
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(anguloTexto(r.lado, i));
    const rotada = r.lado === 'izq' || r.lado === 'der';
    const cw = rotada ? h : w; // ancho y alto ya rotados
    const ch = rotada ? w : h;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let arriba = -ch / 2;
    if (c.tipo === 'propiedad') {
      const banda = ch * 0.22;
      ctx.fillStyle = COLOR_GRUPO[c.grupo];
      ctx.fillRect(-cw / 2, -ch / 2, cw, banda);
      ctx.strokeRect(-cw / 2, -ch / 2, cw, banda);
      arriba += banda;
    }

    const icono = ICONO[c.tipo];
    const esquina = r.lado === 'esquina';
    ctx.fillStyle = '#1d2a24';
    const tamLetra = esquina ? 34 : 25;
    ctx.font = `700 ${tamLetra}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
    const lineas = renglones(ctx, c.nombre.toUpperCase(), cw * 0.9);
    let yTexto = arriba + tamLetra * 0.9;
    for (const l of lineas) {
      ctx.fillText(l, 0, yTexto);
      yTexto += tamLetra * 1.08;
    }
    if (icono) {
      ctx.font = `${esquina ? 96 : 54}px system-ui, 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif`;
      ctx.fillStyle = c.tipo === 'suerte' ? '#e0761b' : '#1d2a24';
      ctx.fillText(icono, 0, esquina ? ch * 0.12 : (yTexto + ch / 2 - 34) / 2 + 6);
    }
    const precio = precioDe(i) || (c.tipo === 'impuesto' ? c.monto : 0);
    if (precio) {
      ctx.font = `700 25px system-ui, sans-serif`;
      ctx.fillStyle = '#3c4a43';
      ctx.fillText(`$${precio}`, 0, ch / 2 - 20);
    }
    ctx.restore();
  }

  // centro: nombre del juego y lugares de los mazos
  ctx.save();
  ctx.translate(tam / 2, tam / 2);
  ctx.rotate(-Math.PI / 4);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 170px Georgia, 'Times New Roman', serif`;
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#7a1f12';
  ctx.strokeText('MAGNATE', 0, 0);
  ctx.fillStyle = '#e5533d';
  ctx.fillText('MAGNATE', 0, 0);
  ctx.restore();

  const marco = (cx: number, cy: number, color: string, texto: string) => {
    ctx.save();
    ctx.translate(cx * k, cy * k);
    ctx.rotate(-Math.PI / 4);
    ctx.setLineDash([16, 10]);
    ctx.lineWidth = 5;
    ctx.strokeStyle = color;
    ctx.strokeRect(-1.15 * k, -0.75 * k, 2.3 * k, 1.5 * k);
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(texto, 0, 0.75 * k + 40);
    ctx.restore();
  };
  marco(3.6, 3.6, '#c2620e', 'SUERTE');
  marco(7.4, 7.4, '#1d6fb8', 'CAJA COMUNITARIA');
  return cv;
}

/** Cara de una tarjeta (para los mazos 3D). */
export function dibujarDorsoTarjeta(mazo: 'suerte' | 'comunidad'): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 336;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = mazo === 'suerte' ? '#f39a3d' : '#4ea3e6';
  ctx.fillRect(0, 0, 512, 336);
  ctx.strokeStyle = 'rgba(255,255,255,.85)';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 484, 308);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 150px Georgia, serif';
  ctx.fillText(mazo === 'suerte' ? '?' : '📦', 256, 150);
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText(mazo === 'suerte' ? 'SUERTE' : 'CAJA COMUNITARIA', 256, 280);
  return cv;
}

/** Cara de un dado con `n` puntos. */
export function dibujarCaraDado(n: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#fbfbf7';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = n === 1 ? '#c81e1e' : '#1b1b1b';
  const p = { a: 32, m: 64, z: 96 };
  const puntos: Record<number, [number, number][]> = {
    1: [[p.m, p.m]],
    2: [[p.a, p.a], [p.z, p.z]],
    3: [[p.a, p.a], [p.m, p.m], [p.z, p.z]],
    4: [[p.a, p.a], [p.z, p.a], [p.a, p.z], [p.z, p.z]],
    5: [[p.a, p.a], [p.z, p.a], [p.m, p.m], [p.a, p.z], [p.z, p.z]],
    6: [[p.a, p.a], [p.z, p.a], [p.a, p.m], [p.z, p.m], [p.a, p.z], [p.z, p.z]],
  };
  for (const [x, y] of puntos[n]) {
    ctx.beginPath();
    ctx.arc(x, y, n === 1 ? 16 : 11, 0, Math.PI * 2);
    ctx.fill();
  }
  return cv;
}
