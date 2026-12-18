// A session's conversation, read straight from its Claude Code transcript (zero tokens).
// Transcripts reach hundreds of MB, so they are read in byte windows from the end, never whole.
// Output is a flat list of events; the UI groups tool calls and dedupes relayed messages.
const fs = require('fs');
const path = require('path');

const WINDOW = 768 * 1024;          // first read and each "load earlier"
const MAX_WINDOW = 24 * 1024 * 1024; // a single line (a screenshot result) can be this big
const PREVIEW = 1600;               // chars of a tool result sent to the UI
const SHOWN = new Set(['user', 'assistant', 'system', 'attachment']);
const MIN_VISIBLE = 90;              // weight of messages (3) and tool steps (1) to gather per read
const MAX_BACK = 10 * 1024 * 1024;   // most bytes one read walks back

// ---------- byte-window reading ----------
function readRange(file, start, end) {
  const len = Math.max(0, end - start);
  if (!len) return Buffer.alloc(0);
  const fd = fs.openSync(file, 'r');
  try { const b = Buffer.alloc(len); const n = fs.readSync(fd, b, 0, len, start); return n === len ? b : b.subarray(0, n); }
  finally { fs.closeSync(fd); }
}

// Complete lines inside [start, end): [{o: byte offset, s: text}]. `startsAtLine` says start is a line start.
function linesIn(buf, base, startsAtLine) {
  const out = [];
  let i = 0;
  if (!startsAtLine) { const nl = buf.indexOf(10); if (nl < 0) return { lines: out, first: -1, last: -1 }; i = nl + 1; }
  const first = base + i;
  let lastEnd = first;
  while (i < buf.length) {
    const nl = buf.indexOf(10, i);
    if (nl < 0) break; // partial last line: not ours yet
    if (nl > i) out.push({ o: base + i, s: buf.toString('utf8', i, nl) });
    i = nl + 1; lastEnd = base + i;
  }
  return { lines: out, first, last: lastEnd };
}

// Read events. opts: {after} = new data since a byte offset, {before} = older data before an offset,
// neither = the latest window.
function readThread(file, opts = {}) {
  const size = fs.statSync(file).size;
  if (opts.after != null) {
    const after = Math.max(0, Math.min(+opts.after, size));
    if (after === size) return { events: [], start: after, end: size, size };
    const { lines, last } = linesIn(readRange(file, after, Math.min(size, after + MAX_WINDOW)), after, true);
    return { events: parseLines(lines), start: after, end: lines.length ? last : after, size };
  }
  let end = opts.before != null ? Math.max(0, Math.min(+opts.before, size)) : size;
  if (opts.before == null) {
    // Cut a partial line still being written.
    const tail = readRange(file, Math.max(0, size - 65536), size);
    const nl = tail.lastIndexOf(10);
    end = nl < 0 ? size : size - tail.length + nl + 1;
  }
  // Keep reading back until there is enough to read (screenshot-heavy stretches are mostly bytes).
  let events = [], start = end;
  while (start > 0 && end - start < MAX_BACK && visible(events) < MIN_VISIBLE) {
    const w = readWindowBefore(file, start);
    events = w.events.concat(events);
    start = w.start;
  }
  return { events, start, end, size };
}

function readWindowBefore(file, end) {
  let span = WINDOW;
  for (;;) {
    const start = Math.max(0, end - span);
    const { lines, first } = linesIn(readRange(file, start, end), start, start === 0);
    if (lines.length || start === 0 || span >= MAX_WINDOW) return { events: parseLines(lines), start: lines.length ? first : start };
    span *= 4; // one enormous line: widen until it fits
  }
}

const visible = (evs) => evs.reduce((n, e) => n + (e.t === 'msg' || e.t === 'img' || e.special ? 3 : e.t === 'tool' ? 1 : 0), 0);

