// Focus mode: three columns under the top bar. The project manager's chat on the left, the selected
// thread beside it, the floor on the right. The two borders drag; widths are kept as shares of the
// window, so they follow it when it changes size. The floor re-lays itself out to what is left (its
// ResizeObserver in app.js); picking a thread never changes a width, so it never moves the floor.
// By default the project chat is the widest (35%), the thread 30%, the floor the rest.
const MIN_CHAT = 320, MIN_FLOOR = 380, DEF_PM = 0.35, DEF_THREAD = 0.3;

export function initFocus({ button, onToggle }) {
  let on = localStorage.getItem('hq.focus') !== '0';
  const root = document.documentElement;
  let fb = Number(localStorage.getItem('hq.fbw')) || DEF_PM, fp = Number(localStorage.getItem('hq.fpw')) || DEF_THREAD;
  let a = 0, b = 0; // the two chats, in px

  function widths() {
    const W = window.innerWidth;
    a = Math.max(MIN_CHAT, Math.round(W * fb)); b = Math.max(MIN_CHAT, Math.round(W * fp));
    // A small window: the chats give way first, never below their minimum.
    const over = a + b + MIN_FLOOR - W, room = (a - MIN_CHAT) + (b - MIN_CHAT);
    if (over > 0 && room > 0) { const k = Math.min(1, over / room); a -= Math.round((a - MIN_CHAT) * k); b -= Math.round((b - MIN_CHAT) * k); }
    root.style.setProperty('--fbw', a + 'px'); root.style.setProperty('--fpw', b + 'px');
  }
  function apply() {
    document.body.classList.toggle('focus', on);
    button.classList.toggle('on', on);
    button.title = on ? 'Focus is on: the project chat, a thread and the floor side by side. Click for the classic layout.' : 'Focus: the project chat, a thread and the floor side by side';
    if (on) widths();
  }

  const grips = [1, 2].map((n) => {
    const g = document.createElement('div');
    g.className = 'fgrip'; g.dataset.g = n; g.title = 'Drag to resize';
    document.body.appendChild(g);
    g.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const move = (ev) => {
        const W = window.innerWidth;
        if (n === 1) a = Math.max(MIN_CHAT, Math.min(W - b - MIN_FLOOR, ev.clientX));
        else b = Math.max(MIN_CHAT, Math.min(W - a - MIN_FLOOR, ev.clientX - a));
        fb = a / W; fp = b / W;
        root.style.setProperty('--fbw', a + 'px'); root.style.setProperty('--fpw', b + 'px');
      };
      const up = () => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        document.body.classList.remove('resizing'); g.classList.remove('on');
        localStorage.setItem('hq.fbw', fb.toFixed(4)); localStorage.setItem('hq.fpw', fp.toFixed(4));
      };
      document.body.classList.add('resizing'); g.classList.add('on');
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    });
    return g;
  });

  button.addEventListener('click', () => {
    on = !on; localStorage.setItem('hq.focus', on ? '1' : '0');
    apply(); button.blur(); onToggle(on);
  });
  addEventListener('resize', () => { if (on) widths(); });
  apply();
  return { get on() { return on; }, grips };
}
