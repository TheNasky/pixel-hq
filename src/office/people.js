// Who sits at each desk. Every session that takes a desk is given a persona from the cast (cast.js)
// whose usual tier matches the session's rank, and keeps that persona for as long as it lives: not
// when the art is redrawn, not after a restart, not when the other running copy writes. When the
// session is archived or leaves the floor, the persona is free again and comes back for a later job,
// preferably on the same floor or in the same role. The job's role (which decides the uniform) belongs
// to the session; the name, face, look, bio and VIP status belong to the persona.
//
// office.json "people": { sessionId | 'boss:'+floorId: { pid, role, roleSure, roleBy?, at, freedAt?, editedAt? } }
//   pid: the persona; at: when it was hired (or re-hired); freedAt: when it left (bound while at > freedAt).
const { Cast, BASE, rankOf, tierOfRank, tierMatches, hash, rng, SKIN_COUNT, DEFAULT_SKIN_WEIGHTS, HOLD_MS } = require('./cast');

// Roles, most specific first. Title words count three times as much as words in the brief.
const ROLES = [
  { key: 'lore', label: 'Lore keeper', re: /\blore|\bfaction|\bstor(y|ies)\b|narrat|world ?build|\bquests?\b|\bdialogue|\bwrit(e|ing|er)\b|\bscripts? for\b|rulebook|transcri|\bcodex\b|\bwiki\b|\bbestiary|\bmyth/i },
  { key: 'animation', label: 'Animator', re: /animat|\bclips?\b|\bswings?\b|\bpos(e|es|ing)\b|\brig(s|ging)?\b|\bstrafe|\bdodge|walk cycle|\bidle\b|keyframe|\btransitions?\b/i },
  { key: 'modeling', label: '3D modeler', re: /\bmodel(s|ing|ler)?\b(?! (id|name))|\bmesh|\bvoxel|part editor|magicavoxel|body (shape|part)|\bsculpt|\bprops?\b|\btextur/i },
  { key: 'level', label: 'Level designer', re: /\blevels?\b|world map|\bmaps?\b|\bvillage|\bbiomes?\b|\bterrain|\bzones?\b|fog of war|\btiles?\b|\bdungeon|\bclearing\b|\btown\b/i },
  { key: 'art', label: 'Artist', re: /concept art|\bimages?\b|\bportraits?\b|\bicons?\b|\bsprites?\b|pixel.?art|image ?gen|\bart\b|\bpaint|\billustrat|\bchibi|\blooks?\b/i },
  { key: 'audio', label: 'Sound designer', re: /\bvoices?\b|\baudio|\bsounds?\b|\bmusic|\bsfx\b|\btts\b|recordings?|\bbabble/i },
  { key: 'tech', label: 'Tech artist', re: /\bfps\b|\bperf(ormance)?\b|frame.?(rate|time)|\bgpu\b|\blighting|\bshaders?\b|\brender|draw distance|\bbake|optimi[sz]|graphics|\bms of\b/i },
  { key: 'gameplay', label: 'Gameplay programmer', re: /\bcombat|\bparry|counterattack|abilit(y|ies)|\bcamera|lock.?on|\bgameplay|\bmechanics?\b|\bmovement|\bimpact|\bhitbox|\binput/i },
  { key: 'ui', label: 'UI designer', re: /\bui\b|\bux\b|\bhud\b|\bmenus?\b|\bscreens?\b(?!shot)|dashboard|front.?end|design lab|\blayout|\bpanel\b/i },
  { key: 'design', label: 'Game designer', re: /design hub|design doc|\bgdd\b|\bbalanc|game design|\bdecisions?\b|\bloot|\bprogression|\beconomy/i },
  { key: 'qa', label: 'QA tester', re: /\btests?\b|\btesting|\bverif|\bcheck\b|\be2e\b|end.to.end|\bscreenshots?\b|\bcaptures?\b|\bbugs?\b|playtest|\breproduc|\bqa\b/i },
  { key: 'research', label: 'Researcher', re: /research|investigat|analys[ie]s|assessment|\bcompar|\bmarket|\bevidence|read.?only|\bstudy|\bfind out/i },
  { key: 'devops', label: 'Build engineer', re: /\brepos?\b|\bdeploy|launcher|\bbuild\b|\binstall|\bci\b|\brelease|\bgithub|\bpush\b|\bprs?\b|pull request|\bmigrat|\bdatabase|\bserver|\bdocker|\bvercel|\bchannel\b|\bset ?up\b|\bship\b/i },
  { key: 'producer', label: 'Producer', re: /coordinat|\broadmap|\bplanning\b|\btracker|\bdeliverables|\btasks? list|\bsprint|\bpriorit/i },
];
const DEFAULT_ROLE = { key: 'engineer', label: 'Engineer' };
const ROLE_LABEL = Object.fromEntries([...ROLES, DEFAULT_ROLE].map((r) => [r.key, r.label]));

