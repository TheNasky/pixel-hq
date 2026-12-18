// Find in the open thread (Ctrl+F). Matches are painted with the CSS Custom Highlight API, so the
// thread's own markup is never touched (it keeps updating live underneath). Enter / Shift+Enter
// walk the matches; a match inside a folded step opens it. Only what is loaded is searched:
// "Show earlier" in the thread loads older parts.
export class Finder {
  constructor(panel) {
    this.p = panel; this.bar = null; this.ranges = []; this.i = -1; this.q = '';
    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'f' || e.shiftKey || e.altKey) return;
      if (!this.p.id || this.p.root.hidden || this.p.root.classList.contains('boss')) return;
      e.preventDefault(); this.open();
    });
  }

  open() {
    if (!this.bar || !this.bar.isConnected) {
      const nav = this.p.root.querySelector('.ph');
      if (!nav) return;
      this.bar = document.createElement('div');
      this.bar.className = 'findbar';
      this.bar.innerHTML = '<input type="search" placeholder="Find in this thread" spellcheck="false"><span class="fcount"></span><button data-f="prev" title="Previous (Shift+Enter)">↑</button><button data-f="next" title="Next (Enter)">↓</button><button data-f="close" title="Close (Esc)">✕</button>';
      nav.after(this.bar);
      const input = this.bar.querySelector('input');
      input.addEventListener('input', () => this.run(input.value, true));
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); this.step(e.shiftKey ? -1 : 1); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); }
      });
      this.bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-f]');
        if (!b) return;
        e.stopPropagation();
        if (b.dataset.f === 'close') this.close(); else this.step(b.dataset.f === 'prev' ? -1 : 1);
      });
    }
    // Find always searches the thread itself.
    if (this.p.tab !== 'thread') this.p.showTab('thread');
    const input = this.bar.querySelector('input');
    input.focus(); input.select();
    if (input.value) this.run(input.value, false);
  }

  close() {
    if (this.bar) this.bar.remove();
    this.bar = null; this.ranges = []; this.i = -1; this.q = '';
    if (window.CSS && CSS.highlights) { CSS.highlights.delete('hq-find'); CSS.highlights.delete('hq-find-cur'); }
  }

  run(q, fromTyping) {
    this.q = q.trim();
    this.ranges = [];
    const tl = this.p.$('tl');
    if (this.q.length >= 2 && tl) {
      const needle = this.q.toLowerCase();
      const walk = document.createTreeWalker(tl, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => (n.parentElement && n.parentElement.closest('button, .cpy') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
      });
      for (let n = walk.nextNode(); n && this.ranges.length < 500; n = walk.nextNode()) {
        const text = n.nodeValue.toLowerCase();
        for (let at = text.indexOf(needle); at >= 0 && this.ranges.length < 500; at = text.indexOf(needle, at + needle.length)) {
          const r = new Range(); r.setStart(n, at); r.setEnd(n, at + needle.length); this.ranges.push(r);
        }
      }
    }
    // Typing starts from the newest match (the thread reads bottom-up, like the Claude app).
    this.i = this.ranges.length ? (fromTyping ? this.ranges.length - 1 : Math.min(this.i, this.ranges.length - 1)) : -1;
    this.paint();
  }

  step(d) {
    // The thread may have changed under us: search again if any match went stale.
    if (this.ranges.some((r) => !r.startContainer.isConnected)) this.run(this.q, false);
    if (!this.ranges.length) return;
    this.i = (this.i + d + this.ranges.length) % this.ranges.length;
    this.paint();
  }

  paint() {
    const count = this.bar && this.bar.querySelector('.fcount');
    if (count) count.textContent = this.q.length < 2 ? '' : this.ranges.length ? `${this.i + 1} of ${this.ranges.length}${this.ranges.length >= 500 ? '+' : ''}` : 'No matches';
    if (!(window.CSS && CSS.highlights && window.Highlight)) return;
    CSS.highlights.set('hq-find', new Highlight(...this.ranges));
    const cur = this.ranges[this.i];
    if (!cur) { CSS.highlights.delete('hq-find-cur'); return; }
    CSS.highlights.set('hq-find-cur', new Highlight(cur));
    // Open any folded step holding it, then bring it to the middle of the thread.
    for (let el = cur.startContainer.parentElement; el; el = el.parentElement) if (el.tagName === 'DETAILS' && !el.open) el.open = true;
    const body = this.p.$('body');
    const rect = cur.getBoundingClientRect(), box = body.getBoundingClientRect();
    if (rect.top < box.top + 40 || rect.bottom > box.bottom - 40) body.scrollTop += rect.top - box.top - box.height / 2;
  }
}
