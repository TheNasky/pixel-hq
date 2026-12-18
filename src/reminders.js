// Critical-first reminders: critical items must never get lost in the noise.
//  1. Every time a Claude session reports that the user sent it a message (user_active), and a
//     CRITICAL item that needs him is still open and isn't the thread he's answering, he gets a
//     red "You still haven't answered" popup. Every time, no cooldown (3 s re-check only).
//  2. Timed: only critical items repeat, every 20 min while open (not acked/snoozed).
//     Everything else pops up once, when it's posted or changes, and never repeats.
// Snooze silences an item completely for its hour; "Got it" stops only the timed repeats.
// Reminder text is always read from the item as it is at fire time.
const MIN = 60 * 1000;
const CRITICAL_EVERY = 20 * MIN;
const GAP = 2 * MIN;            // timed reminders keep this distance from any other popup
const RECHECK = 3000;           // sessions often update their item right after user_active

const isCritical = (i) => i.importance === 'critical';

class Reminders {
  constructor(store, notify) {
    this.store = store;
    this.notify = notify; // (item, {reason, reminder, others}) => void
    this.lastPopup = 0;
    this.timer = setInterval(() => this.tick(), 60 * 1000);
  }

  notePopup(now = Date.now()) { this.lastPopup = now; }

  tick(now = Date.now()) {
    if (now - this.lastPopup < GAP) return;
    const due = this.store.openNeedsMe()
      .filter(i => isCritical(i) && !i.ackAt && !(i.snoozeUntil > now))
      .filter(i => now - Math.max(i.lastPing || 0, i.updated || 0, i.needSince || i.created) >= CRITICAL_EVERY)
      .sort((a, b) => (a.needSince || a.created) - (b.needSince || b.created));
    if (!due.length) return;
    const item = due[0];
    for (const i of due) i.lastPing = now;
    item.pings = (item.pings || 0) + 1;
    this.store.log(item, `Reminder #${item.pings}: ${item.title}`);
    this.store.save();
    this.notify(item, { reason: 'still waiting', reminder: true, others: due.length - 1 });
  }

  // Critical items he hasn't answered, except the one he is answering right now.
  // Excluded only by item (key or thread link), never by project: everything shares a project.
  unanswered({ project, key, thread } = {}, now = Date.now()) {
    // Same thread = identical link, or the same ?thread= id (project links without one never match).
    const tid = (u) => (/[?&]thread=([^&#]+)/.exec(String(u || '')) || [])[1];
    const bareProject = (u) => /\/project\/[^/?#]+\/?$/.test(u); // shared by many items: not a thread
    const sameThread = (l) => tid(l) ? tid(l) === tid(thread) : (l === thread && !bareProject(l));
    return this.store.openNeedsMe()
      .filter(i => isCritical(i) && !(i.snoozeUntil > now))
      .filter(i => !(key && (i.key === key || i.id === key) && (!project || i.project === project)))
      .filter(i => !(thread && i.link && sameThread(i.link)))
      .sort((a, b) => (a.needSince || a.created) - (b.needSince || b.created));
  }

  userActive(ctx = {}) {
    const first = this.unanswered(ctx);
    if (!first.length) return { pinged: false, critical_unanswered: 0 };
    setTimeout(() => {
      const still = this.unanswered(ctx);
      if (!still.length) return;
      const now = Date.now();
      for (const i of still) i.lastPing = now;
      this.store.log(null, `You still haven't answered: ${still[0].title}${still.length > 1 ? ` (+${still.length - 1} more critical)` : ''}`);
      this.store.save();
      this.notify(still[0], { reason: 'critical-nag', others: still.length - 1 });
    }, RECHECK);
    return { pinged: true, critical_unanswered: first.length };
  }

  stop() { clearInterval(this.timer); }
}

module.exports = { Reminders, isCritical };
