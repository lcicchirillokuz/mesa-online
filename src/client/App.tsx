import { useEffect, useState } from 'react';
import { infoSala } from './api';
import { Inicio } from './Inicio';
import { Partida } from './Partida';
import { SalaEspera } from './SalaEspera';
import { borrarSesion, guardarSesion, leerSesionGuardada, leerSesionPestana, type Sesion } from './sesion';

type Pantalla =
  | { tipo: 'cargando' }
  | { tipo: 'inicio'; aviso?: string; pendiente?: Sesion }
  | { tipo: 'espera'; sesion: Sesion }
  | { tipo: 'partida'; sesion: Sesion };

/** Verifica que la sala exista y que el lugar siga siendo nuestro. */
async function validar(s: Sesion) {
  const sala = await infoSala(s.codigo);
  const lugar = sala?.jugadores.find((j) => j.id === s.playerID);
  return sala && lugar?.nombre ? sala : null;
}

export function App() {
  const [pantalla, setPantalla] = useState<Pantalla>({ tipo: 'cargando' });

  useEffect(() => {
    (async () => {
      try {
        // 1) Recarga de esta misma pestaña: volvemos directo a nuestro lugar.
        const pestana = leerSesionPestana();
        if (pestana) {
          const sala = await validar(pestana);
          if (sala) return setPantalla({ tipo: sala.iniciada ? 'partida' : 'espera', sesion: pestana });
          borrarSesion(pestana);
          return setPantalla({ tipo: 'inicio', aviso: 'La sala en la que estabas ya no existe (el servidor pudo haberse reiniciado).' });
        }
        // 2) Pestaña nueva: si el navegador recuerda una partida, la ofrecemos.
        const guardada = leerSesionGuardada();
        if (guardada && (await validar(guardada))) return setPantalla({ tipo: 'inicio', pendiente: guardada });
        if (guardada) borrarSesion(guardada);
        setPantalla({ tipo: 'inicio' });
      } catch {
        setPantalla({ tipo: 'inicio', aviso: 'No se pudo conectar con el servidor. Probá recargar en un momento.' });
      }
    })();
  }, []);

  const marcarURL = (codigo?: string) => {
    const u = new URL(window.location.href);
    if (codigo) u.searchParams.set('sala', codigo);
    else u.searchParams.delete('sala');
    window.history.replaceState(null, '', u);
  };

  const entrar = (s: Sesion) => {
    guardarSesion(s);
    marcarURL(s.codigo);
    setPantalla({ tipo: 'espera', sesion: s });
  };
  const volver = async (s: Sesion) => {
    const sala = await validar(s);
    if (!sala) {
      borrarSesion(s);
      return setPantalla({ tipo: 'inicio', aviso: 'Esa sala ya no existe.' });
    }
    guardarSesion(s);
    marcarURL(s.codigo);
    setPantalla({ tipo: sala.iniciada ? 'partida' : 'espera', sesion: s });
  };
  const salir = (s: Sesion) => (aviso?: string) => {
    borrarSesion(s);
    marcarURL();
    setPantalla({ tipo: 'inicio', aviso });
  };

  switch (pantalla.tipo) {
    case 'cargando':
      return <div className="centro">Cargando…</div>;
    case 'inicio':
      return <Inicio aviso={pantalla.aviso} pendiente={pantalla.pendiente} onVolver={volver} onEntrar={entrar} />;
    case 'espera':
      return (
        <SalaEspera
          sesion={pantalla.sesion}
          onIniciada={() => setPantalla({ tipo: 'partida', sesion: pantalla.sesion })}
          onSalir={salir(pantalla.sesion)}
        />
      );
    case 'partida':
      return <Partida sesion={pantalla.sesion} onSalir={salir(pantalla.sesion)} />;
  }
}
