const KIND = { waiting: 'Waiting on you', feedback: 'Needs your eyes', quick: 'Quick answer', stuck: 'Stuck', working: 'Working', done: 'Done', info: 'Message' };
const NEEDS = ['waiting', 'feedback', 'quick', 'stuck'];
const $ = (id) => document.getElementById(id);
const card = $('card');
let closing = false, remain = 0, last = 0, paused = false, total = 0, held = 0;

function close() {
  if (closing) return; closing = true;
  card.classList.add('out');
  setTimeout(() => pop.close(), 200);
}

pop.onData(({ item, title, body, extra, urgent, reminder, volume, duration }) => {
  card.style.setProperty('--c', window.cnColor(item));
  card.classList.toggle('critical', item.importance === 'critical' && item.kind !== 'done');
  card.classList.toggle('urgent', !!urgent);
  $('icon').innerHTML = window.cnIcon(item, 34);
  $('kind').textContent = (reminder ? 'Reminder · ' : '') + (KIND[item.kind] || item.kind);
  $('proj').textContent = [item.project, item.account, item.model, extra].filter(Boolean).join(' · ');
  $('title').textContent = title;
  $('detail').textContent = body || '';
  const needs = NEEDS.includes(item.kind) && item.status === 'open';
  $('ack').classList.toggle('hidden', !needs || !!item.ackAt);
  $('snooze').classList.toggle('hidden', !needs);
  document.querySelector('.acts').classList.toggle('hidden', !needs);
  requestAnimationFrame(() => pop.size(card.getBoundingClientRect().height + 2));
  window.cnSound(item.kind, { volume, urgent });
  // Urgent cards stay until you act on them; the rest fade after a while (paused on hover).
  total = remain = duration || 3100; last = performance.now(); requestAnimationFrame(tick);
  setTimeout(close, total + 2500); // backstop if animation frames stall
});

function tick(now) {
  if (closing) return;
  // Hover holds the card at most 2 s in total (mouseleave isn't reliable on non-focusable windows).
  if (paused && held < 2000) held += now - last; else remain -= now - last;
  last = now;
  $('timer').style.transform = `scaleX(${Math.max(remain, 0) / total})`;
  if (remain <= 0) return close();
  requestAnimationFrame(tick);
}

card.addEventListener('mouseenter', () => { paused = true; });
card.addEventListener('mouseleave', () => { paused = false; });
card.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b?.id === 'x') return close();
  if (b?.id === 'ack') return pop.action('ack');
  if (b?.id === 'snooze') return pop.action('snooze');
  pop.open();
});
