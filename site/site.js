// Pixel HQ landing page: EN/ES switch, pixel-font headings (the app's own 5x7 font) and logos.
import { drawText } from './demo/js/font.js';

// ---------- Spanish (English lives in index.html) ----------
const ES = {
  'nav.features': 'Funciones', 'nav.how': 'Cómo funciona', 'nav.download': 'Descargar',
  'hero.badge': 'Código abierto · Gratis · Windows',
  'hero.lead': 'Una oficina pixel art para tus agentes de Claude Code.',
  'hero.sub': 'Cada sesión de Claude Code tiene su escritorio y su nombre. De un vistazo ves quién está trabajando, quién tiene una pregunta para vos, quién tiene algo para mostrarte y quién está trabado. Lee los archivos que Claude ya escribe en tu PC: cero tokens, nada sale de tu máquina.',
  'hero.download': 'Descargar para Windows', 'hero.github': 'Dale una estrella en GitHub',
  'chip.tokens': 'Cero tokens', 'chip.local': '100% local', 'chip.account': 'Sin cuenta, sin telemetría', 'chip.mit': 'Licencia MIT',
  'demo.bar': 'Un estudio de videojuegos inventado, simulado en tu navegador. Nada de esto es real.',
  'demo.full': 'Pantalla completa ↗',
  'demo.hint': 'Hacé clic en cualquiera para leer su hilo. Apretá <kbd>N</kbd> para ir al siguiente que te necesita.',
  'what.h': 'Tus agentes en acción',
  'what.p': 'Tener diez sesiones de Claude Code a la vez es genial, hasta que les perdés el rastro. Pixel HQ las convierte en una oficina que entendés de un vistazo.',
  'st.q.h': 'Te necesita', 'st.q.p': 'Mano levantada: una pregunta, un plan para aprobar, un permiso para dar.',
  'st.r.h': 'Para revisar', 'st.r.p': 'Levanta una hoja: terminó algo que conviene que mires.',
  'st.x.h': 'Trabado', 'st.x.p': 'Dormido en el escritorio: hace rato que no avanza, o falla una y otra vez.',
  'st.w.h': 'Trabajando', 'st.w.p': 'Tecleando. Su checklist muestra cuánto le falta.',
  'st.c.h': 'En el break', 'st.c.p': 'Terminó y no hay nada para vos. Se va a la sala de descanso por un café.',
  'feat.h': 'Funciones',
  'feat.p': 'Pensado para quienes trabajan con un equipo entero de agentes todos los días.',
  'f1.h': 'Un plano vivo', 'f1.p': 'Cada proyecto es un piso con oficinas, escritorios abiertos, un rincón junior, sala de reuniones y sala de descanso. Las nuevas contrataciones llegan en ascensor.',
  'f2.h': 'Rangos a la vista', 'f2.p': 'El modelo y el esfuerzo se ven en la ropa: insignias de Opus y Fable, saco para senior, traje impecable para expert, buzos con orejas de gato para juniors y robots para ultracode.',
  'f3.h': 'Un elenco con personalidad', 'f3.p': 'Más de 160 personajes con nombre, aspecto, bio y su actividad favorita en el break. Vuelven para nuevos trabajos. Renombrá, cambiá el look o ascendé a quien quieras.',
  'f4.h': 'El hilo, ahí mismo', 'f4.p': 'Hacé clic en un escritorio para leer la sesión como la muestra la app de Claude: mensajes, pasos, checklist, agentes ayudantes y preguntas con sus opciones.',
  'f5.h': 'El siguiente que te necesita', 'f5.p': 'Apretá N para recorrer cada ?, ! y X, en todos tus proyectos y cuentas.',
  'f6.h': 'Avisos y bandeja', 'f6.p': 'Una tarjetita cuando una sesión empieza a necesitarte, un contador en el ícono de la barra de tareas y atajos globales. Todo opcional.',
  'f7.h': 'Registro de actividad', 'f7.p': 'Qué terminó y quién te pidió algo mientras no estabas, lo más nuevo primero.',
  'f8.h': 'Respondé desde la oficina', 'f8.p': 'Opcional: contestá un hilo de proyecto desde el panel, a través de claude.ai en la ventana de la app con tu sesión iniciada.',
  'how.h': 'Cómo funciona',
  'how.p': 'Sin API keys, sin plugins, sin tokens. Claude Code y la app de escritorio de Claude ya guardan un registro de cada sesión en tu PC. Pixel HQ lo lee.',
  'how1.h': 'Claude escribe', 'how1.p': 'Registros de sesión de la app de escritorio de Claude, archivos de procesos vivos en <code>~/.claude/sessions</code> y transcripciones en <code>~/.claude/projects</code>.',
  'how2.h': 'Pixel HQ lee', 'how2.p': 'Cada pocos segundos revisa qué cambió, leyendo solo el principio y el final de cada transcripción, y deduce quién está ocupado, esperando, listo o trabado.',
  'how3.h': 'La oficina se dibuja', 'how3.p': 'Un pequeño servidor en <code>127.0.0.1</code> alimenta la oficina, en su propia ventana o en tu navegador.',
  'priv.h': 'Privado por diseño',
  'priv.1': '<b>Cero tokens.</b> Nunca llama a un modelo.',
  'priv.2': '<b>Solo lectura.</b> Nunca modifica los archivos de Claude.',
  'priv.3': '<b>Solo local.</b> La oficina escucha en 127.0.0.1. Sin cuenta, sin telemetría, sin analytics.',
  'priv.4': '<b>Apagado por defecto.</b> El conector opcional (tu propio túnel de Cloudflare, para sesiones en la nube) no hace nada hasta que lo configures.',
  'shots.h': 'Capturas', 'shots.p': 'Todas tomadas en modo demo, con un estudio inventado.',
  'shot1': 'El piso: oficinas por rango, planta abierta, rincón junior, sala de descanso',
  'shot2': 'Un hilo que tiene una pregunta para vos', 'shot3': 'Cada proyecto es su propio piso', 'shot4': 'Actividad: qué pasó mientras no estabas',
  'dl.h': 'Descargá Pixel HQ', 'dl.p': 'Para Windows 10 y 11, con sesiones de Claude Code en la app de escritorio de Claude.',
  'dl1.h': 'Instalador', 'dl1.p': 'Se instala para tu usuario y vive en la bandeja del sistema. Recomendado.',
  'dl2.h': 'Portable', 'dl2.p': 'Un solo .exe, sin instalar. Ideal para echar un vistazo.',
  'dl3.h': 'Desde el código', 'dl3.p': '¿No tenés Claude en esta PC? <code>npm run demo</code> abre esta oficina simulada.',
  'dl.note': '<b>Beta.</b> El .exe todavía no está firmado, así que Windows SmartScreen puede preguntar antes: "Más información" y después "Ejecutar de todas formas". macOS, Linux y las sesiones solo de terminal están en la hoja de ruta.',
  'foot.1': 'Licencia MIT · <a href="https://github.com/TheNasky/pixel-hq" rel="noopener">github.com/TheNasky/pixel-hq</a>',
  'foot.2': 'Pixel HQ es un proyecto independiente de código abierto. No está afiliado, respaldado ni patrocinado por Anthropic. Claude y Claude Code son marcas de Anthropic, PBC.',
};
const META = {
  en: { title: document.title, desc: document.querySelector('meta[name="description"]').content },
  es: { title: 'Pixel HQ · una oficina pixel art para tus agentes de Claude Code', desc: 'Cada sesión de Claude Code tiene su escritorio. Mirá quién trabaja, quién te necesita y quién está trabado. Código abierto, cero tokens, nada sale de tu PC.' },
};

