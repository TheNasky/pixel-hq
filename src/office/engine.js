// The office model: accounts -> projects (floors) -> boss + workers, each worker with a state.
// Built only from local files (see sources.js); costs no tokens.
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { Records, Transcripts, Directory, readLive, Health } = require('./sources');
const thread = require('./thread');
const { People, ROLE_LIST, ROLE_LABEL, mergeSeat } = require('./people');
const { rankOf, pmRank, mergeCast, cleanTier, tierLabel, MODEL_LABEL, HOLD_MS } = require('./cast');

const DEFAULTS = {
  pollMs: 2500,
  cafeteriaMin: 10,      // finished with nothing for you -> walks to the cafeteria after this long (or once seen)
  stuckMin: 15,          // busy with no transcript activity for this long -> X
  hideAfterDays: 7,      // idle sessions older than this leave the floor (still listed as alumni)
  // Org/user folder pairs in the Claude app's data -> account label. Learned from the sessions'
  // own context (their account email) or set by you; stored in office.json, never in code.
  accounts: {},
  projectNames: {},      // chan_… -> name, until claude.ai names arrive (M4)
};

// Priority when several things are true at once: what needs you most wins.
const STATE_ORDER = ['question', 'stuck', 'review', 'working', 'done', 'cafeteria', 'gone'];
const DESK = new Set(['question', 'stuck', 'review', 'working', 'done']);

// Tools that wait for you by design, and what to tell you.
const ASKS_YOU = [
  [/^ExitPlanMode$/, 'It has a plan ready and is waiting for you to approve it in the Claude app.'],
  [/__start_session$/, 'It offered to start a new session and is waiting for you to choose "New session" or "Do it here" in the Claude app.'],
  [/__request_access$/, 'It is waiting for you to allow a website in the Claude app.'],
  [/__request_directory$/, 'It is waiting for you to allow access to a folder in the Claude app.'],
  [/__set_session_permission_mode$/, 'It is waiting for you to approve a permission change in the Claude app.'],
];
// Tools that can legitimately run for a long time with the transcript quiet: never "waiting on you".
const SLOW_TOOLS = /^(Agent|Task|Workflow|Monitor|TaskOutput|WebSearch|Skill)$|__(wait|follow_meeting_transcript|deep_research)$/;
const LOG_MAX = 400;
// Shell commands run up to 10 minutes in the foreground.
const SHELL_TOOLS = /^(Bash|PowerShell)$/;

