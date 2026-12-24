import { useEffect, useMemo, useState } from 'react';
import type { BoardProps } from 'boardgame.io/react';
import {
  ALQUILER_ESTACION,
  CASILLAS,
  COLORES_JUGADOR,
  COLOR_GRUPO,
  COMPRABLES,
  MULTA_CARCEL,
  precioDe,
  type Grupo,
} from './datos';
import {
  alquiler,
  costoDeshipotecar,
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
import './tablero.css';

/** Fila y columna (1 a 11) de cada casilla en la grilla del tablero. */
function lugar(i: number): { fila: number; col: number; lado: 'abajo' | 'izq' | 'arriba' | 'der' | 'esquina' } {
  if (i % 10 === 0) {
    const esquinas = [
      { fila: 11, col: 11 },
      { fila: 11, col: 1 },
      { fila: 1, col: 1 },
      { fila: 1, col: 11 },
    ];
    return { ...esquinas[i / 10], lado: 'esquina' };
  }
  if (i < 10) return { fila: 11, col: 11 - i, lado: 'abajo' };
  if (i < 20) return { fila: 11 - (i - 10), col: 1, lado: 'izq' };
  if (i < 30) return { fila: 1, col: 1 + (i - 20), lado: 'arriba' };
  return { fila: 1 + (i - 30), col: 11, lado: 'der' };
}

const ICONO: Partial<Record<string, string>> = {
  salida: '➜',
  estacion: '🚆',
  servicio: '💡',
  impuesto: '💸',
  suerte: '?',
  comunidad: '📦',
  carcel: '🔒',
  descanso: '☕',
  irCarcel: '👮',
};

const PUNTOS = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const plata = (n: number) => `$${n.toLocaleString('es-AR')}`;

export default function TableroMagnate({ G, ctx, moves, playerID, matchData }: BoardProps<EstadoMagnate>) {
  const [elegida, setElegida] = useState<number | null>(null);
  const [intercambio, setIntercambio] = useState(false);
  const yo = playerID ?? '';
  const mio = G.jugadores[yo];
  const miTurno = ctx.currentPlayer === yo && !ctx.gameover;
  const actual = G.jugadores[ctx.currentPlayer];

  const colorDe = (p: string) => COLORES_JUGADOR.find((c) => c.id === G.jugadores[p]?.color)?.hex ?? '#999';
  const nombre = (p: string) => matchData?.find((m) => String(m.id) === p)?.name ?? `Jugador ${Number(p) + 1}`;

  // fichas por casilla
  const fichas = useMemo(() => {
    const r: Record<number, string[]> = {};
    for (const [p, j] of Object.entries(G.jugadores)) if (estaActivo(j)) (r[j.pos] ??= []).push(p);
    return r;
  }, [G.jugadores]);

  const estadoTexto = () => {
    if (ctx.gameover) return 'Partida terminada.';
    if (!miTurno) return `Le toca a ${nombre(ctx.currentPlayer)}.`;
    switch (G.etapa) {
      case 'tirar':
        return mio.enCarcel ? `Estás en la cárcel (intento ${mio.intentosCarcel + 1} de 3).` : G.dados ? '¡Dobles! Tirá de nuevo.' : 'Te toca: tirá los dados.';
      case 'comprar':
        return `Caíste en ${CASILLAS[mio.pos].nombre}. ¿La comprás por ${plata(precioDe(mio.pos))}?`;
      case 'fin':
        return 'Podés construir, hipotecar o intercambiar. Después terminá el turno.';
      case 'deuda':
        return `Debés ${plata(-mio.dinero)}. Vendé casas o hipotecá para cubrirlo, o declarate en quiebra.`;
    }
  };

  return (
    <div className="magnate">
      <div className="mg-tablero">
        {CASILLAS.map((c, i) => {
          const { fila, col, lado } = lugar(i);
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

        <div className="mg-centro">
          <h2 className="mg-logo">MAGNATE</h2>
          <p className="mg-ronda">
            Ronda {Math.min(G.ronda, G.rondaMax)} de {G.rondaMax}
          </p>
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
          <p className={'mg-estado' + (miTurno ? ' mio' : '')}>{estadoTexto()}</p>

          {G.ultimaTarjeta && (
            <div className={'mg-tarjeta ' + G.ultimaTarjeta.mazo}>
              <strong>{G.ultimaTarjeta.mazo === 'suerte' ? 'Suerte' : 'Caja Comunitaria'}</strong>
              <span>{G.ultimaTarjeta.texto}</span>
            </div>
          )}

          {miTurno && (
            <div className="mg-acciones">
              {G.etapa === 'tirar' && (
                <>
                  <button className="boton primario" onClick={() => moves.tirarDados()}>
                    🎲 Tirar dados
                  </button>
                  {mio.enCarcel && (
                    <button className="boton" disabled={mio.dinero < MULTA_CARCEL} onClick={() => moves.pagarCarcel()}>
                      Pagar {plata(MULTA_CARCEL)} y salir
                    </button>
                  )}
                  {mio.enCarcel && mio.cartasLibre.length > 0 && (
                    <button className="boton" onClick={() => moves.usarTarjetaLibre()}>
                      Usar tarjeta "Salís libre"
                    </button>
                  )}
                </>
              )}
              {G.etapa === 'comprar' && (
                <>
                  <button className="boton primario" disabled={mio.dinero < precioDe(mio.pos)} onClick={() => moves.comprar()}>
                    Comprar por {plata(precioDe(mio.pos))}
                  </button>
                  <button className="boton" onClick={() => moves.noComprar()}>
                    No comprar
                  </button>
                </>
              )}
              {G.etapa === 'fin' && (
                <button className="boton primario" onClick={() => moves.terminarTurno()}>
                  Terminar turno
                </button>
              )}
              {G.etapa === 'deuda' && (
                <button
                  className="boton peligro"
                  onClick={() => window.confirm('¿Seguro? Quedás fuera de la partida.') && moves.declararQuiebra()}
                >
                  Declararme en quiebra
                </button>
              )}
            </div>
          )}

          <ol className="mg-log">
            {G.log.slice(-6).reverse().map((l) => (
              <li key={l.n}>{l.texto}</li>
            ))}
          </ol>
        </div>
      </div>

      <aside className="mg-panel">
        <section className="mg-caja">
          <h3>Jugadores</h3>
          <ul className="mg-jugadores">
            {ctx.playOrder.map((p) => {
              const j = G.jugadores[p];
              return (
                <li key={p} className={(p === ctx.currentPlayer ? 'turno ' : '') + (!estaActivo(j) ? 'fuera' : '')}>
                  <i style={{ background: colorDe(p) }} />
                  <span className="n">
                    {nombre(p)}
                    {p === yo && ' (vos)'}
                  </span>
                  <span className="d">
                    {j.quebrado ? 'En quiebra' : j.abandono ? 'Abandonó' : plata(j.dinero)}
                    {j.enCarcel && ' 🔒'}
                    {j.cartasLibre.length > 0 && ' 🎟️'}
                  </span>
                  {estaActivo(j) && <small className="tenue">Patrimonio {plata(patrimonio(G, p))}</small>}
                </li>
              );
            })}
          </ul>
        </section>

        <OfertaPendiente G={G} yo={yo} nombre={nombre} moves={moves} />

        {elegida !== null && <DetalleCasilla G={G} pos={elegida} nombre={nombre} />}

        {mio && estaActivo(mio) && (
          <MisPropiedades G={G} yo={yo} miTurno={miTurno} moves={moves} />
        )}

        {miTurno && G.etapa !== 'comprar' && !G.oferta && (
          <section className="mg-caja">
            {intercambio ? (
              <FormIntercambio G={G} yo={yo} orden={ctx.playOrder} nombre={nombre} onCerrar={() => setIntercambio(false)} moves={moves} />
            ) : (
              <button className="boton" onClick={() => setIntercambio(true)}>
                🤝 Proponer intercambio
              </button>
            )}
          </section>
        )}
      </aside>
    </div>
  );
}

function DetalleCasilla({ G, pos, nombre }: { G: EstadoMagnate; pos: number; nombre: (p: string) => string }) {
  const c = CASILLAS[pos];
  const e = G.props[pos];
  return (
    <section className="mg-caja mg-detalle">
      <h3>
        {c.tipo === 'propiedad' && <span className="mg-punto" style={{ background: COLOR_GRUPO[c.grupo] }} />}
        {c.nombre}
      </h3>
      {e ? (
        <>
          <p>
            Precio {plata(precioDe(pos))} · {e.dueno === null ? 'Libre' : `Dueño: ${nombre(e.dueno)}`}
            {e.hipotecada && ' · Hipotecada'}
          </p>
          {c.tipo === 'propiedad' && (
            <table className="mg-tabla">
              <tbody>
                {['Sin casas', '1 casa', '2 casas', '3 casas', '4 casas', 'Hotel'].map((t, k) => (
                  <tr key={t} className={e.dueno !== null && e.casas === k ? 'actual' : ''}>
                    <td>{t}</td>
                    <td>{plata(c.alquileres[k])}</td>
                  </tr>
                ))}
                <tr>
                  <td>Cada casa</td>
                  <td>{plata(c.precioCasa)}</td>
                </tr>
              </tbody>
            </table>
          )}
          {c.tipo === 'estacion' && <p className="tenue">Alquiler con 1, 2, 3 o 4 estaciones: {ALQUILER_ESTACION.slice(1).map(plata).join(', ')}.</p>}
          {c.tipo === 'servicio' && <p className="tenue">Alquiler: 4 veces los dados con un servicio, 10 veces con los dos.</p>}
          {e.dueno !== null && !e.hipotecada && c.tipo !== 'servicio' && <p>Hoy cobra {plata(alquiler(G, pos, 7))}.</p>}
          <p className="tenue">Hipoteca {plata(valorHipoteca(pos))}.</p>
        </>
      ) : (
        <p className="tenue">
          {c.tipo === 'impuesto' && `Pagás ${plata(c.monto)}.`}
          {c.tipo === 'salida' && 'Cobrás $200 cada vez que pasás.'}
          {c.tipo === 'carcel' && 'Si solo estás de visita, no pasa nada.'}
          {c.tipo === 'irCarcel' && 'Vas directo a la cárcel.'}
          {c.tipo === 'descanso' && 'No pasa nada: descansá.'}
          {(c.tipo === 'suerte' || c.tipo === 'comunidad') && 'Sacás una tarjeta.'}
        </p>
      )}
    </section>
  );
}

function MisPropiedades({ G, yo, miTurno, moves }: { G: EstadoMagnate; yo: string; miTurno: boolean; moves: any }) {
  const mias = COMPRABLES.filter((i) => G.props[i].dueno === yo);
  const administrar = miTurno && G.etapa !== 'comprar';
  return (
    <section className="mg-caja">
      <h3>Tus propiedades ({mias.length})</h3>
      {mias.length === 0 && <p className="tenue">Todavía no compraste nada.</p>}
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
                  {c.tipo === 'propiedad' && G.etapa !== 'deuda' && puedeConstruir(G, yo, i) && (
                    <button className="boton chico" title={`Construir (${plata(c.precioCasa)})`} onClick={() => moves.construir(i)}>
                      +🏠
                    </button>
                  )}
                  {puedeVender(G, yo, i) && (
                    <button className="boton chico" title="Vender una casa (mitad de precio)" onClick={() => moves.venderCasa(i)}>
                      −🏠
                    </button>
                  )}
                  {puedeHipotecar(G, yo, i) && (
                    <button className="boton chico" title={`Hipotecar (+${plata(valorHipoteca(i))})`} onClick={() => moves.hipotecar(i)}>
                      Hipotecar
                    </button>
                  )}
                  {G.etapa !== 'deuda' && puedeDeshipotecar(G, yo, i) && (
                    <button className="boton chico" title={`Levantar hipoteca (${plata(costoDeshipotecar(i))})`} onClick={() => moves.deshipotecar(i)}>
                      Levantar
                    </button>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {mias.some((i) => CASILLAS[i].tipo === 'propiedad') && (
        <p className="tenue chico">Para construir necesitás todo el grupo de color sin hipotecas, y se construye parejo.</p>
      )}
    </section>
  );
}

function OfertaPendiente({ G, yo, nombre, moves }: { G: EstadoMagnate; yo: string; nombre: (p: string) => string; moves: any }) {
  const o = G.oferta;
  if (!o || (o.de !== yo && o.para !== yo)) return null;
  const lado = (pos: number[], n: number) => [...pos.map((i) => CASILLAS[i].nombre), ...(n > 0 ? [plata(n)] : [])].join(', ') || 'nada';
  return (
    <section className="mg-caja mg-oferta">
      <h3>🤝 Intercambio</h3>
      <p>
        <strong>{o.de === yo ? 'Vos das' : `${nombre(o.de)} da`}:</strong> {lado(o.da, o.plataDa)}
      </p>
      <p>
        <strong>{o.de === yo ? `Pedís a ${nombre(o.para)}` : 'Te pide'}:</strong> {lado(o.pide, o.plataPide)}
      </p>
      {o.para === yo ? (
        <div className="mg-acciones">
          <button className="boton primario" onClick={() => moves.responderIntercambio(true)}>
            Aceptar
          </button>
          <button className="boton" onClick={() => moves.responderIntercambio(false)}>
            Rechazar
          </button>
        </div>
      ) : (
        <>
          <p className="tenue">Esperando respuesta…</p>
          <button className="boton chico" onClick={() => moves.cancelarIntercambio()}>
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
  moves,
}: {
  G: EstadoMagnate;
  yo: string;
  orden: string[];
  nombre: (p: string) => string;
  onCerrar: () => void;
  moves: any;
}) {
  const rivales = orden.filter((p) => p !== yo && estaActivo(G.jugadores[p]));
  const [para, setPara] = useState(rivales[0] ?? '');
  const [da, setDa] = useState<number[]>([]);
  const [pide, setPide] = useState<number[]>([]);
  const [plataDa, setPlataDa] = useState(0);
  const [plataPide, setPlataPide] = useState(0);
  useEffect(() => setPide([]), [para]);

  const alternar = (lista: number[], set: (l: number[]) => void, i: number) =>
    set(lista.includes(i) ? lista.filter((x) => x !== i) : [...lista, i]);
  const misTransferibles = COMPRABLES.filter((i) => sePuedeIntercambiar(G, yo, i));
  const suyas = COMPRABLES.filter((i) => sePuedeIntercambiar(G, para, i));
  const maxDa = Math.max(0, G.jugadores[yo].dinero);
  const maxPide = Math.max(0, G.jugadores[para]?.dinero ?? 0);
  const vacio = da.length + pide.length + plataDa + plataPide === 0;

  if (rivales.length === 0) return <p className="tenue">No hay con quién intercambiar.</p>;

  const enviar = () => {
    moves.proponerIntercambio({ para, da, plataDa, pide, plataPide });
    onCerrar();
  };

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
              <input type="checkbox" checked={da.includes(i)} onChange={() => alternar(da, setDa, i)} /> {CASILLAS[i].nombre}
            </label>
          ))}
          <label className="mg-check">
            $ <input type="number" min={0} max={maxDa} value={plataDa} onChange={(e) => setPlataDa(Math.max(0, Math.min(maxDa, Math.floor(Number(e.target.value) || 0))))} />
          </label>
        </div>
        <div>
          <strong>Pedís</strong>
          {suyas.length === 0 && <p className="tenue chico">No tiene propiedades para dar.</p>}
          {suyas.map((i) => (
            <label key={i} className="mg-check">
              <input type="checkbox" checked={pide.includes(i)} onChange={() => alternar(pide, setPide, i)} /> {CASILLAS[i].nombre}
            </label>
          ))}
          <label className="mg-check">
            $ <input type="number" min={0} max={maxPide} value={plataPide} onChange={(e) => setPlataPide(Math.max(0, Math.min(maxPide, Math.floor(Number(e.target.value) || 0))))} />
          </label>
        </div>
      </div>
      <p className="tenue chico">Las propiedades con casas en su grupo no se pueden intercambiar.</p>
      <div className="mg-acciones">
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

