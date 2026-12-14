# Serpentia — Snake 3D

Snake 3D en el navegador con Three.js y Vite: gráficos PBR, serpiente de una sola pieza (tubo continuo) con cola animada y cascabel procedural, 10 mapas con flora y fauna propias y ciclo día/noche (sol, luna y cielo dinámico) y base de multijugador con servidor WebSocket autoritativo.

## Ejecutar

Requisitos: Node.js 18 o superior.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # genera dist/ (base './', apto para GitHub Pages)
npm run preview    # sirve dist/ en local
```

## Controles

| Acción | Tecla |
| --- | --- |
| Girar a la izquierda / derecha | `←` `→` o `A` `D` (móvil: botones ◀ ▶) |
| Pausa | `Espacio` |
| Volver al menú | `Esc` |
| Mostrar FPS, draw calls y triángulos | `F3` |

El movimiento es tipo tanque: solo se gira a izquierda o derecha, sin retroceso de 180°.

## Características

- **Serpiente continua:** un único `Mesh` generado desde una `CatmullRomCurve3` (buffers preasignados), con degradado de color, patrón por especie y normal map de escamas procedural.
- **10 serpientes:** pitón verde, cascabel, coral, víbora, mágica, cobra real (con capucha), anaconda, mamba negra, pitón reticulada y culebra listada, con vista previa 3D en el menú.
- **10 presas:** manzana, ratón, conejo, rana, pollo, huevo en el nido, pez, lagartija, pajarito y grillo (más la opción «Surtido»), cada una con su modelo procedural y su animación (saltos, picoteo, coleteo...).
- **Fauna y flora por mapa:** ciervos, cebras, jirafas, camellos, cabras, zorros, renos, garzas, cangrejos, ranas y lagartos que caminan o saltan por los bordes (y huyen si la serpiente se acerca); aves, mariposas, libélulas y murciélagos que vuelan con alas animadas (los nocturnos solo salen de noche).
- **Entrada profesional:** cola de giros (dos pulsaciones rápidas se aplican en orden), sin repetición de tecla, pausa automática al perder el foco y cámara con giro suave.
- **Cola y cascabel:** oscilación sinusoidal de la cola y sonido de cascabel sintetizado con Web Audio (ruido + filtro pasabanda + AM con LFO), sin archivos de audio.
- **10 mapas:** Bosque ancestral, Desierto al atardecer, Templo de sakura, Tundra nocturna, Sabana africana, Selva tropical, Playa tropical, Tierras volcánicas, Montañas alpinas y Pantano brumoso, con vegetación instanciada, partículas ambientales, aurora, mar y linternas.
- **Ciclo día/noche:** `applyTimeOfDay(t)` mueve sol y luna (ambos con sombras), el cielo (shader con estrellas), la niebla, la exposición y la luz ambiental. Automático o manual desde Opciones.
- **Render:** `MeshStandardMaterial`/`MeshPhysicalMaterial`, ACES, sombras `PCFSoft`, SMAA + bloom sutil + `OutputPass`. Calidad Alta/Media/Baja.

## Estructura

```
src/
  core/      GameLoop, Input, Audio (incl. cascabel), State, Debug, NetworkManager
  world/     Scene, Materials, Maps, Decor, Fauna, Models (flora/fauna/presas), DayNightCycle
  entities/  Snake (lógica), SnakeTube, SnakeHead, SnakeRig, SnakeTypes, Food, Particles
  ui/        Menu, Overlays, SnakePreview, styles.css
