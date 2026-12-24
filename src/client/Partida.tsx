import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { Client, type BoardProps } from 'boardgame.io/react';
import { SocketIO } from 'boardgame.io/multiplayer';
import { buscarJuego } from '../../games/registro';
import { MOVIMIENTO_ABANDONAR } from '../../games/tipos';
import { SERVIDOR, salirDeSala } from './api';
import type { Sesion } from './sesion';
import { Icono } from './Iconos';

interface DatosMarco {
  sesion: Sesion;
  nombreJuego: string;
  Tablero: ComponentType<BoardProps<any>>;
  onSalir: (aviso?: string) => void;
}
const ContextoMarco = createContext<DatosMarco | null>(null);

export function Partida({ sesion, onSalir }: { sesion: Sesion; onSalir: (aviso?: string) => void }) {
  const modulo = buscarJuego(sesion.juego);
  const [Tablero, setTablero] = useState<ComponentType<BoardProps<any>> | null>(null);

  useEffect(() => {
    modulo?.cargarTablero().then((m) => setTablero(() => m.default));
  }, [sesion.juego]);

  const ClienteJuego = useMemo(
    () =>
      modulo &&
      Client({
        game: modulo.juego,
        board: Marco,
        multiplayer: SocketIO({ server: SERVIDOR }),
        debug: false,
        loading: () => <div className="centro">Conectando con la partida…</div>,
      }),
    [sesion.juego],
  );

  if (!modulo || !ClienteJuego) return <div className="centro">Juego desconocido: {sesion.juego}</div>;
  if (!Tablero) return <div className="centro">Cargando el tablero…</div>;

  return (
    <ContextoMarco.Provider value={{ sesion, nombreJuego: modulo.meta.nombre, Tablero, onSalir }}>
      <ClienteJuego matchID={sesion.codigo} playerID={sesion.playerID} credentials={sesion.credentials} />
    </ContextoMarco.Provider>
  );
}

/** Lo que rodea a cualquier tablero: barra superior, resultado final, chat y "abandonar". */
function Marco(props: BoardProps<any>) {
  const datos = useContext(ContextoMarco)!;
  const { sesion, Tablero, nombreJuego, onSalir } = datos;
  const nombres = (id: string) => props.matchData?.find((m) => String(m.id) === String(id))?.name ?? `Jugador ${Number(id) + 1}`;
  const fin = props.ctx.gameover as { ganador?: string; empate?: boolean; motivo?: string } | undefined;

  const abandonar = async () => {
    const msj = fin ? '¿Volver al inicio?' : '¿Seguro que querés abandonar la partida? No vas a poder volver a entrar.';
    if (!window.confirm(msj)) return;
    const mover = (props.moves as any)[MOVIMIENTO_ABANDONAR];
    if (!fin && typeof mover === 'function') {
      mover();
      await new Promise((r) => setTimeout(r, 400)); // que llegue el movimiento antes de irnos
    }
    await salirDeSala(sesion);
    onSalir();
  };

  return (
    <div className="partida">
      <header className="barra">
        <span className="logo">
          <Icono nombre="dado" /> Mesa Online
        </span>
        <span className="titulo-juego">{nombreJuego}</span>
        <span className="chip">Sala {sesion.codigo}</span>
        <span className={'chip ' + (props.isConnected ? 'ok' : 'mal')}>{props.isConnected ? 'Conectado' : 'Reconectando…'}</span>
        <span className="espacio" />
        <button className="boton chico peligro" onClick={abandonar}>
          {fin ? 'Volver al inicio' : 'Abandonar partida'}
        </button>
      </header>
      {fin && (
        <div className="resultado">
          {fin.empate ? <strong>Empate.</strong> : <strong>{fin.ganador === sesion.playerID ? '¡Ganaste!' : `Ganó ${nombres(fin.ganador!)}.`}</strong>}{' '}
          {fin.motivo}
        </div>
      )}
      <main className="contenido">
        <Tablero {...props} />
      </main>
      <Chat props={props} nombres={nombres} />
    </div>
  );
}

function Chat({ props, nombres }: { props: BoardProps<any>; nombres: (id: string) => string }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [leidos, setLeidos] = useState(0);
  const lista = useRef<HTMLDivElement>(null);
  const mensajes = props.chatMessages ?? [];
  const sinLeer = abierto ? 0 : mensajes.length - leidos;

  useEffect(() => {
    if (abierto) {
      setLeidos(mensajes.length);
      lista.current?.scrollTo(0, lista.current.scrollHeight);
    }
  }, [abierto, mensajes.length]);

  const enviar = () => {
    const t = texto.trim().slice(0, 300);
    if (!t) return;
    props.sendChatMessage(t);
    setTexto('');
  };

  return (
    <div className={'chat' + (abierto ? ' abierto' : '')}>
      <button className="chat-boton" onClick={() => setAbierto(!abierto)}>
        <Icono nombre="chat" /> Chat {sinLeer > 0 && <span className="globito">{sinLeer}</span>}
      </button>
      {abierto && (
        <div className="chat-panel">
          <div className="chat-lista" ref={lista}>
            {mensajes.length === 0 && <p className="tenue">Todavía no hay mensajes.</p>}
            {mensajes.map((m) => (
              <p key={m.id}>
                <strong>{nombres(m.sender)}:</strong> {String(m.payload)}
              </p>
            ))}
          </div>
          <div className="chat-entrada">
            <input value={texto} maxLength={300} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && enviar()} placeholder="Escribí un mensaje…" />
            <button className="boton chico primario" onClick={enviar}>
              Enviar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
