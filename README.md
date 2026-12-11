# DairyCraft 2.5D

Simulador isométrico 2.5D de una planta láctea para **Modelado y Simulación de
Sistemas de Eventos Discretos (167413)**, Fase 1 – Laboratorio 1, proyecto 1.

**Equipo:** Deivid Peñaloza · Paula Mendoza · Fabian Garcia · Daniel Castellanos
**Docente:** Ing. Harvey Michael Gamboa Peña

El juego es la interfaz de un modelo formal: 3 tanques con autómata de 6
estados, un lenguaje regular de reparación CIP, un supervisor de un único
circuito CIP y una red de Petri de 11 lugares y 6 transiciones con un lugar
monitor de prevención del deadlock.

La planta se puede ver en **3D con Three.js** (vista por defecto) o en el
modo isométrico 2.5D de Phaser. Ambas vistas comparten el mismo simulador y
el mismo modelo formal; `V` alterna entre ellas y `?vista=2d` fuerza el modo
2.5D.

## Video tutorial

**3:58 · 1280×720 · voz en español y subtítulos incrustados.** Recorre el
juego, la reparación CIP (`P S E A Z` → **Esperado: E**), el supervisor, la red
de Petri en vivo, el deadlock y la prevención con `Cupo: ON`.

- Release con video y ZIP: https://github.com/Danie041006/dairycraft-2.5d/releases/tag/v1.1.0
- Ver en GitHub: https://github.com/Danie041006/dairycraft-2.5d/blob/main/docs/video-tutorial.mp4
- Archivo: [`docs/video-tutorial.mp4`](docs/video-tutorial.mp4)
- Capítulos y detalles: [`docs/VIDEO.md`](docs/VIDEO.md)
- Juego publicado: https://dairycraft-2-5d.vercel.app/

## Requisitos

- Node.js **24 LTS** (o 22 LTS) y npm.
- Chrome o Edge **115+** con WebGL (para Phaser 4 y Three.js).
- Internet para cargar **Phaser 4.2.1** desde jsDelivr (no se instala por npm).
- **Three.js** se instala con npm y entra al bundle de la vista 3D.
- Opcional: JFLAP 7.1, PIPE2 y Java para abrir los modelos académicos.
- Opcional: tableta o teléfono para probar el táctil.

