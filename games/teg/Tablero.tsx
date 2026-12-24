import { useEffect, useMemo, useState } from 'react';
import type { BoardProps } from 'boardgame.io/react';
import { CONTINENTES, IDS_PAISES, NOMBRE_SIMBOLO, PAISES, sonLimitrofes } from './datos';
import { COLOR_CONTINENTE } from './mapa';
import Mapa from './MapaMundo';
import { PAISES_OBJETIVO_COMUN, buscarCanje, esCanjeValido, infoColor, paisesDe, valorCanje, type EstadoTEG } from './reglas';
import { disponiblesParaReagrupar } from './juego';
import { Icono } from '../../src/client/Iconos';
import './tablero.css';

const NOMBRE_ETAPA: Record<EstadoTEG['etapa'], string> = {
  colocacion: 'Colocación inicial',
  incorporar: 'Incorporar ejércitos',
  atacar: 'Ataque',
  reagrupar: 'Reagrupar',
};


const PASOS: Array<{ id: EstadoTEG['etapa']; nombre: string; icono: string }> = [
  { id: 'incorporar', nombre: 'Incorporar', icono: 'escudo' },
  { id: 'atacar', nombre: 'Atacar', icono: 'espadas' },
  { id: 'reagrupar', nombre: 'Reagrupar', icono: 'flechas' },
];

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

  // Qué países se pueden tocar ahora (el resto se ve apagado)
  const validos = useMemo(() => {
    if (!miTurno) return null;
    const mios = IDS_PAISES.filter((id) => G.paises[id].dueno === yo);
    if (G.etapa === 'colocacion' || G.etapa === 'incorporar') return G.porColocar > 0 ? new Set(mios) : null;
    if (G.etapa === 'atacar') return new Set([...mios.filter(puedeSerOrigenAtaque), ...objetivosAtaque]);
    if (G.etapa === 'reagrupar') return new Set([...mios.filter((id) => disponiblesParaReagrupar(G, id) > 0), ...destinosReagrupe]);
    return null;
  }, [G, yo, miTurno, objetivosAtaque, destinosReagrupe]);

  const seleccion = [origen, destino].filter((x): x is string => !!x);
  const iPaso = PASOS.findIndex((p) => p.id === G.etapa);
  const yoInfo = G.jugadores[yo];
  const rondaInicial = (G.jugadores[ctx.currentPlayer]?.rondasIniciales ?? 0) + 1;

  return (
    <div className="teg">
      <div className="teg-mapa">
        <Mapa
          paises={G.paises}
          colorDe={color}
          nombreDe={nombre}
          interactivo={miTurno}
          seleccion={seleccion}
          objetivos={[...objetivosAtaque, ...destinosReagrupe]}
          validos={validos}
          ultimo={ultimo ? { desde: ultimo.desde, hacia: ultimo.hacia, id: ultimo.id } : null}
          onClickPais={clickPais}
        />
      </div>

      <aside className="teg-panel">
        <section className={'bloque turno' + (miTurno ? ' mio' : '')} style={{ ['--color-turno' as any]: color(ctx.currentPlayer).hex }}>
          <div className="turno-cabeza">
            <span className="ficha-mini" style={{ background: color(ctx.currentPlayer).hex }} />
            <div>
              <strong className="turno-quien">{miTurno ? 'Tu turno' : `Turno de ${nombre(ctx.currentPlayer)}`}</strong>
              <div className="etapa">{NOMBRE_ETAPA[G.etapa]}{G.etapa === 'colocacion' && ` · ronda ${Math.min(rondaInicial, 2)} de 2`}</div>
            </div>
          </div>

          {G.etapa !== 'colocacion' && (
            <ol className="pasos" aria-label="Etapas del turno">
              {PASOS.map((p, i) => (
                <li key={p.id} className={i === iPaso ? 'actual' : i < iPaso ? 'hecho' : ''}>
                  <span className="paso-icono"><Icono nombre={p.icono} /></span>
                  <span className="paso-nombre">{p.nombre}</span>
                </li>
              ))}
            </ol>
          )}

          {(G.etapa === 'colocacion' || G.etapa === 'incorporar') && (
            <div className="reserva">
              <span className="reserva-num">{G.porColocar}</span>
              <span className="reserva-texto">ejércitos para poner</span>
            </div>
          )}
          {ayuda && <p className="ayuda">{ayuda}</p>}

          {miTurno && (G.etapa === 'colocacion' || G.etapa === 'incorporar') && G.porColocar > 0 && (
            <div className="fila segmentos">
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
              <Icono nombre="espadas" /> Pasar al ataque
            </button>
          )}
          {miTurno && G.etapa === 'atacar' && (
            <div className="acciones">
              {G.conquista && (
                <div className="fila conquista">
                  <span>¿Pasar más ejércitos a {PAISES[G.conquista.hacia].nombre}?</span>
                  {Array.from({ length: G.conquista.maxExtra }, (_, i) => i + 1).map((n) => (
                    <button key={n} className="boton chico primario" onClick={() => moves.moverTrasConquista(n)}>
                      +{n}
                    </button>
                  ))}
                </div>
              )}
              {origen && destino && G.paises[destino].dueno !== yo && G.paises[origen].ejercitos >= 2 && (
                <button className="boton ataque" onClick={() => moves.atacar(origen, destino)}>
                  <Icono nombre="dado" /> Atacar de nuevo {PAISES[destino].nombre}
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
                <div className="fila mover">
                  <span>
                    Mover de {PAISES[origen].nombre} a {PAISES[destino].nombre}:
                  </span>
                  <button className="boton chico" onClick={() => setCantidad(Math.max(1, cantidad - 1))}>
                    −
                  </button>
                  <strong className="cantidad">{Math.min(cantidad, dispReagrupe)}</strong>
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

        <section className="bloque mision">
          <h3><Icono nombre="diana" /> Tu objetivo secreto</h3>
          <p className="objetivo-texto">{yoInfo?.objetivo?.descripcion ?? '—'}</p>
          {yoInfo?.objetivo?.tipo === 'destruir' && <p className="tenue">Si a ese ejército lo elimina otro jugador, te queda el objetivo común.</p>}
          <p className="tenue">Objetivo común: ocupar {PAISES_OBJETIVO_COMUN} países.</p>
        </section>

        <section className="bloque">
          <h3>
            <Icono nombre="cartas" /> Tus tarjetas ({misCartas.length}) <span className="tenue">· próximo canje: +{proximoCanje}</span>
          </h3>
          {misCartas.length === 0 && <p className="tenue">Ganás una tarjeta al terminar un turno en el que conquistaste algún país.</p>}
          <div className="cartas">
            {misCartas.map((k, i) => {
              const cont = PAISES[k.pais].continente;
              return (
                <button
                  key={k.pais + i}
                  className={'carta simbolo-' + k.simbolo + (elegidas.includes(i) ? ' elegida' : '')}
                  style={{ ['--color-cont' as any]: COLOR_CONTINENTE[cont] }}
                  onClick={() => alternarCarta(i)}
                  title={`${PAISES[k.pais].nombre} (${CONTINENTES[cont].nombre}) — ${NOMBRE_SIMBOLO[k.simbolo]}`}
                >
                  <span className="carta-banda">{CONTINENTES[cont].nombre}</span>
                  <span className="icono"><Icono nombre={k.simbolo} tam="2.1rem" /></span>
                  <span className="carta-pais">{PAISES[k.pais].nombre}</span>
                  <small>{NOMBRE_SIMBOLO[k.simbolo]}</small>
                </button>
              );
            })}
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
          {misCartas.length >= 3 && <p className="tenue">Elegí 3 iguales o 3 distintas (la estrella es comodín). Se canjea al incorporar.</p>}
        </section>

        <section className="bloque">
          <h3><Icono nombre="personas" /> Jugadores</h3>
          <ul className="jugadores">
            {ctx.playOrder.map((p) => {
              const j = G.jugadores[p];
              const mios = paisesDe(G, p);
              const ej = mios.reduce((s, id) => s + G.paises[id].ejercitos, 0);
              return (
                <li
                  key={p}
                  className={(j.eliminado || j.abandono ? 'fuera' : '') + (p === ctx.currentPlayer ? ' actual' : '')}
                  style={{ ['--color-jugador' as any]: color(p).hex }}
                >
                  <span className="ficha-mini" style={{ background: color(p).hex }} />
                  <span className="nombre">
                    {nombre(p)}
                    {p === yo && ' (vos)'}
                  </span>
                  <span className="datos">
                    {j.eliminado ? (
                      'eliminado'
                    ) : j.abandono ? (
                      'abandonó'
                    ) : (
                      <>
                        <span title="países"><Icono nombre="mapa" /> {mios.length}</span>
                        <span title="ejércitos"><Icono nombre="escudo" /> {ej}</span>
                        <span title="tarjetas"><Icono nombre="cartas" /> {j.cantidadCartas}</span>
                      </>
                    )}
                  </span>
                  {!j.eliminado && !j.abandono && (
                    <span className="barra-dominio" aria-hidden>
                      <i style={{ width: `${(mios.length / 50) * 100}%` }} />
                    </span>
                  )}
                  {ctx.gameover && j.objetivo && <small className="obj">{j.objetivo.descripcion}</small>}
                </li>
              );
            })}
          </ul>
          <p className="tenue">Mazo: {G.cantidadMazo} tarjetas</p>
        </section>

        <section className="bloque">
          <h3><Icono nombre="pergamino" /> Registro</h3>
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

function Dado({ valor, color, gana, demora }: { valor: number; color: string; gana?: boolean; demora: number }) {
  return (
    <span className={'dado' + (gana === true ? ' gana' : gana === false ? ' pierde' : '')} style={{ ['--color-dado' as any]: color, animationDelay: `${demora}ms` }}>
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
    const t = setInterval(() => setFalsos(Array.from({ length: 6 }, () => 1 + Math.floor(Math.random() * 6))), 90);
    const fin = setTimeout(() => {
      clearInterval(t);
      setGirando(false);
    }, 750);
    return () => {
      clearInterval(t);
      clearTimeout(fin);
    };
  }, [ataque.id]);
  const valorA = (i: number) => (girando ? falsos[i] ?? 1 : ataque.dadosAtaque[i]);
  const valorD = (i: number) => (girando ? falsos[i + 3] ?? 1 : ataque.dadosDefensa[i]);
  // Se comparan de mayor a menor (vienen ordenados): gana el ataque solo si saca más.
  const pares = Math.min(ataque.dadosAtaque.length, ataque.dadosDefensa.length);
  const resultadoA = (i: number) => (girando || i >= pares ? undefined : ataque.dadosAtaque[i] > ataque.dadosDefensa[i]);
  const resultadoD = (i: number) => (girando || i >= pares ? undefined : ataque.dadosAtaque[i] <= ataque.dadosDefensa[i]);
  return (
    <section className={'bloque dados' + (girando ? ' girando' : '')}>
      <h3>
        <Icono nombre="dado" /> {nombrePais(ataque.desde)} <span className="flecha">→</span> {nombrePais(ataque.hacia)}
      </h3>
      <div className="fila-dados">
        <span className="rol">Ataca</span>
        {ataque.dadosAtaque.map((_, i) => (
          <Dado key={i} valor={valorA(i)} color={colorA} gana={resultadoA(i)} demora={i * 70} />
        ))}
      </div>
      <div className="fila-dados">
        <span className="rol">Defiende</span>
        {ataque.dadosDefensa.map((_, i) => (
          <Dado key={i} valor={valorD(i)} color={colorD} gana={resultadoD(i)} demora={i * 70 + 40} />
        ))}
      </div>
      {!girando && (
        <p className="resultado-dados">
          Atacante pierde <b>{ataque.perdidasAtaque}</b>, defensor pierde <b>{ataque.perdidasDefensa}</b>.
          {ataque.conquistado && <strong className="conquistado"> ¡País conquistado!</strong>}
        </p>
      )}
    </section>
  );
}
