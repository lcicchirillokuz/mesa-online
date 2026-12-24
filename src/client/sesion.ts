/**
 * Datos para volver a tu lugar si recargás la página.
 * - sessionStorage: la sesión de ESTA pestaña (al recargar, volvés directo a tu lugar).
 * - localStorage: la última sesión del navegador (si cerrás la pestaña y abrís otra,
 *   el inicio te ofrece "Volver a mi lugar"). Así se puede probar con dos pestañas
 *   como si fueran dos jugadores distintos.
 */
export interface Sesion {
  codigo: string; // = matchID de boardgame.io
  juego: string;
  playerID: string;
  credentials: string;
  nombre: string;
}

const CLAVE = 'mesa-online:sesion';
const CLAVE_NOMBRE = 'mesa-online:nombre';

function leer(storage: Storage): Sesion | null {
  try {
    const s = JSON.parse(storage.getItem(CLAVE) ?? 'null');
    return s && s.codigo && s.credentials ? s : null;
  } catch {
    return null;
  }
}

/** Sesión de esta pestaña (sobrevive a recargar). */
export const leerSesionPestana = () => leer(sessionStorage);
/** Última sesión guardada en el navegador. */
export const leerSesionGuardada = () => leer(localStorage);

export function guardarSesion(s: Sesion) {
  sessionStorage.setItem(CLAVE, JSON.stringify(s));
  localStorage.setItem(CLAVE, JSON.stringify(s));
  localStorage.setItem(CLAVE_NOMBRE, s.nombre);
}

export function borrarSesion(s?: Sesion | null) {
  sessionStorage.removeItem(CLAVE);
  const guardada = leerSesionGuardada();
  if (!s || (guardada && guardada.codigo === s.codigo && guardada.playerID === s.playerID)) localStorage.removeItem(CLAVE);
}

export function nombreGuardado(): string {
  return localStorage.getItem(CLAVE_NOMBRE) ?? '';
}