function classify(title, brief) {
  let best = null, bestScore = 0;
  const t = String(title || ''), b = String(brief || '').slice(0, 1200);
  for (const r of ROLES) {
    const g = new RegExp(r.re.source, 'gi');
    const score = 3 * (t.match(g) || []).length + (b.match(g) || []).length;
    if (score > bestScore) { best = r; bestScore = score; }
  }
  return { key: best ? best.key : DEFAULT_ROLE.key, score: bestScore };
}

const isBound = (s) => !!(s && s.pid) && !(s.freedAt && s.freedAt >= (s.at || 0));

class People {
  // cfg: the office settings object; seats live in cfg.people, personas in cfg.cast.
  constructor(cfg) {
    this.cfg = cfg;
    if (!cfg.people || typeof cfg.people !== 'object') cfg.people = {};
    this.cast = new Cast(cfg);
    this.dirty = false;
    this.t = null;
  }
  get all() { return this.cfg.people; }
  skinWeights() { return DEFAULT_SKIN_WEIGHTS; }

  // ----- carried over from the version without a cast -----
  // Every person already in office.json becomes a persona: same name, face and look, the tier of
  // their current session, and still at the same desk.
  needsMigration() { return !this.cfg.cast; }
  migrate(recById, now = Date.now()) {
    if (this.cfg.cast) return false;
    this.cast.ensure();
    const taken = new Set();
    const old = Object.entries(this.all).filter(([, p]) => p && !p.pid && p.name)
      .sort((a, b) => (a[1].at || 0) - (b[1].at || 0) || (a[0] < b[0] ? -1 : 1));
    for (const [sid, p] of old) this.migrateOne(sid, p, recById.get(sid) ? rankOf(recById.get(sid)) : null, taken, now);
    this.cfg.cast.migratedAt = now;
    this.dirty = true;
    return true;
  }
  migrateOne(sid, p, rank, taken, now) {
    const tier = tierOfRank(rank || rankOf({ model: 'opus', effort: 'medium' }));
    const pid = this.cast.adopt(sid, p, tier, taken || new Set(Object.values(this.all).map((x) => x && x.pid).filter(Boolean)));
    const h = this.cast.store.history;
    h[pid] = { jobs: Math.max(1, (h[pid] && h[pid].jobs) || 0), since: p.at || now, at: p.at || now, sid, role: p.role };
    const seat = { pid, role: p.role || DEFAULT_ROLE.key, roleSure: !!p.roleSure, at: p.at || now };
    if (p.roleBy) seat.roleBy = p.roleBy;
    if (p.editedAt) seat.editedAt = p.editedAt;
    this.all[sid] = seat;
    this.dirty = true;
    return seat;
  }

  // ----- one pass of the engine -----
  begin(now) { this.t = { now, busy: new Map(), want: [], seen: new Set() }; }

  // A session (or a floor's coordinator, id 'boss:'+floorId) as the engine sees it now. Sets o.w.person,
  // now or in finish() once everyone who already has a persona has been counted.
  // o: { active, rank, floorId, title, brief, createdAt, w, pm }
  seat(id, o) {
    const t = this.t;
    t.seen.add(id);
    let s = this.all[id];
    if (s && !s.pid && s.name) s = this.migrateOne(id, s, o.rank, null, t.now); // written by an older copy
    if (!o.active) {
      // Archived or off the floor: the persona is free for other jobs. The thread keeps showing who did it.
      if (isBound(s)) this.release(s);
      o.w.person = s && s.pid ? this.personOf(s, true) : null;
      return;
    }
    if (isBound(s) && this.cast.has(s.pid)) {
      const holder = t.busy.get(s.pid);
      if (!holder) { t.busy.set(s.pid, { id, o }); this.settle(id, s, o); o.w.person = this.personOf(s); return; }
      // Two sessions with one persona (two copies hired at the same moment): the first hire keeps it.
      const hs = this.all[holder.id];
      if ((s.at || 0) < (hs.at || 0) || ((s.at || 0) === (hs.at || 0) && id < holder.id)) {
        t.busy.set(s.pid, { id, o }); this.settle(id, s, o); o.w.person = this.personOf(s);
        t.want.push({ id: holder.id, o: holder.o, kind: 'dupe' });
      } else t.want.push({ id, o, kind: 'dupe' });
      return;
    }
    o.w.person = null;
    t.want.push({ id, o, kind: s && s.pid ? 'return' : 'new' });
  }

