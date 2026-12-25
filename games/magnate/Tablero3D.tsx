/**
 * Tablero 3D low-poly con three.js: casillas, casas, hoteles, fichas, dados y mazos.
 * Pensado para compus modestas: polígonos simples, sin sombras, resolución limitada
 * y se dibuja solo cuando algo cambia o se mueve (no hay un bucle permanente).
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { COMPRABLES } from './datos';
import { LADO, casillaEn, rectCasilla } from './disposicion';
import { dibujarCaraDado, dibujarDorsoTarjeta, dibujarTablero } from './textura';
import type { EstadoMagnate } from './reglas';

export interface PropsTablero3D {
  G: EstadoMagnate;
  orden: string[];
  turnoDe: string;
  colorDe: (p: string) => string;
  elegida: number | null;
  onElegir: (i: number | null) => void;
  onFallo: () => void;
}

const ALTO_TABLERO = 0.3;
const SUP = ALTO_TABLERO / 2; // altura de la cara de arriba

const centroCasilla = (i: number) => {
  const r = rectCasilla(i);
  return new THREE.Vector3((r.x0 + r.x1) / 2 - LADO / 2, SUP, (r.z0 + r.z1) / 2 - LADO / 2);
};

/** Hacia dónde queda el centro del tablero desde la casilla (para ubicar casas y marcas de dueño). */
function haciaAdentro(i: number): THREE.Vector3 {
  const { lado } = rectCasilla(i);
  if (lado === 'abajo') return new THREE.Vector3(0, 0, -1);
  if (lado === 'arriba') return new THREE.Vector3(0, 0, 1);
  if (lado === 'izq') return new THREE.Vector3(1, 0, 0);
  if (lado === 'der') return new THREE.Vector3(-1, 0, 0);
  return new THREE.Vector3(0, 0, 0);
}

const lambert = (color: THREE.ColorRepresentation) => new THREE.MeshLambertMaterial({ color, flatShading: true });

/** Rotación que deja la cara `n` del dado mirando hacia arriba. */
function rotacionDado(n: number): THREE.Euler {
  switch (n) {
    case 1: return new THREE.Euler(0, 0, 0);
    case 6: return new THREE.Euler(Math.PI, 0, 0);
    case 2: return new THREE.Euler(-Math.PI / 2, 0, 0);
    case 5: return new THREE.Euler(Math.PI / 2, 0, 0);
    case 3: return new THREE.Euler(0, 0, Math.PI / 2);
    default: return new THREE.Euler(0, 0, -Math.PI / 2);
  }
}

interface Animacion {
  /** Devuelve true mientras siga animando. */
  paso: (t: number) => boolean;
}

class Escena {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camara = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  raiz: HTMLElement;
  // cámara orbital
  theta = 0;
  phi = 0.8;
  radio = 16;
  /** Distancia mínima para que el tablero entre entero en la pantalla. */
  radioJusto = 16;
  animaciones: Animacion[] = [];
  corriendo = false;
  pedido = false;

  grupoCasas = new THREE.Group();
  grupoDuenos = new THREE.Group();
  fichas = new Map<string, { malla: THREE.Group; pos: number; destino: number }>();
  dados: THREE.Mesh[] = [];
  marcaElegida: THREE.Mesh;
  tarjetaVolando: THREE.Mesh | null = null;
  materialesTarjeta: Record<'suerte' | 'comunidad', THREE.MeshLambertMaterial>;
  ultimaTirada = -1;
  ultimaTarjeta = -1;
  geoCasa: THREE.BufferGeometry;
  geoHotel: THREE.BufferGeometry;
  matCasa = lambert('#2fa24b');
  matHotel = lambert('#d63a2f');
  recursos: { dispose: () => void }[] = [];
  observador: ResizeObserver;
  props: PropsTablero3D;

