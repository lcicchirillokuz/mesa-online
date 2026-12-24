import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CONTINENTES, FRONTERAS, IDS_PAISES, PAISES, type ContinenteId } from './datos';
import {
  ALTO_MAPA,
  ANCHO_MAPA,
  CONEXIONES_VUELTA,
  COSTAS,
  ECUADOR,
  ETIQUETA_CONTINENTE,
  FORMAS,
  FRONTERAS_CONTINENTES,
  FRONTERAS_INTERNAS,
  GRILLA,
  NOMBRE_ARRIBA,
  SE_TOCAN,
  aclarar,
  curva,
  oscurecer,
} from './mapa';
import { COLORES } from './reglas';

export interface PropsMapa {
  paises: Record<string, { dueno: string; ejercitos: number }>;
  /** Color (hex) y color de texto del dueño de cada país. */
  colorDe: (dueno: string) => { id: string; hex: string; texto: string };
  nombreDe: (dueno: string) => string;
  interactivo: boolean;
  /** Países elegidos (origen / destino). */
  seleccion: string[];
  /** Países a los que se puede atacar o mover desde el elegido. */
  objetivos: string[];
  /** Si no es null, los países fuera de este conjunto se ven apagados. */
  validos: Set<string> | null;
  ultimo: { desde: string; hacia: string; id: number } | null;
  onClickPais: (id: string) => void;
}

const ZOOM_MAX = 6;
type Vista = { cx: number; cy: number; z: number };

