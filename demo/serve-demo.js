// Pixel HQ demo server: the real office UI (ui/office), fed by the simulator in demo/sim.js instead
// of your Claude sessions. Reads nothing from your PC and sends nothing anywhere.
//   node demo/serve-demo.js [--port 8795] [--open] [--seed 123]
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { createSim } = require('./sim');

const UI = path.join(__dirname, '..', 'ui', 'office');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };

// Starts the simulator and serves the office on 127.0.0.1:port (0 = any free port).
// Resolves to { server, sim, port, url }.
function startDemoServer({ port = 8795, seed } = {}) {
  const sim = createSim({ seed }).start();
  const clients = new Set();
  let last = '';
  sim.on('change', (m) => {
    const s = JSON.stringify(m.accounts);
    if (s === last) return;
    last = s;
    const data = `data: ${JSON.stringify(m)}\n\n`;
    for (const c of clients) c.write(data);
  });
  sim.on('transitions', (t) => { for (const c of clients) c.write(`event: transitions\ndata: ${JSON.stringify(t)}\n\n`); });

  const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(o == null ? '' : JSON.stringify(o)); };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    // Same rule as the real office server: only pages served from this address may talk to it.
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(req.headers.host || '')) { res.writeHead(403); return res.end(); }
    if (url.pathname === '/office/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      clients.add(res);
      res.write(`data: ${JSON.stringify(sim.model())}\n\n`);
      const ka = setInterval(() => res.write(': ka\n\n'), 20000);
      req.on('close', () => { clients.delete(res); clearInterval(ka); });
      return;
    }
    if (url.pathname.startsWith('/office/')) {
      if (req.method === 'POST') {
        let s = '';
        req.on('data', (c) => { s += c; if (s.length > 1e5) req.destroy(); });
        req.on('end', () => { let j = {}; try { j = JSON.parse(s || '{}'); } catch {} json(res, 200, sim.post(url.pathname, j)); });
        return;
      }
      const r = sim.get(url.pathname, Object.fromEntries(url.searchParams));
      return json(res, r.status, r.body);
    }
    const p = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = path.normalize(path.join(UI, decodeURIComponent(p)));
    if (!file.startsWith(UI)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(buf);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', (e) => { sim.stop(); reject(e); });
    server.listen(port, '127.0.0.1', () => {
      const p = server.address().port;
      server.on('close', () => sim.stop());
      resolve({ server, sim, port: p, url: `http://127.0.0.1:${p}/` });
    });
  });
}

if (require.main === module) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const port = Number(arg('--port') || process.env.DEMO_PORT || 8795);
  startDemoServer({ port, seed: Number(arg('--seed')) || undefined }).then(({ url }) => {
    console.log(`Pixel HQ demo office: ${url}`);
    console.log('Everything you see is simulated. Close this window to stop it.');
    if (process.argv.includes('--open')) exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`);
  }, (e) => {
    console.log(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Try: node demo/serve-demo.js --port 8796` : e.message);
    process.exitCode = 1;
  });
}

module.exports = { startDemoServer };
