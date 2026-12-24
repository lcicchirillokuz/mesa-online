import { useState } from 'react';
import { JUEGOS } from '../../games/registro';
import { crearSala, normalizarCodigo, unirseSala } from './api';
import { nombreGuardado, type Sesion } from './sesion';
import { Icono } from './Iconos';

/** Ícono y color de cada juego en la lista. */
const ESTILO_JUEGO: Record<string, { icono: string; fondo: string }> = {
  teg: { icono: 'globo_mundo', fondo: 'linear-gradient(145deg, #e5533d, #8e1f14)' },
  magnate: { icono: 'corona', fondo: 'linear-gradient(145deg, #22c55e, #14532d)' },
  tateti: { icono: 'grilla', fondo: 'linear-gradient(145deg, #3b82f6, #1e3a8a)' },
};

export function Inicio({
  aviso,
  pendiente,
  onEntrar,
  onVolver,
}: {
  aviso?: string;
  pendiente?: Sesion;
  onEntrar: (s: Sesion) => void;
  onVolver: (s: Sesion) => void;
}) {
  const codigoURL = normalizarCodigo(new URLSearchParams(window.location.search).get('sala') ?? '');
  const [nombre, setNombre] = useState(nombreGuardado());
  const [juegoId, setJuegoId] = useState(JUEGOS[0].meta.id);
  const juego = JUEGOS.find((j) => j.meta.id === juegoId)!;
  const [numJugadores, setNumJugadores] = useState(Math.min(3, juego.meta.maxJugadores));
  const [codigo, setCodigo] = useState(codigoURL);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const elegirJuego = (id: string) => {
    const j = JUEGOS.find((x) => x.meta.id === id)!;
    setJuegoId(id);
    setNumJugadores((n) => Math.max(j.meta.minJugadores, Math.min(j.meta.maxJugadores, n)));
  };

  const accion = async (f: () => Promise<Sesion>) => {
    setError('');
    if (!nombre.trim()) return setError('Escribí tu nombre primero.');
    setOcupado(true);
    try {
      onEntrar(await f());
    } catch (e: any) {
      setError(e?.message || 'Algo salió mal.');
    } finally {
      setOcupado(false);
    }
  };

  const opciones = [];
  for (let n = juego.meta.minJugadores; n <= juego.meta.maxJugadores; n++) opciones.push(n);

  return (
    <div className="inicio">
      <header className="marca">
        <div className="logo-grande">
          <Icono nombre="dado" tam={44} />
        </div>
        <h1>Mesa Online</h1>
        <p>Juegos de mesa por turnos con amigos, en salas privadas.</p>
      </header>
      {aviso && <div className="aviso">{aviso}</div>}
      {pendiente && (
        <section className="tarjeta destacada">
          <h2>Tenés una partida en curso (sala {pendiente.codigo}, como {pendiente.nombre})</h2>
          <button className="boton primario" onClick={() => onVolver(pendiente)}>
            Volver a mi lugar
          </button>
          <p className="tenue">¿Querés probar con dos pestañas? Ignorá esto y entrá con otro nombre.</p>
        </section>
      )}

      <section className="tarjeta">
        <label className="campo">
          <span>Tu nombre</span>
          <input value={nombre} maxLength={20} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Lorenzo" autoFocus={!nombre} />
        </label>
      </section>

      {codigoURL && (
        <section className="tarjeta destacada">
          <h2>Te invitaron a la sala {codigoURL}</h2>
          <button className="boton primario" disabled={ocupado} onClick={() => accion(() => unirseSala(codigoURL, nombre.trim()))}>
            Entrar a la sala
          </button>
        </section>
      )}

      <div className="columnas">
        <section className="tarjeta">
          <h2>
            <Icono nombre="play" /> Crear una sala
          </h2>
          <div className="lista-juegos">
            {JUEGOS.map((j) => (
              <button
                key={j.meta.id}
                className={'juego' + (j.meta.id === juegoId ? ' elegido' : '')}
                onClick={() => elegirJuego(j.meta.id)}
                style={{ ['--fondo-icono' as any]: ESTILO_JUEGO[j.meta.id]?.fondo }}
              >
                <span className="juego-icono">
                  <Icono nombre={ESTILO_JUEGO[j.meta.id]?.icono ?? 'dado'} tam={30} />
                </span>
                <strong>{j.meta.nombre}</strong>
                <small>{j.meta.descripcion}</small>
                <small className="tenue">
                  {j.meta.minJugadores === j.meta.maxJugadores ? `${j.meta.minJugadores} jugadores` : `${j.meta.minJugadores} a ${j.meta.maxJugadores} jugadores`}
                </small>
              </button>
            ))}
          </div>
          {opciones.length > 1 && (
            <label className="campo">
              <span>Cantidad de jugadores</span>
              <select value={numJugadores} onChange={(e) => setNumJugadores(Number(e.target.value))}>
                {opciones.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className="boton primario" disabled={ocupado} onClick={() => accion(() => crearSala(juegoId, numJugadores, nombre.trim()))}>
            Crear sala de {juego.meta.nombre}
          </button>
        </section>

        <section className="tarjeta">
          <h2>
            <Icono nombre="enlace" /> Unirme con un código
          </h2>
          <label className="campo">
            <span>Código de 5 letras</span>
            <input
              className="codigo"
              value={codigo}
              maxLength={5}
              onChange={(e) => setCodigo(normalizarCodigo(e.target.value))}
              placeholder="ABCDE"
              onKeyDown={(e) => e.key === 'Enter' && accion(() => unirseSala(codigo, nombre.trim()))}
            />
          </label>
          <button className="boton" disabled={ocupado || codigo.length !== 5} onClick={() => accion(() => unirseSala(codigo, nombre.trim()))}>
            Unirme
          </button>
        </section>
      </div>
      {error && <div className="error">{error}</div>}
      <footer className="pie">Mesa Online · proyecto personal sin fines de lucro</footer>
    </div>
  );
}
