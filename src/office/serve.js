// Pixel HQ without Electron: the office server alone, for the browser.
//   node src/office/serve.js [--port 8792] [--dev] [--open] [--data <folder>] [--app-port <port>]
// --dev reloads open pages when files in ui/office change; --open opens the browser once
// (not again when `node --watch` restarts this process after a code change).
// --data uses another settings folder (for tests: a copy of office.json); --app-port is where the
// desktop app listens for replies, sign-in checks and hires (default 8791).
const path = require('path');
const os = require('os');
const fs = require('fs');
const { exec } = require('child_process');
const { OfficeEngine } = require('./engine');
const { startOfficeServer } = require('./server');

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const port = Number(arg('--port') || process.env.OFFICE_PORT || 8791);
const dev = process.argv.includes('--dev');

// Same data folder as the desktop app (see main.js): the old one when an install already keeps its config
// there, otherwise Pixel HQ's. Seen marks and project names are shared with the app.
const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const dataDir = arg('--data') ? path.resolve(arg('--data')) : fs.existsSync(path.join(appData, 'Claude Notify', 'config.json')) ? path.join(appData, 'Claude Notify') : path.join(appData, 'Pixel HQ');
const appPort = Number(arg('--app-port') || 8791);
fs.mkdirSync(dataDir, { recursive: true });
const stamp = () => new Date().toLocaleTimeString();
const log = (s) => console.log(`${stamp()}  ${s}`);

const engine = new OfficeEngine({ dataDir, log }).start();
engine.on('transitions', (ts) => { for (const t of ts) log(`${t.title.slice(0, 50)}: ${t.from} -> ${t.to}`); });

startOfficeServer(engine, { port, log, dev, appPort }).then(() => {
  const url = `http://127.0.0.1:${port}/`;
  log(`Pixel HQ is at ${url}${dev ? '  (live reload on)' : ''}`);
  log('Leave this window open while you use it. Close it to stop the server.');
  if (process.argv.includes('--open')) {
    const marker = path.join(os.tmpdir(), `claude-hq-opened-${process.ppid}-${port}`);
    if (!fs.existsSync(marker)) {
      fs.writeFileSync(marker, String(Date.now()));
      exec(process.platform === 'win32' ? `start "" "${url}"` : `xdg-open "${url}"`);
    }
  }
}).catch((e) => {
  log(e.code === 'EADDRINUSE' ? `Port ${port} is already in use: is another Pixel HQ server open?` : e.message);
  process.exitCode = 1;
});
