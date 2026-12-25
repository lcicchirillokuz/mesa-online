/**
 * Magnate: las cartas "físicas" del juego.
 *  - CartaTarjeta: la tarjeta de Suerte / Caja Comunitaria que aparece en el centro de la pantalla.
 *  - TituloPropiedad: el título de propiedad, como el de la caja real (frente y dorso hipotecado).
 *  - CartasPropias: la vista "Cartas" del panel del jugador (pilas agrupadas por color).
 *  - CartaAmpliada: una carta en grande en el centro, con las acciones que correspondan.
 * Todos los números salen de datos.ts / reglas.ts: no hay valores escritos a mano acá.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ALQUILER_ESTACION, CASILLAS, COLOR_GRUPO, MULTIPLICADOR_SERVICIO, POS_GRUPO, precioDe, type Grupo, type Mazo } from './datos';
import { costoDeshipotecar, valorHipoteca } from './reglas';
import './cartas.css';

const plata = (n: number) => `$${n.toLocaleString('es-AR')}`;

/** Texto oscuro sobre colores claros (celeste, amarillo…), blanco sobre los oscuros. */
export function tintaSobre(hex: string): string {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.3 ? '#111827' : '#ffffff';
}

export const NOMBRE_MAZO: Record<Mazo, string> = { suerte: 'Suerte', comunidad: 'Caja Comunitaria' };
const ICONO_MAZO: Record<Mazo, string> = { suerte: '?', comunidad: '📦' };

// ------------------------------------------------------------ tarjeta de Suerte / Caja Comunitaria

/**
 * Overlay con la tarjeta que se acaba de sacar. No bloquea: el fondo deja pasar los clics,
 * se cierra sola a los pocos segundos y con "Entendido" o Escape.
 */