function parseLines(lines) {
  const out = [];
  for (const { o, s } of lines) {
    if (s[0] !== '{') continue;
    // Bookkeeping entries (request copies, snapshots, costs…) are never shown: skip them unparsed.
    const lead = s.slice(0, 40).match(/^\{"type":"([^"]+)"/);
    if (lead && !SHOWN.has(lead[1])) continue;
    let j; try { j = JSON.parse(s); } catch { continue; }
    for (const e of eventsOf(j, o)) out.push(e);
  }
  return out;
}

// ---------- one transcript entry -> events ----------
function eventsOf(j, o) {
  if (j.isSidechain) return [];
  const at = j.timestamp ? Date.parse(j.timestamp) : 0;
  const c = j.message && j.message.content;
  const ev = [];

  if (j.type === 'assistant' && Array.isArray(c)) {
    for (const p of c) {
      if (p.type === 'text' && p.text && p.text.trim()) ev.push({ t: 'msg', who: 'claude', text: p.text.trim(), at, o });
      else if (p.type === 'tool_use') { const e = toolEvent(p, at, o); if (e) ev.push(e); }
    }
    return ev;
  }

  if (j.type === 'system') {
    if (j.subtype === 'compact_boundary') ev.push({ t: 'div', text: 'Conversation compacted', at, o });
    else if (j.level === 'error' && j.content) ev.push({ t: 'sys', err: true, text: String(j.content).slice(0, 600), at, o });
    return ev;
  }

  if (j.type === 'attachment') {
    const a = j.attachment || {};
    if (a.type === 'queued_command' && a.prompt && typeof a.prompt === 'string') ev.push({ t: 'msg', who: 'you', text: clean(a.prompt), at, o, midTurn: true });
    return ev;
  }

  if (j.type !== 'user') return ev;

  if (j.isCompactSummary) {
    const text = typeof c === 'string' ? c : Array.isArray(c) ? c.map((p) => p.text || '').join('\n') : '';
    ev.push({ t: 'compact', text: clean(text).slice(0, 12000), at, o });
    return ev;
  }

  const blocks = typeof c === 'string' ? [{ type: 'text', text: c }] : Array.isArray(c) ? c : [];
  let img = 0;
  for (const p of blocks) {
    if (p.type === 'tool_result') {
      const r = resultOf(p);
      ev.push({ t: 'res', id: p.tool_use_id, err: !!p.is_error, text: r.text, imgs: r.imgs.map(() => img++), at, o });
    } else if (p.type === 'image') {
      if (!j.isMeta) ev.push({ t: 'img', n: img, at, o });
      img++;
    } else if (p.type === 'text' && p.text) {
      for (const e of textEvents(p.text, j, at, o)) ev.push(e);
    }
  }
  return ev;
}

// A user-side text block: a relay from the boss, a project message, a command, or you.
function textEvents(raw, j, at, o) {
  const s = raw.trim();
  if (s.startsWith('<relay')) return relayEvents(s, at, o);
  if (s.startsWith('<wake')) {
    const out = [];
    for (const m of s.matchAll(/<message\b([^>]*)>([\s\S]*?)<\/message>/g)) {
      const attrs = attrsOf(m[1]);
      if (attrs.from && attrs.from !== 'human') continue;
      out.push({ t: 'msg', who: 'you', name: attrs.name || '', cid: attrs.id || null, text: decode(dedent(m[2])), at: Date.parse(attrs['sent-at'] || '') || at, o, via: 'project' });
    }
    return out;
  }
  if (s.startsWith('<task-notification')) {
    const sum = (s.match(/<summary>([\s\S]*?)<\/summary>/) || [])[1] || (s.match(/<status>([\s\S]*?)<\/status>/) || [])[1] || 'A background task finished';
    return [{ t: 'sys', text: decode(sum.trim()).slice(0, 400), at, o }];
  }
  if (s.startsWith('<command-name>')) {
    const name = (s.match(/<command-name>([\s\S]*?)<\/command-name>/) || [])[1] || '';
    const args = (s.match(/<command-args>([\s\S]*?)<\/command-args>/) || [])[1] || '';
    return [{ t: 'msg', who: 'you', text: `${name.trim()} ${args.trim()}`.trim(), at, o, command: true }];
  }
  if (/^<(local-command-stdout|local-command-stderr|bash-stdout|bash-stderr|side-sessions-event|ci-monitor-event)/.test(s)) return [];
  if (j.isMeta) return [];
  if (s === '[Request interrupted by user]' || s === '[Request interrupted by user for tool use]') return [{ t: 'sys', text: 'You stopped it', at, o }];
  const text = clean(s);
  if (!text) return [];
  return [{ t: 'msg', who: 'you', text, at, o }];
}