  release(s) {
    const now = this.t ? this.t.now : Date.now();
    s.freedAt = Math.max(now, (s.at || 0) + 1);
    const h = this.cast.store.history && this.cast.store.history[s.pid];
    if (h) h.freedAt = s.freedAt;
    this.dirty = true;
  }

  // Hired before it had a real title or brief: settle the role once there is something to go on.
  // Also keeps the persona's "last floor and role" up to date for later hires.
  settle(id, s, o) {
    if (!s.roleSure && !s.roleBy && !o.pm) {
      const c = classify(o.title, o.brief);
      if (c.score > 0) { s.role = c.key; s.roleSure = true; this.dirty = true; }
    }
    const h = this.cast.store.history && this.cast.store.history[s.pid];
    if (h && h.sid === id && (h.floor !== o.floorId || h.role !== s.role)) { h.floor = o.floorId; h.role = s.role; this.dirty = true; }
  }

  // After every session was seen: free what vanished, then hire for everyone still without a persona.
  finish({ recsOk = true } = {}) {
    const { now, busy, want, seen } = this.t;
    // Seats whose session record is gone, or a coordinator whose floor went quiet.
    if (recsOk) for (const [id, s] of Object.entries(this.all)) if (!seen.has(id) && isBound(s)) this.release(s);
    const store = this.cast.store;
    const holds = store.holds || {};
    for (const [fid, h] of Object.entries(holds)) if (now - (h.at || 0) > HOLD_MS * 2) { delete holds[fid]; this.dirty = true; }
    if (!want.length) return;
    // A persona you hired in HQ waits for that floor's next new thread: nobody else gets them meanwhile.
    const heldSet = new Set(Object.values(holds).filter((h) => !h.usedBy && now - h.at < HOLD_MS).map((h) => h.pid));
    const held = (pid) => heldSet.has(pid);
    want.sort((a, b) => (a.o.createdAt || 0) - (b.o.createdAt || 0) || (a.id < b.id ? -1 : 1));
    for (const it of want) {
      const prev = this.all[it.id];
      // Back from the alumni: the same persona if nobody took them meanwhile.
      if (it.kind === 'return' && this.cast.has(prev.pid) && !busy.has(prev.pid) && !held(prev.pid)) {
        prev.at = Math.max(now, (prev.freedAt || 0) + 1);
        const h = this.cast.ensure().history[prev.pid] || (this.cast.store.history[prev.pid] = { jobs: 1, since: now });
        Object.assign(h, { at: prev.at, sid: it.id, floor: it.o.floorId, role: prev.role });
        busy.set(prev.pid, it);
        it.o.w.person = this.personOf(prev);
        this.dirty = true;
        continue;
      }
      // A hire you made in HQ for this floor takes the next new thread there.
      const hold = it.kind === 'new' && !it.o.pm ? holds[it.o.floorId] : null;
      let pid = null;
      if (hold && !hold.usedBy && now - hold.at < HOLD_MS && (it.o.createdAt || now) >= hold.at - 60000 && this.cast.has(hold.pid) && !busy.has(hold.pid)) {
        pid = hold.pid; hold.usedBy = it.id; heldSet.delete(pid);
      }
      const role = prev && prev.role ? { key: prev.role, score: prev.roleSure ? 1 : 0 } : it.o.pm ? { key: 'producer', score: 1 } : classify(it.o.title, it.o.brief);
      if (!pid) pid = this.pick(it, role.key, busy, held) || this.cast.create(tierOfRank(it.o.rank), it.id, this.skinWeights());
      const s = { pid, role: role.key, roleSure: role.score > 0, at: now };
      if (prev && prev.roleBy) { s.roleBy = prev.roleBy; s.roleSure = true; }
      if (prev && prev.editedAt) s.editedAt = prev.editedAt;
      this.all[it.id] = s;
      const hist = this.cast.ensure().history;
      const h = hist[pid] || (hist[pid] = {});
      Object.assign(h, { jobs: (h.jobs || 0) + 1, since: h.since || now, at: now, sid: it.id, floor: it.o.floorId, role: s.role });
      busy.set(pid, it);
      it.o.w.person = this.personOf(s);
      this.dirty = true;
    }
  }

