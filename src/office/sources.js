// Zero-token readers for what Claude Code and the Claude desktop app already write on this PC.
// Every format read here is undocumented: each reader is small, defensive, and reports problems
// through `health` instead of throwing, so a changed format shows as a badge, not wrong states.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { chunksOf } = require('./leveldb');

const HOME = os.homedir();

// Started from inside a Claude Desktop session the process sees a sandboxed %LOCALAPPDATA%;
// the real folder is still reachable through the admin share.
function claudeDataDir() {
  const user = path.basename(HOME);
  const roots = [
    path.join(process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local'), 'Claude-Data'),
    `\\\\localhost\\C$\\Users\\${user}\\AppData\\Local\\Claude-Data`,
  ];
  for (const r of roots) {
    try {
      const d = fs.readdirSync(r).find((n) => n.startsWith('claude_') && fs.existsSync(path.join(r, n, 'claude-code-sessions')));
      if (d) return path.join(r, d);
    } catch {}
  }
  return null;
}

const claudeHome = () => process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

// ---------- Claude app session records ----------
// claude-code-sessions/<org>/<user>/local_<id>.json, one per sidebar thread.
class Records {
  constructor(health) { this.health = health; this.cache = new Map(); /* file -> {mtimeMs, rec} */ }

  scan() {
    const base = claudeDataDir();
    if (!base) { this.health.set('records', 'Claude app data folder not found'); return []; }
    const root = path.join(base, 'claude-code-sessions');
    const out = [];
    const seen = new Set();
    let orgs = [];
    try { orgs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch (e) { this.health.set('records', e.message); return []; }
    for (const org of orgs) {
      let users = [];
      try { users = fs.readdirSync(path.join(root, org.name), { withFileTypes: true }).filter((d) => d.isDirectory()); } catch { continue; }
      for (const user of users) {
        const dir = path.join(root, org.name, user.name);
        let files = [];
        try { files = fs.readdirSync(dir).filter((f) => f.startsWith('local_') && f.endsWith('.json')); } catch { continue; }
        for (const f of files) {
          const file = path.join(dir, f);
          seen.add(file);
          let st; try { st = fs.statSync(file); } catch { continue; }
          const hit = this.cache.get(file);
          if (hit && hit.mtimeMs === st.mtimeMs) { out.push(hit.rec); continue; }
          const raw = readJson(file);
          if (!raw || !raw.sessionId) { if (hit) out.push(hit.rec); continue; }
          const rec = slimRecord(raw, `${org.name}/${user.name}`);
          this.cache.set(file, { mtimeMs: st.mtimeMs, rec });
          out.push(rec);
        }
      }
    }
    for (const k of this.cache.keys()) if (!seen.has(k)) this.cache.delete(k);
    this.health.clear('records');
    return out;
  }
}

function slimRecord(r, account) {
  const pts = r.postTurnSummary || null;
  return {
    id: r.sessionId,
    cliId: r.cliSessionId || null,
    lastCliId: r.lastAssistantCliSessionId || r.cliSessionId || null,
    account,
    title: r.title || '',
    cwd: r.cwd || '',
    model: r.model || '',
    // Rank in the office: model + effort (low..max), ultracode (a robot), starred (a VIP).
    effort: typeof r.effort === 'string' ? r.effort : 'medium',
    ultracode: !!(r.sessionSettings && r.sessionSettings.ultracode),
    isStarred: !!r.isStarred,
    createdAt: r.createdAt || 0,
    lastActivityAt: r.lastActivityAt || 0,
    lastTurnEdgeAt: r.lastTurnEdgeAt || 0,
    lastFocusedAt: r.lastFocusedAt || 0,
    turnOpenAt: r.turnOpenAt || 0,
    isArchived: !!r.isArchived,
    completedTurns: r.completedTurns || 0,
    error: r.error ? String(typeof r.error === 'string' ? r.error : r.error.message || JSON.stringify(r.error)).slice(0, 400) : null,
    errorAt: r.errorAt || 0,
    stoppedUntilPersonSends: r.stoppedUntilPersonSends || null,
    interruptedAwaitingPerson: r.interruptedAwaitingPerson || null,
    // The app leaves an old standingAsk behind after later turns: it counts only for the latest turn.
    standingAsk: r.standingAsk && ((r.standingAsk.id && r.standingAsk.id === r.lastAssistantUuid) || (r.standingAsk.at || 0) >= (r.lastTurnEdgeAt || 0)) ? r.standingAsk : null,
    summary: pts ? {
      category: pts.status_category || null,
      detail: pts.status_detail || '',
      needs: pts.needs_action || '',
      asksUser: !!pts.asks_user,
      current: !!(r.postTurnSummaryFor && r.postTurnSummaryFor === r.lastAssistantUuid),
    } : null,
    wrapUp: r.turnWrapUp ? (r.turnWrapUp.description || r.turnWrapUp.recap || '') : '',
    projectChild: !!(r.remoteControlSpawn && r.remoteControlSpawn.projectThreadChild),
    // Steered from claude.ai (project threads): replies can reach it through its thread there.
    remote: !!r.steeredByRemoteClient || !!(r.remoteControlSpawn && r.remoteControlSpawn.rcChild),
    spawnedFrom: r.spawnedFrom ? { id: r.spawnedFrom.sessionId, name: r.spawnedFrom.name || '', title: r.spawnedFrom.title || '' } : null,
    prs: Array.isArray(r.prs) ? r.prs.slice(-3) : [],
  };
}

// ---------- Live Claude Code processes ----------
// ~/.claude/sessions/<pid>.json, written by every running Claude Code process.
function readLive(health) {
  const dir = path.join(claudeHome(), 'sessions');
  const byHost = new Map();
  const byCli = new Map();
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => /^\d+\.json$/.test(f)); } catch (e) { health.set('live', e.message); return { byHost, byCli }; }
  for (const f of files) {
    const j = readJson(path.join(dir, f));
    if (!j || !j.pid) continue;
    const entry = { pid: j.pid, status: j.status || 'unknown', statusAt: j.statusUpdatedAt || j.updatedAt || 0, alive: alive(j.pid), cliId: j.sessionId, name: j.name || '' };
    if (j.hostSessionId) byHost.set(j.hostSessionId, entry);
    if (j.sessionId) byCli.set(j.sessionId, entry);
  }
  health.clear('live');
  return { byHost, byCli };
}

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