  constructor(raiz: HTMLElement, props: PropsTablero3D) {
    this.raiz = raiz;
    this.props = props;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer = new THREE.WebGLRenderer({ antialias: dpr < 1.5, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor('#0c2a20');
    raiz.appendChild(this.renderer.domElement);
    this.renderer.domElement.className = 'mg-canvas';

    // luces baratas
    this.scene.add(new THREE.HemisphereLight('#fff8e8', '#2a4a3c', 1.6));
    const sol = new THREE.DirectionalLight('#ffffff', 1.4);
    sol.position.set(6, 12, 8);
    this.scene.add(sol);

    // tablero: caja con la textura arriba
    const textura = new THREE.CanvasTexture(dibujarTablero(2048));
    textura.colorSpace = THREE.SRGBColorSpace;
    textura.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    const costado = lambert('#1b4b38');
    const arriba = new THREE.MeshLambertMaterial({ map: textura });
    const tablero = new THREE.Mesh(new THREE.BoxGeometry(LADO, ALTO_TABLERO, LADO), [costado, costado, arriba, costado, costado, costado]);
    this.scene.add(tablero);
    // mesa
    const mesa = new THREE.Mesh(new THREE.CircleGeometry(20, 24), lambert('#123326'));
    mesa.rotation.x = -Math.PI / 2;
    mesa.position.y = -ALTO_TABLERO / 2 - 0.01;
    this.scene.add(mesa);
    this.recursos.push(textura, costado, arriba, tablero.geometry, mesa.geometry, mesa.material as THREE.Material);

    // marca de casilla elegida
    this.marcaElegida = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: '#ffd54a', transparent: true, opacity: 0.45, depthWrite: false }),
    );
    this.marcaElegida.rotation.x = -Math.PI / 2;
    this.marcaElegida.visible = false;
    this.scene.add(this.marcaElegida);

    // casas: cubo + techo de 4 caras
    this.geoCasa = juntar([
      new THREE.BoxGeometry(0.26, 0.2, 0.26).translate(0, 0.1, 0),
      new THREE.ConeGeometry(0.22, 0.16, 4).rotateY(Math.PI / 4).translate(0, 0.28, 0),
    ]);
    this.geoHotel = juntar([
      new THREE.BoxGeometry(0.62, 0.3, 0.3).translate(0, 0.15, 0),
      new THREE.ConeGeometry(0.4, 0.18, 4).rotateY(Math.PI / 4).scale(1.2, 1, 0.6).translate(0, 0.39, 0),
    ]);
    this.scene.add(this.grupoCasas, this.grupoDuenos);

    // dados
    const caras = [3, 4, 1, 6, 2, 5].map((n) => {
      const t = new THREE.CanvasTexture(dibujarCaraDado(n));
      t.colorSpace = THREE.SRGBColorSpace;
      this.recursos.push(t);
      return new THREE.MeshLambertMaterial({ map: t });
    });
    const geoDado = new THREE.BoxGeometry(0.55, 0.55, 0.55);
    for (let k = 0; k < 2; k++) {
      const d = new THREE.Mesh(geoDado, caras);
      d.position.set(-0.45 + k * 0.9, SUP + 0.275, 0.2);
      this.dados.push(d);
      this.scene.add(d);
    }
    this.recursos.push(geoDado, ...caras);

    // mazos
    const crearMat = (m: 'suerte' | 'comunidad') => {
      const t = new THREE.CanvasTexture(dibujarDorsoTarjeta(m));
      t.colorSpace = THREE.SRGBColorSpace;
      this.recursos.push(t);
      return new THREE.MeshLambertMaterial({ map: t });
    };
    this.materialesTarjeta = { suerte: crearMat('suerte'), comunidad: crearMat('comunidad') };
    const geoMazo = new THREE.BoxGeometry(2.2, 0.28, 1.4);
    for (const [m, x] of [['suerte', 3.6], ['comunidad', 7.4]] as const) {
      const lateral = lambert('#f3efe4');
      const mazo = new THREE.Mesh(geoMazo, [lateral, lateral, this.materialesTarjeta[m], lateral, lateral, lateral]);
      mazo.position.set(x - LADO / 2, SUP + 0.14, x - LADO / 2);
      mazo.rotation.y = Math.PI / 4;
      this.scene.add(mazo);
      this.recursos.push(lateral);
    }
    this.recursos.push(geoMazo, this.geoCasa, this.geoHotel, this.matCasa, this.matHotel);

