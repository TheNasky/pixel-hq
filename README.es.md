<div align="center">

<img src="assets/hq.png" width="96" alt="Ícono de Pixel HQ">

# Pixel HQ

### Una oficina pixel art para tus agentes de Claude Code.

Cada sesión de Claude Code tiene su escritorio, su nombre y su cara. De un vistazo ves quién está trabajando, quién tiene una pregunta para vos, quién tiene algo para mostrarte y quién está trabado.<br>
Pixel HQ solo lee los archivos que Claude ya escribe en tu PC: **cero tokens, nada sale de tu máquina.**

[**Descargar para Windows**](https://github.com/TheNasky/pixel-hq/releases/latest) · [**Demo en vivo**](https://pixelhq.vercel.app/?lang=es) · [Read in English](README.md)

[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-e07a5f)](LICENSE)
![Plataforma: Windows](https://img.shields.io/badge/plataforma-Windows%2010%20%7C%2011-5db6ef)
![Cero tokens](https://img.shields.io/badge/tokens%20usados-0-6fd38f)
![Estado: beta](https://img.shields.io/badge/estado-beta-f7c948)

<img src="docs/media/office.gif" alt="Pixel HQ: un piso de oficina lleno de agentes de Claude Code trabajando" width="100%">

<sub>Todas las capturas salen del modo demo: un estudio inventado, ninguna sesión real.</sub>

</div>

---

## Por qué

Tener cinco, diez, veinte sesiones de Claude Code a la vez es un superpoder, hasta que les perdés el rastro. ¿Cuál está esperando una respuesta? ¿Cuál terminó hace una hora? ¿Cuál está trabada desde el mediodía?

Pixel HQ las convierte en una oficina que entendés de un vistazo. Vive en la bandeja del sistema, no cuesta nada tenerla abierta y te avisa apenas alguien te necesita.

## Qué muestra el piso

| En el escritorio | Globo | Significa |
|---|:---:|---|
| tecleando | | trabajando |
| mano levantada | **?** | una pregunta para vos: una respuesta, un plan para aprobar, un permiso |
| levantando una hoja | **!** | terminó algo que conviene que mires |
| dormido, con el teléfono, tirando bollos de papel | **X** | trabado: hace rato que no avanza, o falla una y otra vez |
| estirándose | **✓** | recién terminó, nada para vos |
| en la sala de descanso | | terminó hace un rato, sin nada asignado |

Hacé clic en cualquiera para leer su hilo. Apretá <kbd>N</kbd> para ir al siguiente que te necesita.

## Funciones

- **Un plano vivo.** Cada proyecto es un piso: la oficina del project manager, oficinas para los mejores agentes, escritorios en planta abierta y una sala de descanso, sobre un pasillo. Las nuevas contrataciones llegan en ascensor, quienes terminan caminan a la sala de descanso, y los que llevan horas sin hacer nada se van del edificio hasta que su hilo vuelve a arrancar.
- **Rangos a la vista.** El modelo y el esfuerzo se ven en la ropa: insignias de Opus y Fable, saco para senior, traje impecable para expert, buzos con orejas de gato para juniors, robots para las sesiones ultracode y una placa dorada para tus hilos destacados.
- **Un elenco con personalidad.** Más de 160 personajes con nombre, aspecto, bio y actividad favorita en el break. Vuelven para nuevos trabajos. Renombrá, cambiá el look o ascendé a quien quieras.
- **El hilo, ahí mismo.** El panel lateral muestra la sesión como la app de Claude: mensajes, pasos, su checklist, agentes ayudantes y preguntas con sus opciones. Activá *Details* para ver cada llamada a herramientas.
- **El siguiente que te necesita.** <kbd>N</kbd> recorre cada **?**, **!** y **X**, en todos tus proyectos y cuentas de Claude.
- **Avisos, bandeja y atajos.** Una tarjetita cuando una sesión empieza a necesitarte, un contador en el ícono de la barra de tareas, <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>H</kbd> para mostrar la oficina y <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>N</kbd> para el siguiente. Todo opcional.
- **Registro de actividad.** Qué terminó y quién te pidió algo mientras no estabas, lo más nuevo primero.
- **Respondé desde la oficina (opcional).** Contestá un hilo de proyecto desde el panel. Se escribe en claude.ai, en la ventana de la app con tu sesión iniciada, igual que si respondieras ahí.
- **También en el navegador.** La misma oficina corre en `http://127.0.0.1:8791` mientras la app está abierta.

<table>
<tr>
<td width="50%"><img src="docs/media/thread.png" alt="Un hilo con una pregunta"><br><sub>Un hilo que tiene una pregunta para vos</sub></td>
<td width="50%"><img src="docs/media/floor2.png" alt="Un segundo proyecto"><br><sub>Cada proyecto es su propio piso</sub></td>
</tr>
<tr>
<td><img src="docs/media/office.png" alt="El piso de la oficina"><br><sub>Oficinas por rango, planta abierta, sala de descanso</sub></td>
<td><img src="docs/media/activity.png" alt="El registro de actividad"><br><sub>Actividad: qué pasó mientras no estabas</sub></td>
</tr>
</table>

## Cómo funciona

Sin API keys, sin plugins, sin tokens. Claude Code y la app de escritorio de Claude ya guardan un registro de cada sesión en tu PC; Pixel HQ lo lee cada pocos segundos.

| Fuente | Dónde | Qué dice |
|---|---|---|
| Registros de sesión | `%LOCALAPPDATA%\Claude-Data\…\claude-code-sessions` | cada hilo de la app de Claude: título, modelo, esfuerzo, archivado, destacado, último turno |
| Procesos vivos | `~\.claude\sessions` | qué sesiones están corriendo ahora y si esperan algo de vos |
| Transcripciones | `~\.claude\projects\*.jsonl` | qué está haciendo cada una (solo se lee el principio y el final) |
| Almacenamiento de la app | el almacenamiento local de la app de Claude | nombres de proyectos |

Con eso, un pequeño motor (`src/office`) deduce el estado de cada sesión y sirve la oficina en `127.0.0.1`. La ventana es una app de Electron; la misma página se abre en cualquier navegador.

### Privacidad

- **Cero tokens.** Nunca llama a un modelo ni a ninguna API.
- **Solo lectura.** Nunca escribe en los archivos de Claude.
- **Solo local.** El servidor de la oficina escucha en `127.0.0.1` y rechaza páginas de otros sitios. Sin cuenta, sin telemetría, sin analytics, sin chequeos de actualización.
- **Tu configuración es tuya.** Nombres, looks y preferencias viven en `%APPDATA%\Pixel HQ`, nunca en el código.
- **El conector viene apagado** (ver abajo).

## Instalación

### App para Windows

Descargala desde [**Releases**](https://github.com/TheNasky/pixel-hq/releases/latest):

- `Pixel-HQ-Setup-<versión>.exe`: se instala para tu usuario (sin admin), crea accesos directos en el menú Inicio y el escritorio, y arranca con Windows en la bandeja.
- `Pixel-HQ-<versión>-portable.exe`: un solo archivo, sin instalar nada.

> **Beta:** el .exe todavía no está firmado, así que Windows SmartScreen puede advertirte la primera vez. Hacé clic en **Más información** y después en **Ejecutar de todas formas**.

Necesitás Windows 10 u 11 y sesiones de Claude Code en la [app de escritorio de Claude](https://claude.ai/download).

### Desde el código

```bash
git clone https://github.com/TheNasky/pixel-hq
cd pixel-hq
npm install
npm start          # la app de escritorio
```

| Comando | Qué hace |
|---|---|
| `npm start` | la app de escritorio (bandeja, avisos, ventana de la oficina) |
| `npm run office` | solo el servidor de la oficina, para tu navegador: http://127.0.0.1:8791 |
| `npm run dev` | la oficina con recarga en vivo en http://127.0.0.1:8792 |
| `npm run demo` | la oficina simulada en http://127.0.0.1:8795, sin Claude |
| `npm run state` | muestra lo que ve el motor |
| `npm run dist` | arma el instalador y el .exe portable en `dist/` |
| `npm run site` | arma la landing en `site/` (con la demo en vivo) |

## Probalo sin Claude

```bash
npm run demo
```

abre un estudio de videojuegos inventado, con unos quince agentes trabajando y cuarenta en el break. Aparecen preguntas, se terminan cosas, alguien se traba, llegan nuevas contrataciones. Es la misma interfaz, alimentada por un simulador (`demo/sim.js`) en lugar de tus sesiones. También corre entera en el navegador: es la [demo en vivo](https://pixelhq.vercel.app/?lang=es).

## El conector opcional

Pixel HQ también tiene un pequeño feed de notificaciones donde las sesiones de Claude pueden publicar (un servidor MCP: "necesito tu respuesta", "listo", "trabado"), con sus propios avisos. Escucha en `127.0.0.1:8790`, en `/mcp/<secreto>`; el secreto se genera la primera vez y se guarda en `%APPDATA%\Pixel HQ\config.json`.

Para llegar desde sesiones **en la nube** de claude.ai, Pixel HQ puede correr tu propio túnel de Cloudflare. No hace nada hasta que lo configures:

1. Instalá `cloudflared` e iniciá sesión una vez (`cloudflared tunnel login`), con un dominio de tu cuenta de Cloudflare.
2. En `config.json`, poné `"hostname": "notify.tu-dominio.com"` (y si querés `"tunnelName"`, `"userName"`).
3. Reiniciá Pixel HQ, usá **Copy connector URL** en el menú de la bandeja y agregala a Claude como conector personalizado.

Si dejás `hostname` vacío, nunca se inicia ningún túnel.

## Configuración y datos

Todo vive en `%APPDATA%\Pixel HQ`:

| Archivo | Qué |
|---|---|
| `office.json` | tu oficina: cambios al elenco, nombres de proyectos, marcas de visto, preferencias de look |
| `office-log.json` | el registro de actividad |
| `config.json` | ajustes de la app (avisos, sonido, atajos) y el secreto del conector |
| `state.json` | el feed de notificaciones |
| `app.log` | un log corto para diagnosticar problemas |

## Estructura del proyecto

```
src/main.js        app de Electron: ventana, bandeja, avisos, atajos, conector
src/office/        el motor: sources.js (lee los archivos de Claude), engine.js (estados), people.js + cast.js
                   (el elenco), server.js (servidor en 127.0.0.1), thread.js (transcripciones para el panel)
ui/office/         la interfaz: salas, muebles, personajes (chibi.js), panel lateral, ajustes
demo/              el simulador, su servidor y el shim para el navegador (sin datos de Claude)
site/              la landing (estática, con la demo en vivo)
tools/             ícono, capturas (capture.js), armado del sitio
```

## Hoja de ruta

- macOS y Linux
- Sesiones de Claude Code iniciadas solo desde la terminal (sin la app de escritorio)
- Instalador firmado y actualizaciones automáticas
- La oficina en español (el sitio ya lo está)
- Más plantillas de piso y decoración

Ideas y votos bienvenidos en [Issues](https://github.com/TheNasky/pixel-hq/issues).

## Contribuir

Issues y pull requests son bienvenidos.

- `npm run dev` sirve la oficina con recarga en vivo; `npm run demo` te da una oficina llena de actividad para trabajar.
- Que siga siendo liviana: las capas estáticas se cachean y solo se redibuja lo que se mueve. El objetivo es quedar muy por debajo del 15% de un núcleo con 40 personas en pantalla.
- Nunca pongas datos personales en el código, los fixtures o las capturas. Las capturas públicas salen del modo demo (`npm run capture` las genera).
- JavaScript plano, sin paso de build para la app.

## Licencia y créditos

[MIT](LICENSE) © TheNasky. Todo el arte está dibujado en código, pixel por pixel.

Pixel HQ es un proyecto independiente de código abierto. **No está afiliado, respaldado ni patrocinado por Anthropic**. Claude y Claude Code son marcas de Anthropic, PBC.