// ---------- Transcripts ----------
// ~/.claude/projects/<folder>/<cliId>.jsonl. Never loaded whole: the head is read once for the
// project and coordinator ids, the tail only when the file changed.
const HEAD_BYTES = 512 * 1024;
const TAIL_BYTES = 192 * 1024;
const RE_PROJECT = /<project id=\\?"(chan_[A-Za-z0-9]+)/;
// The Claude app tells each session which account it runs under (a session_context attachment).
// That labels every account without anything written into the code.
const RE_EMAIL = /"userEmail":"The user's email address is ([^\s"\\]+@[^\s"\\]+?)\.?[\s"\\]/;
// A project worker's instructions say which project it is in: Project: "Name" (id: `chan_…`).
// That gives every project's real name, on any account, without the Claude app's cache.
const RE_PROJECT_NAME = /Project: \\?"((?:[^"\\]|\\[^"]){1,160}?)\\?" \(id: `(chan_[A-Za-z0-9]+)`\)/g;
function projectNamesIn(text, into) {
  RE_PROJECT_NAME.lastIndex = 0;
  let m;
  while ((m = RE_PROJECT_NAME.exec(text))) {
    let name = m[1];
    try { name = JSON.parse(`"${name}"`); } catch { /* already plain */ }
    name = name.trim();
    if (name) into[m[2]] = name.slice(0, 80);
  }
  return into;
}
const RE_COORD = /relay from=\\?"coordinator\\?" session=\\?"(session_[A-Za-z0-9]+)/;
// A project thread's root is the message that woke its first worker.
const RE_THREAD = /<message trigger=\\?"true\\?"[^>]*? id=\\?"(cmsg_[A-Za-z0-9]+)/;

class Transcripts {
  constructor(health) { this.health = health; this.index = new Map(); this.indexAt = 0; this.info = new Map(); }

  reindex(force) {
    if (!force && Date.now() - this.indexAt < 30000) return;
    const root = path.join(claudeHome(), 'projects');
    const idx = new Map();
    try {
      for (const d of fs.readdirSync(root, { withFileTypes: true })) {
        if (!d.isDirectory()) continue;
        let files = [];
        try { files = fs.readdirSync(path.join(root, d.name)); } catch { continue; }
        for (const f of files) if (f.endsWith('.jsonl')) idx.set(f.slice(0, -6), path.join(root, d.name, f));
      }
      this.health.clear('transcripts');
    } catch (e) { this.health.set('transcripts', e.message); }
    this.index = idx; this.indexAt = Date.now();
  }

  pathOf(cliId) {
    if (!cliId) return null;
    if (!this.index.has(cliId)) this.reindex(false);
    return this.index.get(cliId) || null;
  }

  // Cheap facts about one transcript; re-read only when size or mtime changed.
  get(cliId) {
    const file = this.pathOf(cliId);
    if (!file) return null;
    let st; try { st = fs.statSync(file); } catch { return null; }
    let info = this.info.get(cliId);
    if (info && info.size === st.size && info.mtimeMs === st.mtimeMs) return info;
    if (!info || info.file !== file) {
      const head = readSlice(file, 0, Math.min(st.size, HEAD_BYTES));
      const p = head.match(RE_PROJECT), c = head.match(RE_COORD), th = head.match(RE_THREAD);
      const brief = briefOf(head);
      const em = head.match(RE_EMAIL);
      info = { file, projectId: p ? p[1] : null, coordinatorId: c ? c[1] : null, threadId: th ? th[1] : null, brief, label: brief ? labelOf(brief) : '', projectNames: projectNamesIn(head, {}), email: em ? em[1] : null };
    }
    const tail = readSlice(file, Math.max(0, st.size - TAIL_BYTES), Math.min(st.size, TAIL_BYTES));
    if (!info.email) { const em = tail.match(RE_EMAIL); if (em) info.email = em[1]; }
    projectNamesIn(tail, info.projectNames); // a rename shows up in later turns
    Object.assign(info, { size: st.size, mtimeMs: st.mtimeMs }, tailFacts(tail, st.size > TAIL_BYTES));
    // A project session can be re-woken by another project later: the newest id in the tail wins.
    const lp = lastMatch(tail, /<project id=\\?"(chan_[A-Za-z0-9]+)/g);
    if (lp) info.projectId = lp;
    const lc = lastMatch(tail, /relay from=\\?"coordinator\\?" session=\\?"(session_[A-Za-z0-9]+)/g);
    if (lc) info.coordinatorId = lc;
    this.info.set(cliId, info);
    return info;
  }
}

// The coordinator's handoff note in the spawn relay: the worker's task, in the boss's words.
function briefOf(head) {
  for (const l of head.split('\n')) {
    if (!l.includes('<note')) continue;
    let j; try { j = JSON.parse(l); } catch { continue; }
    const c = j.message && j.message.content;
    const text = typeof c === 'string' ? c : Array.isArray(c) ? c.map((p) => p.text || '').join('\n') : '';
    const m = text.match(/<note>([\s\S]*?)<\/note>/);
    if (m) return m[1].replace(/[ \t]+/g, ' ').replace(/\n\s*/g, '\n').trim().slice(0, 1500);
  }
  return '';
}

// A desk label from the brief, for threads the Claude app has not named: what the job is, in a
// few words. Briefs often open with a preface ("The user approved …", "READ-ONLY investigation.",
// "Only one job:"), so an explicit "Goal:" line wins, prefaces are skipped, and asides in
// brackets are dropped.
const GERUND = { running: 'Run', creating: 'Create', using: 'Use', deleting: 'Delete', pushing: 'Push', merging: 'Merge', making: 'Make', adding: 'Add', setting: 'Set', opening: 'Open', moving: 'Move', renaming: 'Rename', installing: 'Install', sending: 'Send', starting: 'Start', building: 'Build' };
function labelOf(brief) {
  const clean = (x) => x.replace(/[`*_]/g, '').replace(/\s+/g, ' ').trim();
  const lines = brief.split('\n').map(clean).filter(Boolean);
  if (!lines.length) return '';
  const firstSentence = (x) => { const m = x.match(/^(.{10,}?)[.!?;](\s|$)/); return m ? m[1] : x; };
  const goal = lines.find((l) => /^goal\s*:/i.test(l));
  let s = goal ? firstSentence(goal.replace(/^goal\s*:\s*/i, '')) : lines[0];
  if (!goal) {
    // "<Someone> approved <doing something> …": the something is the job.
    const ap = s.match(/^(?:the )?\S+ (?:has )?approved (.+)$/i);
    if (ap) {
      let rest = ap[1];
      const after = rest.match(/:\s*(.{8,})$/);
      rest = after && /^(?:\w+ )?(?:renames?|changes?|jobs?|things?|steps?)\b/i.test(rest) ? `${rest.split(':')[0].replace(/\s+(today|tonight|now)\b.*$/i, '')}: ${after[1]}` : rest;
      const w = rest.match(/^(\w+ing)\b\s*(.*)$/i);
      s = w && GERUND[w[1].toLowerCase()] ? `${GERUND[w[1].toLowerCase()]} ${w[2]}` : rest;
    }
    // "Only one job: …" / "Two read-mostly jobs. 1. …": the job itself.
    const jobs = s.match(/^(?:only )?(?:one|two|three|four|\d+)(?: [\w-]+)? jobs?\b[^:.]*[:.]\s*(.*)$/i);
    if (jobs) {
      // Several jobs: name the first one listed. One job: what follows the colon.
      const listed = lines.find((l) => /^1[.)]\s/.test(l));
      s = /^(only )?one\b/i.test(s) && jobs[1] ? jobs[1] : listed ? listed.replace(/^1[.)]\s*/, '') : jobs[1] || lines[1] || s;
    }
    // "READ-ONLY …." prefaces that are only rules: say what it looks into, if a later line says.
    if (/^read-only\b/i.test(s) && !/^read-only (investigation|assessment|check) (on|of|for) \w/i.test(s) && lines[1]) {
      const topic = lines.slice(1).find((l) => !/^(do not|don't|never|use|read |no )/i.test(l));
      if (topic) s = 'Read-only: ' + topic.replace(/^\d+[.)]\s*/, '');
    }
  }
  s = firstSentence(s).replace(/\s*\([^)]*\)?/g, '').replace(/^(an?|the)\s+/i, '').replace(/[.:;,]+$/, '').trim();
  if (!s) return '';
  s = s[0].toUpperCase() + s.slice(1);
  if (s.length > 64) {
    const cut = s.slice(0, 62);
    const at = Math.max(cut.lastIndexOf(', '), cut.lastIndexOf(' – '), cut.lastIndexOf(' - '));
    s = at > 30 ? cut.slice(0, at) : cut.replace(/\s+\S*$/, '') + '…';
  }
  return s;
}

function readSlice(file, start, len) {
  if (len <= 0) return '';
  const fd = fs.openSync(file, 'r');
  try { const b = Buffer.alloc(len); const n = fs.readSync(fd, b, 0, len, start); return b.toString('utf8', 0, n); }
  finally { fs.closeSync(fd); }
}

function lastMatch(text, re) {
  let m, last = null;
  while ((m = re.exec(text))) last = m[1];
  return last;
}

// What the last entries of a transcript say: open tool calls, last thing said, last tool used.
function tailFacts(text, cut) {
  const lines = text.split('\n');
  if (cut) lines.shift(); // first line is partial
  const open = new Map(); // tool_use id -> {name, at, input}
  const helpers = new Map(); // Agent tool_use id -> helper
  let lastText = '', lastTextAt = 0, lastTool = '', lastToolAt = 0, lastToBoss = '', lastToBossAt = 0, lastEntryAt = 0, lastUserAt = 0, interruptedAt = 0;
  let lastPosted = '', lastPostedAt = 0;
  let errors = 0;
  for (const l of lines) {
    if (!l || l[0] !== '{') continue;
    let j; try { j = JSON.parse(l); } catch { continue; }
    const at = j.timestamp ? Date.parse(j.timestamp) : 0;
    if (at) lastEntryAt = Math.max(lastEntryAt, at);
    // Background helpers report back through a notification naming their tool call.
    if (helpers.size && l.includes('task-notification')) {
      for (const m of l.matchAll(/<tool-use-id>(toolu_[A-Za-z0-9]+)<\/tool-use-id>[\s\S]*?<status>(\w+)<\/status>/g)) {
        const h = helpers.get(m[1]);
        if (h) { h.state = m[2] === 'completed' ? 'done' : 'failed'; h.doneAt = at; }
      }
    }
    if (j.isSidechain) continue;
    const c = j.message && j.message.content;
    if (j.type === 'assistant' && Array.isArray(c)) {
      for (const p of c) {
        if (p.type === 'text' && p.text && p.text.trim()) { lastText = p.text.trim(); lastTextAt = at; }
        if (p.type === 'tool_use') {
          open.set(p.id, { name: p.name, at, input: p.input });
          lastTool = p.name; lastToolAt = at;
          const i = p.input || {};
          if (/send_message$/.test(p.name)) { lastToBoss = String(i.message || i.text || i.content || ''); lastToBossAt = at; }
          if (/__(post_message|reply)$/.test(p.name) && i.text) { lastPosted = String(i.text); lastPostedAt = at; }
          if (p.name === 'Agent' || p.name === 'Task') {
            helpers.set(p.id, { id: p.id, desc: String(i.description || 'Helper').slice(0, 80), type: String(i.subagent_type || 'general-purpose'), at, state: 'working', doneAt: 0 });
          }
        }
      }
    } else if (j.type === 'user') {
      if (Array.isArray(c)) {
        let human = false;
        for (const p of c) {
          if (p.type === 'tool_result') {
            open.delete(p.tool_use_id);
            if (p.is_error) errors++; else errors = 0;
            const h = helpers.get(p.tool_use_id);
            const asyncStart = j.toolUseResult && j.toolUseResult.isAsync;
            if (h && !asyncStart) { h.state = p.is_error ? 'failed' : 'done'; h.doneAt = at; }
            if (h && asyncStart) h.bg = true;
          } else if (p.type === 'text' && /^\[Request interrupted/.test(p.text || '')) { if (at) interruptedAt = at; }
          else human = true;
        }
        if (human && at) lastUserAt = at;
      } else if (typeof c === 'string' && /^\[Request interrupted/.test(c)) { if (at) interruptedAt = at; }
      else if (typeof c === 'string' && at) lastUserAt = at;
    }
  }
  const openTools = [...open.values()].map((t) => ({ name: t.name, at: t.at, question: t.name === 'AskUserQuestion' ? questionOf(t.input) : undefined }));
  return {
    openTools, interruptedAt, lastText: lastText.slice(0, 600), lastTextAt, lastTool, lastToolAt, lastToBoss: lastToBoss.slice(0, 600), lastToBossAt,
    lastPosted: lastPosted.slice(0, 600), lastPostedAt, lastEntryAt, lastUserAt, errorStreak: errors, helpers: [...helpers.values()],
  };
}

// ---------- project and thread names ----------
// The Claude app keeps a "recents" list in its claude.ai Local Storage, with every project's and
// project thread's title. Chromium stores those strings as Latin-1 or UTF-16 inside LevelDB files;
// both encodings are scanned. Cached until a file there changes.
const RE_ONE = /^\{"key":"epitaxy-(project|thread):(chan_[A-Za-z0-9]+)(?:\/(cmsg_[A-Za-z0-9]+))?","kind":"[^"]{0,40}","href":"[^"]{0,300}","title":"((?:[^"\\]|\\.){1,200})"(?:,"parent":"(?:[^"\\]|\\.){0,200}")?,"at":(\d+)/;
// The same entry stored as Latin-1 and as UTF-16 (the Claude app uses both).
const NEEDLES = [['latin1', Buffer.from('{"key":"epitaxy-', 'latin1'), 1200], ['utf16le', Buffer.from('{"key":"epitaxy-', 'utf16le'), 2400]];
class Directory {
  constructor(health) { this.health = health; this.sig = ''; this.checkedAt = 0; this.projects = new Map(); this.threads = new Map(); }

  scan() {
    if (Date.now() - this.checkedAt < 15000) return this;
    this.checkedAt = Date.now();
    const base = claudeDataDir();
    if (!base) return this;
    const dir = path.join(base, 'Local Storage', 'leveldb');
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => /\.(log|ldb)$/.test(f)).map((f) => { const st = fs.statSync(path.join(dir, f)); return { f, size: st.size, m: st.mtimeMs }; }); }
    catch (e) { this.health.set('names', e.message); return this; }
    const sig = files.map((x) => `${x.f}:${x.size}:${x.m}`).join('|');
    if (sig === this.sig) return this;
    this.sig = sig;
    const projects = new Map(), threads = new Map();
    const take = (map, k, title, at) => { const o = map.get(k); if (!o || o.at < at) map.set(k, { title, at }); };
    for (const { f, size } of files.sort((a, b) => a.m - b.m)) {
      if (size > 64 * 1024 * 1024) continue;
      let buf; try { buf = fs.readFileSync(path.join(dir, f)); } catch { continue; }
      // Tables keep their blocks Snappy-compressed, so read them through the LevelDB reader. Some
      // blocks are megabytes, so find each entry by its bytes and parse only a small window.
      for (const chunk of chunksOf(f, buf)) {
        for (const [enc, needle, span] of NEEDLES) {
          for (let i = chunk.indexOf(needle); i >= 0; i = chunk.indexOf(needle, i + needle.length)) {
            const m = RE_ONE.exec(chunk.subarray(i, i + span).toString(enc));
            if (!m) continue;
            let title; try { title = JSON.parse(`"${m[4]}"`); } catch { title = m[4]; }
            if (m[1] === 'project') take(projects, m[2], title, +m[5]);
            else if (m[3]) take(threads, m[3], title, +m[5]);
          }
        }
      }
    }
    if (projects.size || threads.size) { this.projects = projects; this.threads = threads; this.health.clear('names'); }
    return this;
  }

  projectName(id) { const x = this.projects.get(id); return x ? x.title : null; }
  threadTitle(id) { const x = id && this.threads.get(id); return x ? x.title : null; }
}

function questionOf(input) {
  const q = input && Array.isArray(input.questions) ? input.questions[0] : null;
  if (!q) return null;
  return { text: q.question || '', options: (q.options || []).map((o) => o.label).slice(0, 6) };
}

class Health {
  constructor() { this.problems = new Map(); }
  set(k, v) { this.problems.set(k, String(v).slice(0, 200)); }
  clear(k) { this.problems.delete(k); }
  list() { return [...this.problems].map(([source, problem]) => ({ source, problem })); }
}

module.exports = { Records, Transcripts, Directory, readLive, Health, claudeDataDir, claudeHome, readSlice, labelOf };