export function TarjetaSacada({
  tarjeta,
  quien,
}: {
  tarjeta: { mazo: Mazo; texto: string; n: number; jugador?: string } | null;
  quien: (p: string | undefined) => string;
}) {
  // la que ya estaba al entrar (recargar la página) no se vuelve a mostrar
  const vista = useRef<number>(tarjeta?.n ?? -1);
  const [abierta, setAbierta] = useState<{ mazo: Mazo; texto: string; n: number; jugador?: string } | null>(null);

  useEffect(() => {
    if (!tarjeta || tarjeta.n === vista.current) return;
    vista.current = tarjeta.n;
    setAbierta(tarjeta);
  }, [tarjeta]);

  useEffect(() => {
    if (!abierta) return;
    const t = setTimeout(() => setAbierta(null), 9000);
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAbierta(null);
    window.addEventListener('keydown', tecla);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', tecla);
    };
  }, [abierta]);

  if (!abierta) return null;
  return (
    <div className="mgc-capa" role="dialog" aria-live="polite" aria-label={`Tarjeta de ${NOMBRE_MAZO[abierta.mazo]}`}>
      <div className="mgc-capa-centro" key={abierta.n}>
        <p className="mgc-quien">{quien(abierta.jugador)}</p>
        <div className={'mgc-tarjeta-giro ' + abierta.mazo}>
          <div className="mgc-cara mgc-dorso-mazo">
            <span className="mgc-icono-grande">{ICONO_MAZO[abierta.mazo]}</span>
            <span className="mgc-titulo-mazo">{NOMBRE_MAZO[abierta.mazo].toUpperCase()}</span>
          </div>
          <div className="mgc-cara mgc-frente-mazo">
            <div className="mgc-marco">
              <header>
                <span className="mgc-icono-mazo" aria-hidden>
                  {ICONO_MAZO[abierta.mazo]}
                </span>
                <strong>{NOMBRE_MAZO[abierta.mazo].toUpperCase()}</strong>
              </header>
              <p className="mgc-texto-tarjeta">{abierta.texto}</p>
            </div>
          </div>
        </div>
        <button className="boton primario mgc-aceptar" onClick={() => setAbierta(null)} autoFocus>
          Entendido
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ título de propiedad

const FILAS_CASAS = ['Con 1 casa', 'Con 2 casas', 'Con 3 casas', 'Con 4 casas'];

/** Frente del título según el tipo de casilla, o el dorso si está hipotecada. */
export function TituloPropiedad({
  pos,
  hipotecada = false,
  casas = 0,
  marcar = false,
  className = '',
}: {
  pos: number;
  hipotecada?: boolean;
  casas?: number;
  /** resaltar la fila del alquiler actual */
  marcar?: boolean;
  className?: string;
}) {
  const c = CASILLAS[pos];
  if (c.tipo !== 'propiedad' && c.tipo !== 'estacion' && c.tipo !== 'servicio') return null;
  const color = c.tipo === 'propiedad' ? COLOR_GRUPO[c.grupo] : '#e5e7eb';

  if (hipotecada) {
    return (
      <div className={'mgc-titulo mgc-hipotecada ' + className} aria-label={`${c.nombre}, hipotecada`}>
        <div className="mgc-marco">
          <div className="mgc-hip-cinta" style={{ background: color, color: tintaSobre(color) }}>
            {c.nombre}
          </div>
          <div className="mgc-hip-sello">HIPOTECADA</div>
          <p className="mgc-hip-texto">
            Hipotecada por <strong>{plata(valorHipoteca(pos))}</strong>
          </p>
          <p className="mgc-pie">
            Para levantar la hipoteca pagá {plata(costoDeshipotecar(pos))} (el valor más 10% de interés). Mientras tanto no cobra alquiler.
          </p>
        </div>
      </div>
    );
  }

  if (c.tipo === 'propiedad') {
    const total = POS_GRUPO[c.grupo].length;
    return (
      <div className={'mgc-titulo ' + className} aria-label={`Título de propiedad de ${c.nombre}`}>
        <div className="mgc-marco">
          <header className="mgc-franja" style={{ background: color, color: tintaSobre(color) }}>
            <small>TÍTULO DE PROPIEDAD</small>
            <strong>{c.nombre}</strong>
          </header>
          <p className={'mgc-alquiler' + (marcar && casas === 0 ? ' actual' : '')}>Alquiler {plata(c.alquileres[0])}</p>
          <table className="mgc-tabla">
            <tbody>
              {FILAS_CASAS.map((t, k) => (
                <tr key={t} className={marcar && casas === k + 1 ? 'actual' : ''}>
                  <td>{t}</td>
                  <td>{plata(c.alquileres[k + 1])}</td>
                </tr>
              ))}
              <tr className={marcar && casas === 5 ? 'actual' : ''}>
                <td>Con HOTEL</td>
                <td>{plata(c.alquileres[5])}</td>
              </tr>
            </tbody>
          </table>
          <div className="mgc-costos">
            <span>Valor de la hipoteca {plata(valorHipoteca(pos))}</span>
            <span>Cada casa cuesta {plata(c.precioCasa)}</span>
            <span>Hotel: {plata(c.precioCasa)} más 4 casas</span>
          </div>
          <p className="mgc-pie">
            Si un jugador tiene los {total} terrenos de este color, el alquiler se cobra doble en los que no tienen casas.
          </p>
        </div>
      </div>
    );
  }

  if (c.tipo === 'estacion') {
    return (
      <div className={'mgc-titulo mgc-especial ' + className} aria-label={`Título de ${c.nombre}`}>
        <div className="mgc-marco">
          <header className="mgc-encabezado-especial">
            <span className="mgc-icono-titulo" aria-hidden>
              🚆
            </span>
            <strong className="mgc-nombre-especial">{c.nombre}</strong>
          </header>
          <table className="mgc-tabla">
            <tbody>
              {ALQUILER_ESTACION.slice(1).map((v, k) => (
                <tr key={k}>
                  <td>{k === 0 ? 'Alquiler' : `Si tiene ${k + 1} estaciones`}</td>
                  <td>{plata(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mgc-costos">
            <span>Precio {plata(precioDe(pos))}</span>
            <span>Valor de la hipoteca {plata(valorHipoteca(pos))}</span>
          </div>
        </div>
      </div>
    );
  }

  const agua = c.nombre.toLowerCase().includes('agua');
  return (
    <div className={'mgc-titulo mgc-especial ' + className} aria-label={`Título de ${c.nombre}`}>
      <div className="mgc-marco">
        <header className="mgc-encabezado-especial">
          <span className="mgc-icono-titulo" aria-hidden>
            {agua ? '🚰' : '💡'}
          </span>
          <strong className="mgc-nombre-especial">{c.nombre}</strong>
        </header>
        <p className="mgc-texto-servicio">
          Si tiene un servicio, el alquiler es <strong>{MULTIPLICADOR_SERVICIO[1]} veces</strong> lo que salga en los dados.
        </p>
        <p className="mgc-texto-servicio">
          Si tiene los dos, el alquiler es <strong>{MULTIPLICADOR_SERVICIO[2]} veces</strong> lo que salga en los dados.
        </p>
        <div className="mgc-costos">
          <span>Precio {plata(precioDe(pos))}</span>
          <span>Valor de la hipoteca {plata(valorHipoteca(pos))}</span>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ vista "Cartas" del panel

const ORDEN_GRUPOS: (Grupo | 'estacion' | 'servicio')[] = ['marron', 'celeste', 'rosa', 'naranja', 'rojo', 'amarillo', 'verde', 'azul', 'estacion', 'servicio'];

export function CartasPropias({
  posiciones,
  props,
  onElegir,
}: {
  posiciones: number[];
  props: Record<number, { casas: number; hipotecada: boolean }>;
  onElegir: (pos: number) => void;
}) {
  const grupos = ORDEN_GRUPOS.map((g) => ({
    g,
    pos: posiciones.filter((i) => {
      const c = CASILLAS[i];
      return c.tipo === 'propiedad' ? c.grupo === g : c.tipo === g;
    }),
  })).filter((x) => x.pos.length > 0);
  return (
    <div className="mgc-pilas">
      {grupos.map(({ g, pos }) => (
        <div className="mgc-pila" key={g}>
          {pos.map((i) => {
            const e = props[i];
            return (
              <button key={i} className="mgc-en-pila" onClick={() => onElegir(i)} aria-label={`Ver ${CASILLAS[i].nombre}`}>
                <TituloPropiedad pos={i} hipotecada={e.hipotecada} casas={e.casas} marcar />
                {e.casas > 0 && <span className="mgc-edificios">{e.casas === 5 ? '🏨' : '🏠'.repeat(e.casas)}</span>}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Una carta en grande en el centro de la pantalla. Se cierra tocando afuera, con ✕ o con Escape. */
export function CartaAmpliada({
  pos,
  hipotecada,
  casas,
  marcar,
  detalle,
  onCerrar,
  children,
}: {
  pos: number;
  hipotecada: boolean;
  casas: number;
  marcar: boolean;
  detalle?: ReactNode;
  onCerrar: () => void;
  children?: ReactNode;
}) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onCerrar]);
  return (
    <div className="mgc-modal" role="dialog" aria-modal="true" aria-label={CASILLAS[pos].nombre} onClick={onCerrar}>
      <div className="mgc-modal-caja" onClick={(e) => e.stopPropagation()}>
        <button className="boton chico mgc-cerrar" onClick={onCerrar} aria-label="Cerrar">
          ✕
        </button>
        <div className="mgc-ampliada" key={pos}>
          <TituloPropiedad pos={pos} hipotecada={hipotecada} casas={casas} marcar={marcar} />
        </div>
        {detalle && <div className="mgc-detalle">{detalle}</div>}
        {children && <div className="mg-acciones">{children}</div>}
      </div>
    </div>
  );
}