/** Mapa del mundo con zoom (rueda, pellizco y botones) y arrastre. */
export default function Mapa(props: PropsMapa) {
  const caja = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [tam, setTam] = useState({ w: 1000, h: 504 });
  const [vista, setVista] = useState<Vista>({ cx: ANCHO_MAPA / 2, cy: ALTO_MAPA / 2, z: 1 });
  const [nombres, setNombres] = useState(true);
  const [hover, setHover] = useState<string | null>(null);

  useLayoutEffect(() => {
    const el = caja.current!;
    const medir = () => setTam({ w: el.clientWidth || 1, h: el.clientHeight || 1 });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Unidades del mapa por píxel con zoom 1: en pantallas anchas entra el mapa entero;
  // en pantallas angostas (celular) el mapa ocupa todo el alto y se arrastra de costado.
  const ancha = tam.w / tam.h > 1.45;
  const base = ancha ? Math.max(ANCHO_MAPA / tam.w, ALTO_MAPA / tam.h) : ALTO_MAPA / tam.h;

  const limitar = useCallback(
    (v: Vista): Vista => {
      const z = Math.min(ZOOM_MAX, Math.max(1, v.z));
      const u = base / z;
      const w = tam.w * u;
      const h = tam.h * u;
      const cx = w >= ANCHO_MAPA ? ANCHO_MAPA / 2 : Math.min(ANCHO_MAPA - w / 2, Math.max(w / 2, v.cx));
      const cy = h >= ALTO_MAPA ? ALTO_MAPA / 2 : Math.min(ALTO_MAPA - h / 2, Math.max(h / 2, v.cy));
      return { cx, cy, z };
    },
    [base, tam.w, tam.h],
  );
  const v = limitar(vista);
  const u = base / v.z;
  const vw = tam.w * u;
  const vh = tam.h * u;
  const vx = v.cx - vw / 2;
  const vy = v.cy - vh / 2;

  // zoom alrededor de un punto de la pantalla (px relativos a la caja)
  const zoomEn = useCallback(
    (factor: number, px?: number, py?: number) => {
      setVista((prev) => {
        const p = limitar(prev);
        const u0 = base / p.z;
        const ox = p.cx - (tam.w * u0) / 2;
        const oy = p.cy - (tam.h * u0) / 2;
        const sx = px ?? tam.w / 2;
        const sy = py ?? tam.h / 2;
        const mx = ox + sx * u0;
        const my = oy + sy * u0;
        const z = Math.min(ZOOM_MAX, Math.max(1, p.z * factor));
        const u1 = base / z;
        return limitar({ z, cx: mx - sx * u1 + (tam.w * u1) / 2, cy: my - sy * u1 + (tam.h * u1) / 2 });
      });
    },
    [base, limitar, tam.w, tam.h],
  );

  // Rueda del mouse (listener no pasivo para poder frenar el scroll de la página)
  useEffect(() => {
    const el = svg.current!;
    const rueda = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomEn(Math.exp(-e.deltaY * 0.0018), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', rueda, { passive: false });
    return () => el.removeEventListener('wheel', rueda);
  }, [zoomEn]);

  // Arrastre y pellizco con Pointer Events
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const arrastre = useRef({ movido: 0, dist: 0 });
  const onPointerDown = (e: React.PointerEvent) => {
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.current.size === 1) arrastre.current.movido = 0;
    if (punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      arrastre.current.dist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = punteros.current.get(e.pointerId);
    if (!prev) return;
    const actual = { x: e.clientX, y: e.clientY };
    punteros.current.set(e.pointerId, actual);
    if (punteros.current.size === 1) {
      const dx = actual.x - prev.x;
      const dy = actual.y - prev.y;
      arrastre.current.movido += Math.abs(dx) + Math.abs(dy);
      if (arrastre.current.movido > 6) {
        if (!svg.current!.hasPointerCapture(e.pointerId)) svg.current!.setPointerCapture(e.pointerId);
        setVista((p) => {
          const q = limitar(p);
          const uu = base / q.z;
          return limitar({ ...q, cx: q.cx - dx * uu, cy: q.cy - dy * uu });
        });
      }
    } else if (punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (arrastre.current.dist > 0) {
        const r = svg.current!.getBoundingClientRect();
        zoomEn(d / arrastre.current.dist, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      }
      arrastre.current.dist = d;
      arrastre.current.movido = 99;
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    punteros.current.delete(e.pointerId);
    if (svg.current!.hasPointerCapture(e.pointerId)) svg.current!.releasePointerCapture(e.pointerId);
  };
  const click = (id: string) => {
    if (arrastre.current.movido > 6) return; // fue un arrastre, no un toque
    props.onClickPais(id);
  };

  // Tamaño de fichas y nombres: crecen poco al acercar, así no tapan todo.
  const escalaFicha = 1 / Math.pow(v.z, 0.62);

  return (
    <div className={'mapa-caja' + (nombres ? '' : ' sin-nombres')} ref={caja}>
      <svg
        ref={svg}
        className="mapa-svg"
        viewBox={`${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Mapa del mundo"
        style={{ ['--k' as any]: Math.pow(v.z, 0.75).toFixed(3) }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setHover(null)}
      >
        <Definiciones />
        <FondoEstatico />
        <Territorios {...props} hover={hover} setHover={setHover} onClick={click} />
        <Fichas {...props} escala={escalaFicha} onClick={click} hover={hover} setHover={setHover} />
      </svg>

      <div className="mapa-controles">
        <button type="button" title="Acercar" aria-label="Acercar" onClick={() => zoomEn(1.5)}>
          +
        </button>
        <button type="button" title="Alejar" aria-label="Alejar" onClick={() => zoomEn(1 / 1.5)}>
          −
        </button>
        <button type="button" title="Ver todo el mapa" aria-label="Ver todo el mapa" onClick={() => setVista({ cx: ANCHO_MAPA / 2, cy: ALTO_MAPA / 2, z: 1 })}>
          ⤢
        </button>
        <button type="button" title="Mostrar u ocultar nombres" aria-label="Mostrar u ocultar nombres" className={nombres ? 'activo' : ''} onClick={() => setNombres(!nombres)}>
          Aa
        </button>
      </div>
      {hover && (
        <div className="mapa-cartel">
          <strong>{PAISES[hover].nombre}</strong> · {CONTINENTES[PAISES[hover].continente].nombre}
          <br />
          <span className="punto" style={{ background: props.colorDe(props.paises[hover].dueno).hex }} />
          {props.nombreDe(props.paises[hover].dueno)} · {props.paises[hover].ejercitos} ej.
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ defs (gradientes, texturas)
const Definiciones = memo(function Definiciones() {
  return (
    <defs>
      <radialGradient id="mar" cx="50%" cy="42%" r="75%">
        <stop offset="0" stopColor="#1f5f92" />
        <stop offset="0.55" stopColor="#174a77" />
        <stop offset="1" stopColor="#0b2443" />
      </radialGradient>
      <radialGradient id="vineta" cx="50%" cy="50%" r="72%">
        <stop offset="0.6" stopColor="#000" stopOpacity="0" />
        <stop offset="1" stopColor="#020a18" stopOpacity="0.55" />
      </radialGradient>
      <pattern id="olas" width="64" height="32" patternUnits="userSpaceOnUse">
        <path d="M0 16 q8 -6 16 0 t16 0 t16 0 t16 0" fill="none" stroke="#9fd4ff" strokeOpacity="0.09" strokeWidth="1.4" />
        <path d="M-16 0 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 M-16 32 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0" fill="none" stroke="#9fd4ff" strokeOpacity="0.05" strokeWidth="1.2" />
      </pattern>
      <filter id="ruido" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" />
        <feColorMatrix values="0 0 0 0 0.25  0 0 0 0 0.18  0 0 0 0 0.1  0 0 0 -1.1 0.75" />
      </filter>
      <pattern id="textura" width="180" height="180" patternUnits="userSpaceOnUse">
        <rect width="180" height="180" filter="url(#ruido)" opacity="0.55" />
      </pattern>
      <filter id="sombra-tierra" x="-5%" y="-5%" width="110%" height="115%">
        <feGaussianBlur stdDeviation="5" />
      </filter>
      <filter id="brillo" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="5" result="b" />
        <feMerge>
          <feMergeNode in="b" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      {COLORES.map((c) => (
        <linearGradient key={c.id} id={`tierra-${c.id}`} x1="0" y1="0" x2="0.25" y2="1">
          <stop offset="0" stopColor={aclarar(c.hex, 0.28)} />
          <stop offset="0.55" stopColor={c.hex} />
          <stop offset="1" stopColor={oscurecer(c.hex, 0.25)} />
        </linearGradient>
      ))}
      {COLORES.map((c) => (
        <radialGradient key={c.id} id={`ficha-${c.id}`} cx="38%" cy="32%" r="70%">
          <stop offset="0" stopColor={aclarar(c.hex, 0.55)} />
          <stop offset="0.45" stopColor={c.hex} />
          <stop offset="1" stopColor={oscurecer(c.hex, 0.4)} />
        </radialGradient>
      ))}
    </defs>
  );
});

// ------------------------------------------------------------------ capa fija: mar, grilla, sombras
const FondoEstatico = memo(function FondoEstatico() {
  const todos = IDS_PAISES.map((id) => FORMAS[id].d).join('');
  return (
    <g className="fondo" pointerEvents="none">
      <rect x={-ANCHO_MAPA} y={-ALTO_MAPA} width={ANCHO_MAPA * 3} height={ALTO_MAPA * 3} fill="#0b2443" />
      <rect width={ANCHO_MAPA} height={ALTO_MAPA} fill="url(#mar)" />
      <rect width={ANCHO_MAPA} height={ALTO_MAPA} fill="url(#olas)" />
      <path d={GRILLA} className="grilla" />
      <path d={ECUADOR} className="ecuador" />
      {/* agua poco profunda alrededor de las costas */}
      <path d={COSTAS} className="costa-halo ancho" />
      <path d={COSTAS} className="costa-halo" />
      {/* sombra de la tierra */}
      <path d={todos} transform="translate(5 7)" fill="#020c1a" opacity="0.55" filter="url(#sombra-tierra)" />
      <rect width={ANCHO_MAPA} height={ALTO_MAPA} fill="url(#vineta)" />
      <rect width={ANCHO_MAPA} height={ALTO_MAPA} className="marco" />
    </g>
  );
});

const TexturaYBordes = memo(function TexturaYBordes() {
  const todos = IDS_PAISES.map((id) => FORMAS[id].d).join('');
  return (
    <g pointerEvents="none">
      <path d={todos} fill="url(#textura)" />
      <path d={FRONTERAS_INTERNAS} className="borde-luz" transform="translate(0.9 1.1)" />
      <path d={FRONTERAS_INTERNAS} className="borde-interno" />
      <path d={FRONTERAS_CONTINENTES} className="borde-continente" />
      <path d={COSTAS} className="costa" />
    </g>
  );
});

const Etiquetas = memo(function Etiquetas() {
  return (
    <g pointerEvents="none" className="continentes">
      {(Object.keys(CONTINENTES) as ContinenteId[]).map((c) => (
        <text key={c} x={ETIQUETA_CONTINENTE[c][0]} y={ETIQUETA_CONTINENTE[c][1]} className="etiqueta-continente">
          {CONTINENTES[c].nombre.toUpperCase()}
          <tspan className="bonus" dx="10">
            +{CONTINENTES[c].bonus}
          </tspan>
        </text>
      ))}
    </g>
  );
});

/** Conexiones que no se ven como frontera en el dibujo (cruces de mar y pasos). */
const Conexiones = memo(function Conexiones() {
  const lineas: JSX.Element[] = [];
  for (const [a, b, extra] of FRONTERAS) {
    const clave = [a, b].sort().join('|');
    if (SE_TOCAN.has(clave)) continue;
    const cls = 'conexion' + (extra?.mar ? ' maritima' : ' terrestre');
    const vuelta = CONEXIONES_VUELTA.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
    const pa = FORMAS[a].ficha;
    const pb = FORMAS[b].ficha;
    if (vuelta) {
      const [izq, der] = pa[0] < pb[0] ? [pa, pb] : [pb, pa];
      const ym = (izq[1] + der[1]) / 2;
      lineas.push(<path key={clave + 'i'} d={curva(izq, [-40, ym], 0.12)} className={cls} />);
      lineas.push(<path key={clave + 'd'} d={curva(der, [ANCHO_MAPA + 40, ym], -0.12)} className={cls} />);
      continue;
    }
    lineas.push(<path key={clave} d={curva(pa, pb)} className={cls} />);
  }
  return (
    <g pointerEvents="none" className="conexiones">
      {lineas}
    </g>
  );
});

// ------------------------------------------------------------------ países
function Territorios({
  paises,
  colorDe,
  interactivo,
  seleccion,
  objetivos,
  validos,
  ultimo,
  hover,
  setHover,
  onClick,
}: PropsMapa & { hover: string | null; setHover: (id: string | null) => void; onClick: (id: string) => void }) {
  return (
    <>
      <g className={'paises' + (interactivo ? ' activos' : '')}>
        {IDS_PAISES.map((id) => {
          const c = colorDe(paises[id].dueno);
          const marcado = objetivos.includes(id);
          return (
            <g
              key={id}
              className={'pais' + (marcado ? ' marcado' : '') + (seleccion.includes(id) ? ' seleccionado' : '')}
              data-id={id}
              data-color={c.hex}
              onClick={() => onClick(id)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(id)}
              onPointerLeave={() => setHover(null)}
            >
              <title>{PAISES[id].nombre}</title>
              <path d={FORMAS[id].d} fill={`url(#tierra-${c.id})`} className="tierra" />
            </g>
          );
        })}
      </g>
      <TexturaYBordes />
      {/* países apagados (no se pueden elegir ahora) */}
      {validos && (
        <g pointerEvents="none">
          {IDS_PAISES.filter((id) => !validos.has(id) && !seleccion.includes(id)).map((id) => (
            <path key={id} d={FORMAS[id].d} className="apagado" />
          ))}
        </g>
      )}
      <g pointerEvents="none">
        {ultimo &&
          [ultimo.desde, ultimo.hacia].map((id) => <path key={'u' + id + ultimo.id} d={FORMAS[id].d} className="ultimo-ataque" />)}
        {objetivos.map((id) => (
          <path key={'o' + id} d={FORMAS[id].d} className="objetivo" />
        ))}
        {hover && <path d={FORMAS[hover].d} className="resalte" />}
        {seleccion.map((id) => (
          <g key={'s' + id}>
            <path d={FORMAS[id].d} className="elegido-brillo" />
            <path d={FORMAS[id].d} className="elegido" />
          </g>
        ))}
      </g>
      <Conexiones />
      <Etiquetas />
    </>
  );
}

function Fichas({
  paises,
  colorDe,
  seleccion,
  objetivos,
  escala,
  onClick,
  setHover,
}: PropsMapa & { escala: number; onClick: (id: string) => void; hover: string | null; setHover: (id: string | null) => void }) {
  return (
    <g className="fichas">
      {IDS_PAISES.map((id) => {
        const [x, y] = FORMAS[id].ficha;
        const p = paises[id];
        const c = colorDe(p.dueno);
        const marcado = objetivos.includes(id);
        const sel = seleccion.includes(id);
        return (
          <g
            key={id}
            className={'ficha' + (marcado ? ' marcado' : '') + (sel ? ' seleccionada' : '')}
            data-id={id}
            data-color={c.hex}
            transform={`translate(${x} ${y}) scale(${escala.toFixed(3)})`}
            onClick={() => onClick(id)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(id)}
            onPointerLeave={() => setHover(null)}
          >
            <ellipse cx="2" cy="7" rx="21" ry="17" className="ficha-sombra" />
            {marcado && <circle r="29" className="ficha-aro" />}
            <circle r="21" fill={`url(#ficha-${c.id})`} className="ficha-cuerpo" />
            <circle r="16.5" className="ficha-filete" />
            <text y="7.5" className="ficha-num" fill={c.texto} style={p.ejercitos >= 100 ? { fontSize: 15 } : undefined}>
              {p.ejercitos}
            </text>
            <text y={NOMBRE_ARRIBA.has(id) ? -30 : 42} className="ficha-nombre">
              {PAISES[id].nombre}
            </text>
          </g>
        );
      })}
    </g>
  );
}