// Relays carry cited messages (yours and the boss's, repeated across relays: the UI dedupes by
// cid) and the boss's note to this worker. The server's boilerplate around them is dropped.
function relayEvents(s, at, o) {
  const out = [];
  for (const m of s.matchAll(/<cited\b([^>]*)>([\s\S]*?)<\/cited>/g)) {
    const a = attrsOf(m[1]);
    const who = a.author === 'user' ? 'you' : a.author === 'coordinator' ? 'boss' : 'other';
    out.push({ t: 'msg', who, name: a.name || '', cid: a.id || null, text: decode(dedent(m[2])), at: Date.parse(a.at || '') || at, o, via: 'relay', replyTo: a.in_reply_to || null });
  }
  const note = s.match(/<note>([\s\S]*?)<\/note>/);
  if (note) out.push({ t: 'msg', who: 'boss', note: true, text: decode(dedent(note[1])), at, o, spawn: /reason="spawn"/.test(s.slice(0, 300)) });
  return out;
}

function resultOf(p) {
  const imgs = [];
  let text = '';
  if (typeof p.content === 'string') text = p.content;
  else if (Array.isArray(p.content)) {
    for (const q of p.content) {
      if (q.type === 'text' && q.text) text += (text ? '\n' : '') + q.text;
      else if (q.type === 'image') imgs.push(q);
    }
  }
  text = clean(text);
  return { text: text.length > PREVIEW ? text.slice(0, PREVIEW) + `\n… (${text.length - PREVIEW} more characters)` : text, imgs };
}

// ---------- tools: a short human line for each call, plus the ones the UI shows specially ----------
const base = (p) => (p ? path.basename(String(p)) : '');
const host = (u) => { try { return new URL(u).host; } catch { return String(u || '').slice(0, 60); } };
const one = (s, n = 140) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const HIDDEN = new Set(['ToolSearch', 'mcp__ccd_session__mark_chapter', 'mcp__visualize__read_me']);

