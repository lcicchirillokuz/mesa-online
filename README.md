# 🎲 Mesa Online

Plataforma para jugar juegos de mesa por turnos **online con amigos, en salas privadas**.

Juegos incluidos:
- **Conquista** — estrategia de conquista mundial (50 países, dados, tarjetas y objetivos secretos), de 2 a 6 jugadores.
- **Magnate** — comprá barrios de Buenos Aires, construí casas y hoteles, intercambiá y fundí a tus amigos, de 2 a 6 jugadores (reglas en [games/magnate/REGLAS.md](games/magnate/REGLAS.md)).
- **Ta-te-ti** — el clásico, para probar que todo anda.

> Conquista está inspirado en el clásico juego argentino de estrategia; "TEG" es una marca registrada,
> por eso en pantalla el juego se llama **Conquista** y la plataforma **Mesa Online**.

Hecho con TypeScript, [boardgame.io](https://boardgame.io), React + Vite y Node. Corre bien en una compu modesta y se publica gratis en Render.
Cómo está armado por dentro: ver [PLAN.md](PLAN.md).

---

## 1. Correrlo en tu compu

Necesitás **Node.js 20 o más nuevo** (bajalo de https://nodejs.org, versión LTS). Funciona en Windows, Mac y Linux.

Abrí una terminal (en Windows: PowerShell) en la carpeta del proyecto y ejecutá:

```bash
npm install
npm run dev
```

`npm run dev` levanta dos cosas con un solo comando:

| Qué | URL |
|---|---|
| **La página (abrí esta)** | http://localhost:5173 |
| El servidor de partidas (API + WebSockets) | http://localhost:8000 |

Cuando cambiás código, la página se actualiza sola y el servidor se reinicia solo. Para cortar: `Ctrl + C`.

### Otros comandos

```bash
npm test          # corre todos los tests (vitest)
npm run typecheck # revisa los tipos de TypeScript
npm run build     # compila la página (dist/client) y el servidor (dist/server)
npm start         # corre la versión compilada, todo en http://localhost:8000
npm run generar:mapa  # vuelve a generar el mapa del mundo (games/teg/mapa-geo.ts); solo si cambiás scripts/generar-mapa.mjs
```

Prueba de punta a punta (con el servidor corriendo en otra terminal):

```bash
npm run prueba:servidor                                   # contra http://localhost:8000
# en PowerShell, para otra URL:  $env:URL="http://localhost:5173"; npm run prueba:servidor
```

Crea salas, une dos jugadores por WebSocket, juega un ta-te-ti completo, prueba el chat y hace jugadas de Conquista.

---

## 2. Probar con dos pestañas (como si fueran dos jugadores)

1. Abrí http://localhost:5173, escribí un nombre (ej. "Lorenzo"), elegí **Conquista**, cantidad de jugadores **2** y tocá **Crear sala**. Aparece un **código de 5 letras**.
2. Abrí **otra pestaña** en http://localhost:5173. Te va a ofrecer "Volver a mi lugar": ignoralo, cambiá el nombre (ej. "Ana"), escribí el código en **Unirme con un código** y tocá **Unirme**.
3. En la primera pestaña aparece Ana en la sala de espera. Tocá **Empezar partida** (solo quien creó la sala puede).
4. ¡A jugar! Cada pestaña es un jugador distinto. Si recargás una pestaña, volvés a tu lugar.

Tip: también podés usar una ventana de incógnito u otro navegador. Para jugar con amigos en la misma red Wi-Fi, Vite muestra una dirección tipo `http://192.168.x.x:5173` que pueden abrir desde el celular.

---

## 3. Cómo se juega Conquista (resumen)

1. **Colocación inicial**: los países se reparten al azar con 1 ejército. Cada jugador pone 5 ejércitos y en la segunda vuelta 3.
2. **Cada turno**:
   - **Incorporar**: recibís países/2 (mínimo 3) + bonus por continentes completos (Asia 7, Europa 5, América del Norte 5, América del Sur 3, África 3, Oceanía 2). Tocá tus países para ponerlos (de a 1, de a 5 o todos). Acá también se **canjean tarjetas**: 3 iguales o 3 distintas (⭐ comodín vale por cualquiera) → 4, 7, 10 y después +5 cada vez.
   - **Atacar**: tocá un país tuyo con 2+ ejércitos y después un enemigo limítrofe (se marca con un anillo rojo). Los dados se comparan de mayor a menor y **el empate gana el que defiende**. Si conquistás, pasa 1 ejército y podés pasar 1 o 2 más.
   - **Reagrupar**: mové ejércitos entre países tuyos limítrofes (siempre queda al menos 1).
   - Si conquistaste algo en el turno, al terminarlo recibís una tarjeta.
3. **Ganás** cumpliendo tu **objetivo secreto** o el **objetivo común: ocupar 30 países**. Si eliminás a alguien, te quedás con sus tarjetas.

Abajo a la derecha está el **chat** de la sala, y arriba el botón **Abandonar partida**.

---

## 4. Publicarlo gratis en Render (paso a paso)

El proyecto ya trae `render.yaml`: un solo servicio web gratuito que sirve la página, la API y los WebSockets.

1. **Subí el proyecto a GitHub**
   - Creá un repositorio nuevo (vacío) en https://github.com/new, por ejemplo `mesa-online`.
   - En la carpeta del proyecto (ya es un repositorio git con un commit):
     ```bash
     git remote add origin https://github.com/TU_USUARIO/mesa-online.git
     git branch -M main
     git push -u origin main
     ```
2. **Creá tu cuenta en Render**: entrá a https://render.com → **Get Started** → **GitHub** (te registrás con tu cuenta de GitHub y le das permiso a ver tus repos).
3. **Creá el servicio** (cualquiera de las dos formas):
   - **Opción A — Blueprint (recomendada)**: en el panel, **New → Blueprint**, elegí el repo `mesa-online`. Render lee `render.yaml` y arma todo solo. Tocá **Apply**.
   - **Opción B — Web Service a mano**: **New → Web Service**, elegí el repo y completá:
     - Runtime: **Node**
     - Build Command: `npm install && npm run build`
     - Start Command: `npm start`
     - Instance Type: **Free**
     - (opcional) Environment → `NODE_VERSION` = `20.18.0`
4. Esperá a que termine el build (unos minutos la primera vez). Te da una dirección tipo `https://mesa-online.onrender.com`. ¡Esa es la que les pasás a tus amigos!
5. Cada `git push` a `main` vuelve a publicar solo.

**Ojo con el plan gratis:**
- El servicio **se duerme después de ~15 minutos sin uso** y la primera visita tarda **alrededor de 1 minuto en despertarlo**. Abrilo un ratito antes de jugar.
- Las partidas se guardan **en memoria**: si el servicio se duerme o se reinicia, **las salas abiertas se pierden**. Para una noche de juego no es problema; no dejes partidas colgadas para otro día.

---

## 5. Agregar un juego nuevo

Cada juego vive en su carpeta `games/<id>/` y no toca a los demás. Los pasos detallados están en [PLAN.md](PLAN.md#7-cómo-agregar-un-juego-nuevo). En resumen: reglas (`juego.ts`) con tests, pantalla (`Tablero.tsx`), `index.ts` con los datos del juego, y una línea en `games/registro.ts`.

Si se lo pedís a una IA, usá este prompt:

```
Leé PLAN.md y mirá cómo está hecho el módulo del TEG. Agregá un juego nuevo: [NOMBRE]. Reglas: [PEGÁ ACÁ LAS REGLAS]. Jugadores: [MÍNIMO a MÁXIMO]. Hacé los datos, las reglas con tests y la pantalla, sin tocar los otros juegos.
```

Después: `npm test`, `npm run build`, probalo con dos pestañas y hacé `git push`.

---

## 6. Limitaciones conocidas

- Partidas en memoria (se pierden si el servidor se reinicia); se borran solas tras 12 h sin actividad.
- El historial del chat no se guarda: si recargás, ves solo los mensajes nuevos.
- La cantidad de jugadores se elige al crear la sala y la partida empieza cuando están todos los lugares ocupados.
- Si un jugador abandona en Conquista, sus países quedan en el mapa (se pueden conquistar) y se saltean sus turnos.
- Reglas de Conquista simplificadas (ver PLAN.md, sección 5): sin pactos, sin el bonus de 2 ejércitos por tarjeta de país propio, sin límite de tarjetas en mano.
- El mapa es geográfico pero "tallado" como el tablero clásico (algunos países agrupan varios reales; ver PLAN.md, sección 8). Se puede acercar con la rueda, pellizcando o con los botones + / −, y arrastrar.
