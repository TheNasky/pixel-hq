// Builds the static landing site in site/ (deployable as is, e.g. to Vercel):
//   node tools/build-site.js
// The hand-written page is site/index.html, style.css and site.js. This script adds what is
// generated from the app, all git-ignored:
//   site/demo/   the office UI (ui/office) + demo/sim.js + demo/shim.js: the live demo, no server
//   site/media/  the public screenshots from docs/media (made from demo mode only)
//   site/favicon.png, site/og.png
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITE = path.join(ROOT, 'site');
const DEMO = path.join(SITE, 'demo');
const UI = path.join(ROOT, 'ui', 'office');

function rm(p) { fs.rmSync(p, { recursive: true, force: true }); }
function copyDir(from, to, keep = () => true) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (!keep(a, e)) continue;
    if (e.isDirectory()) copyDir(a, b, keep); else fs.copyFileSync(a, b);
  }
}

// 1. The office UI. Only the page itself: debug pages and scratch files (names starting with "_")
//    stay out.
rm(DEMO);
copyDir(UI, DEMO, (p, e) => !e.name.startsWith('_') && !e.name.startsWith('.') && (e.isDirectory() || path.extname(e.name) !== '.html' || e.name === 'index.html'));
fs.copyFileSync(path.join(ROOT, 'demo', 'sim.js'), path.join(DEMO, 'sim.js'));
fs.copyFileSync(path.join(ROOT, 'demo', 'shim.js'), path.join(DEMO, 'shim.js'));

// 2. Its index.html: the simulator and the shim load first, so every /office/... request is
//    answered in the page.
let html = fs.readFileSync(path.join(UI, 'index.html'), 'utf8');
const inject = '<script src="sim.js"></script>\n<script src="shim.js"></script>\n';
if (!/<script\b/.test(html)) throw new Error('ui/office/index.html has no <script> to load the demo before');
html = html.replace(/<script\b/, inject + '<script');
html = html.replace(/<title>[^<]*<\/title>/, '<title>Pixel HQ · live demo</title>');
html = /<meta charset[^>]*>/i.test(html) ? html.replace(/(<meta charset[^>]*>)/i, '$1\n<meta name="robots" content="noindex">') : html.replace(/<head>/, '<head>\n<meta name="robots" content="noindex">');
fs.writeFileSync(path.join(DEMO, 'index.html'), html);

// 3. Screenshots and icons.
const MEDIA = path.join(ROOT, 'docs', 'media');
rm(path.join(SITE, 'media'));
if (fs.existsSync(MEDIA)) copyDir(MEDIA, path.join(SITE, 'media'));
fs.copyFileSync(path.join(ROOT, 'assets', 'hq.png'), path.join(SITE, 'favicon.png'));
if (fs.existsSync(path.join(MEDIA, 'office.png'))) fs.copyFileSync(path.join(MEDIA, 'office.png'), path.join(SITE, 'og.png'));

const count = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(path.join(d, e.name)) : 1), 0);
console.log(`site/ ready: demo ${count(DEMO)} files, media ${fs.existsSync(path.join(SITE, 'media')) ? count(path.join(SITE, 'media')) : 0} files`);
