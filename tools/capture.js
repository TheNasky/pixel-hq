// Screenshots and a GIF of the demo office for the README and the site (never of real sessions).
//   npm run capture      (= npx electron tools/capture.js [--out docs/media] [--ffmpeg path] [--url ...])
// Starts its own fresh demo office (demo/serve-demo.js on a free port) unless --url is given, so
// the shots always show the opening scene. Writes office.png, thread.png, floor2.png, activity.png
// and, when ffmpeg is found (PATH, FFMPEG env var or --ffmpeg), office.gif. Rendered offscreen in a
// throwaway profile; it is not the Pixel HQ app and never touches its data or its port.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { startDemoServer } = require('../demo/serve-demo');

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(arg('--out', path.join(__dirname, '..', 'docs', 'media')));
const W = Number(arg('--width', 1440)), H = Number(arg('--height', 900));
const profile = path.join(os.tmpdir(), 'pixel-hq-capture-' + process.pid);
app.setPath('userData', profile);
app.commandLine.appendSwitch('force-device-scale-factor', '1');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findFfmpeg() {
  const given = arg('--ffmpeg', process.env.FFMPEG);
  if (given && fs.existsSync(given)) return given;
  try { execFileSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg'], { stdio: 'pipe' }); return 'ffmpeg'; } catch { return null; }
}

async function shot(win, name) {
  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(OUT, name), img.toPNG());
  console.log('wrote', path.join(OUT, name));
}

app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const demo = arg('--url') ? null : await startDemoServer({ port: 0 });
  const URL_ = arg('--url') || demo.url;
  // Rendered offscreen: no window ever shows up on the desktop.
  const win = new BrowserWindow({ width: W, height: H, show: false, frame: false, skipTaskbar: true, useContentSize: true, backgroundColor: '#14151d', webPreferences: { offscreen: true, backgroundThrottling: false } });
  win.webContents.setFrameRate(30);
  win.webContents.setAudioMuted(true);
  const js = (code) => win.webContents.executeJavaScript(code).catch((e) => console.log('js:', e.message));
  try {
    await win.loadURL(URL_);
  } catch (e) {
    console.log(`Could not open ${URL_}. Start the demo first: npm run demo`);
    app.exit(1); return;
  }
  await sleep(6000); // let the floor settle and people walk to their seats

  await shot(win, 'office.png');

  // A GIF of the floor at work: ~7 s at 6 fps.
  const ff = findFfmpeg();
  if (ff) {
    const tmp = path.join(profile, 'frames');
    fs.mkdirSync(tmp, { recursive: true });
    for (let i = 0; i < 42; i++) {
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(tmp, `f${String(i).padStart(3, '0')}.png`), img.toPNG());
      await sleep(150);
    }
    try {
      execFileSync(ff, ['-y', '-loglevel', 'error', '-framerate', '6', '-i', path.join(tmp, 'f%03d.png'),
        '-vf', 'scale=960:-1:flags=neighbor,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
        path.join(OUT, 'office.gif')], { stdio: 'inherit' });
      console.log('wrote', path.join(OUT, 'office.gif'));
    } catch (e) { console.log('gif failed:', e.message); }
  } else console.log('no ffmpeg found: skipped office.gif');

  // A thread that asks you something.
  await js(`(() => { const m = window.hq.model; for (const p of m.accounts[0].projects) { const w = p.workers.find((x) => x.state === 'question' && x.question); if (w) return window.hq.openWorker(w.id); } })()`);
  await sleep(2500);
  await shot(win, 'thread.png');
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
  await sleep(800);

  // The second project's floor.
  await js(`(() => { const b = document.querySelector('[data-floor="deep"]'); if (b) b.click(); })()`);
  await sleep(4000);
  await shot(win, 'floor2.png');

  // What changed lately.
  await js(`document.getElementById('activityBtn') && document.getElementById('activityBtn').click()`);
  await sleep(1200);
  await shot(win, 'activity.png');

  win.destroy();
  if (demo) demo.server.close();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  app.exit(0);
});
