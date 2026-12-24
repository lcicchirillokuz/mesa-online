/**
 * Servidor único de Mesa Online:
 *  - boardgame.io (lógica de las partidas + WebSockets con socket.io)
 *  - API de lobby de boardgame.io (/games/...)
 *  - API propia de salas (/api/salas/...): código de 5 letras, sala de espera e inicio
 *  - archivos estáticos del cliente ya compilado (dist/client)
 * Todo en el mismo puerto (process.env.PORT), como pide Render.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Origins, Server } from 'boardgame.io/server';
import serve from 'koa-static';
import type Koa from 'koa';
import { JUEGOS } from '../../games/registro';

const PORT = Number(process.env.PORT) || 8000;
const DIR_CLIENTE = path.resolve(process.cwd(), 'dist/client');
const INDEX_HTML = path.join(DIR_CLIENTE, 'index.html');

// ---------------------------------------------------------------- códigos de sala
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sin I ni O para no confundir con 1 y 0
const codigosUsados = new Set<string>();
export function generarCodigo(): string {
  for (;;) {
    let c = '';
    for (let i = 0; i < 5; i++) c += ALFABETO[crypto.randomInt(ALFABETO.length)];
    if (!codigosUsados.has(c)) {
      codigosUsados.add(c);
      return c;
    }
  }
}

// ---------------------------------------------------------------- servidor
const origenesExtra = (process.env.ORIGENES_PERMITIDOS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
if (process.env.RENDER_EXTERNAL_URL) origenesExtra.push(process.env.RENDER_EXTERNAL_URL);

const server = Server({
  games: JUEGOS.map((j) => j.juego),
  origins: [Origins.LOCALHOST, /^https?:\/\/127\.0\.0\.1(:\d+)?$/, ...origenesExtra],
  uuid: generarCodigo, // el matchID ES el código de 5 letras
  generateCredentials: () => crypto.randomUUID(),
});

const db: any = server.db;

async function leerJSON(ctx: Koa.Context): Promise<any> {
  const partes: Buffer[] = [];
  for await (const p of ctx.req) partes.push(p as Buffer);
  try {
    return JSON.parse(Buffer.concat(partes).toString('utf8') || '{}');
  } catch {
    return {};
  }
}

async function datosSala(codigo: string) {
  const { metadata, state } = await db.fetch(codigo, { metadata: true, state: true });
  if (!metadata) return null;
  const jugadores = Object.values(metadata.players as Record<string, any>).map((p) => ({
    id: String(p.id),
    nombre: p.name ?? null,
  }));
  return {
    metadata,
    publico: {
      codigo,
      juego: metadata.gameName as string,
      numJugadores: jugadores.length,
      // "iniciada" lo marca el creador; si ya hubo movimientos también cuenta como iniciada.
      iniciada: !!metadata.iniciada || (state?._stateID ?? 0) > 0 || !!metadata.gameover,
      terminada: !!metadata.gameover,
      jugadores,
    },
  };
}

const router: any = server.router;

router.get('/api/salud', (ctx: Koa.Context) => {
  ctx.body = { ok: true, juegos: JUEGOS.map((j) => j.meta.id) };
});

router.get('/api/juegos', (ctx: Koa.Context) => {
  ctx.body = JUEGOS.map((j) => j.meta);
});

router.get('/api/salas/:codigo', async (ctx: Koa.Context) => {
  const codigo = String(ctx.params.codigo).toUpperCase();
  const sala = await datosSala(codigo);
  if (!sala) {
    ctx.status = 404;
    ctx.body = { error: 'No existe una sala con ese código.' };
    return;
  }
  ctx.body = sala.publico;
});

router.post('/api/salas/:codigo/iniciar', async (ctx: Koa.Context) => {
  const codigo = String(ctx.params.codigo).toUpperCase();
  const { playerID, credentials } = await leerJSON(ctx);
  const sala = await datosSala(codigo);
  if (!sala) {
    ctx.status = 404;
    ctx.body = { error: 'No existe una sala con ese código.' };
    return;
  }
  const creador = sala.metadata.players['0'];
  if (String(playerID) !== '0' || !creador?.credentials || creador.credentials !== credentials) {
    ctx.status = 403;
    ctx.body = { error: 'Solo quien creó la sala puede empezar la partida.' };
    return;
  }
  if (sala.publico.jugadores.some((j) => !j.nombre)) {
    ctx.status = 409;
    ctx.body = { error: 'Todavía faltan jugadores.' };
    return;
  }
  sala.metadata.iniciada = true;
  await db.setMetadata(codigo, sala.metadata);
  ctx.body = { ...sala.publico, iniciada: true };
});

// ---------------------------------------------------------------- middlewares
// (se registran antes que las rutas de boardgame.io, que se montan en server.run)

// Mensajes de error en JSON para nuestras rutas.
server.app.use(async (ctx, next) => {
  try {
    await next();
  } catch (e: any) {
    ctx.status = e.status || 500;
    ctx.body = { error: e.message || 'Error del servidor' };
  }
});

// Nadie puede entrar a una sala que ya empezó.
server.app.use(async (ctx, next) => {
  const m = ctx.method === 'POST' && ctx.path.match(/^\/games\/[^/]+\/([^/]+)\/join$/);
  if (m) {
    const { metadata } = await db.fetch(m[1], { metadata: true });
    if (metadata?.iniciada) {
      ctx.status = 403;
      ctx.body = { error: 'La partida ya empezó: no se puede entrar.' };
      return;
    }
  }
  await next();
});

const hayCliente = fs.existsSync(INDEX_HTML);
if (hayCliente) {
  // Si la ruta no existe y no es de la API, devolvemos index.html (app de una sola página).
  server.app.use(async (ctx, next) => {
    await next();
    if (ctx.method === 'GET' && ctx.status === 404 && !/^\/(games|api|socket\.io)(\/|$)/.test(ctx.path)) {
      ctx.status = 200;
      ctx.type = 'html';
      ctx.body = fs.createReadStream(INDEX_HTML);
    }
  });
  server.app.use(serve(DIR_CLIENTE, { maxage: 1000 * 60 * 60 }));
}

// Limpieza: borra partidas sin actividad hace más de 12 horas (memoria del plan gratis).
const DOCE_HORAS = 12 * 60 * 60 * 1000;
setInterval(async () => {
  try {
    const viejas: string[] = await db.listMatches({ where: { updatedBefore: Date.now() - DOCE_HORAS } });
    for (const id of viejas) await db.wipe(id);
    if (viejas.length) console.log(`Limpieza: se borraron ${viejas.length} partidas viejas.`);
  } catch (e) {
    console.error('Error en la limpieza', e);
  }
}, 60 * 60 * 1000).unref();

server.run(PORT, () => {
  console.log(`Mesa Online escuchando en http://localhost:${PORT}` + (hayCliente ? '' : ' (sin cliente compilado: usá Vite en :5173)'));
});