server/      Servidor WebSocket (Node + ws)
public/      hdri/ y textures/ (ver sus README)
legacy/      index.html original (monolito) como referencia
```

## Multijugador (base)

Estado actual: el **servidor** es funcional (salas con código de 6 caracteres, simulación autoritativa a tick fijo de 140 ms, snapshots a ~15 Hz, hasta 4 jugadores, las serpientes que mueren se convierten en comida) y el **cliente** tiene la capa de red (`src/core/NetworkManager.js`) y un lobby en el menú. **Todavía no se dibuja la partida multijugador en el cliente** (falta interpolar los snapshots y renderizar varias serpientes); el modo un jugador no se ve afectado.

### Levantarlo en local

```bash
cd server
npm install
npm start          # ws://localhost:8080  (variable PORT para cambiarlo)
npm test           # prueba de humo: 2 clientes, sala, partida y fin
```

Después, en el juego: Multijugador → Conectar → Crear sala / Unirse con el código.

### Protocolo (JSON)

Cliente → servidor: `{t:'create',name}`, `{t:'join',code,name}`, `{t:'start'}` (solo anfitrión), `{t:'input',dir:-1|1,ts}`, `{t:'leave'}`, `{t:'ping',ts}`.
Servidor → cliente: `hello`, `room`, `start`, `snap` (serpientes y comida con posiciones planas `[x,y,x,y…]`, `tick`, `tickMs`, `elapsed`), `end`, `error`, `pong`.

### Despliegue del servidor

Es un proceso Node sin estado en disco; necesita WebSocket (`wss://` detrás de HTTPS).

- **Railway:** nuevo proyecto desde este repositorio, *Root Directory* = `server`, comando de inicio `npm start`. Railway define `PORT` automáticamente.
- **Fly.io:** desde `server/` ejecuta `fly launch` (puerto interno 8080) y `fly deploy`.

Para que el cliente use tu servidor, compila con `VITE_WS_URL=wss://tu-servidor npm run build` (o escribe la URL en el lobby).

## Publicar el juego online (GitHub Pages)

El modo un jugador es 100 % estático (`npm run build` → `dist/`), así que GitHub Pages lo sirve gratis y cualquiera con el enlace puede jugar. El repositorio incluye `.github/workflows/deploy.yml`, que compila y despliega en cada push a `main`.

1. Sube el código a GitHub (`git push`).
2. En el repositorio: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Espera a que termine la acción *Desplegar en GitHub Pages* (pestaña Actions). El enlace será `https://TU_USUARIO.github.io/snake-3d-realista/`.

El multijugador necesita el servidor Node aparte (Railway/Fly.io, ver arriba): GitHub Pages no ejecuta servidores.

## Rendimiento

La calidad gráfica se baja sola (Alta → Media → Baja) si los FPS medios son bajos; elegir una calidad a mano en Opciones desactiva ese ajuste. En equipos modestos o móviles se arranca en Media.

## Créditos y assets

