import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import type { BoardProps } from 'boardgame.io/react';
import {
  CASILLAS,
  COLORES_JUGADOR,
  COLOR_GRUPO,
  COMPRABLES,
  MULTA_CARCEL,
  precioDe,
  type Grupo,
} from './datos';
import { filaCol } from './disposicion';
import {
  alquiler,
  costoDeshipotecar,
  enSubasta,
  estaActivo,
  patrimonio,
  puedeConstruir,
  puedeDeshipotecar,
  puedeHipotecar,
  puedeVender,
  sePuedeIntercambiar,
  valorHipoteca,
  type EstadoMagnate,
} from './reglas';
import { hayWebGL } from './soporte';
import { CartaAmpliada, CartasPropias, TarjetaSacada, TituloPropiedad } from './Cartas';
import './tablero.css';

// three.js se descarga solo si se usa la vista 3D
const Tablero3D = lazy(() => import('./Tablero3D'));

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
const PUNTOS = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const plata = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('es-AR')}`;
const CLAVE_VISTA = 'magnate-vista';
const CLAVE_VISTA_PROPS = 'magnate-vista-propiedades';

type Moves = Record<string, (...a: any[]) => void>;

export default function TableroMagnate({ G, ctx, moves, playerID, matchData }: BoardProps<EstadoMagnate>) {
  const [elegida, setElegida] = useState<number | null>(null);
  const [intercambio, setIntercambio] = useState(false);
  const [ampliada, setAmpliada] = useState<number | null>(null);
  const [vista, setVista] = useState<'3d' | '2d'>(() => {
    const guardada = typeof localStorage !== 'undefined' ? localStorage.getItem(CLAVE_VISTA) : null;
    if (guardada === '2d' || guardada === '3d') return guardada;
    return hayWebGL() ? '3d' : '2d';
  });
  const cambiarVista = (v: '3d' | '2d') => {
    setVista(v);
    try {
      localStorage.setItem(CLAVE_VISTA, v);
    } catch {
      /* sin localStorage */
    }
  };

  const yo = playerID ?? '';
  const mio = G.jugadores[yo];
  const miTurno = ctx.currentPlayer === yo && !ctx.gameover;
  const colorDe = (p: string) => COLORES_JUGADOR.find((c) => c.id === G.jugadores[p]?.color)?.hex ?? '#999';
  const nombre = (p: string) => matchData?.find((m) => String(m.id) === p)?.name ?? `Jugador ${Number(p) + 1}`;
  const m = moves as Moves;
  const quienSaco = (p: string | undefined) => (p === undefined ? 'Tarjeta sacada' : p === yo ? 'Sacaste vos' : `La sacó ${nombre(p)}`);

  return (
    <div className="magnate">
      <TarjetaSacada tarjeta={G.ultimaTarjeta} quien={quienSaco} />
      {ampliada !== null && G.props[ampliada] && (
        <CartaAmpliada
          pos={ampliada}
          hipotecada={G.props[ampliada].hipotecada}
          casas={G.props[ampliada].casas}
          marcar={G.props[ampliada].dueno !== null}
          detalle={<DatosDueno G={G} pos={ampliada} nombre={nombre} />}
          onCerrar={() => setAmpliada(null)}
        >
          {G.props[ampliada].dueno === yo && !G.subasta && <BotonesAdmin G={G} yo={yo} i={ampliada} m={m} largo />}
        </CartaAmpliada>
      )}
      <div className="mg-izquierda">
        <div className="mg-barra-vista">
          <span className="tenue chico">
            Casas en el banco: {G.casasBanco} · Hoteles: {G.hotelesBanco}
          </span>
          <span className="espacio" />
          <button className={'boton chico' + (vista === '3d' ? ' primario' : '')} onClick={() => cambiarVista('3d')}>
            3D
          </button>
          <button className={'boton chico' + (vista === '2d' ? ' primario' : '')} onClick={() => cambiarVista('2d')}>
            2D
          </button>
        </div>

        {vista === '3d' ? (
          <div className="mg-escena">
            <Suspense fallback={<div className="mg-3d centro">Cargando el tablero 3D…</div>}>
              <Tablero3D
                G={G}
                orden={ctx.playOrder}
                turnoDe={ctx.currentPlayer}
                colorDe={colorDe}
                elegida={elegida}
                onElegir={setElegida}
                onFallo={() => cambiarVista('2d')}
              />
            </Suspense>
            <div className="mg-hud">
              <Centro G={G} ctx={ctx} yo={yo} miTurno={miTurno} nombre={nombre} m={m} verTitulo={setAmpliada} compacto />
            </div>
          </div>
        ) : (
          <Tablero2D G={G} ctx={ctx} colorDe={colorDe} elegida={elegida} setElegida={setElegida} nombre={nombre}>
            <Centro G={G} ctx={ctx} yo={yo} miTurno={miTurno} nombre={nombre} m={m} verTitulo={setAmpliada} />
          </Tablero2D>
        )}
      </div>

      <aside className="mg-panel">
        <Jugadores G={G} ctx={ctx} yo={yo} colorDe={colorDe} nombre={nombre} />
        <SubastaPanel G={G} ctx={ctx} yo={yo} nombre={nombre} m={m} />
        <OfertaPendiente G={G} yo={yo} nombre={nombre} m={m} />
        {elegida !== null && <DetalleCasilla G={G} pos={elegida} nombre={nombre} onCerrar={() => setElegida(null)} onAmpliar={setAmpliada} />}
        {mio && estaActivo(mio) && !ctx.gameover && <MisPropiedades G={G} yo={yo} m={m} onAmpliar={setAmpliada} />}
        {miTurno && G.etapa !== 'comprar' && !G.subasta && !G.oferta && (
          <section className="mg-caja">
            {intercambio ? (
              <FormIntercambio G={G} yo={yo} orden={ctx.playOrder} nombre={nombre} onCerrar={() => setIntercambio(false)} m={m} />
            ) : (
              <button className="boton" onClick={() => setIntercambio(true)}>
                🤝 Proponer intercambio
              </button>
            )}
          </section>
        )}
        {vista === '3d' && (
          <section className="mg-caja">
            <h3>Lo último</h3>
            <ol className="mg-log">
              {G.log.slice(-8).reverse().map((l) => (
                <li key={l.n}>{l.texto}</li>
              ))}
            </ol>
          </section>
        )}
      </aside>
    </div>
  );
}

// ------------------------------------------------------------ centro: estado y acciones del turno

function Centro({
  G,
  ctx,
  yo,
  miTurno,
  nombre,
  m,
  verTitulo,
  compacto,
}: {
  G: EstadoMagnate;
  ctx: any;
  yo: string;
  miTurno: boolean;
  nombre: (p: string) => string;
  m: Moves;
  verTitulo: (pos: number) => void;
  compacto?: boolean;
}) {
  const mio = G.jugadores[yo];
  const texto = () => {
    if (ctx.gameover) return 'Partida terminada.';
    if (G.subasta) return `Subasta de ${CASILLAS[G.subasta.pos].nombre}.`;
    if (!miTurno) return `Le toca a ${nombre(ctx.currentPlayer)}.`;
    switch (G.etapa) {
      case 'tirar':
        if (mio.enCarcel) return `Estás en la cárcel (intento ${mio.intentosCarcel + 1} de 3).`;
        return G.dados ? '¡Dobles! Tirá de nuevo.' : 'Te toca: tirá los dados.';
      case 'comprar':
        return `Caíste en ${CASILLAS[mio.pos].nombre}. ¿La comprás por ${plata(precioDe(mio.pos))}? Si no, se subasta.`;
      case 'fin':
        return 'Podés construir, hipotecar o intercambiar. Después terminá el turno.';
      case 'deuda':
        return `Debés ${plata(-mio.dinero)}. Vendé casas, hipotecá o intercambiá para cubrirlo, o declarate en quiebra.`;
      default:
        return '';
    }
  };
  return (
    <div className={'mg-centro-contenido' + (compacto ? ' compacto' : '')}>
      {!compacto && (
        <>
          <h2 className="mg-logo">MAGNATE</h2>
          <div className="mg-dados">
            {G.dados ? (
              <>
                <span>{PUNTOS[G.dados[0]]}</span>
                <span>{PUNTOS[G.dados[1]]}</span>
              </>
            ) : (
              <span className="tenue">⚀ ⚀</span>
            )}
          </div>
        </>
      )}
      <p className={'mg-estado' + (miTurno ? ' mio' : '')}>{texto()}</p>
      {G.ultimaTarjeta && (
        <div className={'mg-tarjeta ' + G.ultimaTarjeta.mazo} key={G.ultimaTarjeta.n}>
          <strong>{G.ultimaTarjeta.mazo === 'suerte' ? 'Suerte' : 'Caja Comunitaria'}</strong>
          <span>{G.ultimaTarjeta.texto}</span>
        </div>
      )}
      {miTurno && !G.subasta && (
        <div className="mg-acciones">
          {G.etapa === 'tirar' && (
            <>
              <button className="boton primario" onClick={() => m.tirarDados()}>
                🎲 Tirar dados
              </button>
              {mio.enCarcel && (
                <button className="boton" disabled={mio.dinero < MULTA_CARCEL} onClick={() => m.pagarCarcel()}>
                  Pagar {plata(MULTA_CARCEL)} y salir
                </button>
              )}
              {mio.enCarcel && mio.cartasLibre.length > 0 && (
                <button className="boton" onClick={() => m.usarTarjetaLibre()}>
                  Usar "Salís libre"
                </button>
              )}
            </>
          )}
          {G.etapa === 'comprar' && (
            <>
              <button className="boton primario" disabled={mio.dinero < precioDe(mio.pos)} onClick={() => m.comprar()}>
                Comprar por {plata(precioDe(mio.pos))}
              </button>
              <button className="boton" onClick={() => m.noComprar()}>
                No, a subasta
              </button>
              <button className="boton" onClick={() => verTitulo(mio.pos)}>
                🂠 Ver título
              </button>
            </>
          )}
          {G.etapa === 'fin' && (
            <button className="boton primario" onClick={() => m.terminarTurno()}>
              Terminar turno
            </button>
          )}
        </div>
      )}
      {mio && estaActivo(mio) && mio.dinero < 0 && !G.subasta && (
        <div className="mg-acciones">
          <button className="boton peligro" onClick={() => window.confirm('¿Seguro? Quedás fuera de la partida.') && m.declararQuiebra()}>
            Declararme en quiebra
          </button>
        </div>
      )}
      {!compacto && (
        <ol className="mg-log">
          {G.log.slice(-6).reverse().map((l) => (
            <li key={l.n}>{l.texto}</li>
          ))}
        </ol>
      )}
    </div>
  );
}

// ------------------------------------------------------------ tablero 2D (para compus sin WebGL)

function Tablero2D({
  G,
  ctx,
  colorDe,
  elegida,
  setElegida,
  nombre,
  children,
}: {
  G: EstadoMagnate;
  ctx: any;
  colorDe: (p: string) => string;
  elegida: number | null;
  setElegida: (i: number | null) => void;
  nombre: (p: string) => string;
  children: React.ReactNode;
}) {
  const fichas = useMemo(() => {
    const r: Record<number, string[]> = {};
    for (const [p, j] of Object.entries(G.jugadores)) if (estaActivo(j)) (r[j.pos] ??= []).push(p);
    return r;
  }, [G.jugadores]);
  return (
    <div className="mg-tablero">
      {CASILLAS.map((c, i) => {
        const { fila, col, lado } = filaCol(i);
        const e = G.props[i];
        const dueno = e?.dueno ?? null;
        return (
          <button
            key={i}
            className={`mg-casilla mg-${lado} mg-t-${c.tipo}` + (elegida === i ? ' elegida' : '') + (e?.hipotecada ? ' hipotecada' : '')}
            style={{ gridRow: fila, gridColumn: col, ['--duenio' as any]: dueno !== null ? colorDe(dueno) : 'transparent' }}
            onClick={() => setElegida(elegida === i ? null : i)}
            title={c.nombre}
          >
            {c.tipo === 'propiedad' && <span className="mg-banda" style={{ background: COLOR_GRUPO[c.grupo] }} />}
            {ICONO[c.tipo] && <span className="mg-icono">{ICONO[c.tipo]}</span>}
            <span className="mg-nombre">{c.nombre}</span>
            {e && dueno === null && <span className="mg-precio">{plata(precioDe(i))}</span>}
            {e && e.casas > 0 && (
              <span className="mg-casas">{e.casas === 5 ? <i className="hotel" /> : Array.from({ length: e.casas }, (_, k) => <i key={k} />)}</span>
            )}
            {fichas[i] && (
              <span className="mg-fichas">
                {fichas[i].map((p) => (
                  <i key={p} style={{ background: colorDe(p) }} className={p === ctx.currentPlayer ? 'actual' : ''} title={nombre(p)} />
                ))}
              </span>
            )}
          </button>
        );
      })}
      <div className="mg-centro">{children}</div>
    </div>
  );
}

// ------------------------------------------------------------ panel lateral

function Jugadores({ G, ctx, yo, colorDe, nombre }: { G: EstadoMagnate; ctx: any; yo: string; colorDe: (p: string) => string; nombre: (p: string) => string }) {
  return (
    <section className="mg-caja">
      <h3>Jugadores</h3>
      <ul className="mg-jugadores">
        {ctx.playOrder.map((p: string) => {
          const j = G.jugadores[p];
          return (
            <li key={p} className={(p === ctx.currentPlayer ? 'turno ' : '') + (!estaActivo(j) ? 'fuera' : '')}>
              <i style={{ background: colorDe(p) }} />
              <span className="n">
                {nombre(p)}
                {p === yo && ' (vos)'}
              </span>
              <span className={'d' + (j.dinero < 0 ? ' negativo' : '')}>
                {j.quebrado ? 'En quiebra' : j.abandono ? 'Abandonó' : plata(j.dinero)}
                {j.enCarcel && ' 🔒'}
                {j.cartasLibre.length > 0 && ` 🎟️${j.cartasLibre.length > 1 ? '×' + j.cartasLibre.length : ''}`}
              </span>
              {estaActivo(j) && <small className="tenue">Patrimonio {plata(patrimonio(G, p))}</small>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SubastaPanel({ G, ctx, yo, nombre, m }: { G: EstadoMagnate; ctx: any; yo: string; nombre: (p: string) => string; m: Moves }) {
  const s = G.subasta;
  const [monto, setMonto] = useState(0);
  useEffect(() => setMonto((s?.mejor ?? 0) + 10), [s?.mejor, s?.pos]);
  if (!s) return null;
  const quedan = enSubasta(G, ctx.playOrder);
  const participo = quedan.includes(yo);
  const dinero = Math.max(0, G.jugadores[yo]?.dinero ?? 0);
  const c = CASILLAS[s.pos];
  return (
    <section className="mg-caja mg-subasta">
      <h3>
        🔨 Subasta: {c.tipo === 'propiedad' && <span className="mg-punto" style={{ background: COLOR_GRUPO[c.grupo] }} />} {c.nombre}
      </h3>
      <p>
        Vale {plata(precioDe(s.pos))}. Mejor oferta: <strong>{s.ganador !== null ? `${plata(s.mejor)} de ${nombre(s.ganador)}` : 'ninguna todavía'}</strong>
      </p>
      <p className="tenue chico">Siguen pujando: {quedan.map(nombre).join(', ') || 'nadie'}</p>
      {participo && s.ganador !== yo && (
        <>
          <div className="mg-acciones izq">
            {[1, 10, 50, 100].map((d) => (
              <button key={d} className="boton chico" disabled={s.mejor + d > dinero} onClick={() => m.pujar(s.mejor + d)}>
                +{d}
              </button>
            ))}
          </div>
          <div className="mg-acciones izq">
            <input
              className="mg-monto"
              type="number"
              min={s.mejor + 1}
              max={dinero}
              value={monto}
              onChange={(e) => setMonto(Math.floor(Number(e.target.value) || 0))}
            />
            <button className="boton primario" disabled={monto <= s.mejor || monto > dinero} onClick={() => m.pujar(monto)}>
              Ofrecer
            </button>
            <button className="boton" onClick={() => m.retirarse()}>
              No pujo más
            </button>
          </div>
        </>
      )}
      {s.ganador === yo && <p className="mg-estado mio">Vas ganando. Esperá a que los demás pujen o se retiren.</p>}
    </section>
  );
}

function DetalleCasilla({
  G,
  pos,
  nombre,
  onCerrar,
  onAmpliar,
}: {
  G: EstadoMagnate;
  pos: number;
  nombre: (p: string) => string;
  onCerrar: () => void;
  onAmpliar: (pos: number) => void;
}) {
  const c = CASILLAS[pos];
  const e = G.props[pos];
  return (
    <section className="mg-caja mg-detalle">
      <h3>
        {c.tipo === 'propiedad' && <span className="mg-punto" style={{ background: COLOR_GRUPO[c.grupo] }} />}
        {c.nombre}
        <span className="espacio" />
        <button className="boton chico" onClick={onCerrar} aria-label="Cerrar">
          ✕
        </button>
      </h3>
      {e ? (
        <>
          <button className="mgc-en-detalle" onClick={() => onAmpliar(pos)} aria-label={`Ver el título de ${c.nombre} en grande`} title="Ver en grande">
            <TituloPropiedad pos={pos} hipotecada={e.hipotecada} casas={e.casas} marcar={e.dueno !== null} />
          </button>
          <DatosDueno G={G} pos={pos} nombre={nombre} />
        </>
      ) : (
        <p className="tenue">
          {c.tipo === 'impuesto' && `Pagás ${plata(c.monto)}.`}
          {c.tipo === 'salida' && 'Cobrás $200 cada vez que pasás.'}
          {c.tipo === 'carcel' && 'Si solo estás de visita, no pasa nada.'}
          {c.tipo === 'irCarcel' && 'Vas directo a la cárcel, sin pasar por la Salida.'}
          {c.tipo === 'descanso' && 'Estacionamiento libre: no pasa nada.'}
          {(c.tipo === 'suerte' || c.tipo === 'comunidad') && 'Sacás una tarjeta y hacés lo que dice.'}
        </p>
      )}
    </section>
  );
}

/** Dueño, estado y alquiler de hoy de una casilla comprable (debajo del título). */
function DatosDueno({ G, pos, nombre }: { G: EstadoMagnate; pos: number; nombre: (p: string) => string }) {
  const c = CASILLAS[pos];
  const e = G.props[pos];
  if (!e) return null;
  return (
    <>
      <p>
        Precio {plata(precioDe(pos))} · {e.dueno === null ? 'Del banco' : `Dueño: ${nombre(e.dueno)}`}
        {e.hipotecada && ' · Hipotecada'}
        {e.casas > 0 && ` · ${e.casas === 5 ? 'hotel' : `${e.casas} casa${e.casas > 1 ? 's' : ''}`}`}
      </p>
      {e.dueno !== null && !e.hipotecada && c.tipo !== 'servicio' && <p>Hoy cobra {plata(alquiler(G, pos, 0))}.</p>}
      {e.hipotecada && <p className="tenue">Levantar la hipoteca: {plata(costoDeshipotecar(pos))}.</p>}
    </>
  );
}

/** Construir, vender casas, hipotecar y levantar hipoteca (lo que se pueda ahora). */
function BotonesAdmin({ G, yo, i, m, largo }: { G: EstadoMagnate; yo: string; i: number; m: Moves; largo?: boolean }) {
  const c = CASILLAS[i];
  const e = G.props[i];
  const cl = largo ? 'boton' : 'boton chico';
  return (
    <>
      {c.tipo === 'propiedad' && puedeConstruir(G, yo, i) && (
        <button className={cl} title={`Construir (${plata(c.precioCasa)})`} onClick={() => m.construir(i)}>
          +{e.casas === 4 ? '🏨' : '🏠'}
          {largo && ` Construir (${plata(c.precioCasa)})`}
        </button>
      )}
      {puedeVender(G, yo, i) && (
        <button className={cl} title="Vender al banco a mitad de precio" onClick={() => m.venderCasa(i)}>
          −{e.casas === 5 ? '🏨' : '🏠'}
          {largo && ' Vender'}
        </button>
      )}
      {puedeHipotecar(G, yo, i) && (
        <button className={cl} title={`Hipotecar (+${plata(valorHipoteca(i))})`} onClick={() => m.hipotecar(i)}>
          Hipotecar{largo && ` (+${plata(valorHipoteca(i))})`}
        </button>
      )}
      {puedeDeshipotecar(G, yo, i) && (
        <button className={cl} title={`Levantar hipoteca (${plata(costoDeshipotecar(i))})`} onClick={() => m.deshipotecar(i)}>
          Levantar{largo && ` hipoteca (${plata(costoDeshipotecar(i))})`}
        </button>
      )}
    </>
  );
}

function MisPropiedades({ G, yo, m, onAmpliar }: { G: EstadoMagnate; yo: string; m: Moves; onAmpliar: (pos: number) => void }) {
  const mias = COMPRABLES.filter((i) => G.props[i].dueno === yo);
  const administrar = !G.subasta;
  const [modo, setModo] = useState<'lista' | 'cartas'>(() => {
    const g = typeof localStorage !== 'undefined' ? localStorage.getItem(CLAVE_VISTA_PROPS) : null;
    return g === 'cartas' ? 'cartas' : 'lista';
  });
  const cambiarModo = (v: 'lista' | 'cartas') => {
    setModo(v);
    try {
      localStorage.setItem(CLAVE_VISTA_PROPS, v);
    } catch {
      /* sin localStorage */
    }
  };
  return (
    <section className="mg-caja">
      <h3>
        Tus propiedades ({mias.length})
        <span className="espacio" />
        <span className="mgc-selector" role="group" aria-label="Ver propiedades como">
          <button className={'boton chico' + (modo === 'lista' ? ' primario' : '')} aria-pressed={modo === 'lista'} onClick={() => cambiarModo('lista')}>
            Lista
          </button>
          <button className={'boton chico' + (modo === 'cartas' ? ' primario' : '')} aria-pressed={modo === 'cartas'} onClick={() => cambiarModo('cartas')}>
            Cartas
          </button>
        </span>
      </h3>
      {mias.length === 0 && <p className="tenue">Todavía no tenés ninguna.</p>}
      {modo === 'cartas' ? (
        <>
          <CartasPropias posiciones={mias} props={G.props} onElegir={onAmpliar} />
          {mias.length > 0 && <p className="tenue chico">Tocá una carta para verla en grande y administrarla.</p>}
        </>
      ) : (
        <ul className="mg-props">
          {mias.map((i) => {
            const c = CASILLAS[i];
            const e = G.props[i];
            return (
              <li key={i} className={e.hipotecada ? 'hipotecada' : ''}>
                <span className="mg-punto" style={{ background: c.tipo === 'propiedad' ? COLOR_GRUPO[c.grupo as Grupo] : '#cbd5e1' }} />
                <span className="n">
                  {c.nombre}
                  {e.casas > 0 && <small> · {e.casas === 5 ? 'hotel' : `${e.casas} casa${e.casas > 1 ? 's' : ''}`}</small>}
                  {e.hipotecada && <small> · hipotecada</small>}
                </span>
                {administrar && (
                  <span className="b">
                    <BotonesAdmin G={G} yo={yo} i={i} m={m} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {mias.some((i) => CASILLAS[i].tipo === 'propiedad') && (
        <p className="tenue chico">Podés construir, vender e hipotecar en cualquier momento, también en el turno de otro. Se construye parejo y con todo el grupo sin hipotecas.</p>
      )}
    </section>
  );
}

function OfertaPendiente({ G, yo, nombre, m }: { G: EstadoMagnate; yo: string; nombre: (p: string) => string; m: Moves }) {
  const o = G.oferta;
  if (!o || (o.de !== yo && o.para !== yo)) return null;
  const lado = (pos: number[], n: number, libres: number) =>
    [...pos.map((i) => CASILLAS[i].nombre + (G.props[i].hipotecada ? ' (hipotecada)' : '')), ...(n > 0 ? [plata(n)] : []), ...(libres > 0 ? [`${libres} "Salís libre"`] : [])].join(', ') || 'nada';
  return (
    <section className="mg-caja mg-oferta">
      <h3>🤝 Intercambio</h3>
      <p>
        <strong>{o.de === yo ? 'Vos das' : `${nombre(o.de)} da`}:</strong> {lado(o.da, o.plataDa, o.libresDa)}
      </p>
      <p>
        <strong>{o.de === yo ? `Pedís a ${nombre(o.para)}` : 'Te pide'}:</strong> {lado(o.pide, o.plataPide, o.libresPide)}
      </p>
      <p className="tenue chico">Quien recibe una propiedad hipotecada paga el 10% de interés al banco.</p>
      {o.para === yo ? (
        <div className="mg-acciones izq">
          <button className="boton primario" onClick={() => m.responderIntercambio(true)}>
            Aceptar
          </button>
          <button className="boton" onClick={() => m.responderIntercambio(false)}>
            Rechazar
          </button>
        </div>
      ) : (
        <>
          <p className="tenue">Esperando respuesta…</p>
          <button className="boton chico" onClick={() => m.cancelarIntercambio()}>
            Retirar propuesta
          </button>
        </>
      )}
    </section>
  );
}

function FormIntercambio({
  G,
  yo,
  orden,
  nombre,
  onCerrar,
  m,
}: {
  G: EstadoMagnate;
  yo: string;
  orden: string[];
  nombre: (p: string) => string;
  onCerrar: () => void;
  m: Moves;
}) {
  const rivales = orden.filter((p) => p !== yo && estaActivo(G.jugadores[p]));
  const [para, setPara] = useState(rivales[0] ?? '');
  const [da, setDa] = useState<number[]>([]);
  const [pide, setPide] = useState<number[]>([]);
  const [plataDa, setPlataDa] = useState(0);
  const [plataPide, setPlataPide] = useState(0);
  const [libresDa, setLibresDa] = useState(0);
  const [libresPide, setLibresPide] = useState(0);
  useEffect(() => {
    setPide([]);
    setLibresPide(0);
    setPlataPide(0);
  }, [para]);

  if (rivales.length === 0) return <p className="tenue">No hay con quién intercambiar.</p>;

  const alternar = (lista: number[], set: (l: number[]) => void, i: number) => set(lista.includes(i) ? lista.filter((x) => x !== i) : [...lista, i]);
  const misTransferibles = COMPRABLES.filter((i) => sePuedeIntercambiar(G, yo, i));
  const suyas = COMPRABLES.filter((i) => sePuedeIntercambiar(G, para, i));
  const maxDa = Math.max(0, G.jugadores[yo].dinero);
  const maxPide = Math.max(0, G.jugadores[para]?.dinero ?? 0);
  const misLibres = G.jugadores[yo].cartasLibre.length;
  const susLibres = G.jugadores[para]?.cartasLibre.length ?? 0;
  const vacio = da.length + pide.length + plataDa + plataPide + libresDa + libresPide === 0;
  const limitar = (v: string, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));

  const enviar = () => {
    m.proponerIntercambio({ para, da, plataDa, libresDa, pide, plataPide, libresPide });
    onCerrar();
  };
  const etiqueta = (i: number) => CASILLAS[i].nombre + (G.props[i].hipotecada ? ' (hip.)' : '');

  return (
    <div className="mg-form">
      <h3>🤝 Proponer intercambio</h3>
      <label className="campo">
        <span>Con</span>
        <select value={para} onChange={(e) => setPara(e.target.value)}>
          {rivales.map((p) => (
            <option key={p} value={p}>
              {nombre(p)}
            </option>
          ))}
        </select>
      </label>
      <div className="mg-lados">
        <div>
          <strong>Vos das</strong>
          {misTransferibles.length === 0 && <p className="tenue chico">Sin propiedades para dar.</p>}
          {misTransferibles.map((i) => (
            <label key={i} className="mg-check">
              <input type="checkbox" checked={da.includes(i)} onChange={() => alternar(da, setDa, i)} /> {etiqueta(i)}
            </label>
          ))}
          <label className="mg-check">
            $ <input type="number" min={0} max={maxDa} value={plataDa} onChange={(e) => setPlataDa(limitar(e.target.value, maxDa))} />
          </label>
          {misLibres > 0 && (
            <label className="mg-check">
              🎟️ <input type="number" min={0} max={misLibres} value={libresDa} onChange={(e) => setLibresDa(limitar(e.target.value, misLibres))} />
            </label>
          )}
        </div>
        <div>
          <strong>Pedís</strong>
          {suyas.length === 0 && <p className="tenue chico">No tiene propiedades para dar.</p>}
          {suyas.map((i) => (
            <label key={i} className="mg-check">
              <input type="checkbox" checked={pide.includes(i)} onChange={() => alternar(pide, setPide, i)} /> {etiqueta(i)}
            </label>
          ))}
          <label className="mg-check">
            $ <input type="number" min={0} max={maxPide} value={plataPide} onChange={(e) => setPlataPide(limitar(e.target.value, maxPide))} />
          </label>
          {susLibres > 0 && (
            <label className="mg-check">
              🎟️ <input type="number" min={0} max={susLibres} value={libresPide} onChange={(e) => setLibresPide(limitar(e.target.value, susLibres))} />
            </label>
          )}
        </div>
      </div>
      <p className="tenue chico">Las propiedades de un grupo con casas no se pueden intercambiar: primero hay que vender las casas.</p>
      <div className="mg-acciones izq">
        <button className="boton primario" disabled={vacio} onClick={enviar}>
          Enviar propuesta
        </button>
        <button className="boton" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