## Ejecutar

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # pruebas del modelo, simulador, ayudas y controles
npm run build      # genera dist/
npm run preview    # http://localhost:4173
npm run modelos    # regenera modelos/*.jff y modelos/petri/*.pnml
```

> En este entorno **arm64** el transformador de esbuild 0.28.2 se queda
> colgado al minificar; por eso `vite.config.js` usa `target: 'esnext'` y
> `minify: false`. El bundle queda en ~1,8 MB (394 kB gzip) por Three.js y
> el ZIP sigue muy por debajo de 25 MB. Si `npm run dev` se queda cargando,
> usa `npm run build && npm run preview`, que sirve el build ya compilado.

Para la hoja de arte:

```bash
npx serve .
# abrir http://localhost:3000/hoja-arte.html
```

## Controles

| acción | mouse / teclado | táctil |
|---|---|---|
| iniciar turno | **Turno Markov** o `Enter`; **Turno clásico** para llegadas fijas | tocar |
| abrir el HUD de un tanque | clic en el tanque | tocar |
| disparar un evento | clic en el botón del HUD | tocar |
| consola CIP | teclas P, S, E, A, Z + Enter | botones + Validar |
| pausa | `P` | botón Pausa |
| ver la red de Petri en vivo | botón **Red de Petri** o `R` | botón **Red de Petri** |
| inspector | `I` | botón Inspector |
| pronóstico de demanda | `M` o tarjeta **Demanda del silo** (Turno Markov) | tocar la tarjeta |
| velocidad | `1`, `2`, `4` | botones 1×, 2×, 4× |
| cerrar panel | `Esc` | botón × |
| fps y tiempo | `F1` | — |
| vista 3D / 2.5D | `V` o botón **Vista 3D** | botón **Vista 3D** |
| cámara 3D | arrastre + rueda | arrastre + pinza |
| cámara 2.5D | arrastre + rueda | arrastre + pinza |
| detener / arrancar embotelladora | clic en la embotelladora | tocar |
| prevención | botón **Cupo** | botón **Cupo** |
| activar / apagar cámara | **Gestos** o `G` | botón **Gestos** |

Abre **Red de Petri** durante el turno para ver el flujo de tokens, las
transiciones habilitadas y el último disparo sin detener la simulación. Toca
una transición para consultar su estado sin dispararla. Al finalizar, **Ver
red de Petri** muestra el marcado final, incluso si hubo interbloqueo.

**Turno Markov** simula llegadas de 0, 1 o 2 lotes de leche cada 15 s de
simulación. La tarjeta abre el pronóstico a 1–3 pasos y el laboratorio con la
trayectoria, la distribución estacionaria y 500 réplicas de demanda. Desde
Resultados, **Ver demanda** abre el mismo panel. Consulta el
[anexo del modelo](docs/modelo/markov.md).

En **Resultados → Minería del turno** (o `N`), explora el grafo de actividades
y las variantes observadas, consulta la conformidad de cada lote y compara los
tiempos del turno. El panel también simula una segunda bomba de frío con las
solicitudes observadas y exporta el CSV para PM4Py. Consulta el
[anexo de minería de procesos](docs/modelo/mineria-procesos.md).

### Gestos con cámara

Pulsa **Gestos** en el título o durante el turno y concede acceso a la cámara.
Levanta el índice y mueve la mano entera para apuntar. Mantén la palma en la
zona central de la cámara: un movimiento corto basta para llegar a los bordes.
Junta las yemas del pulgar y el índice como si agarraras un papel. El cursor
se queda sobre el blanco mientras cierras la pinza. Mantenerla cerrada permite
arrastrar fichas o la línea de tiempo; separa las yemas para soltar. Puedes
usar cualquiera de las manos.

| gesto | acción |
|---|---|
| pinza pulgar + índice | pulsar, arrastrar o soltar |
| palma abierta y movimiento | orbitar en 3D o desplazar la vista 2.5D |
| puño breve | pausar / seguir durante el turno |
| pulgar arriba sostenido | alternar Cupo durante el turno |
| deslizar dos dedos hacia la flecha del HUD | ejecutar un evento habilitado del tanque seleccionado |

En la consola de lavado CIP, usa dos dedos: **↑** añade la letra resaltada,
**→** cambia entre las letras permitidas, **←** borra y **↓** valida la
receta. Baja el dedo medio entre barridos. Los botones y el teclado siguen
disponibles.

Si la pinza no se registra, junta las yemas delante de la palma. La tarjeta
de abajo a la izquierda muestra la pose detectada y el cursor se vuelve
amarillo cuando toma el clic o arrastre.

El detector Lite procesa hasta 320 × 240 px por cuadro en un worker con
WebAssembly, en CPU. Procesa un cuadro a la vez y toma el más reciente
disponible. Cuando el navegador expone la pista de la cámara al worker, usa
esa pista directamente; en los demás navegadores toma cuadros del video y,
cuando es posible, transfiere el cuadro al worker para leer sus píxeles allí.
La cámara apunta a 30 cuadros por segundo y el detector trabaja menos
cuando no ve una mano. Los modelos de manos (~4 MB)
vienen con el juego y se cargan al activar los gestos.

`Esc` apaga la cámara. El mouse, teclado y táctil tienen prioridad mientras
los usas. Se requiere HTTPS o localhost. El video se procesa en el
navegador, sin enviar fotogramas. La cámara se apaga al ocultar o cerrar la
pestaña. `?gestos=1` destaca la opción al abrir el juego; el permiso se
solicita al activarla.

### Robots y llenado de tanques

- **B-01** lleva envases vacíos del depósito a la embotelladora.
- **C-02** recoge las cajas al descargar un tanque, las lleva al cuarto frío
  y las recoge de allí para embotellar el lote. Verás las botellas pasar por
  la cinta antes de aparecer en la salida.
- Toca un robot o abre **Robots** con `L` para ver su ruta y sus viajes en
  cola. Usa `←` / `→` para elegir y `Espacio` para pausar o reanudar su
  recorrido. Las acciones sobre el robot solo controlan el traslado visible;
  la red de Petri contabiliza el lote cuando se dispara la transición.
- El nivel de los tanques sube durante los **2,5 s de simulación** de llenado.
  La ventana deja ver el líquido y el panel del tanque muestra el porcentaje.

### Ayudas para entender la planta

- **Hilo Rojo**, debajo del radar: el cable punteado ámbar conecta las
  máquinas involucradas y el panel muestra los disparos que *podrían* cerrar
  la espera circular en hasta tres pasos. El cable continuo rojo señala un
  interbloqueo confirmado. Si activar **Cupo** elimina la ruta, el hilo se abre.
- **Radio**, junto al botón de vista: explica en vivo lo que ocurre en
  lenguaje claro o técnico. La voz en español es opcional y depende del navegador.
- **Mesa de Tokens**, en el título: mueve fichas, consulta Pre/Post y prueba
  transiciones en una red independiente. Incluye tres retos: liberar vapor,
  hacer espacio en el cuarto frío y producir la espera circular.
- **Autopsia del turno**, en los resultados: arrastra la línea de tiempo o usa
  `←` / `→` para ver cada paso en la planta o en la red. **Saltar al primer
  riesgo** lleva al punto donde el radar detectó el problema. Con **¿Y si…?**
  compara el marcado real con una rama de hasta tres disparos o prueba activar
  Cupo. La rama solo simula Petri; el reloj, el CIP y el resultado del turno no cambian.

### Vista 3D

La vista 3D usa **Three.js** con cámara ortográfica isométrica, materiales
metálicos, luces, sombras y tokens 3D. El HUD, la consola CIP, el inspector y
la red de Petri siguen siendo las escenas de Phaser; la planta 3D se dibuja
detrás de un canvas transparente.

- `V` o el botón **Vista 3D / Vista 2D** alterna las vistas sin perder el turno.
- `?vista=2d` abre directamente el modo isométrico de Phaser.
- La resolución del HUD se ajusta a la pantalla al abrir el juego.
  `?calidad=1`, `?calidad=2` y `?calidad=3` fijan 960×540, 1920×1080
  y 2880×1620, respectivamente. Con WebGL acelerado, `?calidad=3` solicita
  también las sombras dinámicas y los efectos de imagen completos.
- En 3D, arrastra para orbitar la cámara y usa la rueda (o pinza) para acercar.
- La vista predeterminada usa render directo. Sin aceleración gráfica, o si
  hay caídas sostenidas, la planta conserva el 3D y las sombras de contacto,
  simplifica la iluminación y vuelve a dibujarse al mover la vista o cambiar
  de estado. El HUD usa Canvas si WebGL se ejecuta por software.

## El modelo en una página

### Autómata del tanque (×3)

```
Vacio --a--> Llenando --p--> Pasteurizando --f--> Enfriando --d--> Vacio
Llenando --x,t--> Fallo --i--> Lavado_CIP --c--> Vacio
```

- q0 = Qm = Vacio; 6 estados; 8 transiciones; determinista.
- Σc = {a, p, d, i}; Σuc = {f, x, t, c}; Σuo = ∅.
- 4 palabras aceptadas: `apfd`, `axic`, `apfdapfd`, `apfdaxic`; 4 rechazadas:
  `p`, `ap`, `apf`, `apfdxt`.

### Reparación CIP

- \(L = \mathcal{L}(P(SE)^+AEZ)\); válida `PSESEAEZ`; inválida `PSAEZ`.
- DFA de 7 estados útiles + trampa; RegExp y DFA coinciden en 20 palabras.

### Red de Petri

- 11 lugares, 6 transiciones; M0 = `[6,3,1,1,0,0,0,1,0,0,4]`.
- AND-join en `t_iniciar_past`; conflicto por `Vapor_disp`; `Cuarto_frio` k = 4.
- Sin `Cupo_frio`: **160** marcados, **1** deadlock.
- Con `Cupo_frio`: **146** marcados, **0** deadlocks.
- Marcado muerto: `[0,1,0,0,1,1,4,0,1,0,0]`; secuencia de 16 disparos.
- Invariante de prevención:
  `Cupo_frio + Lote_past + Lote_enfr + Cuarto_frio = 4`.

### Supervisor CIP

- 216 estados de producto; 16 prohibidos; 200 supervisados.
- 10 000 eventos aleatorios sin dos tanques en `Lavado_CIP`.

## Estructura

```
.agents/skills/           las 3 habilidades del proyecto
docs/                     GDD, arte, modelo formal, pruebas, informe, postmortem
docs/capturas/            capturas del juego
hoja-arte.html            hoja de arte interactiva (Phaser 4 CDN)
modelos/                  .jff de JFLAP y .pnml de PIPE2
referencias/              referencias de estilo y herramientas
scripts/generar-modelos.mjs
src/config.js             constantes del GDD
src/iso/proyeccion.js     proyección 2:1 y profundidad
src/arte/                 paleta y dibujos originales
src/entrada/              mouse, teclado, táctil y cámara → acciones del juego
src/sed/                  NÚCLEO FORMAL sin Phaser ni DOM
src/juego/simulador.js    orquesta el modelo y el reloj
src/juego/layoutPlanta.js posiciones compartidas por la vista 2.5D y la 3D
src/vista3d/planta3d.js   vista 3D con Three.js
src/vista/calidad.js      resolución 3× y modo de vista por URL
src/escenas/              Planta, HUD, VistaPetri, Inspector, Resultados,
                          Autopsia y Mesa de Tokens