- No se usan imágenes, HDRI ni audio externos: las texturas (suelo, muros, escamas) y los sonidos son procedurales. El entorno de reflexión es `RoomEnvironment` de Three.js. Las carpetas `public/hdri` y `public/textures` están preparadas para assets CC0 (p. ej. Poly Haven, ambientCG); su origen debe anotarse en sus README.
- [Three.js](https://threejs.org) (MIT) y [Vite](https://vitejs.dev) (MIT); [ws](https://github.com/websockets/ws) (MIT) en el servidor.
- Tipografías: Bricolage Grotesque y DM Sans vía Google Fonts (SIL OFL).

## Limitaciones conocidas

- Sin HDRI real todavía (se usa `RoomEnvironment` como respaldo).
- Sin modo "cartoon", agua con reflejos en tiempo real ni LOD de vegetación (la vegetación va instanciada).
- Rendimiento no medido en GPU integrada real; usa `F3` y la calidad Media/Baja si hace falta.


## Modo online: Arena masiva, salas de amigos y ranking

- **🌍 Arena masiva**: mundo de 140×140 celdas compartido. Cada instancia admite 120 jugadores reales y se rellena con bots; cuando se llena, el servidor abre otra (hasta `MAX_SHARDS`, 20 por defecto → 2400 jugadores por proceso según el hardware). El servidor es autoritativo, usa un mapa de ocupación O(1) por celda y envía a cada jugador solo lo que hay a su alrededor (≈4 KB por snapshot). `npm test` en `server/` simula 120 jugadores: ~0,2 ms por tick.
- **👥 Con amigos**: sala privada de hasta 8 con código de 6 caracteres o enlace (`?sala=CODIGO`). Gana el último con vida.
- **🏆 Ranking**: top diario e histórico (se guarda en `server/data/ranking.json`) y campeones recientes. El "premio" es el texto de la variable `PRIZE_TEXT` (por defecto un título); entregar premios reales (dinero, objetos) y evitar trampas con cuentas verificadas es responsabilidad de quien opere el servidor: aquí los nombres no están autenticados.

### Poner el servidor online
GitHub Pages solo sirve archivos estáticos, así que el servidor (`server/`) debe alojarse aparte (Render, Railway, Fly.io, un VPS…). Con `render.yaml` basta conectar el repo en Render. Después:
1. Copia la URL pública como `wss://tu-servidor.onrender.com`.
2. En GitHub: Settings → Secrets and variables → Actions → **Variables** → `WS_URL` = esa URL, y vuelve a lanzar el workflow. El juego en Pages se conectará solo.

En local: `cd server && npm install && npm start` y abre el juego (`ws://localhost:8080` por defecto).

## Cámaras, controles y tamaño del mapa

- **Cámara fija (principal):** encuadra todo el tablero sin girar. Se mueve con las **4 flechas** (o WASD) con **zoom libre** (rueda del ratón, teclas + / −, botones ＋ － o pellizco en móvil). El zoom, la cámara y el tipo de controles táctiles **se guardan** y se mantienen entre niveles y sesiones. En teléfonos, antes de empezar aparece un panel para configurarlos (zoom, cámara, cruceta o solo deslizar).
- **Primera persona:** con las **2 flechas** (← → o A / D) giras a izquierda o derecha. Incluye viñeta suave mientras gira para evitar mareo.
- **C** (o el botón 📷 / Opciones) cambia entre las dos. En el modo online los giros son siempre relativos (◀ ▶).
- **Tamaño del mapa** (Opciones): pequeño 15×15, mediano 25×25 (por defecto), grande 35×35, enorme 45×45. La vegetación y la fauna se escalan.

## Niveles: tablero creciente y serpiente que conserva su tamaño

- **La serpiente mantiene su longitud** al pasar de nivel (si mueres, reintentas con la longitud con la que empezaste ese nivel). Para que siga siendo jugable, se limita al 22 % del tablero y el cuerpo empieza enroscado en filas.
- **Obstáculos variados y en proporción al mapa:** cuanto más grande el tablero, más obstáculos (hasta ~7 % de las casillas), mezclando formas según el mapa (troncos, rocas, arbustos, cañas, cactus, bloques de nieve/adobe/basalto, faroles…).
- **Lo que crece es el tablero**, a la par que la serpiente (15×15 en el nivel 1 → 60×60 en el 100) **y la cantidad de obstáculos** con los que se puede chocar.
- **Bordes y obstáculos según el mapa:** cercas de troncos (bosque, sakura, pantano), cañas (playa, sabana, selva) y muros de bloques (adobe en desierto, nieve en tundra, piedra en montaña, basalto en volcán). Obstáculos: troncos, bloques de nieve/adobe/basalto o rocas.
- El tamaño de mapa de Opciones solo afecta al modo libre.

## Grupos de niveles

- **El Camino de la Cobra** (100 niveles, 10 mapas): el mapa de niveles es una serpiente larga que **empieza en la cola** (nivel 1). Cada 10 niveles hay un jefe. En la **cabeza**, sentada en su trono, está el **nivel 100: la Cobra Rey**, a velocidad máxima, 80 presas y 12 % del tablero lleno de obstáculos. Está pensado para que nadie lo pase.
- **Maravillas del Mundo** (40 niveles, 8 mapas, 5 niveles por maravilla): Gran Muralla China, Petra, Cristo Redentor, Machu Picchu, Chichén Itzá, Coliseo de Roma, Taj Mahal y Pirámides de Giza. El tablero está **dentro** del monumento (arena del Coliseo, patio de la Muralla, plaza de Petra, andenes de Machu Picchu, Juego de Pelota de Chichén…) con gradas, escalones y agua (canal del Taj, cenote, Nilo con falucas). Todo procedural (`src/world/Surround.js`), sin texturas externas. Su progreso es independiente del Camino. Los obstáculos son la fauna y flora de cada lugar (pandas en la Muralla, camellos en Petra y Giza, llamas en Machu Picchu, jaguares en Chichén Itzá, lobos y columnas rotas en el Coliseo, elefantes y fuentes en el Taj Mahal…). El Coliseo es ovalado como el original y el tablero queda en el centro de la arena.
- **Recompensas por nivel:** al llegar al nivel indicado se **desbloquean gratis** (🎁 en el mapa de niveles). Con monedas se pueden comprar antes de llegar. Superar una maravilla desbloquea la siguiente para el modo libre.

## Dificultad y mapa de niveles

- Ya no hay botones de dificultad: **va integrada en los niveles** (la velocidad sube poco a poco, y también las presas, los obstáculos y el tamaño del tablero).
- **Mapa de niveles:** una serpiente larga cuyo cuerpo lleva los 100 niveles como huevos. Los superados aparecen con el cascarón roto, el actual brilla, los bloqueados llevan candado y cada 10 hay un jefe 👑. Al tocar uno se ven sus datos y se puede jugar.

## Jugadores y ranking

- Antes de jugar hay que escribir un **nombre** (en el menú). Cada nombre tiene su **propio perfil** en el dispositivo: nivel, monedas, desbloqueos y **puntos** (1 por presa + bonus de nivel; no se gastan en la tienda).
- **Ranking → Jugadores** lista a todos los jugadores del dispositivo por puntos. Las pestañas *Online* usan el servidor (arena y salas), que registra la puntuación por nombre.

## Progresión: campaña de 100 niveles, monedas y tienda

- **Campaña (niveles 1–100):** cada nivel pide más presas (5 → 30), la serpiente va más rápida (hasta el doble en el nivel 100) y, desde el nivel 5, aparecen rocas (siempre dejando el tablero conexo). Cada 10 niveles hay un **nivel jefe** (más presas, doble bonus) y cambia el **mapa**: 10 etapas, una por cada mapa.
- **Monedas 🪙:** cada presa comida da monedas (más en niveles altos) y cada nivel superado da un bonus. Se gastan en el menú: pulsa dos veces una tarjeta bloqueada para comprarla.
- **Desbloqueos:** serpientes, presas, mapas y tamaños de tablero exigen un nivel mínimo y, algunos, un precio. La pantalla **Progreso** muestra el camino completo. Títulos por tramo (Huevo → Ouroboros).
- **Modo libre:** sin niveles, con el mapa y la presa que elijas, a velocidad normal (las presas también dan monedas).
- El progreso se guarda en el navegador (`localStorage`), no en una cuenta: se puede borrar o editar. El ranking online sí lo valida el servidor.
- **Anti-mareo (Opciones):** *Modo comodidad* (viñeta suave mientras la cámara gira y FOV sin pulsos al comer) y *Suavidad de giro* (1–10). Si la 1ª persona marea, prueba la cámara **Hombro** o la **Fija**.

## Música, sonidos y texturas
- **Música generativa por mapa** (`src/core/Audio.js`): cada mapa tiene su escala, tempo, instrumentos y percusión (flauta en el bosque, koto en Sakura, oud y darbuka en Petra/Giza, sitar en el Taj, taiko en el Coliseo…). Opciones → Música ON/OFF.
- **Sonido de cada presa** al comerla (chillido, croar, cacareo, crujido, chapoteo…) y llamadas ambientales de la fauna del mapa.
- **Coherencia por lugar**: el modo "presas surtidas" solo usa animales del hábitat; la fauna y la flora de cada mapa son de esa región (sin camellos en el desierto americano, sin cactus en Petra, sin faroles japoneses en el Taj…).
- **Texturas procedurales** (`src/world/Textures.js`): césped, arena, nieve, roca agrietada, grava, tierra, basalto, sillares, mármol y corteza; la arquitectura usa mapeo triplanar y el agua tiene normal animado.