    this.ultimaTirada = props.G.tiradas;
    this.ultimaTarjeta = props.G.ultimaTarjeta?.n ?? -1;
    if (props.G.dados) this.dados.forEach((d, k) => d.rotation.copy(rotacionDado(props.G.dados![k])));

    this.instalarControles();
    this.observador = new ResizeObserver(() => this.ajustarTamano());
    this.observador.observe(raiz);
    this.ajustarTamano();
    this.actualizar(props);
  }

  ajustarTamano() {
    const w = this.raiz.clientWidth || 600;
    const h = this.raiz.clientHeight || 600;
    this.renderer.setSize(w, h, false);
    this.camara.aspect = w / h;
    // alejamos la cámara lo justo para que el tablero entre a lo ancho y a lo alto
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camara.fov / 2));
    const tanH = tanV * this.camara.aspect;
    const angosta = w / h < 0.9;
    if (angosta) this.phi = Math.min(this.phi, 0.55);
    this.radioJusto = Math.max(13, 6.4 / Math.min(tanH, tanV));
    this.radio = this.radioJusto;
    this.camara.updateProjectionMatrix();
    this.dibujar();
  }

  ubicarCamara() {
    const r = this.radio;
    this.camara.position.set(
      r * Math.sin(this.phi) * Math.sin(this.theta),
      r * Math.cos(this.phi),
      r * Math.sin(this.phi) * Math.cos(this.theta),
    );
    this.camara.lookAt(0, 0, 0.9);
  }

  instalarControles() {
    const el = this.renderer.domElement;
    const punteros = new Map<number, { x: number; y: number }>();
    let movido = 0;
    let distanciaPellizco = 0;
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      movido = 0;
      if (punteros.size === 2) {
        const [a, b] = [...punteros.values()];
        distanciaPellizco = Math.hypot(a.x - b.x, a.y - b.y);
      }
    });
    el.addEventListener('pointermove', (e) => {
      const previo = punteros.get(e.pointerId);
      if (!previo) return;
      const dx = e.clientX - previo.x;
      const dy = e.clientY - previo.y;
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (punteros.size === 2) {
        const [a, b] = [...punteros.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (distanciaPellizco > 0) this.zoom(distanciaPellizco / d);
        distanciaPellizco = d;
        movido += 10;
        return;
      }
      movido += Math.abs(dx) + Math.abs(dy);
      this.theta -= dx * 0.006;
      this.phi = Math.min(1.25, Math.max(0.2, this.phi - dy * 0.005));
      this.dibujar();
    });
    const soltar = (e: PointerEvent) => {
      const estaba = punteros.delete(e.pointerId);
      if (estaba && punteros.size === 0 && movido < 6) this.elegir(e);
    };
    el.addEventListener('pointerup', soltar);
    el.addEventListener('pointercancel', (e) => punteros.delete(e.pointerId));
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(e.deltaY > 0 ? 1.08 : 0.93);
      },
      { passive: false },
    );
  }

  zoom(f: number) {
    this.radio = Math.min(this.radioJusto * 1.6, Math.max(6, this.radio * f));
    this.dibujar();
  }

  elegir(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(v, this.camara);
    const plano = new THREE.Plane(new THREE.Vector3(0, 1, 0), -SUP);
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plano, p)) return;
    const i = casillaEn(p.x + LADO / 2, p.z + LADO / 2);
    this.props.onElegir(i === this.props.elegida ? null : i);
  }

  /** Pone en escena lo que dice el estado de la partida. */
  actualizar(props: PropsTablero3D) {
    this.props = props;
    const { G } = props;

    // casilla elegida
    if (props.elegida !== null) {
      const r = rectCasilla(props.elegida);
      this.marcaElegida.visible = true;
      this.marcaElegida.scale.set(r.x1 - r.x0, r.z1 - r.z0, 1);
      this.marcaElegida.position.set((r.x0 + r.x1) / 2 - LADO / 2, SUP + 0.005, (r.z0 + r.z1) / 2 - LADO / 2);
    } else this.marcaElegida.visible = false;

    // dueños y casas (pocos objetos: se rearman)
    this.grupoDuenos.clear();
    this.grupoCasas.clear();
    for (const pos of COMPRABLES) {
      const e = G.props[pos];
      if (e.dueno === null) continue;
      const r = rectCasilla(pos);
      const c = centroCasilla(pos);
      const adentro = haciaAdentro(pos);
      const largo = r.lado === 'izq' || r.lado === 'der' ? r.z1 - r.z0 : r.x1 - r.x0;
      const prof = r.lado === 'izq' || r.lado === 'der' ? r.x1 - r.x0 : r.z1 - r.z0;
      // marca de dueño: una franja del color del jugador del lado de afuera
      const franja = new THREE.Mesh(
        geoFranja,
        e.hipotecada ? matHipoteca : materialDe(props.colorDe(e.dueno)),
      );
      const afuera = adentro.clone().multiplyScalar(-(prof / 2 - 0.08));
      franja.position.copy(c).add(afuera).setY(SUP + 0.02);
      franja.scale.set(largo * 0.92, 1, 1);
      if (r.lado === 'izq' || r.lado === 'der') franja.rotation.y = Math.PI / 2;
      this.grupoDuenos.add(franja);

      if (e.casas > 0) {
        const banda = adentro.clone().multiplyScalar(prof / 2 - prof * 0.11);
        const base = c.clone().add(banda);
        const lateral = new THREE.Vector3(adentro.z, 0, -adentro.x); // perpendicular
        if (e.casas === 5) {
          const h = new THREE.Mesh(this.geoHotel, this.matHotel);
          h.position.copy(base);
          h.rotation.y = r.lado === 'izq' || r.lado === 'der' ? Math.PI / 2 : 0;
          this.grupoCasas.add(h);
        } else {
          for (let k = 0; k < e.casas; k++) {
            const casa = new THREE.Mesh(this.geoCasa, this.matCasa);
            const off = (k - (e.casas - 1) / 2) * (largo / 4.3);
            casa.position.copy(base).add(lateral.clone().multiplyScalar(off));
            this.grupoCasas.add(casa);
          }
        }
      }
    }

    // fichas
    const activos = props.orden.filter((p) => !G.jugadores[p].quebrado && !G.jugadores[p].abandono);
    for (const [p, f] of this.fichas) {
      if (!activos.includes(p)) {
        this.scene.remove(f.malla);
        this.fichas.delete(p);
      }
    }
    for (const p of activos) {
      const j = G.jugadores[p];
      let f = this.fichas.get(p);
      if (!f) {
        f = { malla: crearFicha(props.colorDe(p)), pos: j.pos, destino: j.pos };
        this.scene.add(f.malla);
        this.fichas.set(p, f);
        this.ubicarFicha(p, j.pos, 0);
      } else if (f.destino !== j.pos) {
        this.moverFicha(p, f.destino, j.pos, j.enCarcel);
        f.destino = j.pos;
      }
      if (!this.animando(p)) this.ubicarFicha(p, j.pos, 0);
    }

    // dados
    if (G.tiradas !== this.ultimaTirada && G.dados) {
      this.ultimaTirada = G.tiradas;
      this.tirarDados(G.dados);
    }

    // tarjeta
    const n = G.ultimaTarjeta?.n ?? -1;
    if (n !== this.ultimaTarjeta) {
      this.ultimaTarjeta = n;
      if (G.ultimaTarjeta) this.sacarTarjeta(G.ultimaTarjeta.mazo);
      else if (this.tarjetaVolando) {
        this.scene.remove(this.tarjetaVolando);
        this.tarjetaVolando = null;
      }
    }
    this.dibujar();
  }

  fichasAnimando = new Set<string>();
  animando = (p: string) => this.fichasAnimando.has(p);

  /** Lugar de la ficha dentro de la casilla (si hay varias, se acomodan en grilla). */
  lugarFicha(p: string, pos: number): THREE.Vector3 {
    const c = centroCasilla(pos);
    const mismos = [...this.fichas.keys()].filter((q) => this.fichas.get(q)!.destino === pos || q === p);
    const k = Math.max(0, mismos.indexOf(p));
    const n = mismos.length;
    if (n <= 1) return c.setY(SUP);
    const col = k % 3;
    const fila = Math.floor(k / 3);
    return c.add(new THREE.Vector3((col - 1) * 0.28, 0, (fila - 0.5) * 0.3)).setY(SUP);
  }

  ubicarFicha(p: string, pos: number, salto: number) {
    const f = this.fichas.get(p)!;
    f.malla.position.copy(this.lugarFicha(p, pos));
    f.malla.position.y += salto;
  }

  moverFicha(p: string, desde: number, hasta: number, directo: boolean) {
    const pasos: number[] = [];
    const adelante = (hasta - desde + 40) % 40;
    if (directo || adelante > 12 || adelante === 0) pasos.push(hasta);
    else for (let k = 1; k <= adelante; k++) pasos.push((desde + k) % 40);
    const f = this.fichas.get(p)!;
    const porPaso = directo ? 600 : 170;
    let inicio = -1;
    let previo = desde;
    let idx = 0;
    this.fichasAnimando.add(p);
    this.animar({
      paso: (t) => {
        if (inicio < 0) inicio = t;
        const transcurrido = t - inicio - idx * porPaso;
        const u = Math.min(1, transcurrido / porPaso);
        const a = this.lugarFicha(p, previo);
        const b = this.lugarFicha(p, pasos[idx]);
        f.malla.position.lerpVectors(a, b, u);
        f.malla.position.y += Math.sin(u * Math.PI) * (directo ? 1.2 : 0.35);
        if (u >= 1) {
          previo = pasos[idx];
          idx += 1;
          if (idx >= pasos.length) {
            this.fichasAnimando.delete(p);
            this.ubicarFicha(p, hasta, 0);
            return false;
          }
        }
        return true;
      },
    });
  }

  tirarDados(valores: [number, number]) {
    const dur = 750;
    let inicio = -1;
    const giros = this.dados.map(() => new THREE.Vector3(Math.random() * 14 + 6, Math.random() * 10 + 4, Math.random() * 14 + 6));
    const finales = valores.map((v) => new THREE.Quaternion().setFromEuler(rotacionDado(v)));
    this.animar({
      paso: (t) => {
        if (inicio < 0) inicio = t;
        const u = Math.min(1, (t - inicio) / dur);
        const resto = 1 - u;
        this.dados.forEach((d, k) => {
          const q = new THREE.Quaternion().setFromEuler(
            new THREE.Euler(giros[k].x * resto * resto, giros[k].y * resto * resto, giros[k].z * resto * resto),
          );
          d.quaternion.copy(finales[k]).premultiply(q);
          d.position.y = SUP + 0.275 + Math.abs(Math.sin(u * Math.PI * 2.5)) * 1.1 * resto;
        });
        return u < 1;
      },
    });
  }

  sacarTarjeta(mazo: 'suerte' | 'comunidad') {
    if (this.tarjetaVolando) this.scene.remove(this.tarjetaVolando);
    const lateral = lambert('#f3efe4');
    const t = new THREE.Mesh(geoTarjeta, [lateral, lateral, this.materialesTarjeta[mazo], lambert('#fffdf5'), lateral, lateral]);
    const x = (mazo === 'suerte' ? 3.6 : 7.4) - LADO / 2;
    const desde = new THREE.Vector3(x, SUP + 0.3, x);
    const hasta = new THREE.Vector3(mazo === 'suerte' ? -0.6 : 0.6, SUP + 0.02, mazo === 'suerte' ? 1.6 : 1.6);
    t.rotation.y = Math.PI / 4;
    this.scene.add(t);
    this.tarjetaVolando = t;
    let inicio = -1;
    this.animar({
      paso: (tt) => {
        if (inicio < 0) inicio = tt;
        const u = Math.min(1, (tt - inicio) / 700);
        t.position.lerpVectors(desde, hasta, u);
        t.position.y += Math.sin(u * Math.PI) * 1.6;
        t.rotation.z = u * Math.PI; // se da vuelta en el aire
        return u < 1;
      },
    });
  }

  animar(a: Animacion) {
    this.animaciones.push(a);
    if (!this.corriendo) {
      this.corriendo = true;
      requestAnimationFrame(this.bucle);
    }
  }

  bucle = (t: number) => {
    this.animaciones = this.animaciones.filter((a) => a.paso(t));
    this.render();
    if (this.animaciones.length) requestAnimationFrame(this.bucle);
    else this.corriendo = false;
  };

  /** Pide un cuadro (si no hay animaciones corriendo). */
  dibujar() {
    if (this.corriendo || this.pedido) return;
    this.pedido = true;
    requestAnimationFrame(() => {
      this.pedido = false;
      this.render();
    });
  }

  render() {
    this.ubicarCamara();
    this.renderer.render(this.scene, this.camara);
  }

  destruir() {
    this.observador.disconnect();
    this.animaciones = [];
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.parent === this.scene) o.geometry.dispose();
    });
    this.recursos.forEach((r) => r.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

// -------------------------------------------------------------- piezas compartidas

const geoFranja = new THREE.BoxGeometry(1, 0.04, 0.12);
const geoTarjeta = new THREE.BoxGeometry(1.5, 0.03, 1.0);
const matHipoteca = new THREE.MeshLambertMaterial({ color: '#8a8f99', transparent: true, opacity: 0.6 });
const materiales = new Map<string, THREE.MeshLambertMaterial>();
function materialDe(color: string) {
  let m = materiales.get(color);
  if (!m) materiales.set(color, (m = lambert(color)));
  return m;
}

/** Junta geometrías (sin índices) en una sola, para dibujar cada casa en una llamada. */
function juntar(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const partes = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const total = partes.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  let o = 0;
  for (const g of partes) {
    pos.set(g.attributes.position.array as Float32Array, o * 3);
    nor.set(g.attributes.normal.array as Float32Array, o * 3);
    o += g.attributes.position.count;
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  r.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return r;
}

/** Ficha low-poly: base, cuerpo cónico y cabeza de 20 caras. */
const geoFicha = juntar([
  new THREE.CylinderGeometry(0.17, 0.2, 0.08, 8).translate(0, 0.04, 0),
  new THREE.CylinderGeometry(0.06, 0.15, 0.34, 8).translate(0, 0.25, 0),
  new THREE.IcosahedronGeometry(0.12, 0).translate(0, 0.48, 0),
]);
function crearFicha(color: string) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(geoFicha, lambert(color));
  g.add(m);
  return g;
}

export default function Tablero3D(props: PropsTablero3D) {
  const caja = useRef<HTMLDivElement>(null);
  const escena = useRef<Escena | null>(null);

  useEffect(() => {
    try {
      escena.current = new Escena(caja.current!, props);
    } catch (e) {
      console.error('No se pudo iniciar el tablero 3D', e);
      props.onFallo();
    }
    return () => {
      escena.current?.destruir();
      escena.current = null;
    };
  }, []);

  useEffect(() => {
    escena.current?.actualizar(props);
  });

  return <div className="mg-3d" ref={caja} aria-label="Tablero de Magnate en 3D" />;
}
