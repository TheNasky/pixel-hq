// Text size for everything you read: thread panels, the project manager's chat (claude.ai, zoomed),
// the activity list, settings and hover cards. Kept per device. Ctrl + / Ctrl − / Ctrl 0 change it.
export const TEXT_STEPS = [0.9, 1, 1.1, 1.2, 1.3, 1.45, 1.6];
const KEY = 'hq.text';
const DEFAULT = 1.1;

export function textSize() {
  const v = Number(localStorage.getItem(KEY));
  return TEXT_STEPS.includes(v) ? v : DEFAULT;
}

export function applyTextSize() {
  const v = textSize();
  document.documentElement.style.setProperty('--tz', String(v));
  for (const w of document.querySelectorAll('webview.bossweb')) try { w.setZoomFactor(v); } catch {}
  window.dispatchEvent(new CustomEvent('hq-text', { detail: v }));
  return v;
}

export function setTextSize(v) {
  const near = TEXT_STEPS.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
  localStorage.setItem(KEY, String(near));
  return applyTextSize();
}

export function stepTextSize(d) {
  if (!d) return setTextSize(DEFAULT);
  const i = TEXT_STEPS.indexOf(textSize());
  return setTextSize(TEXT_STEPS[Math.max(0, Math.min(TEXT_STEPS.length - 1, i + d))]);
}

export const pct = (v) => Math.round(v * 100) + '%';