test/                     pruebas con node --test
```

## Documentación

| documento | contenido |
|---|---|
| `docs/TUTORIAL.md` | cómo jugar, cómo explicarlo en la sustentación y checklist del PDF |
| `docs/GUIA_CIP_PETRI.md` | CIP paso a paso y red de Petri explicada |
| `docs/GDD.md` | concepto, MDA, reglas, HUD, puntaje, logros, criterios |
| `docs/modelo/automatas.md` | δ, eventos, palabras, DFA, supervisor |
| `docs/modelo/petri.md` | lugares, transiciones, matrices, invariantes, deadlock |
| `docs/arte.md` | paleta, íconos, tokens, HUD, efectos |
| `docs/pruebas.md` | tablas 5.2 y 5.9 |
| `docs/INFORME.md` | informe del laboratorio |
| `docs/POSTMORTEM.md` | postmortem |
| `docs/VIDEO.md` | video tutorial publicado, capítulos y detalles de producción |
| `docs/video-tutorial.mp4` | video de 3:58 con voz y subtítulos |
| `docs/petri.svg` | diagrama de la red de Petri (fuente en `docs/petri.dot`) |
| `PROMPTS.md` | 17 prompts, resultados y correcciones |
| `modelos/README.md` | cómo abrir y verificar en JFLAP/PIPE2 |

## Pruebas

```
npm test
ℹ tests 73 · pass 73 · fail 0
```

Cubren δ, palabras, RegExp/DFA, matrices y ecuación de estado, deadlock,
146/160 marcados, invariantes en 1000 disparos, árbol con ω, composición
216/16/200, 10 000 eventos del supervisor, observador, reloj, flujo del
simulador, game over, reintento y arcos del diagrama con y sin monitor.
También verifican la traza, las ramas independientes, los límites de la Mesa,
el camino del Hilo Rojo, la Radio y el reconocimiento de pinza y barrido.

## Build y entrega

```bash
npm run build
# seleccionar el contenido de dist/ (index.html + assets/) en
# Grupo1_DairyCraft.zip, con index.html en la raíz, y subirlo al aula virtual.
```

- `vite.config.js` usa `base: './'` y excluye `phaser` del bundle.
- `index.html` carga Phaser 4.2.1 por CDN y monta `#game-container`.
- `src/sed/` no menciona Phaser ni el DOM.
- El ZIP debe pesar menos de 25 MB. Phaser se carga por CDN y el detector
  de manos se descarga al activar la cámara.