// English is whatever the page says; keep it so switching back restores it exactly.
const EN = {};
for (const el of document.querySelectorAll('[data-i18n]')) EN[el.dataset.i18n] = el.textContent;
for (const el of document.querySelectorAll('[data-i18n-html]')) EN[el.dataset.i18nHtml] = el.innerHTML;

function setLang(lang) {
  const t = (k) => (lang === 'es' && ES[k] != null ? ES[k] : EN[k]);
  for (const el of document.querySelectorAll('[data-i18n]')) { const v = t(el.dataset.i18n); if (v != null) el.textContent = v; }
  for (const el of document.querySelectorAll('[data-i18n-html]')) { const v = t(el.dataset.i18nHtml); if (v != null) el.innerHTML = v; }
  document.documentElement.lang = lang;
  document.title = META[lang].title;
  document.querySelector('meta[name="description"]').content = META[lang].desc;
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
  try { localStorage.setItem('phq.lang', lang); } catch {}
  for (const el of document.querySelectorAll('.px')) pixelHeading(el);
}

// ---------- pixel text ----------
// The app's font has no accents: draw the letter, then the mark above it (two spare rows on top).
const MARKS = { '́': [[3, 0], [2, 1]], '̃': [[1, 0], [2, 0], [4, 0], [0, 1], [3, 1]], '̈': [[1, 1], [3, 1]] };
function pxText(ctx, text, x, y, color) {
  let cx = x;
  for (const ch of String(text).toUpperCase()) {
    const [b, ...marks] = ch.normalize('NFD');
    drawText(ctx, b, cx, y + 2, color);
    ctx.fillStyle = color;
    for (const m of marks) for (const [px, py] of MARKS[m] || []) ctx.fillRect(cx + px, y + py, 1, 1);
    cx += 6;
  }
  return cx - x - 1;
}
const pxWidth = (s) => [...String(s)].length * 6 - 1;