function classify(rec, live, tx, now, opts, seenAt) {
  const why = [];
  const busy = live && live.alive && live.status === 'busy';
  const lastMove = Math.max(tx ? tx.mtimeMs : 0, live ? live.statusAt : 0, rec.lastActivityAt);

  if (rec.isArchived) return { state: 'gone', why: 'archived' };

  const ask = tx && tx.openTools.find((t) => t.name === 'AskUserQuestion');
  if (ask) return { state: 'question', why: 'asked you a question', question: ask.question };

  if (live && live.alive && !['busy', 'idle', 'unknown'].includes(live.status)) {
    // Any other process status (e.g. waiting for a permission) means it is held on you.
    // "waiting" is the CLI's own word for it; say it the way the rest of the office does.
    if (live.status === 'waiting') return { state: 'question', why: 'Waiting for you in the Claude app (an approval or a choice). Answer it there.', waitKind: 'approval' };
    return { state: 'question', why: `waiting: ${live.status}` };
  }

  if (busy) {
    // A tool call still open with nothing written since: Claude Code is waiting on you, either
    // because the tool itself asks you (plan approval, "new session or here?") or because the app
    // is showing an approval prompt. The app keeps that prompt only in memory, so the transcript
    // going quiet on a tool that normally finishes in seconds is the sign.
    const open = tx ? tx.openTools.filter((t) => t.name !== 'AskUserQuestion') : [];
    const last = open[open.length - 1];
    if (last && !SLOW_TOOLS.test(last.name)) {
      const quiet = now - Math.max(lastMove, last.at || 0);
      const asks = ASKS_YOU.find(([re]) => re.test(last.name));
      if (asks && quiet >= 8000) return { state: 'question', why: asks[1], waitKind: 'tool' };
      const limit = SHELL_TOOLS.test(last.name) ? 11 * 60000 : 75000;
      if (quiet >= limit) return { state: 'question', why: `Waiting for your OK to use ${prettyTool(last.name)}. Approve or deny it in the Claude app.`, waitKind: 'approval' };
    }
    // Its helper agents still writing (background agents, or ones it resumed) count as progress:
    // a thread waiting on its helpers is working, not stuck.
    const sub = subagentsMovedAt(tx);
    const quietMin = (now - Math.max(lastMove, sub)) / 60000;
    if (quietMin >= opts.stuckMin) return { state: 'stuck', why: `busy with no progress for ${Math.round(quietMin)} min` };
    if (sub > lastMove && now - sub < 5 * 60000) return { state: 'working', why: 'waiting for its helpers' };
    if (tx && tx.errorStreak >= 4) return { state: 'stuck', why: `${tx.errorStreak} failed tool calls in a row` };
    return { state: 'working', why: tx && tx.lastTool ? `using ${prettyTool(tx.lastTool)}` : 'working' };
  }

  // Process gone while a turn was open: it died mid-work.
  if (rec.turnOpenAt && rec.turnOpenAt > rec.lastTurnEdgeAt && (!live || !live.alive)) {
    return { state: 'stuck', why: 'stopped in the middle of a turn' };
  }
  if (rec.error && rec.errorAt >= rec.lastTurnEdgeAt) return { state: 'stuck', why: rec.error };

  const s = rec.summary && rec.summary.current ? rec.summary : null;
  const answeredAfter = (t) => tx && tx.lastUserAt && t && tx.lastUserAt > t;
  // asks_user on a "completed" turn with nothing needed is an offer in passing, not a question.
  if (s && s.asksUser && (s.needs || s.category === 'blocked')) return { state: 'question', why: s.needs || s.detail };
  if (s && s.asksUser && seenAt <= rec.lastTurnEdgeAt) return { state: 'review', why: s.detail || rec.wrapUp };
  if (rec.standingAsk && !answeredAfter(rec.standingAsk.at)) return { state: 'question', why: (s && (s.needs || s.detail)) || 'waiting for your answer' };
  if (s && s.category === 'review_ready') {
    if (seenAt > rec.lastTurnEdgeAt) why.push('seen');
    else return { state: 'review', why: s.needs || s.detail || rec.wrapUp };
  }
  if (s && s.category === 'blocked') return { state: 'stuck', why: s.needs || s.detail };
  // Turned off by the Claude app: only a problem when it was cut off mid-work. A thread whose last
  // word was its final reply (no tool after it, nothing of yours after it) is simply done.
  if (rec.stoppedUntilPersonSends && !s) {
    const open = tx && (Array.isArray(tx.openTools) ? tx.openTools.length : tx.openTools);
    const endedClean = tx && tx.lastTextAt && tx.lastTextAt > (tx.lastToolAt || 0) && tx.lastTextAt >= (tx.lastUserAt || 0) && !open;
    // Stopped with Esc / Stop (or by the app) after your last message: you stopped it, nothing is waiting.
    const stoppedByYou = tx && tx.interruptedAt && tx.interruptedAt >= (tx.lastUserAt || 0);
    if (!endedClean && !stoppedByYou) return { state: 'stuck', why: rec.stoppedUntilPersonSends };
  }

  // Finished, nothing for you.
  const doneAt = rec.lastTurnEdgeAt || rec.lastActivityAt;
  const seen = seenAt > doneAt;
  if (seen || now - doneAt > opts.cafeteriaMin * 60000) return { state: 'cafeteria', why: (s && s.detail) || rec.wrapUp || 'done' };
  return { state: 'done', why: (s && s.detail) || rec.wrapUp || 'done' };
}

// The helper agents a thread sent out lately: the ones still working, and the last turn's finished
// ones for a while. A blocking helper can't outlive a session that is no longer busy.
function helpersOf(tx, state, now) {
  if (!tx || !tx.helpers || !tx.helpers.length) return [];
  const turn = tx.lastUserAt || 0;
  const out = [];
  for (const h of tx.helpers) {
    let s = h.state;
    if (s === 'working' && !h.bg && state !== 'working' && state !== 'question') s = 'stopped';
    if (s === 'working' && now - h.at > 6 * 3600000) s = 'stopped';
    const recent = h.at >= turn - 60000 || now - (h.doneAt || h.at) < 30 * 60000;
    if (s === 'working' || recent) out.push({ id: h.id, desc: h.desc, type: h.type, state: s, at: h.at, doneAt: h.doneAt || 0 });
  }
  return out.slice(-7);
}

// Newest write by any of a thread's helper agents (<transcript>/subagents/*.jsonl), 0 if none.
// Read only for busy threads, so the directory scan stays rare.
function subagentsMovedAt(tx) {
  if (!tx || !tx.file) return 0;
  const dir = path.join(tx.file.replace(/\.jsonl$/, ''), 'subagents');
  let names; try { names = fs.readdirSync(dir); } catch { return 0; }
  let at = 0;
  for (const n of names) {
    if (!n.endsWith('.jsonl')) continue;
    try { at = Math.max(at, fs.statSync(path.join(dir, n)).mtimeMs); } catch { /* gone */ }
  }
  return at;
}

