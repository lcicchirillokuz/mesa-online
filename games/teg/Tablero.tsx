import { useEffect, useMemo, useState } from 'react';
import type { BoardProps } from 'boardgame.io/react';
import { CONTINENTES, FRONTERAS, IDS_PAISES, NOMBRE_SIMBOLO, PAISES, sonLimitrofes, type ContinenteId } from './datos';
import { ALTO_MAPA, ANCHO_MAPA, COLOR_CONTINENTE, CONEXIONES_VUELTA, ETIQUETA_CONTINENTE, NOMBRE_ARRIBA, POSICIONES } from './mapa';
import { PAISES_OBJETIVO_COMUN, buscarCanje, esCanjeValido, infoColor, paisesDe, valorCanje, type EstadoTEG } from './reglas';
import { disponiblesParaReagrupar } from './juego';
import './tablero.css';

const NOMBRE_ETAPA: Record<EstadoTEG['etapa'], string> = {
  colocacion: 'Colocación inicial',
  incorporar: 'Incorporar ejércitos',
  atacar: 'Ataque',
  reagrupar: 'Reagrupar',
};

const ICONO_SIMBOLO: Record<string, string> = { galeon: '⛵', canon: '💣', globo: '🎈', comodin: '⭐' };

function hexagono(cx: number, cy: number, r: number) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

