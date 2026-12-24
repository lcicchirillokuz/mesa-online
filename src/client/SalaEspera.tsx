import { useEffect, useState } from 'react';
import { buscarJuego } from '../../games/registro';
import { iniciarSala, infoSala, salirDeSala, type InfoSala } from './api';
import type { Sesion } from './sesion';
import { Icono } from './Iconos';

/** Colores de los asientos (los mismos que usa Conquista para cada jugador). */
const COLOR_ASIENTO = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa', '#fb8c00'];

export function SalaEspera({ sesion, onIniciada, onSalir }: { sesion: Sesion; onIniciada: () => void; onSalir: (aviso?: string) => void }) {
  const [sala, setSala] = useState<InfoSala | null>(null);
  const [error, setError] = useState('');
  const [copiado, setCopiado] = useState(false);
  const modulo = buscarJuego(sesion.juego);
  const soyCreador = sesion.playerID === '0';
  const link = `${window.location.origin}/?sala=${sesion.codigo}`;

  useEffect(() => {
    let vivo = true;
    const consultar = async () => {
      try {
        const s = await infoSala(sesion.codigo);
        if (!vivo) return;
        if (!s) return onSalir('La sala se cerró.');
        setSala(s);
        if (s.iniciada) onIniciada();
      } catch {
        if (vivo) setError('Se cortó la conexión con el servidor, reintentando…');
      }
    };
    consultar();
    const t = setInterval(consultar, 1500);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [sesion.codigo]);

  const llena = !!sala && sala.jugadores.every((j) => j.nombre);
  const empezar = async () => {
    setError('');
    try {
      await iniciarSala(sesion);
      onIniciada();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const salir = async () => {
    await salirDeSala(sesion);
    onSalir();
  };
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      /* algunos navegadores no dejan */
    }
  };

  return (
    <div className="inicio">
      <header className="marca">
        <div className="logo-grande">
          <Icono nombre="dado" tam={44} />
        </div>
        <h1>Mesa Online</h1>
        <p>{modulo?.meta.nombre ?? sesion.juego} · sala de espera</p>
      </header>
      <section className="tarjeta destacada">
        <p>Pasales este código a tus amigos:</p>
        <div className="codigo-grande">{sesion.codigo}</div>
        <button className="boton chico" onClick={copiar}>
          <Icono nombre="enlace" /> {copiado ? '¡Link copiado!' : 'Copiar link de invitación'}
        </button>
      </section>
      <section className="tarjeta">
        <h2>
          <Icono nombre="personas" /> Jugadores {sala ? `(${sala.jugadores.filter((j) => j.nombre).length}/${sala.numJugadores})` : ''}
        </h2>
        <ul className="asientos">
          {sala?.jugadores.map((j) => (
            <li key={j.id} className={j.nombre ? '' : 'vacio'} style={{ ['--color-asiento' as any]: COLOR_ASIENTO[Number(j.id) % COLOR_ASIENTO.length] }}>
              <span className="num">{Number(j.id) + 1}</span>
              {j.nombre ?? 'Esperando…'}
              {j.id === '0' && j.nombre && <em> (creó la sala)</em>}
              {j.id === sesion.playerID && <em> — vos</em>}
            </li>
          ))}
        </ul>
        {soyCreador ? (
          <button className="boton primario" disabled={!llena} onClick={empezar}>
            {llena ? 'Empezar partida' : 'Esperando que se completen los lugares…'}
          </button>
        ) : (
          <p className="tenue">Esperando a que quien creó la sala empiece la partida…</p>
        )}
        <button className="boton secundario" onClick={salir}>
          Salir de la sala
        </button>
      </section>
      {error && <div className="error">{error}</div>}
    </div>
  );
}