function toolEvent(p, at, o) {
  const name = p.name || '?';
  if (HIDDEN.has(name)) return null;
  const i = p.input || {};
  const e = { t: 'tool', id: p.id, name, at, o, label: '', detail: '' };
  const short = name.replace(/^mcp__[^_]+(?:_[^_]+)*?__/, '');

  // Project threads: what the worker posts is its reply as the Claude app shows it.
  if (/__(post_message|reply)$/.test(name) && i.text) return { t: 'msg', who: 'claude', posted: true, text: String(i.text).trim(), at, o };
  if (/__edit_message$/.test(name) && i.text) return { t: 'msg', who: 'claude', posted: true, edited: true, text: String(i.text).trim(), at, o };
  if (/__update_progress_checklist$/.test(name)) { e.special = 'plan'; e.label = 'Updated its checklist'; e.plan = checklistOp(i.text); e.quiet = true; return e; }
  if (/__post_widget$/.test(name)) { e.special = 'widget'; e.label = 'Posted a widget'; e.text = String(i.title || i.name || i.description || ''); return e; }
  if (/send_message$/.test(name) && (i.message || i.text)) { e.special = 'toboss'; e.text = String(i.message || i.text); e.label = 'Reported to the boss'; return e; }
  if (name === 'AskUserQuestion') {
    e.special = 'ask'; e.label = 'Asked you';
    e.questions = (i.questions || []).slice(0, 4).map((q) => ({ q: q.question || '', header: q.header || '', multi: !!q.multiSelect, options: (q.options || []).slice(0, 6).map((x) => ({ label: x.label || '', description: x.description || '' })) }));
    return e;
  }
  if (name === 'mcp__ccd_turn__wrap_up') { e.special = 'wrap'; e.label = 'Wrapped up'; e.recap = i.recap || ''; e.ask = i.ask || ''; e.actions = (i.actions || []).map((a) => a.label || a.action || '').filter(Boolean); return e; }
  if (name === 'mcp__ccd_turn__update_plan' || name === 'TodoWrite') { e.special = 'plan'; e.label = 'Updated its plan'; e.plan = planOp(name, i); return e; }
  if (name === 'SendUserFile') { e.special = 'files'; e.label = 'Sent you files'; e.files = (i.files || []).map(String).slice(0, 8); e.caption = i.caption || ''; return e; }

  switch (name) {
    case 'Bash': case 'PowerShell': e.label = i.description || one(i.command, 80); e.detail = String(i.command || '').slice(0, 2000); e.icon = 'term'; break;
    case 'Read': e.label = `Read ${base(i.file_path)}`; e.detail = i.file_path || ''; e.icon = 'file'; break;
    case 'Edit': case 'MultiEdit': e.label = `Edited ${base(i.file_path)}`; e.detail = i.file_path || ''; e.icon = 'edit'; e.diff = editStat(i); break;
    case 'Write': e.label = `Wrote ${base(i.file_path)}`; e.detail = i.file_path || ''; e.icon = 'edit'; break;
    case 'NotebookEdit': e.label = `Edited ${base(i.notebook_path)}`; e.icon = 'edit'; break;
    case 'Grep': e.label = `Searched for "${one(i.pattern, 50)}"`; e.detail = i.path || ''; e.icon = 'search'; break;
    case 'Glob': e.label = `Listed ${one(i.pattern, 60)}`; e.icon = 'search'; break;
    case 'WebFetch': e.label = `Read ${host(i.url)}`; e.detail = i.url || ''; e.icon = 'web'; break;
    case 'WebSearch': e.label = `Searched the web: ${one(i.query, 70)}`; e.icon = 'web'; break;
    case 'Agent': case 'Task': e.label = `Sent a helper: ${one(i.description, 70)}`; e.detail = one(i.prompt, 600); e.icon = 'agent'; break;
    case 'Skill': e.label = `Used the ${i.skill} skill`; e.icon = 'agent'; break;
    default:
      if (/^mcp__(Claude_Browser|claude-in-chrome)__/.test(name)) {
        e.icon = 'web';
        if (short === 'browser_batch') {
          const acts = (i.actions || []).map((a) => browserLine(a.name, a.input || {})).filter(Boolean);
          e.label = acts.length ? `Browser: ${one(acts.join(' · '), 110)}` : 'Browser steps'; e.detail = acts.join('\n');
        } else e.label = browserLine(short, i);
      } else {
        e.label = short.replace(/_/g, ' ');
        e.detail = one(JSON.stringify(i), 300);
      }
  }
  return e;
}

function browserLine(n, i) {
  if (n === 'computer') {
    if (i.action === 'screenshot') return 'took a screenshot';
    if (i.action === 'zoom') return 'zoomed in on the page';
    if (i.action === 'wait') return '';
    return i.action_summary || String(i.action || '').replace(/_/g, ' ');
  }
  if (n === 'navigate') return `opened ${host(i.url)}`;
  if (n === 'preview_start') return i.name ? `started ${i.name}` : `opened ${host(i.url)}`;
  if (n === 'javascript_tool') return 'ran a check in the page';
  if (n === 'find') return `looked for "${one(i.query, 40)}"`;
  if (n === 'read_page' || n === 'get_page_text') return 'read the page';
  if (n === 'form_input') return i.action_summary || 'filled a field';
  return String(n || '').replace(/_/g, ' ');
}

