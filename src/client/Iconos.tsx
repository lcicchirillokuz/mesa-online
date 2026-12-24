/**
 * Íconos dibujados en SVG (sin depender de que la compu tenga fuente de emojis).
 * Uso: <Icono nombre="dado" />. Toman el color del texto (currentColor).
 */
import type { CSSProperties } from 'react';

const TRAZOS: Record<string, JSX.Element> = {
  dado: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
      <circle cx="8.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="8.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  escudo: <path d="M12 3l7 3v5c0 4.6-3 8.3-7 10-4-1.7-7-5.4-7-10V6l7-3z M9 12l2 2 4-4" />,
  espadas: (
    <>
      <path d="M4 4l9.5 9.5M4 4v3.5l8 8M4 4h3.5l8 8" />
      <path d="M20 4l-9.5 9.5M20 4v3.5M20 4h-3.5" />
      <path d="M13 16l3 3M16 13l3 3M17.5 17.5L20 20M8 13l-3 3M11 16l-3 3M6.5 17.5L4 20" />
    </>
  ),
  flechas: <path d="M4 8h13l-3-3M20 16H7l3 3" />,
  diana: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </>
  ),
  cartas: (
    <>
      <rect x="8" y="4" width="11" height="15" rx="2" transform="rotate(10 13.5 11.5)" />
      <rect x="4.5" y="5" width="11" height="15" rx="2" />
    </>
  ),
  personas: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 19c.6-3.4 3-5 6-5s5.4 1.6 6 5" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M16.5 14c2.6.1 4 1.6 4.5 4" />
    </>
  ),
  pergamino: <path d="M7 4h11a2 2 0 012 2v1h-4M7 4a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7M7 4a2 2 0 012 2v12M12 9h4M12 12h4M12 15h3" />,
  mapa: <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6zM9 4v14M15 6v14" />,
  globo_mundo: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5s1.1-5.9 3.6-8.5z" />
    </>
  ),
  grilla: <path d="M9 4v16M15 4v16M4 9h16M4 15h16" />,
  chat: <path d="M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2h-7l-4 3v-3H5a2 2 0 01-2-2V7a2 2 0 012-2z" />,
  enlace: <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />,
  salir: <path d="M14 4h4a2 2 0 012 2v12a2 2 0 01-2 2h-4M10 8l-4 4 4 4M6 12h10" />,
  corona: <path d="M4 18h16M4 18L3 8l5 4 4-6 4 6 5-4-1 10" />,
  play: <path d="M8 5l11 7-11 7V5z" fill="currentColor" />,
  // símbolos de las tarjetas
  galeon: (
    <>
      <path d="M3 15h18l-2.5 4.5h-13L3 15z" fill="currentColor" fillOpacity=".25" />
      <path d="M12 3v12M12 4l6 8h-6M12 6l-5.5 7H12" />
    </>
  ),
  canon: (
    <>
      <path d="M3.5 10.5l12-4 1.6 4.4-12 4z" fill="currentColor" fillOpacity=".25" />
      <circle cx="11" cy="16" r="3.4" />
      <path d="M17.5 8.2l2.5-.8M5 19.5h10" />
    </>
  ),
  globo: (
    <>
      <path d="M12 3a6.5 6.5 0 00-6.5 6.5c0 3.6 3.6 6.2 5 7.5h3c1.4-1.3 5-3.9 5-7.5A6.5 6.5 0 0012 3z" fill="currentColor" fillOpacity=".25" />
      <path d="M12 3c-1.8 2-2.6 4.2-2.6 6.5s1.1 5 1.1 7.5M12 3c1.8 2 2.6 4.2 2.6 6.5s-1.1 5-1.1 7.5" />
      <rect x="10" y="18.5" width="4" height="2.8" rx=".6" />
    </>
  ),
  comodin: <path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor" fillOpacity=".35" />,
};

export function Icono({ nombre, tam = '1.1em', style, className }: { nombre: keyof typeof TRAZOS | string; tam?: string | number; style?: CSSProperties; className?: string }) {
  return (
    <svg
      className={'icono-svg' + (className ? ' ' + className : '')}
      width={tam}
      height={tam}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ verticalAlign: '-0.18em', flex: 'none', ...style }}
    >
      {TRAZOS[nombre] ?? null}
    </svg>
  );
}
