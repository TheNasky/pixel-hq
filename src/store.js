// Items + feed, saved as one JSON file. Every Claude account/project gets its own lane
// (item.project + item.account); nothing is shared between lanes except the feed view.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { EventEmitter } = require('events');

const KINDS = ['waiting', 'feedback', 'quick', 'stuck', 'working', 'done', 'info'];
const NEEDS_ME = new Set(['waiting', 'feedback', 'quick', 'stuck']);
const IMPORTANCE = ['low', 'normal', 'high', 'critical'];
const SIZES = ['small', 'medium', 'big'];

class Store extends EventEmitter {
  constructor(file) {
    super();
    this.file = file;
    this.data = { items: [], feed: [] };
    try { this.data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first run */ }
    this.data.items ||= [];
    this.data.feed ||= [];
    this._saveTimer = null;
  }

  save() {
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 1));
      fs.renameSync(tmp, this.file);
    }, 200);
    this.emit('change');
  }

  log(item, text) {
    this.data.feed.unshift({ t: Date.now(), itemId: item ? item.id : null, project: item?.project, account: item?.account, kind: item?.kind, text });
    if (this.data.feed.length > 2000) this.data.feed.length = 2000;
  }

  find(project, key) {
    return this.data.items.find(i => i.project === project && (i.key === key || i.id === key));
  }

  byId(id) { return this.data.items.find(i => i.id === id); }

  // Create or update. Returns { item, created, changed } where changed lists fields that moved.
  upsert(input) {
    const now = Date.now();
    const project = (input.project || 'unknown').trim();
    const key = (input.key || '').trim() || null;
    let item = key ? this.find(project, key) : null;
    const created = !item;
    if (!item) {
      item = {
        id: crypto.randomBytes(5).toString('hex'), key: key || null, project,
        account: input.account || '', title: input.title || '(untitled)', detail: '',
        kind: 'info', importance: 'normal', size: 'medium', model: '', link: '',
        status: 'open', created: now, updated: now, needSince: null,
        lastPing: 0, pings: 0, ackAt: null, snoozeUntil: 0, quickReminded: false,
      };
      this.data.items.unshift(item);
    }
    const changed = [];
    for (const f of ['account', 'title', 'detail', 'kind', 'importance', 'size', 'model', 'link']) {
      if (input[f] !== undefined && input[f] !== null && input[f] !== item[f]) { item[f] = input[f]; changed.push(f); }
    }
    if (item.kind === 'done') item.status = 'closed';
    else if (changed.includes('kind') || created) item.status = 'open';
    if (NEEDS_ME.has(item.kind) && item.status === 'open') {
      if (created || changed.includes('kind')) { item.needSince = now; item.pings = 0; item.ackAt = null; item.quickReminded = false; }
    } else item.needSince = null;
    // Claude touching an item un-acks it only when it changes what's needed.
    if (changed.includes('kind') || changed.includes('importance')) item.ackAt = null;
    item.updated = now;
    this.log(item, created ? `New: ${item.title}` : `Updated (${changed.join(', ') || 'no change'}): ${item.title}`);
    this.save();
    return { item, created, changed };
  }

  close(project, key, note) {
    const item = this.find(project, key);
    if (!item) return null;
    item.kind = 'done'; item.status = 'closed'; item.needSince = null; item.updated = Date.now();
    if (note) item.detail = note;
    this.log(item, `Done: ${item.title}${note ? ' — ' + note : ''}`);
    this.save();
    return item;
  }

  // From the UI.
  userAction(id, action) {
    const item = this.byId(id);
    if (!item) return null;
    const now = Date.now();
    if (action === 'ack') { item.ackAt = now; this.log(item, `You: got it — ${item.title}`); }
    else if (action === 'snooze') { item.snoozeUntil = now + 60 * 60 * 1000; this.log(item, `You: snoozed 1 h — ${item.title}`); }
    else if (action === 'dismiss') { item.status = 'closed'; item.needSince = null; item.dismissedByUser = true; this.log(item, `You: dismissed — ${item.title}`); }
    else if (action === 'reopen') { item.status = 'open'; item.dismissedByUser = false; if (NEEDS_ME.has(item.kind)) item.needSince = now; }
    else if (action === 'delete') { this.data.items = this.data.items.filter(i => i !== item); this.data.feed = this.data.feed.filter(f => f.itemId !== item.id); }
    this.save();
    return item;
  }

  openNeedsMe() {
    return this.data.items.filter(i => i.status === 'open' && NEEDS_ME.has(i.kind));
  }

  list({ project, includeClosed } = {}) {
    return this.data.items.filter(i => (!project || i.project === project) && (includeClosed || i.status === 'open'));
  }
}

module.exports = { Store, KINDS, NEEDS_ME, IMPORTANCE, SIZES };