function prettyTool(n) {
  const m = n.match(/^mcp__[^_]+(?:_[^_]+)*?__(.+)$/);
  return (m ? m[1] : n).replace(/_/g, ' ');
}

class OfficeEngine extends EventEmitter {
  constructor({ dataDir, log } = {}) {
    super();
    this.log = log || (() => {});
    this.health = new Health();
    this.records = new Records(this.health);
    this.transcripts = new Transcripts(this.health);
    this.dir = new Directory(this.health);
    this.cfgFile = dataDir ? path.join(dataDir, 'office.json') : null;
    this.cfg = { ...DEFAULTS, ...(this.cfgFile ? readJsonSafe(this.cfgFile) : {}) };
    this.cfg.accounts = { ...DEFAULTS.accounts, ...(this.cfg.accounts || {}) };
    this.seen = (this.cfg.seen && typeof this.cfg.seen === 'object') ? this.cfg.seen : {};
    this.dismissed = (this.cfg.dismissed && typeof this.cfg.dismissed === 'object') ? this.cfg.dismissed : {};
    this.people = new People(this.cfg); // names, roles and looks: fixed once given (see people.js)
    this.model = null;
    this.prev = new Map(); // worker id -> state, for transition events
    this.quiet = new Set(); // ids whose next change is your own Dismiss or Undo: not an event
    this.recById = new Map();
    this.timer = null;
    // What changed, newest last, kept across restarts: the office's "while you were away".
    this.logFile = dataDir ? path.join(dataDir, 'office-log.json') : null;
    const saved = this.logFile ? readJsonSafe(this.logFile) : {};
    this.events = Array.isArray(saved.events) ? saved.events.slice(-LOG_MAX) : [];
    this.on('transitions', (list) => this.record(list));
  }

  record(list) {
    const at = Date.now();
    for (const t of list) {
      if (t.from === t.to || t.to === 'alumni' || t.to === 'gone') continue;
      // Keep what a person would care about: new work, finishing, and anything that needs them.
      // Walking off to the break room, and getting back to work after a question, are noise.
      if (t.to === 'cafeteria') continue;
      if (t.to === 'working' && !['new', 'cafeteria', 'done'].includes(t.from)) continue;
      this.events.push({ at, id: t.id, title: t.title, from: t.from, to: t.to, why: String(t.why || '').slice(0, 240), floor: t.floor, account: t.account });
    }
    if (this.events.length > LOG_MAX) this.events = this.events.slice(-LOG_MAX);
    clearTimeout(this.logT);
    this.logT = setTimeout(() => {
      if (!this.logFile) return;
      // Merge with what another copy logged, one entry per session and change.
      const other = readJsonSafe(this.logFile).events || [];
      const key = (e) => `${e.id}|${e.to}|${Math.round(e.at / 60000)}`;
      const seenK = new Set(this.events.map(key));
      for (const e of other) if (!seenK.has(key(e))) { this.events.push(e); seenK.add(key(e)); }
      this.events = this.events.sort((a, b) => a.at - b.at).slice(-LOG_MAX);
      try { fs.writeFileSync(this.logFile, JSON.stringify({ events: this.events })); } catch (e) { this.log('office log ' + e.message); }
    }, 1500);
  }

  activity(since = 0) { return this.events.filter((e) => e.at > since); }

  // The transcript file behind a session id (local_…), or null.
  threadFile(id) {
    const rec = this.recById.get(id);
    if (!rec) return null;
    return this.transcripts.pathOf(rec.lastCliId) || this.transcripts.pathOf(rec.cliId);
  }

  readThread(id, opts) {
    const file = this.threadFile(id);
    if (!file) return null;
    const r = thread.readThread(file, opts);
    r.plan = thread.planOf(file);
    r.fid = path.basename(file, '.jsonl'); // changes if the session moves to a new transcript
    return r;
  }

  threadImage(id, o, n) {
    const file = this.threadFile(id);
    return file ? thread.imageAt(file, o, n) : null;
  }

  sentFile(id, o, n) {
    const file = this.threadFile(id);
    return file ? thread.sentFileAt(file, o, n) : null;
  }

  // A reply you sent from the office: it counts as you having seen the thread.
  noteReply(id) { this.seen[id] = Date.now(); this.saveCfg(); this.tick(); }

  // The claude.ai page a reply to this worker is typed into, and the signed-in session to use.
  replyTarget(id) {
    const rec = this.recById && this.recById.get(id);
    if (!rec) return null;
    const tx = this.transcripts.get(rec.lastCliId) || this.transcripts.get(rec.cliId);
    if (!tx || !tx.projectId || !tx.threadId) return null;
    return {
      id, account: rec.account, partition: partitionOf(rec.account),
      url: `https://claude.ai/epitaxy/project/${tx.projectId}?thread=${tx.threadId}`,
      projectId: tx.projectId, threadId: tx.threadId,
    };
  }