  // The free persona for a new job: same tier; someone who worked this floor or role before; else
  // whoever has waited longest. Ties go by the skin-tone weights (same pick on both running copies).
  pick(it, role, busy, held) {
    const want = tierOfRank(it.o.rank);
    const hist = this.cast.store.history || {};
    let best = [], bs = -1, bl = Infinity;
    for (const pid of this.cast.ids()) {
      if (busy.has(pid) || held(pid)) continue;
      const v = this.cast.view(pid);
      if (!tierMatches(v.tier, want)) continue;
      const h = hist[pid] || {};
      const sc = (h.floor && h.floor === it.o.floorId ? 2 : 0) + (h.role && h.role === role ? 1 : 0);
      const last = Math.max(h.at || 0, h.freedAt || 0);
      if (sc > bs || (sc === bs && last < bl)) { best = [pid]; bs = sc; bl = last; }
      else if (sc === bs && last === bl) best.push(pid);
    }
    if (best.length <= 1) return best[0] || null;
    const wts = this.skinWeights(), r = rng(hash('hire:' + it.id));
    const ws = best.map((pid) => Math.max(0, Number(wts[this.cast.view(pid).genes.skin]) || 0));
    const sum = ws.reduce((a, b) => a + b, 0);
    if (!(sum > 0)) return best[Math.floor(r() * best.length)];
    let x = r() * sum;
    for (let i = 0; i < best.length; i++) { x -= ws[i]; if (x < 0) return best[i]; }
    return best[best.length - 1];
  }

  // What the UI gets as w.person.
  personOf(s, former) {
    const v = this.cast.view(s.pid);
    if (!v) return null;
    const h = this.cast.hist(s.pid);
    const p = {
      id: v.id, name: v.name, role: s.role, roleLabel: ROLE_LABEL[s.role] || s.role, genes: v.genes, custom: v.look || null,
      since: h.since || s.at, bio: v.bio, quirk: v.quirk, tier: v.tier, jobs: h.jobs || 1, vip: v.vip, seed: v.seed,
    };
    if (former) p.former = true; // the thread is over: this persona may be at another desk now
    return p;
  }

  // Your edits from the thread panel: the role is this job's; name, look and VIP are the persona's.
  edit(id, { name, role, look, vip } = {}) {
    const s = this.all[id];
    if (!s || !s.pid) return false;
    if (typeof role === 'string' && ROLE_LABEL[role]) { s.role = role; s.roleBy = 'you'; s.roleSure = true; s.editedAt = Date.now(); }
    const pe = {};
    if (typeof name === 'string' && name.trim()) pe.name = name;
    if (look !== undefined) pe.look = look;
    if (typeof vip === 'boolean') pe.vip = vip;
    if (Object.keys(pe).length) this.cast.edit(s.pid, pe);
    this.dirty = true;
    return true;
  }

}

// The other running copy's seat for the same session, merged with ours (both end up the same).
function mergeSeat(m, p) {
  if (!p || typeof p !== 'object') return m;
  if (!m) return p;
  if (!m.pid && !p.pid) {
    // Old format (before the cast): the first hire wins; after that, whichever copy holds your latest edit.
    return (p.editedAt || 0) > (m.editedAt || 0) || (!(p.editedAt || m.editedAt) && (p.at || 0) < (m.at || 0)) ? p : m;
  }
  let out;
  if (m.pid !== p.pid) {
    // Different personas: the first hire wins, unless one side re-hired after the other let theirs go.
    const rehire = (a, b) => b.pid && b.freedAt && !(a.freedAt >= a.at) && (a.at || 0) > b.freedAt;
    if (!m.pid) out = { ...p };
    else if (!p.pid) out = { ...m };
    else if (rehire(p, m)) out = { ...p };
    else if (rehire(m, p)) out = { ...m };
    else out = (p.at || 0) < (m.at || 0) || ((p.at || 0) === (m.at || 0) && p.pid < m.pid) ? { ...p } : { ...m };
  } else {
    // Same persona: the latest hire and the latest release both count (bound while at > freedAt).
    out = { ...m, at: Math.max(m.at || 0, p.at || 0) };
    const f = Math.max(m.freedAt || 0, p.freedAt || 0);
    if (f) out.freedAt = f; else delete out.freedAt;
  }
  // The job's role: your latest edit wins; a settled role beats an unsettled one.
  const e = (p.editedAt || 0) > (m.editedAt || 0) ? p : m;
  if (e.editedAt) { out.role = e.role; out.roleSure = e.roleSure; out.editedAt = e.editedAt; if (e.roleBy) out.roleBy = e.roleBy; else delete out.roleBy; }
  else if (!out.roleSure && (m.roleSure || p.roleSure)) { const x = m.roleSure ? m : p; out.role = x.role; out.roleSure = true; }
  return out;
}

const ROLE_LIST = [...ROLES, DEFAULT_ROLE].map((r) => ({ key: r.key, label: r.label }));
module.exports = { People, classify, mergeSeat, isBound, ROLE_LIST, ROLE_LABEL, SKIN_COUNT, DEFAULT_SKIN_WEIGHTS, BASE };