function editStat(i) {
  const edits = Array.isArray(i.edits) ? i.edits : [i];
  let add = 0, del = 0;
  for (const x of edits) { add += lines(x.new_string); del += lines(x.old_string); }
  return { add, del };
}
const lines = (s) => (s ? String(s).split('\n').length : 0);

// ---------- the task list ----------
// A project thread's checklist: a title line, then "✓ done", "✱ current", "○ next" lines.
function checklistOp(text) {
  const ls = String(text || '').split('\n').map((l) => l.trim());
  const items = [];
  let intro = '';
  for (const l of ls) {
    if (!l) continue;
    const m = l.match(/^([✓✔☑●✱✳◐○◯☐□•-])\s*(.*)$/u);
    if (!m) { if (!items.length && !intro) intro = l; continue; }
    const status = /[✓✔☑●]/u.test(m[1]) ? 'completed' : /[✱✳◐]/u.test(m[1]) ? 'in_progress' : 'pending';
    items.push({ content: m[2], status });
  }
  return { items, intro };
}

function planOp(name, i) {
  if (/__update_progress_checklist$/.test(name)) return checklistOp(i.text);
  if (name === 'TodoWrite') return { items: (i.todos || []).map((t) => ({ content: t.content || t.activeForm || '', status: t.status || 'pending' })) };
  const op = {};
  if (Array.isArray(i.items)) op.items = i.items.map((t) => ({ content: t.content || '', status: t.status || 'pending' }));
  if (i.intro) op.intro = String(i.intro);
  if (i.advance) op.advance = true;
  if (Array.isArray(i.done)) op.done = i.done.map(Number);
  if (i.start != null) op.start = Number(i.start);
  return op;
}

function applyPlan(plan, op) {
  if (op.items) return { items: op.items.map((x) => ({ ...x })), intro: op.intro || '' };
  if (!plan) return plan;
  const items = plan.items;
  if (op.advance) {
    const cur = items.findIndex((x) => x.status === 'in_progress');
    if (cur >= 0) items[cur].status = 'completed';
    const next = items.findIndex((x, k) => k > cur && x.status === 'pending');
    if (next >= 0) items[next].status = 'in_progress';
  }
  if (op.done) for (const n of op.done) if (items[n - 1]) items[n - 1].status = 'completed';
  if (op.start && items[op.start - 1]) {
    for (const x of items) if (x.status === 'in_progress') x.status = 'pending';
    items[op.start - 1].status = 'in_progress';
  }
  return plan;
}

// The current plan: found by scanning back to the last full list, then replaying later changes.
// Cached per file; appended data is applied incrementally.
const planCache = new Map(); // file -> {size, plan, at}
const PLAN_LINE = /"name":"(mcp__ccd_turn__update_plan|TodoWrite|mcp__ccd_turn__wrap_up|mcp__[A-Za-z0-9_-]+__update_progress_checklist)"/;

function planOf(file, maxBack = 16 * 1024 * 1024) {
  let size; try { size = fs.statSync(file).size; } catch { return null; }
  const hit = planCache.get(file);
  if (hit && hit.size === size) return hit.plan;
  let plan = null, at = 0;
  if (hit && hit.size < size) {
    ({ plan, at } = hit);
    const { lines } = linesIn(readRange(file, hit.size, size), hit.size, true);
    for (const op of planOpsIn(lines)) { plan = op.wrap ? finishPlan(plan) : applyPlan(plan, op.op); at = op.at; }
  } else {
    // Walk back window by window until the last full list; replay it and everything after it.
    let ops = [];
    let end = size, found = false;
    while (end > 0 && size - end < maxBack) {
      const start = Math.max(0, end - 2 * 1024 * 1024);
      const { lines, first } = linesIn(readRange(file, start, end), start, start === 0);
      const got = planOpsIn(lines);
      let k = got.length - 1;
      while (k >= 0 && !(got[k].op && got[k].op.items)) k--;
      if (k >= 0) { ops = got.slice(k).concat(ops); found = true; break; }
      ops = got.concat(ops);
      if (start === 0) break;
      end = first < 0 ? start : first; // no line start in this window: one huge line, skip past it
    }
    if (found) for (const op of ops) { plan = op.wrap ? finishPlan(plan) : applyPlan(plan, op.op); at = op.at; }
  }
  if (plan) plan.at = at;
  planCache.set(file, { size, plan, at });
  return plan;
}

