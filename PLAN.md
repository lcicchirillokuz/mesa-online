# PLAN — Mesa Online

Plataforma para jugar juegos de mesa por turnos con amigos, online, en salas privadas.
Primer juego grande: **Conquista** (estrategia de conquista mundial al estilo del juego argentino clásico de 50 países).
Juego de prueba: **Ta-te-ti**.

> "TEG" es una marca registrada. Por eso en pantalla el juego se llama **Conquista** y la plataforma **Mesa Online**.
> La carpeta del módulo se llama `games/teg` solo por comodidad interna.

---

## 1. Tecnología

| Parte | Qué usamos | Por qué |
|---|---|---|
| Lenguaje | TypeScript en todo | Un solo lenguaje, errores detectados antes de jugar |
| Reglas y multijugador | [boardgame.io](https://boardgame.io) 0.50.2 | Turnos, fases, azar seguro, info secreta y sincronización ya resueltos |
| Pantalla | React 18 + Vite 5 | Liviano y rápido para compilar en una compu modesta |
| Servidor | Node 20 + Koa (el `Server` de boardgame.io) | Un único proceso: API, WebSockets y archivos estáticos |
| Tests | Vitest | Rápido, sin configuración extra |
| Deploy | Render, plan gratis (`render.yaml`) | Un solo servicio web, con WebSockets |

**En producción hay un solo servicio Node** (`dist/server/index.cjs`) que en el mismo puerto (`process.env.PORT`):
- sirve la página ya compilada (`dist/client`),
- atiende la API de lobby de boardgame.io (`/games/...`) y la nuestra (`/api/...`),
- y los WebSockets de las partidas (`/socket.io`).

**En desarrollo** (`npm run dev`) corren dos procesos con un solo comando (concurrently):
- Vite en `http://localhost:5173` (la página, con recarga en caliente) que hace de *proxy* hacia el servidor,
- el servidor en `http://localhost:8000` (se recompila con esbuild y se reinicia solo al guardar).

---

## 2. Estructura de carpetas

```
juegos-online/
├── games/                      ← TODOS los juegos viven acá
│   ├── tipos.ts                ← interfaz común de un módulo de juego
│   ├── registro.ts             ← lista de juegos (una línea por juego)
│   ├── tateti/                 ← juego de prueba
│   │   ├── index.ts            ← exporta el módulo (meta + reglas + tablero)
│   │   ├── juego.ts            ← reglas (boardgame.io)
│   │   ├── juego.test.ts
│   │   ├── Tablero.tsx         ← pantalla (React)
│   │   └── tablero.css
│   └── teg/                    ← Conquista
│       ├── index.ts            ← exporta el módulo
│       ├── datos.ts            ← 50 países, continentes, fronteras, símbolos de tarjetas
│       ├── reglas.ts           ← reglas puras (dados, canjes, ejércitos, objetivos, victoria)
│       ├── juego.ts            ← la partida en boardgame.io (fases, movimientos, playerView)
│       ├── mapa-geo.ts         ← GENERADO: formas de los 50 países, costas, grilla, fichas
│       ├── mapa.ts             ← ayudas de dibujo (colores, carteles, conexiones que dan la vuelta)
│       ├── MapaMundo.tsx       ← mapa SVG geográfico con zoom/arrastre, fichas y conexiones
│       ├── Tablero.tsx         ← mapa + panel lateral (turno, dados, objetivo, tarjetas, jugadores)
│       ├── mapa.test.ts        ← tests del dibujo (50 formas, fichas, fronteras visibles)
│       ├── tablero.css
│       ├── datos.test.ts       ← tests del mapa
│       ├── reglas.test.ts      ← tests de dados, canjes, ejércitos y victoria
│       └── juego.test.ts       ← tests de movimientos y partidas simuladas completas
├── src/
│   ├── server/index.ts         ← servidor único (boardgame.io + API de salas + estáticos)
│   └── client/                 ← la plataforma (lobby, sala de espera, partida, chat)
│       ├── main.tsx, App.tsx
│       ├── Inicio.tsx          ← nombre, elegir juego, crear sala o unirse con código
│       ├── SalaEspera.tsx      ← jugadores que van entrando; el creador inicia
│       ├── Partida.tsx         ← cliente de boardgame.io + marco común (chat, abandonar, resultado)
│       ├── api.ts, sesion.ts   ← llamadas al servidor y localStorage
│       └── estilos.css
├── scripts/
│   ├── dev-servidor.cjs        ← servidor en modo desarrollo (esbuild + reinicio)
│   └── prueba-servidor.ts      ← prueba de punta a punta contra un servidor corriendo
├── index.html, vite.config.mts, tsconfig.json, package.json
├── render.yaml                 ← deploy en Render
├── PLAN.md                     ← este archivo
└── README.md                   ← cómo correrlo y publicarlo
```

---

## 3. Interfaz de un módulo de juego

Cada juego es una carpeta `games/<id>/` cuyo `index.ts` exporta `modulo` con esta forma (ver `games/tipos.ts`):

```ts
export interface ModuloJuego {
  meta: {
    id: string;            // igual al nombre de la carpeta y a juego.name
    nombre: string;        // lo que se ve en pantalla
    descripcion: string;
    minJugadores: number;
    maxJugadores: number;
  };
  juego: Game;             // reglas de boardgame.io (corre en el servidor, sin React)
  cargarTablero: () => Promise<{ default: ComponentType<BoardProps> }>; // import('./Tablero')
}
```

Convenciones que la plataforma aprovecha:

1. **Reglas en el servidor.** Todos los movimientos se declaran como `{ move, client: false }`: solo los ejecuta el servidor, que valida y devuelve `INVALID_MOVE` si algo no corresponde.
2. **Azar** siempre con `random` de boardgame.io (`random.D6()`, `random.Shuffle()`): lo siembra el servidor.
3. **Información secreta** con `playerView`: el navegador de cada jugador recibe solo lo que puede ver.
4. **Fin de partida**: `endIf` devuelve `{ ganador: '<playerID>', motivo: '...' }` o `{ empate: true, motivo: '...' }`. El marco común muestra el cartel de resultado.
5. **Abandonar**: si el juego define un movimiento `abandonar` que cualquier jugador puede hacer en cualquier momento (los que no están en turno quedan en una etapa `espera` cuyo único movimiento es `abandonar`), el botón "Abandonar partida" lo llama antes de salir.
6. El tablero recibe las props normales de boardgame.io (`G`, `ctx`, `moves`, `playerID`, `matchData`…). Chat, barra superior y botón de abandonar los pone la plataforma: el tablero no se ocupa de eso.

El **registro** (`games/registro.ts`) es una lista: agregar un juego es sumar un `import` y una entrada. Ningún otro juego se toca.

---

## 4. Cómo funcionan las salas

1. **Crear**: el creador escribe su nombre, elige juego y cantidad de jugadores. El cliente llama a la API de lobby de boardgame.io (`createMatch` con `unlisted: true`) y después `joinMatch` en el lugar 0.
2. **Código de 5 letras**: el servidor usa un generador propio de `matchID` (`uuid` del `Server`), así que **el código ES el matchID** (letras sin I ni O para no confundir). Las credenciales sí son UUID largos (`generateCredentials`).
3. **Unirse**: con el código, el cliente consulta `GET /api/salas/:codigo` (devuelve el juego, los lugares y si empezó) y hace `joinMatch` en el primer lugar libre.
4. **Sala de espera**: todos ven quién entró (se consulta cada 1,5 s). Solo el creador (lugar 0, verificado con sus credenciales) puede empezar, y solo cuando están todos: `POST /api/salas/:codigo/iniciar`. El servidor marca la sala como iniciada y desde ahí rechaza nuevas entradas.
5. **Partida**: cada navegador monta el `Client` de boardgame.io con multijugador `SocketIO` (mismo origen), con `matchID`, `playerID` y `credentials`.
6. **Recargar la página**: `matchID` (código), `playerID`, credenciales, juego y nombre se guardan en `localStorage`. Al volver, la app consulta la sala y te devuelve a tu lugar (sala de espera o partida).
7. **Link de invitación**: `https://<sitio>/?sala=ABCDE` precarga el código.
8. **Limpieza**: el servidor guarda las partidas en memoria y borra las que no tuvieron actividad en 12 horas. Si el servidor se reinicia (en Render gratis pasa al "dormirse"), las salas se pierden.

---

## 5. Reglas de Conquista implementadas

- **Reparto**: los 50 países se mezclan y se reparten entre 2 y 6 jugadores, 1 ejército en cada uno. Colores: rojo, azul, verde, amarillo, violeta, naranja.
- **Colocación inicial (simplificada)**: dos rondas; en la primera cada jugador pone 5 ejércitos y en la segunda 3, en sus países.
- **Turno** en tres etapas:
  1. **Incorporar**: países/2 (redondeado para abajo, mínimo 3) + bonus por continente completo (Asia 7, Europa 5, América del Norte 5, América del Sur 3, África 3, Oceanía 2). Si no hay canje posible, al poner el último ejército pasa solo al ataque.
  2. **Atacar**: desde un país propio con 2 o más ejércitos a un limítrofe enemigo. Atacante tira hasta 3 dados (ejércitos − 1), defensor hasta 3 (sus ejércitos). Se comparan de mayor a menor; el empate lo gana el defensor. Al conquistar pasa 1 ejército obligatorio y se ofrece pasar 1 o 2 más.
  3. **Reagrupar**: mover ejércitos entre países propios limítrofes dejando al menos 1. Los ejércitos que llegaron por reagrupe en este turno no se vuelven a mover.
- **Tarjetas**: 50 (una por país) con galeón, cañón o globo, y 2 comodines (Argentina y Taimir). Si conquistaste al menos un país en el turno, al terminarlo tomás una. Si el mazo se vacía se mezclan las usadas. Canje (en la etapa de incorporar): 3 iguales o 3 distintas (el comodín vale por cualquiera); vale 4, 7, 10 y después +5 cada vez (15, 20…), contando los canjes de cada jugador.
- **Objetivos secretos** (al azar, sin repetir): 9 de ocupación estilo clásico y 6 de "destruir al ejército X". Si el color no está en juego o es el propio, hay que destruir al jugador siguiente en el orden de turnos. Si a la víctima la elimina otro, queda el **objetivo común: ocupar 30 países**.
- **Eliminación**: el que pierde su último país queda fuera (se saltean sus turnos) y quien lo eliminó se queda con sus tarjetas.
- **Abandonar**: el jugador deja de jugar; sus países quedan en el mapa y se pueden conquistar. Si queda un solo jugador activo, gana.
- **Victoria**: se controla siempre para el jugador en turno (objetivo secreto u objetivo común) y en cualquier momento "último en pie".

Simplificaciones respecto del juego de caja (documentadas a propósito): no hay ronda de incorporación simultánea para todos al principio de cada vuelta; no se cobran los 2 ejércitos extra por tener la tarjeta de un país propio; no hay límite de tarjetas en la mano; no hay pactos ni "misiones de 3 países limítrofes".

---

## 6. Lista de pasos (estado)

1. [x] Proyecto TypeScript único con Vite, servidor boardgame.io, scripts `dev`, `build`, `start`, `test`.
2. [x] Interfaz de módulo + registro de juegos.
3. [x] Ta-te-ti para probar el sistema de módulos.
4. [x] Lobby: nombre, elegir juego, crear sala (código de 5 letras) o unirse; sala de espera; inicia el creador; volver al lugar al recargar.
5. [x] Datos del mapa (50 países, fronteras terrestres y marítimas) con tests.
6. [x] Reglas de Conquista en el servidor, con tests de dados, canjes, ejércitos, victoria y partidas simuladas completas de 2 a 6 jugadores.
7. [x] Pantalla: mapa SVG esquemático clickeable, panel lateral, dados animados, registro, responsive.
7b. [x] Mapa geográfico tipo tablero clásico (Natural Earth, dominio público) generado offline con `npm run generar:mapa`; zoom y arrastre; fichas 3D; interfaz oscura más "de juego".
8. [x] Chat por sala (chat de boardgame.io) y botón "Abandonar partida".
9. [x] Deploy gratis en Render con `render.yaml`.
10. [ ] Ideas para después: guardar partidas en una base (para sobrevivir reinicios), sonido, reglas opcionales (pactos, tarjeta de país propio), más juegos.

---

## 7. Cómo agregar un juego nuevo

1. Crear `games/<id>/` copiando la forma de `games/tateti` (simple) o `games/teg` (completo).
2. `juego.ts`: reglas con boardgame.io (`name: '<id>'`, movimientos `client: false`, azar con `random`, secretos con `playerView`, `endIf` que devuelva `{ ganador, motivo }` / `{ empate, motivo }`, y un movimiento `abandonar`).
3. `Tablero.tsx`: componente React que recibe las props de boardgame.io (export default).
4. `index.ts`: exportar `modulo` con `meta`, `juego` y `cargarTablero: () => import('./Tablero')`.
5. Tests en `games/<id>/*.test.ts`.
6. Sumar una línea en `games/registro.ts`.
7. `npm test` y `npm run build`.

Prompt modelo para pedírselo a una IA:

> Leé PLAN.md y mirá cómo está hecho el módulo del TEG. Agregá un juego nuevo: [NOMBRE]. Reglas: [PEGÁ ACÁ LAS REGLAS]. Jugadores: [MÍNIMO a MÁXIMO]. Hacé los datos, las reglas con tests y la pantalla, sin tocar los otros juegos.

---

## 8. El mapa del mundo (cómo se genera)

`games/teg/mapa-geo.ts` lo escribe `scripts/generar-mapa.mjs` (`npm run generar:mapa`). No se corre en el build: el resultado queda en el repo y el navegador no carga librerías de mapas.

- **Datos:** países de Natural Earth 1:50m (dominio público) del paquete `world-atlas`. Solo se usan al generar (devDependencies: `world-atlas`, `topojson-*`, `polygon-clipping`, `polylabel`).
- **Asignación:** tabla `PAIS_REAL` (país real → país del juego). EE.UU., Canadá, Rusia, China y Malasia se cortan con cajas de longitud/latitud (`CORTES`); islas y territorios de ultramar se ubican por regla (`reglaPedazo`).
- **Proyección:** Miller, con el Pacífico cortado en 169° O (Alaska a la izquierda, Kamchatka/Japón a la derecha, como el tablero) y una lupa suave sobre Europa, Medio Oriente y Centroamérica para que entren las fichas.
- **Simplificación:** topología con bordes compartidos (sin huecos entre vecinos). El archivo pesa ~350 KB (~130 KB comprimido) y solo se descarga al abrir una partida de Conquista.
- **Fichas:** centro automático (polo de inaccesibilidad) o ajuste a mano en `FICHA_MANUAL`.
- Las reglas no cambian: las fronteras siguen saliendo de `datos.ts`. Las que no se ven como borde en el dibujo (cruces de mar, Gibraltar, Irán–Mongolia) se dibujan con líneas punteadas.

Compromisos del dibujo: Centroamérica y el Caribe van en México; Venezuela, Ecuador y las Guayanas en Colombia; Bolivia en Perú; Paraguay en Argentina; Irak en Turquía; Benelux, Suiza, Austria, Chequia, Dinamarca y Eslovenia en Alemania; los Balcanes, Hungría, Rumania y Grecia en Polonia; Ucrania, Bielorrusia y los bálticos en Rusia; Nueva Guinea y las islas de la Sonda en Java; Filipinas y Célebes en Borneo; Nueva Zelanda en Australia. Aral y Gobi se tocan en el dibujo aunque no son limítrofes.