// A heading drawn as pixels at a whole-number scale that fits its box; the words stay in the page
// for screen readers and search.
function pixelHeading(el) {
  if (!el._label) { el._label = el.textContent.trim(); }
  const key = el.dataset.i18n;
  const label = key ? el.textContent.trim() || el._label : el._label;
  const text = label.toUpperCase();
  el.textContent = '';
  const c = document.createElement('canvas');
  c.className = 'pxc';
  const w = pxWidth(text) + 1, h = 10;
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const hero = el.classList.contains('hero-title');
  // shadow, then the letters (the hero title is two-tone, like the app's logo)
  pxText(ctx, text, 1, 1, '#0f0e15');
  if (hero) { const sp = text.indexOf(' '); pxText(ctx, text.slice(0, sp), 0, 0, '#f4f1e8'); pxText(ctx, text.slice(sp + 1), (sp + 1) * 6, 0, '#e07a5f'); }
  else pxText(ctx, text, 0, 0, '#f4f1e8');
  const sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = label;
  el.append(c, sr);
  el._fit = () => {
    const want = Math.max(2, Math.round(Number(el.dataset.s || 4) * (innerWidth < 760 ? 0.6 : 1)));
    const room = Math.max(1, Math.floor((el.clientWidth || innerWidth - 40) / w));
    const s = Math.max(1, Math.min(want, room));
    c.style.width = w * s + 'px'; c.style.height = h * s + 'px';
  };
  el._fit();
  // keep the label for the next language switch (data-i18n headings get their text back from setLang)
  if (key) el.dataset.label = label;
}
addEventListener('resize', () => { for (const el of document.querySelectorAll('.px')) el._fit && el._fit(); });

// The logo: the app's little building, then PIXEL HQ.
function logo(c) {
  const ctx = c.getContext('2d');
  c.width = 58; c.height = 11;
  ctx.fillStyle = '#e07a5f'; ctx.fillRect(0, 2, 9, 9);
  ctx.fillStyle = '#f4f1e8'; for (const [x, y] of [[2, 4], [5, 4], [2, 7], [5, 7]]) ctx.fillRect(x, y, 2, 2);
  ctx.fillStyle = '#e07a5f'; ctx.fillRect(3, 0, 3, 2);
  const w = drawText(ctx, 'PIXEL', 13, 2, '#f4f1e8');
  drawText(ctx, 'HQ', 13 + w + 4, 2, '#e07a5f');
}
for (const id of ['logo', 'logo2']) { const c = document.getElementById(id); if (c) logo(c); }

// ---------- language ----------
document.querySelector('.lang').addEventListener('click', (e) => { const b = e.target.closest('[data-lang]'); if (b) setLang(b.dataset.lang); });
const asked = new URLSearchParams(location.search).get('lang');
let saved = null; try { saved = localStorage.getItem('phq.lang'); } catch {}
const browserEs = (navigator.languages || [navigator.language]).some((l) => /^es\b/i.test(l || ''));
setLang(asked === 'es' || asked === 'en' ? asked : saved || (browserEs ? 'es' : 'en'));