## Video

El video tutorial está publicado en
[`docs/video-tutorial.mp4`](docs/video-tutorial.mp4) (3:58, 1280×720, voz en
español y subtítulos). Los capítulos, el guion y la explicación de cómo se
produjo están en [`docs/VIDEO.md`](docs/VIDEO.md).

## Estado

- Pruebas automatizadas: Listo (73/73; 146/160 marcados; 216/16/200 del supervisor).
- Build y preview sin errores en Chromium WebGL: Listo.
- Capturas del juego: Listo en `docs/capturas/`.
- Capturas de JFLAP/PIPE2: Listo (8 capturas en `modelos/capturas/`).
- fps medidos (60) y turno completo en computador y celular: Listo.
- Prueba táctil: Listo en celular; no se contó con tableta.
- Pendiente: playtest con otro equipo (celdas Pendiente de `docs/pruebas.md`).
- Video tutorial: Listo, publicado en `docs/video-tutorial.mp4` y enlazado en
  GitHub; capítulos en `docs/VIDEO.md`.
- Sustentación de 15 min: Pendiente (ensayar con `docs/TUTORIAL.md`).

## Licencia y originalidad

Código y arte originales del equipo. No se usan sprites, personajes, mapas ni
música de juegos comerciales. Phaser 4.2.1 es MIT y se carga por CDN. La
bibliografía está en `referencias/README.md`.
