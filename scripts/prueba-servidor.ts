/**
 * Prueba de punta a punta contra un servidor corriendo (por defecto http://localhost:8000):
 * crea salas con el lobby, une 2 jugadores, la inicia y juega con dos clientes
 * de boardgame.io conectados por WebSocket (como dos pestañas).
 *   URL=http://localhost:8000 npm run prueba:servidor
 */
import { Client } from 'boardgame.io/client';
import { SocketIO } from 'boardgame.io/multiplayer';
import { JuegoTateti } from '../games/tateti/juego';
import { JuegoConquista } from '../games/teg/juego';
import { IDS_PAISES } from '../games/teg/datos';

const URL_BASE = process.env.URL ?? 'http://localhost:8000';
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post(ruta: string, cuerpo: unknown) {
  const r = await fetch(URL_BASE + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${ruta}: ${r.status} ${JSON.stringify(j)}`);
  return j;
}

async function armarSala(juego: string) {
  const { matchID } = await post(`/games/${juego}/create`, { numPlayers: 2, unlisted: true });
  if (!/^[A-Z]{5}$/.test(matchID)) throw new Error('El código no tiene 5 letras: ' + matchID);
  const a = await post(`/games/${juego}/${matchID}/join`, { playerID: '0', playerName: 'Ana' });
  const b = await post(`/games/${juego}/${matchID}/join`, { playerID: '1', playerName: 'Beto' });
  await post(`/api/salas/${matchID}/iniciar`, { playerID: '0', credentials: a.playerCredentials });
  return { matchID, cred: [a.playerCredentials, b.playerCredentials] };
}

function conectar(game: any, matchID: string, playerID: string, credentials: string) {
  const c = Client({ game, matchID, playerID, credentials, multiplayer: SocketIO({ server: URL_BASE }), debug: false });
  c.start();
  return c;
}

async function hasta(cond: () => boolean, que: string, ms = 5000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error('Tiempo agotado esperando: ' + que);
    await esperar(30);
  }
}

function ok(cond: unknown, msj: string) {
  if (!cond) throw new Error('FALLÓ: ' + msj);
  console.log('  ✓ ' + msj);
}

async function probarTateti() {
  console.log('Ta-te-ti:');
  const { matchID, cred } = await armarSala('tateti');
  const c0 = conectar(JuegoTateti, matchID, '0', cred[0]);
  const c1 = conectar(JuegoTateti, matchID, '1', cred[1]);
  await hasta(() => !!c0.getState() && !!c1.getState(), 'estado inicial');
  ok(true, `sala ${matchID} creada, 2 jugadores conectados`);
  const jugadas: Array<[typeof c0, number]> = [[c0, 0], [c1, 3], [c0, 1], [c1, 4], [c0, 2]];
  for (const [c, celda] of jugadas) {
    const antes = c.getState()!._stateID;
    c.moves.marcar(celda);
    await hasta(() => c0.getState()!._stateID > antes && c1.getState()!._stateID > antes, 'jugada ' + celda);
  }
  ok((c1.getState()!.ctx.gameover as any)?.ganador === '0', 'gana el jugador 0 y el otro cliente lo ve');
  c0.sendChatMessage('¡Buena partida!');
  await hasta(() => c1.chatMessages.some((m) => m.payload === '¡Buena partida!'), 'mensaje de chat');
  ok(true, 'el chat llega al otro jugador');
  const sala: any = await (await fetch(`${URL_BASE}/api/salas/${matchID}`)).json();
  ok(sala.iniciada && sala.terminada, 'la sala figura iniciada y terminada');
  c0.stop();
  c1.stop();
}

async function probarConquista() {
  console.log('Conquista:');
  const { matchID, cred } = await armarSala('teg');
  const c0 = conectar(JuegoConquista, matchID, '0', cred[0]);
  const c1 = conectar(JuegoConquista, matchID, '1', cred[1]);
  await hasta(() => !!c0.getState() && !!c1.getState(), 'estado inicial');
  const G1 = () => c1.getState()!.G as any;
  const G0 = () => c0.getState()!.G as any;
  ok(G1().jugadores['1'].objetivo && G1().jugadores['0'].objetivo === null, 'cada uno ve solo su objetivo secreto');
  ok(G1().mazo.length === 0 && G1().cantidadMazo === 50, 'el mazo no se manda al navegador');

  // Movimiento ilegal: el jugador 1 intenta jugar en el turno del 0.
  const propio1 = IDS_PAISES.find((id) => G1().paises[id].dueno === '1')!;
  const id0 = c0.getState()!._stateID;
  c1.moves.colocar(propio1, 1);
  await esperar(300);
  ok(c0.getState()!._stateID === id0, 'el servidor rechaza movimientos fuera de turno');

  // Colocación inicial: 5 y 3 ejércitos por jugador.
  for (const [c, p] of [[c0, '0'], [c1, '1'], [c0, '0'], [c1, '1']] as const) {
    const G = c.getState()!.G as any;
    const pais = IDS_PAISES.find((id) => G.paises[id].dueno === p)!;
    const antes = c.getState()!._stateID;
    c.moves.colocar(pais, G.porColocar);
    await hasta(() => c0.getState()!._stateID > antes && c1.getState()!._stateID > antes, 'colocación');
  }
  ok(c0.getState()!.ctx.phase === 'juego' && G0().etapa === 'incorporar', 'termina la colocación inicial y empieza el juego');
  ok(G0().porColocar >= 3, `el jugador 0 incorpora ${G0().porColocar} ejércitos`);
  // Pone todo y ataca una vez.
  const G = G0();
  const origen = IDS_PAISES.find((id) => G.paises[id].dueno === '0' && G.paises[id].ejercitos >= 1 &&
    IDS_PAISES.some((v) => G.paises[v].dueno === '1'))!;
  let antes = c0.getState()!._stateID;
  // buscar un país propio con vecino enemigo
  const { PAISES } = await import('../games/teg/datos');
  const frontera = IDS_PAISES.find((id) => G.paises[id].dueno === '0' && PAISES[id].limitrofes.some((v) => G.paises[v].dueno === '1'))!;
  c0.moves.colocar(frontera, G.porColocar);
  await hasta(() => c0.getState()!._stateID > antes, 'incorporar');
  if (G0().etapa === 'incorporar') {
    antes = c0.getState()!._stateID;
    c0.moves.terminarIncorporacion();
    await hasta(() => c0.getState()!._stateID > antes, 'pasar a atacar');
  }
  const enemigo = PAISES[frontera].limitrofes.find((v) => G0().paises[v].dueno === '1')!;
  antes = c0.getState()!._stateID;
  c0.moves.atacar(frontera, enemigo);
  await hasta(() => c1.getState()!._stateID > antes, 'ataque');
  const ua = G1().ultimoAtaque;
  ok(ua && ua.dadosAtaque.length >= 1 && ua.dadosDefensa.length >= 1, `ataque resuelto con dados [${ua.dadosAtaque}] vs [${ua.dadosDefensa}]`);
  antes = c0.getState()!._stateID;
  c0.moves.terminarTurno();
  await hasta(() => c1.getState()!.ctx.currentPlayer === '1', 'cambio de turno');
  ok(true, 'el turno pasa al jugador 1');
  // El jugador 0 abandona fuera de su turno => gana el 1 (último en pie).
  c0.moves.abandonar();
  await hasta(() => !!c1.getState()!.ctx.gameover, 'fin por abandono');
  ok((c1.getState()!.ctx.gameover as any).ganador === '1', 'si un jugador abandona fuera de turno, el otro gana');
  void origen;
  c0.stop();
  c1.stop();
}

(async () => {
  try {
    await probarTateti();
    await probarConquista();
    console.log('\nTodo OK ✔');
    process.exit(0);
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
})();