export default function TableroConquista({ G, ctx, moves, playerID, matchData }: BoardProps<EstadoTEG>) {
  const yo = playerID ?? '';
  const miTurno = ctx.currentPlayer === yo && !ctx.gameover && !G.jugadores[yo]?.abandono;
  const nombre = (p: string) => matchData?.find((m) => String(m.id) === p)?.name ?? `Jugador ${Number(p) + 1}`;
  const color = (p: string) => infoColor(G.jugadores[p].color);

  const [origen, setOrigen] = useState<string | null>(null);
  const [destino, setDestino] = useState<string | null>(null);
  const [cantidad, setCantidad] = useState(1);
  const [paso, setPaso] = useState<1 | 5 | 0>(1); // 0 = todos
  const [elegidas, setElegidas] = useState<number[]>([]);

  // Limpiar la selección cuando cambia la etapa o el turno.
  useEffect(() => {
    setOrigen(null);
    setDestino(null);
    setElegidas([]);
  }, [G.etapa, ctx.currentPlayer, ctx.turn]);

  const misCartas = G.jugadores[yo]?.cartas ?? [];
  // Si cambian las cartas (canje), se limpia la elección.
  useEffect(() => setElegidas([]), [misCartas.length]);

  // ----------------------------------------------------------- acciones del mapa
  const puedeSerOrigenAtaque = (id: string) =>
    G.paises[id].dueno === yo && G.paises[id].ejercitos >= 2 && PAISES[id].limitrofes.some((v) => G.paises[v].dueno !== yo);
  const objetivosAtaque = useMemo(
    () => (origen && G.etapa === 'atacar' ? PAISES[origen].limitrofes.filter((v) => G.paises[v].dueno !== yo) : []),
    [origen, G, yo],
  );
  const destinosReagrupe = useMemo(
    () => (origen && G.etapa === 'reagrupar' ? PAISES[origen].limitrofes.filter((v) => G.paises[v].dueno === yo) : []),
    [origen, G, yo],
  );

  const clickPais = (id: string) => {
    if (!miTurno) return;
    const mio = G.paises[id].dueno === yo;
    if (G.etapa === 'colocacion' || G.etapa === 'incorporar') {
      if (!mio || G.porColocar <= 0) return;
      const n = paso === 0 ? G.porColocar : Math.min(paso, G.porColocar);
      moves.colocar(id, n);
      return;
    }
    if (G.etapa === 'atacar') {
      if (mio) {
        setOrigen(puedeSerOrigenAtaque(id) ? id : null);
        setDestino(null);
      } else if (origen && sonLimitrofes(origen, id) && G.paises[origen].ejercitos >= 2) {
        setDestino(id);
        moves.atacar(origen, id);
      }
      return;
    }
    if (G.etapa === 'reagrupar') {
      if (!mio) return;
      if (origen && origen !== id && sonLimitrofes(origen, id)) {
        setDestino(id);
        setCantidad(1);
      } else {
        setOrigen(disponiblesParaReagrupar(G, id) > 0 ? id : null);
        setDestino(null);
        setCantidad(1);
      }
    }
  };

  // Si el origen de ataque ya no sirve (perdió ejércitos), lo soltamos.
  useEffect(() => {
    if (G.etapa === 'atacar' && origen && !puedeSerOrigenAtaque(origen)) setOrigen(null);
  }, [G]);

  const dispReagrupe = origen ? disponiblesParaReagrupar(G, origen) : 0;

  // ----------------------------------------------------------- canje
  const canjeElegidoValido = elegidas.length === 3 && esCanjeValido(elegidas.map((i) => misCartas[i].simbolo));
  const hayCanje = !!buscarCanje(misCartas);
  const proximoCanje = valorCanje((G.jugadores[yo]?.canjes ?? 0) + 1);
  const alternarCarta = (i: number) =>
    setElegidas((e) => (e.includes(i) ? e.filter((x) => x !== i) : e.length < 3 ? [...e, i] : e));

  // ----------------------------------------------------------- ayuda contextual
  let ayuda = '';
  if (ctx.gameover) ayuda = 'La partida terminó.';
  else if (!miTurno) ayuda = `Esperá tu turno. Ahora juega ${nombre(ctx.currentPlayer)}.`;
  else if (G.etapa === 'colocacion' || G.etapa === 'incorporar')
    ayuda = G.porColocar > 0 ? `Tocá tus países para poner ejércitos (te quedan ${G.porColocar}).` : hayCanje ? 'Podés canjear tarjetas o pasar al ataque.' : '';
  else if (G.etapa === 'atacar')
    ayuda = !origen ? 'Elegí un país tuyo con 2 o más ejércitos para atacar desde ahí.' : `Atacás desde ${PAISES[origen].nombre}: tocá un país enemigo limítrofe (marcado).`;
  else if (G.etapa === 'reagrupar')
    ayuda = !origen
      ? 'Podés mover ejércitos entre países tuyos limítrofes. Elegí el país de origen, o terminá el turno.'
      : !destino
        ? `Elegí a qué país limítrofe tuyo mover desde ${PAISES[origen].nombre}.`
        : '';

  const ultimo = G.ultimoAtaque;

  return (
    <div className="teg">
      <div className="teg-mapa">
        <svg viewBox={`0 0 ${ANCHO_MAPA} ${ALTO_MAPA}`} role="img" aria-label="Mapa del mundo">
          <defs>
            <filter id="brillo" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect width={ANCHO_MAPA} height={ALTO_MAPA} className="mar" rx="14" />
          {/* manchas de continentes */}
          {(Object.keys(CONTINENTES) as ContinenteId[]).map((c) => (
            <g key={c} opacity={0.55} fill={COLOR_CONTINENTE[c]}>
              {IDS_PAISES.filter((id) => PAISES[id].continente === c).map((id) => (
                <circle key={id} cx={POSICIONES[id][0]} cy={POSICIONES[id][1]} r={44} />
              ))}
            </g>
          ))}
          {(Object.keys(CONTINENTES) as ContinenteId[]).map((c) => (
            <text key={c} x={ETIQUETA_CONTINENTE[c][0]} y={ETIQUETA_CONTINENTE[c][1]} className="etiqueta-continente">
              {CONTINENTES[c].nombre} · +{CONTINENTES[c].bonus}
            </text>
          ))}
          {/* fronteras */}
          {FRONTERAS.map(([a, b, extra]) => {
            const esVuelta = CONEXIONES_VUELTA.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
            const [x1, y1] = POSICIONES[a];
            const [x2, y2] = POSICIONES[b];
            const cls = 'frontera' + (extra?.mar ? ' maritima' : '');
            if (esVuelta) {
              const [izq, der] = x1 < x2 ? [POSICIONES[a], POSICIONES[b]] : [POSICIONES[b], POSICIONES[a]];
              const ym = (izq[1] + der[1]) / 2;
              return (
                <g key={a + b}>
                  <line x1={izq[0]} y1={izq[1]} x2={0} y2={ym} className={cls} />
                  <line x1={der[0]} y1={der[1]} x2={ANCHO_MAPA} y2={ym} className={cls} />
                </g>
              );
            }
            return <line key={a + b} x1={x1} y1={y1} x2={x2} y2={y2} className={cls} />;
          })}
          {/* países */}
          {IDS_PAISES.map((id) => {
            const [x, y] = POSICIONES[id];
            const p = G.paises[id];
            const col = color(p.dueno);
            const sel = id === origen || id === destino;
            const marcado = objetivosAtaque.includes(id) || destinosReagrupe.includes(id);
            const ultimoAfectado = ultimo && (ultimo.desde === id || ultimo.hacia === id);
            return (
              <g
                key={id}
                className={'pais' + (miTurno ? ' activo' : '') + (sel ? ' seleccionado' : '') + (marcado ? ' marcado' : '')}
                onClick={() => clickPais(id)}
              >
                <title>
                  {PAISES[id].nombre} ({CONTINENTES[PAISES[id].continente].nombre}) — {nombre(p.dueno)}, {p.ejercitos} ejército(s)
                </title>
                {marcado && <circle cx={x} cy={y} r={31} className="anillo" />}
                <polygon
                  points={hexagono(x, y, 25)}
                  fill={col.hex}
                  className={'hex' + (ultimoAfectado ? ' ultimo' : '')}
                  filter={sel ? 'url(#brillo)' : undefined}
                />
                <text x={x} y={y + 6} className="ejercitos" fill={col.texto}>
                  {p.ejercitos}
                </text>
                <text x={x} y={NOMBRE_ARRIBA.has(id) ? y - 30 : y + 38} className="nombre-pais">
                  {PAISES[id].nombre}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <aside className="teg-panel">
        <section className="bloque turno">
          <div>
            <span className="punto" style={{ background: color(ctx.currentPlayer).hex }} />
            <strong>{miTurno ? 'Tu turno' : `Turno de ${nombre(ctx.currentPlayer)}`}</strong>
          </div>
          <div className="etapa">{NOMBRE_ETAPA[G.etapa]}</div>
          {(G.etapa === 'colocacion' || G.etapa === 'incorporar') && <div className="grande">Ejércitos para poner: {G.porColocar}</div>}
          {ayuda && <p className="ayuda">{ayuda}</p>}

          {miTurno && (G.etapa === 'colocacion' || G.etapa === 'incorporar') && G.porColocar > 0 && (
            <div className="fila">
              <span>Poner de a:</span>
              {([1, 5, 0] as const).map((n) => (
                <button key={n} className={'boton chico' + (paso === n ? ' primario' : '')} onClick={() => setPaso(n)}>
                  {n === 0 ? 'Todos' : n}
                </button>
              ))}
            </div>
          )}
          {miTurno && G.etapa === 'incorporar' && G.porColocar === 0 && (
            <button className="boton primario" onClick={() => moves.terminarIncorporacion()}>
              Pasar al ataque
            </button>
          )}
          {miTurno && G.etapa === 'atacar' && (
            <div className="acciones">
              {G.conquista && (
                <div className="fila">
                  <span>¿Pasar más ejércitos a {PAISES[G.conquista.hacia].nombre}?</span>
                  {Array.from({ length: G.conquista.maxExtra }, (_, i) => i + 1).map((n) => (
                    <button key={n} className="boton chico primario" onClick={() => moves.moverTrasConquista(n)}>
                      +{n}
                    </button>
                  ))}
                </div>
              )}
              {origen && destino && G.paises[destino].dueno !== yo && G.paises[origen].ejercitos >= 2 && (
                <button className="boton" onClick={() => moves.atacar(origen, destino)}>
                  Atacar de nuevo {PAISES[destino].nombre}
                </button>
              )}
              <button className="boton primario" onClick={() => moves.terminarAtaque()}>
                Terminar ataques → reagrupar
              </button>
              <button className="boton secundario" onClick={() => moves.terminarTurno()}>
                Terminar turno
              </button>
            </div>
          )}
          {miTurno && G.etapa === 'reagrupar' && (
            <div className="acciones">
              {origen && destino && dispReagrupe > 0 && (
                <div className="fila">
                  <span>
                    Mover de {PAISES[origen].nombre} a {PAISES[destino].nombre}:
                  </span>
                  <button className="boton chico" onClick={() => setCantidad(Math.max(1, cantidad - 1))}>
                    −
                  </button>
                  <strong>{Math.min(cantidad, dispReagrupe)}</strong>
                  <button className="boton chico" onClick={() => setCantidad(Math.min(dispReagrupe, cantidad + 1))}>
                    +
                  </button>
                  <button className="boton chico" onClick={() => setCantidad(dispReagrupe)}>
                    máx ({dispReagrupe})
                  </button>
                  <button
                    className="boton chico primario"
                    onClick={() => {
                      moves.reagrupar(origen, destino, Math.min(cantidad, dispReagrupe));
                      setOrigen(null);
                      setDestino(null);
                    }}
                  >
                    Mover
                  </button>
                </div>
              )}
              <button className="boton primario" onClick={() => moves.terminarTurno()}>
                Terminar turno
              </button>
            </div>
          )}
        </section>

        {ultimo && <Dados ataque={ultimo} nombrePais={(id) => PAISES[id].nombre} colorA={color(ultimo.atacante).hex} colorD={color(ultimo.defensor).hex} />}

        <section className="bloque">
          <h3>Tu objetivo secreto</h3>
          <p>{G.jugadores[yo]?.objetivo?.descripcion ?? '—'}</p>
          {G.jugadores[yo]?.objetivo?.tipo === 'destruir' && (
            <p className="tenue">Si a ese ejército lo elimina otro jugador, te queda el objetivo común.</p>
          )}
          <p className="tenue">Objetivo común: ocupar {PAISES_OBJETIVO_COMUN} países.</p>
        </section>

        <section className="bloque">
          <h3>
            Tus tarjetas ({misCartas.length}) <span className="tenue">· próximo canje: {proximoCanje}</span>
          </h3>
          {misCartas.length === 0 && <p className="tenue">Ganás una tarjeta al terminar un turno en el que conquistaste algún país.</p>}
          <div className="cartas">
            {misCartas.map((k, i) => (
              <button key={k.pais + i} className={'carta' + (elegidas.includes(i) ? ' elegida' : '')} onClick={() => alternarCarta(i)}>
                <span className="icono">{ICONO_SIMBOLO[k.simbolo]}</span>
                <span>{PAISES[k.pais].nombre}</span>
                <small>{NOMBRE_SIMBOLO[k.simbolo]}</small>
              </button>
            ))}
          </div>
          {misCartas.length >= 3 && (
            <button
              className="boton primario"
              disabled={!miTurno || G.etapa !== 'incorporar' || !canjeElegidoValido}
              onClick={() => moves.canjear(elegidas)}
              title="3 del mismo símbolo o 3 distintos; el comodín vale por cualquiera"
            >
              Canjear 3 tarjetas (+{proximoCanje})
            </button>
          )}
          {misCartas.length >= 3 && <p className="tenue">Elegí 3 iguales o 3 distintas (⭐ = comodín). Se canjea al incorporar.</p>}
        </section>

        <section className="bloque">
          <h3>Jugadores</h3>
          <ul className="jugadores">
            {ctx.playOrder.map((p) => {
              const j = G.jugadores[p];
              const mios = paisesDe(G, p);
              const ej = mios.reduce((s, id) => s + G.paises[id].ejercitos, 0);
              return (
                <li key={p} className={(j.eliminado || j.abandono ? 'fuera' : '') + (p === ctx.currentPlayer ? ' actual' : '')}>
                  <span className="punto" style={{ background: color(p).hex }} />
                  <span className="nombre">
                    {nombre(p)}
                    {p === yo && ' (vos)'}
                  </span>
                  <span className="datos">
                    {j.eliminado ? 'eliminado' : j.abandono ? 'abandonó' : `${mios.length} países · ${ej} ej. · ${j.cantidadCartas} tarj.`}
                  </span>
                  {ctx.gameover && j.objetivo && <small className="obj">{j.objetivo.descripcion}</small>}
                </li>
              );
            })}
          </ul>
          <p className="tenue">Mazo: {G.cantidadMazo} tarjetas</p>
        </section>

        <section className="bloque">
          <h3>Registro</h3>
          <ul className="log">
            {[...G.log].reverse().slice(0, 40).map((l) => (
              <li key={l.n}>{l.texto}</li>
            ))}
          </ul>
        </section>
      </aside>
    </div>
  );
}

const PUNTOS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function Dado({ valor, color }: { valor: number; color: string }) {
  return (
    <span className="dado" style={{ borderColor: color }}>
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} style={{ visibility: PUNTOS[valor]?.includes(i) ? 'visible' : 'hidden' }} />
      ))}
    </span>
  );
}