  // Your avatar and other small UI choices, kept with the office settings.
  setPrefs(patch) {
    this.mergeCfg();
    this.cfg.prefs = { ...(this.cfg.prefs || {}), ...patch };
    this.prefsAt = Date.now();
    this.saveCfg(); this.tick();
  }

  start() { this.tick(); this.timer = setInterval(() => this.tick(), this.cfg.pollMs); return this; }
  stop() { clearInterval(this.timer); }

  markSeen(id) { this.seen[id] = Date.now(); this.saveCfg(); this.tick(); }

  // "Dismiss": you know about this ?, X or !, and don't want it on the floor. It goes to the break
  // room until the thread does anything new. Undo brings it straight back.
  dismiss(id, undo) {
    if (undo) delete this.dismissed[id]; else this.dismissed[id] = Date.now();
    this.quiet.add(id); // your own click: no Activity line, no popup
    this.dismissedAt = Date.now(); // newer than anything the other copy wrote
    this.saveCfg(); this.tick();
  }

  // From the settings dialog: minutes before the break room and before "stuck".
  setSettings(j) {
    const num = (v, lo, hi) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : null);
    const c = num(j.cafeteriaMin, 1, 240), s = num(j.stuckMin, 3, 240);
    if (c == null && s == null) return;
    if (c != null) this.cfg.cafeteriaMin = c;
    if (s != null) this.cfg.stuckMin = s;
    this.saveCfg(); this.tick();
  }
  // Your edits to the person at a desk (id: session id, or 'boss:'+floorId for a coordinator): the
  // job's role, and the persona's name, look and VIP status.
  editPerson(id, patch) {
    this.mergeCfg();
    const ok = this.people.edit(id, patch);
    if (ok) { this.saveCfg(); this.tick(); }
    return ok;
  }

  // ----- the cast -----
  // Your edits to a persona from the Cast editor: { name?, bio?, quirk?, tier?, look?, vip? }.
  editPersona(pid, patch) {
    this.mergeCfg();
    const ok = this.people.cast.edit(pid, patch);
    if (ok) { this.people.dirty = true; this.saveCfg(); this.tick(); }
    return ok;
  }
  persona(pid) { return this.people.cast.view(pid); }

  // Everyone in the cast, with where they are now: working (at a desk), idle (in the break room) or free.
  // { at, total, counts, cast: [{ id, name, role, roleLabel, genes, custom, bio, quirk, tier: {model, band},
  //   robot, vip, jobs, since, status, floor (its name, when at work), floorId, seat, held, ... }] }
  castList() {
    if (!this.model) this.tick();
    const where = new Map();
    for (const a of (this.model && this.model.accounts) || []) for (const f of a.projects) {
      if (f.boss && f.boss.person) where.set(f.boss.person.id, { status: 'working', floorId: f.id, floor: f.name, account: a.key, role: f.boss.person.role, seat: { id: 'boss:' + f.id, pm: true, title: 'Project manager' } });
      for (const w of f.workers) {
        if (!w.person || w.person.former || ['alumni', 'gone'].includes(w.state)) continue;
        where.set(w.person.id, { status: w.state === 'cafeteria' ? 'idle' : 'working', floorId: f.id, floor: f.name, account: a.key, role: w.person.role, seat: { id: w.id, title: w.title, num: w.num, state: w.state } });
      }
    }
    const now = Date.now();
    const holds = new Map();
    for (const [fid, h] of Object.entries(this.people.cast.store.holds || {})) if (!h.usedBy && now - h.at < HOLD_MS) holds.set(h.pid, { floor: fid, until: h.at + HOLD_MS });
    const counts = { working: 0, idle: 0, free: 0 };
    const cast = this.people.cast.ids().map((pid) => {
      const v = this.people.cast.view(pid), h = this.people.cast.hist(pid), x = where.get(pid);
      const status = x ? x.status : 'free';
      counts[status]++;
      const role = (x && x.role) || h.role || 'engineer';
      return {
        id: pid, name: v.name, role, roleLabel: ROLE_LABEL[role] || role, genes: v.genes, custom: v.look || null, bio: v.bio, quirk: v.quirk,
        tier: { model: v.tier.model, band: v.tier.band }, robot: !!v.tier.robot, vip: v.vip, jobs: h.jobs || 0, since: h.since || null,
        status, floor: x ? x.floor : null, floorId: x ? x.floorId : null, account: x ? x.account : null, seat: x ? x.seat : null,
        held: holds.get(pid) || null, lastAt: Math.max(h.at || 0, h.freedAt || 0) || null, lastFloor: h.floor || null,
        tierLabel: tierLabel(v.tier), seed: v.seed, base: v.base, edited: v.edited,
      };
    });
    return { at: now, total: cast.length, counts, cast };
  }

  // A hire from the PM's office: reserves a free persona (or makes a new one of that tier) for the
  // next new thread on this floor, and says what to send to the project chat to start it.
  hire(floorId, { personaId, tier, brief } = {}) {
    if (!this.model) this.tick();
    this.mergeCfg();
    let acc = null, floor = null;
    for (const a of (this.model && this.model.accounts) || []) { const f = a.projects.find((p) => p.id === floorId); if (f) { acc = a; floor = f; break; } }
    if (!floor) return { ok: false, reason: 'nofloor' };
    if (floor.kind !== 'project' || floor.id === 'chan_unknown') return { ok: false, reason: 'nochannel' };
    const text = String(brief || '').trim();
    if (!text || text.length > 8000) return { ok: false, reason: 'empty' };
    const cast = this.people.cast;
    let pid = personaId ? String(personaId) : null;
    let t = cleanTier(tier);
    if (pid) {
      if (!cast.has(pid)) return { ok: false, reason: 'nopersona' };
      const busy = this.castList().cast.find((p) => p.id === pid);
      if (busy && busy.status !== 'free') return { ok: false, reason: 'busy' };
      if (busy && busy.held && busy.held.floor !== floorId) return { ok: false, reason: 'held' };
      t = t || cast.view(pid).tier;
    } else {
      if (!t) return { ok: false, reason: 'tier' };
      pid = cast.create(t, `hire:${floorId}:${Date.now()}`, this.people.skinWeights());
    }
    const now = Date.now();
    cast.ensure().holds[floorId] = { pid, at: now, tier: t, brief: text.slice(0, 2000) };
    this.people.dirty = true;
    this.saveCfg(); this.tick();
    const p = cast.view(pid);
    const effort = t.band === 'junior' ? (t.model === 'opus' || t.model === 'fable' ? 'low' : '') : t.band === 'staff' ? 'medium' : t.band === 'senior' ? 'high' : 'xhigh';
    const spec = [MODEL_LABEL[t.model], effort && `${effort} effort`, t.robot && 'ultracode on'].filter(Boolean).join(', ');
    return {
      ok: true, personaId: pid, persona: { id: pid, name: p.name, tier: p.tier }, held: { floor: floorId, until: now + HOLD_MS },
      target: { ...this.hireTarget(acc, floor), mode: 'hire' },
      text: `Please start a new worker thread for this job (${spec}).\n\n${text}`,
    };
  }

  // The project chat a hire is typed into, and the signed-in claude.ai session to use.
  hireTarget(acc, floor) {
    return { id: 'boss:' + floor.id, floorId: floor.id, account: acc.key, partition: partitionOf(acc.key), url: `https://claude.ai/epitaxy/project/${floor.id}`, projectId: floor.id };
  }

  setProjectName(projectId, name) { this.cfg.projectNames[projectId] = String(name).slice(0, 80); this.saveCfg(); this.tick(); }
  setAccountLabel(key, label) { this.cfg.accounts[key] = String(label).slice(0, 80); this.saveCfg(); this.tick(); }

  saveCfg() {
    if (!this.cfgFile) return;
    this.mergeCfg(); // another copy (desktop app + browser server) may have written since
    const { pollMs, cafeteriaMin, stuckMin, hideAfterDays, accounts, projectNames, prefs, people, cast } = this.cfg;
    // The first save with the cast in it changes the file's format: keep the old file once, beside it.
    if (cast && !this.backedUp) {
      this.backedUp = true;
      const bak = path.join(path.dirname(this.cfgFile), 'office.before-cast.json');
      try { if (fs.existsSync(this.cfgFile) && !fs.existsSync(bak) && !('cast' in readJsonSafe(this.cfgFile))) fs.copyFileSync(this.cfgFile, bak); }
      catch (e) { this.log('office backup ' + e.message); }
    }
    try {
      fs.writeFileSync(this.cfgFile, JSON.stringify({ pollMs, cafeteriaMin, stuckMin, hideAfterDays, accounts, projectNames, prefs, people, cast, seen: this.seen, dismissed: this.dismissed, savedAt: Date.now() }, null, 1));
      this.people.dirty = false;
      this.cfgMtime = fs.statSync(this.cfgFile).mtimeMs;
    } catch (e) { this.log('office cfg ' + e.message); }
  }

  // The desktop app and the browser version can run at once on the same settings file: take in
  // what the other wrote (latest "seen" per session, names, and its newer preferences).
  mergeCfg() {
    let st; try { st = fs.statSync(this.cfgFile); } catch { return; }
    if (this.cfgMtime && st.mtimeMs <= this.cfgMtime) return;
    const other = readJsonSafe(this.cfgFile);
    this.cfgMtime = st.mtimeMs;
    if (other.seen && typeof other.seen === 'object') for (const [k, v] of Object.entries(other.seen)) if (!(this.seen[k] >= v)) this.seen[k] = v;
    // Dismissals: the other copy's list wins when it was written later (it may hold an undo).
    if (other.dismissed && typeof other.dismissed === 'object' && (other.savedAt || 0) > (this.dismissedAt || 0)) {
      for (const k of new Set([...Object.keys(this.dismissed), ...Object.keys(other.dismissed)])) if (!this.dismissed[k] !== !other.dismissed[k]) this.quiet.add(k);
      this.dismissed = { ...other.dismissed }; this.dismissedAt = other.savedAt;
    }
    if (other.projectNames) this.cfg.projectNames = { ...other.projectNames, ...this.cfg.projectNames };
    // Seats: the first hire of a session wins (see people.js mergeSeat); personas: your latest edit
    // wins, histories add up (cast.js mergeCast).
    if (other.people && typeof other.people === 'object') {
      const mine = this.cfg.people;
      for (const [k, p] of Object.entries(other.people)) mine[k] = mergeSeat(mine[k], p);
    }
    if (other.cast && typeof other.cast === 'object') { mergeCast(this.cfg, other.cast); this.people.cast.touch(); }
    if (other.prefs && (other.savedAt || 0) > (this.prefsAt || 0)) { this.cfg.prefs = { ...(this.cfg.prefs || {}), ...other.prefs }; this.prefsAt = other.savedAt; }
  }

  tick() {
    if (this.cfgFile) this.mergeCfg();
    try { this.model = this.build(Date.now()); }
    catch (e) { this.log('office tick ' + (e.stack || e)); this.health.set('engine', e.message); return; }
    this.emit('change', this.model);
  }

  build(now) {
    const recs = this.records.scan();
    const live = readLive(this.health);
    const dir = this.dir.scan();
    const horizon = now - this.cfg.hideAfterDays * 86400000;
    const accounts = new Map();
    const transitions = [];
    const txNames = {}; // project id -> name, from the workers' own instructions

    this.recById = new Map(recs.map((r) => [r.id, r]));
    // People from the version without a cast become personas, at the same desks (once).
    if (this.people.needsMigration() && recs.length) this.people.migrate(this.recById, now);
    this.people.begin(now);
    for (const rec of recs) {
      const fresh = rec.lastActivityAt >= horizon;
      const lv = live.byHost.get(rec.id) || (rec.cliId && live.byCli.get(rec.cliId)) || null;
      // Transcripts are only read for sessions that can be on a floor.
      const tx = (fresh || (lv && lv.alive)) && !rec.isArchived ? this.transcripts.get(rec.lastCliId) || this.transcripts.get(rec.cliId) : null;
      // Seen = opened here or focused in the Claude app, whichever was later.
      const c = classify(rec, lv, tx, now, this.cfg, Math.max(this.seen[rec.id] || 0, rec.lastFocusedAt || 0));
      if (!fresh && !(lv && lv.alive) && c.state !== 'question') c.state = c.state === 'gone' ? 'gone' : 'alumni';
      // Dismissed by you, and nothing new since: off to the break room, saying what it was.
      const dAt = this.dismissed[rec.id];
      if (dAt && ['question', 'stuck', 'review', 'done'].includes(c.state)) {
        const moved = Math.max(tx ? tx.mtimeMs : 0, rec.lastTurnEdgeAt || 0, rec.lastActivityAt || 0);
        if (moved > dAt + 5000) delete this.dismissed[rec.id];
        else { c.dismissedFrom = c.state; c.state = 'cafeteria'; c.waitKind = undefined; }
      }

      if (tx && tx.email && !this.cfg.accounts[rec.account]) { this.cfg.accounts[rec.account] = tx.email; this.people.dirty = true; }
      const acc = accounts.get(rec.account) || newAccount(rec.account, this.cfg.accounts[rec.account]);
      if (this.cfg.accounts[rec.account]) acc.label = this.cfg.accounts[rec.account];
      accounts.set(rec.account, acc);

      const projectId = (tx && tx.projectId) || (rec.projectChild ? 'chan_unknown' : null);
      const floorId = projectId || 'freelance';
      let floor = acc.projects.get(floorId);
      if (!floor) {
        const real = projectId ? dir.projectName(projectId) : null;
        floor = {
          id: floorId, kind: projectId ? 'project' : 'freelance',
          name: projectId ? (real || this.cfg.projectNames[projectId] || null) : 'Freelancers', named: !!(real || this.cfg.projectNames[projectId]), appNamed: !!real,
          href: projectId && projectId !== 'chan_unknown' ? `claude://claude.ai/epitaxy/project/${projectId}` : null,
          boss: null, workers: [], counts: {}, lastActivityAt: 0, folders: {},
        };
        acc.projects.set(floorId, floor);
      }

      if (tx && tx.projectNames) Object.assign(txNames, tx.projectNames);
      const generic = !rec.title || /^Local session\b/i.test(rec.title);
      const threadTitle = tx && tx.threadId ? dir.threadTitle(tx.threadId) : null;
      const w = {
        id: rec.id,
        rank: rankOf(rec), // model + effort band, robot (ultracode), VIP (starred, or promoted in HQ)
        title: threadTitle || (generic && tx && tx.label ? tx.label : rec.title || 'Untitled session'),
        threadId: tx ? tx.threadId : null,
        helpers: helpersOf(tx, c.state, now),
        brief: tx ? tx.brief : '',
        cwd: rec.cwd,
        model: rec.model,
        state: c.state,
        why: (c.why || '').slice(0, 400),
        question: c.question || null,
        waitKind: c.waitKind || null, // 'approval' | 'tool': only the Claude app can answer it
        dismissedFrom: c.dismissedFrom || null, // you dismissed its ?, X or ! (shown in the panel, with Undo)
        doing: tx ? { lastText: tx.lastText, lastTool: tx.lastTool ? prettyTool(tx.lastTool) : '', toBoss: tx.lastToBoss, posted: tx.lastPosted } : null,
        live: lv ? { pid: lv.pid, status: lv.status, alive: lv.alive } : null,
        createdAt: rec.createdAt,
        lastActivityAt: Math.max(rec.lastActivityAt, tx ? tx.mtimeMs : 0),
        coordinatorId: tx ? tx.coordinatorId : null,
        spawnedFrom: rec.spawnedFrom,
        prs: rec.prs,
        // A project thread opens in its project (where its reply box is); others as a session.
        link: projectId && tx && tx.threadId ? `claude://claude.ai/epitaxy/project/${projectId}?thread=${tx.threadId}` : `claude://claude.ai/epitaxy/${rec.id}`,
        sessionLink: `claude://claude.ai/epitaxy/${rec.id}`,
        // Where a reply from the office goes: the thread's own page on claude.ai, which relays it to
        // this session exactly as the Claude app does. Sessions started outside a project have none.
        canReply: !!(projectId && projectId !== 'chan_unknown' && tx && tx.threadId),
        plan: null,
      };
      // Checklist progress for everyone at a desk (cached per transcript, so this is cheap).
      if (tx && DESK.has(w.state)) {
        const p = thread.planOf(tx.file);
        if (p && p.items.length) {
          const cur = p.items.find((x) => x.status === 'in_progress');
          w.plan = { done: p.items.filter((x) => x.status === 'completed').length, total: p.items.length, current: cur ? cur.content : '', at: p.at || 0 };
        }
      }
      // Long-gone sessions only count and search: keep them light (the page gets the model often).
      const gone = w.state === 'alumni' || w.state === 'gone';
      // Who this is: a persona of its rank, hired the first time the session takes a desk and the same
      // one from then on. New hires are made after this loop (people.finish), once everyone already
      // seated is counted, so w.person may be filled in then.
      if (gone) {
        const slim = { id: w.id, rank: w.rank, title: w.title, state: w.state, why: w.why.slice(0, 120), cwd: w.cwd, createdAt: w.createdAt, lastActivityAt: w.lastActivityAt, link: w.link, helpers: [], person: null };
        this.people.seat(w.id, { active: false, rank: w.rank, floorId, w: slim });
        floor.workers.push(slim);
      } else {
        this.people.seat(w.id, { active: true, rank: w.rank, floorId, title: w.title, brief: w.brief, createdAt: rec.createdAt, w });
        floor.workers.push(w);
      }
      const folder = path.basename(rec.cwd || '') || '?';
      floor.folders[folder] = (floor.folders[folder] || 0) + 1;
      floor.lastActivityAt = Math.max(floor.lastActivityAt, w.lastActivityAt);
      if (!['alumni', 'gone'].includes(w.state)) floor.counts[w.state] = (floor.counts[w.state] || 0) + 1;
      if (tx && tx.coordinatorId && w.lastActivityAt >= (floor.boss ? floor.boss.lastSeenAt : 0)) {
        floor.boss = { coordinatorId: tx.coordinatorId, lastSeenAt: w.lastActivityAt };
      }

      const before = this.prev.get(w.id);
      // A session that is new since the last look counts too (it can start out needing you),
      // except on the first look after starting, when everything is "new".
      const mine = this.quiet.delete(w.id);
      if (!mine && (before ? before !== w.state : this.looked && DESK.has(w.state))) transitions.push({ id: w.id, from: before || 'new', to: w.state, title: w.title, why: w.why, floor: floorId, account: rec.account });
      this.prev.set(w.id, w.state);
    }

    // Each project's coordinator is its Project Manager, with a persona of its own while the floor is in use.
    for (const acc of accounts.values()) for (const f of acc.projects.values()) {
      if (!f.boss) continue;
      f.boss.isPM = true;
      f.boss.rank = pmRank();
      this.people.seat('boss:' + f.id, { active: true, pm: true, rank: f.boss.rank, floorId: f.id, title: '', brief: '', createdAt: 0, w: f.boss });
    }
    // Hire for everyone still without a persona; free the ones whose session vanished.
    this.people.finish({ recsOk: recs.length > 0 });
    const holds = this.people.cast.store.holds || {};

    // Shape for the UI: arrays, sorted; floors without anyone left are kept only if recent.
    const out = [];
    for (const acc of accounts.values()) {
      const projects = [];
      for (const f of acc.projects.values()) {
        // VIP: starred in the Claude app, or promoted here (a persona's own status).
        for (const w of f.workers) if (w.rank) w.rank.vip = w.rank.starred || !!(w.person && w.person.vip && !w.person.former);
        if (f.boss && f.boss.rank) f.boss.rank.vip = !!(f.boss.person && f.boss.person.vip);
        // Someone you hired here, on the way to this floor's next new thread.
        const h = holds[f.id];
        if (h && !h.usedBy && now - h.at < HOLD_MS) { const v = this.people.cast.view(h.pid); if (v) f.hiring = { personaId: h.pid, name: v.name, tier: h.tier, at: h.at, until: h.at + HOLD_MS }; }
        // Room numbers: order of arrival on this floor, so a room keeps its number.
        [...f.workers].sort((a, b) => a.createdAt - b.createdAt).forEach((w, i) => { w.num = i + 1; });
        f.workers.sort((a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state) || b.lastActivityAt - a.lastActivityAt);
        // The name in its workers' own instructions beats a guess or an old label (any account).
        if (f.kind === 'project' && !f.appNamed && txNames[f.id]) { f.name = txNames[f.id]; f.named = true; }
        delete f.appNamed;
        if (!f.name) f.name = defaultProjectName(f);
        const active = f.workers.filter((w) => !['alumni', 'gone'].includes(w.state)).length;
        f.active = active;
        delete f.folders;
        projects.push(f);
        for (const [k, v] of Object.entries(f.counts)) acc.counts[k] = (acc.counts[k] || 0) + v;
        acc.lastActivityAt = Math.max(acc.lastActivityAt, f.lastActivityAt);
      }
      projects.sort((a, b) => (b.active > 0) - (a.active > 0) || b.lastActivityAt - a.lastActivityAt);
      out.push({ ...acc, projects });
    }
    out.sort((a, b) => b.lastActivityAt - a.lastActivityAt);
    this.looked = true;
    if (transitions.length) this.emit('transitions', transitions);
    // Project names the Claude app showed once are remembered: its recents list rotates.
    let learned = false;
    for (const [id, x] of dir.projects) if (this.cfg.projectNames[id] !== x.title) { this.cfg.projectNames[id] = x.title; learned = true; }
    for (const [id, name] of Object.entries(txNames)) if (!dir.projects.has(id) && this.cfg.projectNames[id] !== name) { this.cfg.projectNames[id] = name; learned = true; }
    if (learned) this.saveCfg();
    if (this.people.dirty) this.saveCfg(); // someone new was hired: keep them as they are
    return { at: now, accounts: out, health: this.health.list(), settings: { cafeteriaMin: this.cfg.cafeteriaMin, stuckMin: this.cfg.stuckMin }, prefs: this.cfg.prefs || {}, roles: ROLE_LIST };
  }
}

function newAccount(key, label) {
  return { key, label: label || `Account ${String(key).slice(0, 8)}`, partition: partitionOf(key), projects: new Map(), counts: {}, lastActivityAt: 0 };
}

// One signed-in claude.ai session per account, shared by the boss panel and the reply courier.
function partitionOf(key) { return 'persist:claude-' + String(key || 'default').replace(/[^\w-]/g, '-'); }

// Until claude.ai names arrive: the folder most of its workers run in, plus a short id.
function defaultProjectName(f) {
  if (f.kind === 'freelance') return 'Freelancers';
  // Project threads too old for their transcript to be read: which project is unknown.
  if (f.id === 'chan_unknown') return 'Older project threads';
  const top = Object.entries(f.folders || {}).sort((a, b) => b[1] - a[1])[0];
  const tag = f.id.slice(-5);
  return `${top ? top[0] : 'Project'} · ${tag}`;
}

function readJsonSafe(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } }

module.exports = { OfficeEngine, classify, STATE_ORDER, partitionOf };
