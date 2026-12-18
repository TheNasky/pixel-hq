// Optional: runs your own Cloudflare tunnel for Pixel HQ's connector, so cloud Claude sessions can
// reach it. Off unless config.json sets a "hostname". First run: creates a named tunnel
// (config "tunnelName", default "pixel-hq") and a DNS record for the hostname, using the Cloudflare
// login (cert.pem) already on this PC. Then keeps cloudflared running.
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');

const CF_DIR = path.join(os.homedir(), '.cloudflared');

function run(exe, args) {
  return new Promise((resolve) => {
    execFile(exe, args, { windowsHide: true, timeout: 60000 }, (err, stdout, stderr) =>
      resolve({ ok: !err, code: err ? err.code : 0, out: String(stdout), err: String(stderr) }));
  });
}

function findCloudflared(configured) {
  const c = [configured,
    'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',
    'C:\\Program Files\\cloudflared\\cloudflared.exe',
    path.join(os.homedir(), 'AppData', 'Local', 'Microsoft', 'WinGet', 'Links', 'cloudflared.exe'),
    path.join(os.homedir(), 'cloudflared.exe')].filter(Boolean);
  for (const p of c) if (fs.existsSync(p)) return p;
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    const p = path.join(dir, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
    if (fs.existsSync(p)) return p;
  }
  return null;
}

class Tunnel extends EventEmitter {
  constructor(cfg, log, dataDir) {
    super();
    this.cfg = cfg; // { port, hostname, tunnelName, cloudflared }
    this.dataDir = dataDir; // the app's data folder: cloudflared.yml is written there
    this.log = log || (() => {});
    this.state = 'starting';
    this.detail = '';
    this.proc = null;
    this.stopped = false;
    this.backoff = 2000;
  }

  set(state, detail = '') { this.state = state; this.detail = detail; this.log(`tunnel: ${state} ${detail}`); this.emit('status', { state, detail }); }

  async start() {
    const exe = findCloudflared(this.cfg.cloudflared);
    if (!exe) return this.set('error', 'cloudflared not found. Install it (winget install Cloudflare.cloudflared) and restart.');
    this.exe = exe;
    if (!fs.existsSync(path.join(CF_DIR, 'cert.pem'))) return this.set('needs-login', 'Cloudflare login needed: click "Log in to Cloudflare".');
    const name = this.cfg.tunnelName || 'pixel-hq';
    let list = await run(exe, ['tunnel', 'list', '--output', 'json']);
    let tunnels = []; try { tunnels = JSON.parse(list.out); } catch {}
    let t = tunnels.find(x => x.name === name);
    if (!t) {
      this.set('setting-up', 'creating tunnel');
      const r = await run(exe, ['tunnel', 'create', name]);
      if (!r.ok) return this.set('error', 'tunnel create failed: ' + (r.err || r.out).slice(-300));
      list = await run(exe, ['tunnel', 'list', '--output', 'json']);
      try { tunnels = JSON.parse(list.out); } catch {}
      t = tunnels.find(x => x.name === name);
      if (!t) return this.set('error', 'tunnel created but not listed');
    }
    this.tunnelId = t.id;
    const creds = path.join(CF_DIR, `${t.id}.json`);
    if (!fs.existsSync(creds)) return this.set('error', `credentials file missing: ${creds}. Delete the tunnel "${name}" in Cloudflare and restart the app.`);
    if (!this.cfg.dnsDone) {
      this.set('setting-up', 'routing ' + this.cfg.hostname);
      const r = await run(exe, ['tunnel', 'route', 'dns', '--overwrite-dns', t.id, this.cfg.hostname]);
      if (!r.ok && !/already exists/i.test(r.err + r.out)) return this.set('error', 'DNS route failed: ' + (r.err || r.out).slice(-300));
      this.cfg.dnsDone = true; this.emit('config');
    }
    this.creds = creds;
    this.spawn();
  }

  spawn() {
    if (this.stopped) return;
    // Own config file: without --config, cloudflared reads ~/.cloudflared/config.yml (another
    // tunnel's), whose catch-all 404 ingress would override --url and break this hostname.
    const dir = this.cfg.configDir || this.dataDir || path.join(process.env.APPDATA || os.homedir(), 'Pixel HQ');
    fs.mkdirSync(dir, { recursive: true });
    const conf = path.join(dir, 'cloudflared.yml');
    fs.writeFileSync(conf, [
      `tunnel: ${this.tunnelId}`,
      `credentials-file: ${JSON.stringify(this.creds)}`,
      'no-autoupdate: true',
      'ingress:',
      `  - hostname: ${this.cfg.hostname}`,
      `    service: http://127.0.0.1:${this.cfg.port}`,
      '  - service: http_status:404', ''].join('\n'));
    const args = ['tunnel', '--config', conf, 'run', this.tunnelId];
    this.set('connecting');
    const p = spawn(this.exe, args, { windowsHide: true });
    this.proc = p;
    const onData = (d) => {
      const s = String(d);
      if (/Registered tunnel connection/i.test(s)) { this.backoff = 2000; this.set('online', 'https://' + this.cfg.hostname); }
      if (/error|ERR/.test(s)) this.log('cloudflared: ' + s.trim().slice(0, 400));
    };
    p.stdout.on('data', onData); p.stderr.on('data', onData);
    p.on('exit', (code) => {
      this.proc = null;
      if (this.stopped) return;
      this.set('reconnecting', `cloudflared exited (${code}); retrying`);
      setTimeout(() => this.spawn(), this.backoff);
      this.backoff = Math.min(this.backoff * 2, 60000);
    });
  }

  login() {
    const exe = this.exe || findCloudflared(this.cfg.cloudflared);
    if (!exe) return;
    const p = spawn(exe, ['tunnel', 'login'], { windowsHide: true });
    this.set('needs-login', 'Finish the login in your browser (pick the domain of your hostname)...');
    p.on('exit', () => this.start());
  }

  stop() { this.stopped = true; if (this.proc) this.proc.kill(); }
}

module.exports = { Tunnel, findCloudflared };
