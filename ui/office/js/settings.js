// Settings: how long before someone heads to the break room or counts as stuck, and the desktop
// app's popups and sound. Saved by the server (office.json and the app's config).
import { openCast } from './cast.js';
import { textSize, stepTextSize, pct } from './textsize.js';

export function openSettings() {
  let m = document.getElementById('settings');
  if (!m) { m = document.createElement('div'); m.id = 'settings'; document.body.appendChild(m); }
  m.hidden = false;
  m.innerHTML = '<div class="sbox"><div class="sh"><b>Settings</b></div><div class="sbody">Loading…</div></div>';
  const close = () => { m.hidden = true; document.removeEventListener('keydown', esc); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc);
  m.onclick = (e) => { if (e.target === m || e.target.closest('[data-close]')) close(); };

  fetch('/office/settings').then((r) => r.json()).then((s) => {
    const app = s.app !== false;
    m.querySelector('.sbox').innerHTML = `
      <div class="sh"><b>Settings</b><button class="x" data-close title="Close (Esc)">✕</button></div>
      <div class="sbody">
        <div class="srow"><span><b>Staff directory</b><small>Everyone who works here: portraits, ranks, who is busy and who is free. Edit a name, bio, tier or look, and see what each look means.</small></span>
          <span class="sin"><button class="btn" data-cast>Open the directory</button></span></div>
        <div class="srow"><span><b>Text size</b><small>Threads, the project manager's chat, Activity and these menus. <kbd>Ctrl</kbd>+<kbd>+</kbd> and <kbd>Ctrl</kbd>+<kbd>−</kbd> work anywhere in the office, <kbd>Ctrl</kbd>+<kbd>0</kbd> goes back to normal.</small></span>
          <span class="sin tz"><button class="btn sm" data-tz="-1" title="Smaller">A−</button><b data-tzv>${pct(textSize())}</b><button class="btn sm" data-tz="1" title="Bigger">A+</button></span></div>
        <label class="srow"><span><b>Break room after</b><small>A session that finished, with nothing for you, walks to the break room after this long (or as soon as you've read it).</small></span>
          <span class="sin"><input type="number" min="1" max="240" data-k="cafeteriaMin" value="${s.cafeteriaMin}"> min</span></label>
        <label class="srow"><span><b>Stuck after</b><small>Busy with no progress for this long shows an X.</small></span>
          <span class="sin"><input type="number" min="3" max="240" data-k="stuckMin" value="${s.stuckMin}"> min</span></label>
        <div class="ssep">Desktop app${app ? '' : ' <small>(open the Pixel HQ desktop app to change these)</small>'}</div>
        <label class="srow"><span><b>Popups when a session needs you</b><small>A card when someone asks you something, gets stuck or has something to show. Costs no tokens.</small></span>
          <span class="sin"><input type="checkbox" data-k="officePopups" ${s.officePopups !== false ? 'checked' : ''} ${app ? '' : 'disabled'}></span></label>
        <label class="srow"><span><b>Popup style</b></span>
          <span class="sin"><select data-k="notifyStyle" ${app ? '' : 'disabled'}><option value="custom" ${s.notifyStyle !== 'windows' ? 'selected' : ''}>Pixel HQ cards + sound</option><option value="windows" ${s.notifyStyle === 'windows' ? 'selected' : ''}>Windows notifications</option></select></span></label>
        <label class="srow"><span><b>Sound volume</b></span>
          <span class="sin"><input type="range" min="0" max="1" step="0.05" data-k="volume" value="${s.volume ?? 0.7}" ${app ? '' : 'disabled'}></span></label>
        <label class="srow"><span><b>Hotkeys from anywhere</b><small><kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>H</kbd> shows or hides Pixel HQ · <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>N</kbd> opens the next one that needs you.${typeof s.hotkeysOk === 'string' ? ` <span class="swarn">${s.hotkeysOk}.</span>` : ''}</small></span>
          <span class="sin"><input type="checkbox" data-k="hotkeys" ${s.hotkeys !== false ? 'checked' : ''} ${app ? '' : 'disabled'}></span></label>
        <div class="skeys"><b>In the office</b> <kbd>N</kbd> next one that needs you · <kbd>Ctrl</kbd>+<kbd>F</kbd> find in the open thread · <kbd>Esc</kbd> close</div>
      </div>
      <div class="sf"><span class="ssaved" hidden>Saved</span><button class="btn" data-close>Close</button></div>`;
    m.querySelector('[data-cast]').addEventListener('click', () => { close(); openCast(); });
    m.querySelectorAll('[data-tz]').forEach((b) => b.addEventListener('click', () => { m.querySelector('[data-tzv]').textContent = pct(stepTextSize(Number(b.dataset.tz))); }));
    let t = null, changed = {}; // changes made close together are saved together, none dropped
    m.querySelector('.sbody').addEventListener('change', (e) => {
      const el = e.target.closest('[data-k]');
      if (!el) return;
      changed[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.type === 'number' || el.type === 'range' ? Number(el.value) : el.value;
      clearTimeout(t);
      t = setTimeout(async () => {
        const body = changed; changed = {};
        await fetch('/office/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
        const sv = m.querySelector('.ssaved'); sv.hidden = false; setTimeout(() => { sv.hidden = true; }, 1200);
      }, 250);
    });
  }).catch(() => { m.querySelector('.sbody').textContent = 'Could not load the settings.'; });
}