function finishPlan(plan) { if (plan) for (const x of plan.items) x.status = 'completed'; return plan; }

function planOpsIn(lines) {
  const out = [];
  for (const { s } of lines) {
    if (!PLAN_LINE.test(s)) continue;
    let j; try { j = JSON.parse(s); } catch { continue; }
    if (j.type !== 'assistant' || j.isSidechain) continue;
    const at = j.timestamp ? Date.parse(j.timestamp) : 0;
    for (const p of (j.message && j.message.content) || []) {
      if (p.type !== 'tool_use') continue;
      if (p.name === 'mcp__ccd_turn__wrap_up') out.push({ wrap: true, at });
      else if (p.name === 'mcp__ccd_turn__update_plan' || p.name === 'TodoWrite' || /__update_progress_checklist$/.test(p.name)) out.push({ op: planOp(p.name, p.input || {}), at });
    }
  }
  return out;
}

// ---------- images (your pasted screenshots, the browser screenshots workers took) ----------
// Addressed by the line's byte offset and the image's index in it, never by a path.
function lineAt(file, o) {
  const size = fs.statSync(file).size;
  if (!(o >= 0 && o < size)) return null;
  if (o > 0 && readRange(file, o - 1, o)[0] !== 10) return null; // must be a line start
  let span = 256 * 1024, s = null;
  while (span <= MAX_WINDOW * 2) {
    const b = readRange(file, o, Math.min(size, o + span));
    const nl = b.indexOf(10);
    if (nl >= 0) { s = b.toString('utf8', 0, nl); break; }
    if (o + span >= size) { s = b.toString('utf8'); break; }
    span *= 4;
  }
  if (!s) return null;
  try { return JSON.parse(s); } catch { return null; }
}

// A file a worker sent you (SendUserFile), by its line and index: the path comes from the
// transcript, never from the request.
function sentFileAt(file, o, n) {
  const j = lineAt(file, o);
  const c = j && j.message && j.message.content;
  if (!Array.isArray(c)) return null;
  for (const p of c) {
    if (p.type !== 'tool_use' || p.name !== 'SendUserFile') continue;
    const f = ((p.input && p.input.files) || [])[n];
    if (!f) return null;
    const abs = path.isAbsolute(String(f)) ? String(f) : path.resolve(j.cwd || '', String(f));
    return fs.existsSync(abs) ? abs : null;
  }
  return null;
}

function imageAt(file, o, n) {
  const j = lineAt(file, o);
  if (!j) return null;
  const c = j.message && j.message.content;
  if (!Array.isArray(c)) return null;
  const all = [];
  for (const p of c) {
    if (p.type === 'image') all.push(p);
    else if (p.type === 'tool_result' && Array.isArray(p.content)) for (const q of p.content) if (q.type === 'image') all.push(q);
  }
  const im = all[n];
  if (!im || !im.source || im.source.type !== 'base64') return null;
  const type = /^image\/(png|jpeg|gif|webp)$/.test(im.source.media_type) ? im.source.media_type : 'image/png';
  return { type, data: Buffer.from(im.source.data, 'base64') };
}

// ---------- text helpers ----------
function clean(s) {
  return String(s || '')
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
function attrsOf(s) { const a = {}; for (const m of s.matchAll(/([\w-]+)="([^"]*)"/g)) a[m[1]] = decode(m[2]); return a; }
function decode(s) { return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/&amp;/g, '&'); }
function dedent(s) {
  const ls = String(s).replace(/^\n+|\s+$/g, '').split('\n');
  const ind = Math.min(...ls.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return ls.map((l) => l.slice(Number.isFinite(ind) ? ind : 0)).join('\n').trim();
}

module.exports = { readThread, planOf, imageAt, sentFileAt };
