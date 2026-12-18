// Activity: what changed lately on every account (who finished, who asks you, who got stuck),
// newest first. The button counts what happened since you last opened the list; each row opens
// that session. Comes from the office's own log of state changes, so it costs no tokens.
import { STATE, ago } from './states.js';
import { esc } from './md.js';

const VERB = {
  question: 'asks you', stuck: 'is stuck', review: 'has something to show', done: 'finished',
  working: 'started work',
};
const KEY = 'hq.actSeen';
const AWAY_MS = 2 * 3600000; // away this long → the list opens by itself on your return

export class Activity {
  constructor({ button, count, openWorker, getModel }) {
    Object.assign(this, { button, count, openWorker, getModel });
    this.events = [];
    this.seenAt = Number(localStorage.getItem(KEY)) || Date.now();
    if (!localStorage.getItem(KEY)) localStorage.setItem(KEY, String(this.seenAt));
    this.box = document.createElement('div');
    this.box.id = 'activity'; this.box.hidden = true;
    document.body.appendChild(this.box);
    button.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); });
    this.box.addEventListener('click', (e) => {
      const row = e.target.closest('[data-id]');
      if (row) { this.hide(); this.openWorker(row.dataset.id); return; }
      if (e.target.closest('[data-act="close"]')) this.hide();
    });
    document.addEventListener('click', (e) => { if (!this.box.hidden && !this.box.contains(e.target) && e.target !== button) this.hide(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !this.box.hidden) this.hide(); });
    // Back after a while: the button pulses if anything happened, and after a long absence
    // (overnight, a meeting) the list opens by itself once, so "what happened" comes first.
    this.awaySince = document.hidden ? Date.now() : 0;
    const back = async () => {
      const away = this.awaySince ? Date.now() - this.awaySince : 0;
      this.awaySince = 0;
      await this.load();
      if (away > AWAY_MS && this.unseen().length >= 2 && this.box.hidden && !document.querySelector('#panel:not([hidden])')) this.show();
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.awaySince = this.awaySince || Date.now(); else back(); });
    window.addEventListener('blur', () => { this.awaySince = this.awaySince || Date.now(); });
    window.addEventListener('focus', () => { if (this.awaySince) back(); });
    this.load().then(() => { if (!document.hidden && Date.now() - this.seenAt > AWAY_MS && this.unseen().length >= 2) this.show(); });
    setInterval(() => this.load(), 30000);
  }

  async load() {
    try {
      const r = await (await fetch('/office/activity')).json();
      this.events = r.events || [];
    } catch { return; }
    this.badge();
    if (!this.box.hidden) this.render();
  }

  // New since you last looked, and worth a look: needs you, or finished.
  unseen() { return this.events.filter((e) => e.at > this.seenAt && e.to !== 'working'); }

  badge() {
    const n = this.unseen().length;
    this.count.hidden = !n;
    this.count.textContent = n > 99 ? '99+' : String(n);
    this.button.classList.toggle('has', n > 0);
    this.button.classList.toggle('urgent', this.unseen().some((e) => e.to === 'question' || e.to === 'stuck'));
  }

  toggle() { if (this.box.hidden) this.show(); else this.hide(); }

  show() {
    this.render();
    const r = this.button.getBoundingClientRect();
    this.box.style.top = r.bottom + 8 + 'px';
    this.box.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
    this.box.hidden = false;
    // Opening the list is looking at it.
    this.lastSeen = this.seenAt;
    this.seenAt = Date.now(); localStorage.setItem(KEY, String(this.seenAt));
    this.badge();
  }

  hide() { this.box.hidden = true; }

  where(e) {
    const m = this.getModel();
    const a = m && m.accounts.find((x) => x.key === e.account);
    const p = a && a.projects.find((x) => x.id === e.floor);
    return [p && p.name, m && m.accounts.length > 1 && a ? a.label : null].filter(Boolean).join(' · ');
  }

  // Is the session still in that state? Then the row says so ("still waiting").
  current(e) {
    const m = this.getModel();
    if (!m) return null;
    for (const a of m.accounts) for (const p of a.projects) { const w = p.workers.find((x) => x.id === e.id); if (w) return w.state; }
    return null;
  }

  render() {
    const list = [...this.events].reverse().slice(0, 120);
    const since = this.lastSeen || this.seenAt;
    let html = `<div class="ah"><b>Activity</b><span>on every account</span><button class="x" data-act="close" title="Close (Esc)">✕</button></div>`;
    if (!list.length) html += '<div class="aempty">Nothing yet. Changes show here as sessions start, finish or need you.</div>';
    let day = null, markedNew = false;
    for (const e of list) {
      const d = new Date(e.at).toDateString();
      if (d !== day) { day = d; html += `<div class="aday">${dayLabel(e.at)}</div>`; }
      const s = STATE[e.to] || STATE.working;
      const isNew = e.at > since && e.to !== 'working';
      if (!isNew && !markedNew && list.some((x) => x.at > since && x.to !== 'working')) { markedNew = true; html += '<div class="aseen"><span>seen before</span></div>'; }
      const now = this.current(e);
      const still = now === e.to && ['question', 'stuck', 'review'].includes(e.to) ? '<span class="astill">still waiting</span>' : '';
      html += `<div class="arow ${e.to} ${isNew ? 'new' : ''}" data-id="${esc(e.id)}" title="Open this session">
        <span class="aic">${s.icon}</span>
        <div class="atx"><div class="att"><b>${esc(e.title)}</b> ${VERB[e.to] || e.to}${still}</div>
        ${e.why && e.to !== 'working' ? `<div class="awhy">${esc(e.why)}</div>` : ''}
        <div class="awh">${esc(this.where(e))}</div></div>
        <time title="${new Date(e.at).toLocaleString()}">${timeOf(e.at)}<small>${ago(e.at)}</small></time></div>`;
    }
    this.box.innerHTML = html;
  }
}

function timeOf(t) { return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
function dayLabel(t) {
  const d = new Date(t), now = new Date();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
}
