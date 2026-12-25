/**
 * Prueba OPCIONAL de Magnate en un navegador real (Chromium sin ventana) con Playwright.
 * No forma parte de npm test. Para usarla:
 *   npm i -D playwright && npx playwright install chromium
 *   npm run build && npm start      (en otra terminal)
 *   URL=http://localhost:8000 CAPTURAS=./capturas node scripts/e2e-magnate-cartas.cjs
 * Dos jugadores (uno en compu, otro en celular de 375 px) juegan con el tablero 2D
 * hasta que alguien saca una tarjeta de Suerte / Caja Comunitaria; saca capturas del
 * overlay en las dos pantallas, de la vista "Cartas" de las propiedades y de un título en grande.
 */
const { chromium } = require('playwright');
const path = require('path');
const URL = process.env.URL || 'http://localhost:8000';
const DIR = process.env.CAPTURAS || '.';
const cap = (n) => path.join(DIR, n);
const log = (...a) => console.log('·', ...a);

(async () => {
  const b = await chromium.launch();
  const errores = [];
  const abrir = async (viewport, etiqueta) => {
    const ctx = await b.newContext({ viewport, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => localStorage.setItem('magnate-vista', '2d'));
    const P = await ctx.newPage();
    P.on('pageerror', (e) => errores.push(etiqueta + ' ' + e.message));
    P.on('dialog', (d) => d.accept());
    return P;
  };
  const A = await abrir({ width: 1440, height: 900 }, 'A');
  const B = await abrir({ width: 375, height: 812 }, 'B');

  await A.goto(URL);
  await A.fill('.campo input >> nth=0', 'Lorenzo');
  await A.click('.lista-juegos button:has-text("Magnate")');
  await A.selectOption('select', '2');
  await A.click('text=Crear sala de Magnate');
  await A.waitForSelector('.codigo-grande');
  const codigo = (await A.textContent('.codigo-grande')).trim();
  log('sala', codigo);
  await B.goto(URL);
  await B.fill('.campo input >> nth=0', 'Ana');
  await B.fill('input.codigo', codigo);
  await B.click('button:has-text("Unirme")');
  await A.waitForSelector('button:has-text("Empezar partida"):not([disabled])');
  await A.click('button:has-text("Empezar partida")');
  await A.waitForSelector('.magnate');
  await B.waitForSelector('.magnate');
  log('partida empezada');

  const visible = async (P, sel) => (await P.locator(sel).count()) > 0 && (await P.locator(sel).first().isVisible());
  let tarjetaVista = false;
  let tituloCompra = false;
  for (let paso = 0; paso < 400; paso++) {
    // ¿apareció una tarjeta?
    if (!tarjetaVista && ((await visible(A, '.mgc-capa')) || (await visible(B, '.mgc-capa')))) {
      await A.waitForTimeout(1400); // que termine de girar
      const texto = await A.locator('.mgc-texto-tarjeta').first().textContent().catch(() => '?');
      log('tarjeta:', texto, '|', await A.locator('.mgc-quien').first().textContent().catch(() => ''));
      await A.screenshot({ path: cap('magnate-tarjeta-desktop.png') });
      await B.screenshot({ path: cap('magnate-tarjeta-celular.png') });
      for (const P of [A, B]) if (await visible(P, '.mgc-aceptar')) await P.click('.mgc-aceptar');
      tarjetaVista = true;
    }
    const nA = await A.locator('.mg-props li').count();
    if (tarjetaVista && tituloCompra && nA >= 4) break;

    let hizo = false;
    for (const P of [A, B]) {
      if (await visible(P, '.mgc-modal')) await P.keyboard.press('Escape');
      if (await visible(P, 'button:has-text("No pujo más")')) {
        await P.click('button:has-text("No pujo más")');
        hizo = true;
        continue;
      }
      if (await visible(P, 'button:has-text("Comprar por"):not([disabled])')) {
        if (!tituloCompra && P === A) {
          await P.click('button:has-text("Ver título")');
          await P.waitForSelector('.mgc-modal');
          await P.waitForTimeout(600);
          await P.screenshot({ path: cap('magnate-titulo-compra-desktop.png') });
          await P.keyboard.press('Escape');
          tituloCompra = true;
        }
        await P.click('button:has-text("Comprar por")');
        hizo = true;
        continue;
      }
      if (await visible(P, 'button:has-text("No, a subasta")')) {
        await P.click('button:has-text("No, a subasta")');
        hizo = true;
        continue;
      }
      if (await visible(P, 'button:has-text("Tirar dados")')) {
        await P.click('button:has-text("Tirar dados")');
        hizo = true;
        continue;
      }
      if (await visible(P, 'button:has-text("Terminar turno")')) {
        await P.click('button:has-text("Terminar turno")');
        hizo = true;
        continue;
      }
      if (await visible(P, 'button:has-text("Pagar $50")')) {
        await P.click('button:has-text("Pagar $50")');
        hizo = true;
      }
    }
    await A.waitForTimeout(hizo ? 350 : 700);
  }
  if (!tarjetaVista) throw new Error('no salió ninguna tarjeta');

  // vista Cartas en las dos pantallas
  for (const P of [A, B]) {
    if (await visible(P, '.mgc-modal')) await P.keyboard.press('Escape');
    await P.click('.mgc-selector button:has-text("Cartas")');
    await P.waitForSelector('.mgc-pilas');
  }
  await A.locator('.mgc-pilas').scrollIntoViewIfNeeded();
  await A.waitForTimeout(300);
  await A.locator('.mg-panel').screenshot({ path: cap('magnate-cartas-desktop.png') });
  await B.locator('.mgc-pilas').scrollIntoViewIfNeeded();
  await B.waitForTimeout(300);
  await B.screenshot({ path: cap('magnate-cartas-celular.png') });
  // la preferencia se guarda
  const pref = await A.evaluate(() => localStorage.getItem('magnate-vista-propiedades'));
  if (pref !== 'cartas') throw new Error('no se guardó la preferencia: ' + pref);
  await A.reload();
  await A.waitForSelector('.mgc-pilas');
  log('la vista Cartas se mantiene al recargar');

  // una carta en grande en el celular
  if (await B.locator('.mgc-en-pila').count()) {
    await B.locator('.mgc-en-pila').last().click();
    await B.waitForSelector('.mgc-modal');
    await B.waitForTimeout(600);
    await B.screenshot({ path: cap('magnate-carta-grande-celular.png') });
    await B.keyboard.press('Escape');
  }
  // lista intacta
  await A.click('.mgc-selector button:has-text("Lista")');
  await A.waitForSelector('.mg-props li');
  log('vista Lista OK');
  if (errores.length) throw new Error('Errores en la página: ' + errores.join(' | '));
  log('SIN ERRORES DE JAVASCRIPT');
  await b.close();
})().catch((e) => {
  console.error('FALLÓ:', String(e).slice(0, 1500));
  process.exit(1);
});
