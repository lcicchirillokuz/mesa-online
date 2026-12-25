/** ¿El navegador puede dibujar en 3D (WebGL)? Sin cargar three.js. */
export function hayWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}