function Dados({
  ataque,
  nombrePais,
  colorA,
  colorD,
}: {
  ataque: NonNullable<EstadoTEG['ultimoAtaque']>;
  nombrePais: (id: string) => string;
  colorA: string;
  colorD: string;
}) {
  const [girando, setGirando] = useState(false);
  const [falsos, setFalsos] = useState<number[]>([]);
  useEffect(() => {
    setGirando(true);
    const t = setInterval(() => setFalsos(Array.from({ length: 6 }, () => 1 + Math.floor(Math.random() * 6))), 80);
    const fin = setTimeout(() => {
      clearInterval(t);
      setGirando(false);
    }, 650);
    return () => {
      clearInterval(t);
      clearTimeout(fin);
    };
  }, [ataque.id]);
  const valorA = (i: number) => (girando ? falsos[i] ?? 1 : ataque.dadosAtaque[i]);
  const valorD = (i: number) => (girando ? falsos[i + 3] ?? 1 : ataque.dadosDefensa[i]);
  return (
    <section className={'bloque dados' + (girando ? ' girando' : '')}>
      <h3>
        Último ataque: {nombrePais(ataque.desde)} → {nombrePais(ataque.hacia)}
      </h3>
      <div className="fila-dados">
        <span className="rol">Ataca</span>
        {ataque.dadosAtaque.map((_, i) => (
          <Dado key={i} valor={valorA(i)} color={colorA} />
        ))}
      </div>
      <div className="fila-dados">
        <span className="rol">Defiende</span>
        {ataque.dadosDefensa.map((_, i) => (
          <Dado key={i} valor={valorD(i)} color={colorD} />
        ))}
      </div>
      {!girando && (
        <p>
          Atacante pierde {ataque.perdidasAtaque}, defensor pierde {ataque.perdidasDefensa}.
          {ataque.conquistado && <strong> ¡País conquistado!</strong>}
        </p>
      )}
    </section>
  );
}
