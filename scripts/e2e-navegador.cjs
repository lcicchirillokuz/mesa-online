/**
 * Prueba OPCIONAL en un navegador real (Chromium sin ventana) con Playwright.
 * No forma parte de npm test. Para usarla:
 *   npm i -D playwright && npx playwright install chromium
 *   npm run build && npm start      (en otra terminal)
 *   URL=http://localhost:8000 node scripts/e2e-navegador.cjs
 * Recorre: crear sala, unirse desde otra pestaña, empezar, recargar, colocar,
 * atacar, chat, cambio de turno, vista de celular y abandonar.
 */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://localhost:8000';
const log = (...a) => console.log('·', ...a);
const path = require('path');
const DIR = process.env.CAPTURAS || '.';
const cap = (n) => path.join(DIR, n);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const errores = [];
  const A = await ctx.newPage();
  A.on('pageerror', (e) => errores.push('A ' + e.message));
  A.on('dialog', (d) => d.accept());
  await A.goto(URL);
  await A.fill('.campo input >> nth=0', 'Lorenzo');
  await A.selectOption('select', '2');
  await A.screenshot({ path: cap('captura-inicio.png') });
  await A.click('text=Crear sala de Conquista');
  await A.waitForSelector('.codigo-grande');
  const codigo = (await A.textContent('.codigo-grande')).trim();
  log('sala creada', codigo);

  // Segunda pestaña del MISMO navegador (comparte localStorage).
  const B = await ctx.newPage();
  B.on('pageerror', (e) => errores.push('B ' + e.message));
  B.on('dialog', (d) => d.accept());
  await B.goto(URL);
  await B.waitForSelector('text=Tenés una partida en curso');
  log('la pestaña nueva ofrece volver al lugar (no lo toma sola)');
  await B.fill('.campo input >> nth=0', 'Ana');
  await B.fill('input.codigo', codigo.toLowerCase());
  await B.click('button:has-text("Unirme")');
  await B.waitForSelector('text=sala de espera');
  await A.waitForSelector('button:has-text("Empezar partida"):not([disabled])');
  await A.screenshot({ path: cap('captura-espera.png') });
  await A.click('button:has-text("Empezar partida")');
  await A.waitForSelector('.teg-mapa svg');
  await B.waitForSelector('.teg-mapa svg', { timeout: 10000 });
  log('ambas pestañas en la partida');

  await A.reload();
  await A.waitForSelector('.teg-mapa svg');
  log('al recargar, A vuelve a su lugar');
  await B.reload();
  await B.waitForSelector('.teg-mapa svg');
  const yoB = await B.textContent('.jugadores li:has-text("(vos)") .nombre');
  if (!yoB.includes('Ana')) throw new Error('B volvió con otro jugador: ' + yoB);
  log('al recargar, B sigue siendo Ana');

  const colores = { A: '#e53935', B: '#1e88e5' };
  async function colocarTodo(P, color) {
    await P.waitForSelector('text=Tu turno');
    const btn = P.locator('.teg-panel button:has-text("Todos")');
    if (await btn.count()) await btn.click();
    await P.locator(`.ficha[data-color="${color}"]`).first().click();
  }
  for (let r = 0; r < 2; r++) {
    await colocarTodo(A, colores.A);
    await colocarTodo(B, colores.B);
  }
  await A.waitForSelector('text=Incorporar ejércitos');
  log('colocación inicial terminada; fase de juego');
  // A incorpora todo en un país propio que tenga vecino enemigo: probamos varios.
  await A.click('.teg-panel button:has-text("Todos")');
  const mios = A.locator(`.ficha[data-color="${colores.A}"]`);
  const n = await mios.count();
  // elegimos el de más vecinos enemigos según el título no es trivial: clic en el primero
  await mios.nth(0).click();
  await A.waitForSelector('text=Ataque', { timeout: 5000 });
  // Elegir un origen de ataque válido: probar países propios hasta que aparezcan marcados.
  for (let i = 0; i < n; i++) {
    await mios.nth(i).click();
    if (await A.locator('.ficha.marcado').count()) break;
  }
  const marcados = await A.locator('.ficha.marcado').count();
  log('objetivos de ataque marcados:', marcados);
  if (marcados) {
    await A.locator('.ficha.marcado').first().click({ force: true });
    await A.waitForSelector('.dados');
    await A.waitForTimeout(800);
    log('dados:', (await A.textContent('.dados p')).trim());
  }
  await A.screenshot({ path: cap('captura-partida.png'), fullPage: false });

  // Chat
  await A.click('.chat-boton');
  await A.fill('.chat-entrada input', 'Hola Ana!');
  await A.press('.chat-entrada input', 'Enter');
  await B.waitForSelector('.globito', { timeout: 5000 });
  await B.click('.chat-boton');
  await B.waitForSelector('text=Hola Ana!');
  log('chat OK');
  await B.screenshot({ path: cap('captura-b.png') });

  await A.click('.chat-boton');
  if (await A.locator('button:has-text("Terminar ataques")').count()) await A.click('button:has-text("Terminar ataques")');
  await A.click('button:has-text("Terminar turno")');
  await B.waitForSelector('text=Tu turno');
  log('turno pasó a B');

  // Mobile
  const M = await ctx.newPage();
  await M.setViewportSize({ width: 390, height: 844 });
  await M.goto(URL);
  await M.screenshot({ path: cap('captura-movil-inicio.png') });
  await B.setViewportSize({ width: 390, height: 844 });
  await B.screenshot({ path: cap('captura-movil-partida.png'), fullPage: true });

  await B.click('button:has-text("Abandonar partida")');
  await A.waitForSelector('text=¡Ganaste!', { timeout: 8000 });
  log('B abandonó y A ganó');
  await B.waitForSelector('text=Crear una sala');
  log('B volvió al inicio');
  await A.screenshot({ path: cap('captura-fin.png') });
  if (errores.length) throw new Error('Errores en la página: ' + errores.join(' | '));
  log('SIN ERRORES DE JAVASCRIPT');
  await b.close();
})().catch((e) => { console.error('FALLÓ:', String(e).slice(0, 1500)); process.exit(1); });
