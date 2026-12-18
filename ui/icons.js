// Item icons: the glyph shape says the type, the circle colour says the urgency.
// critical = red, high = amber, normal = green, low = grey; done is always teal.
(function () {
  const URGENCY = { critical: '#ef4444', high: '#f59e0b', normal: '#22c55e', low: '#6b7280' };
  const DONE = '#2dd4bf';
  const W = 'fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
  const GLYPH = {
    // speech bubble with a question mark
    waiting: `<path ${W} d="M6.5 7.5h11a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5H11l-3.2 2.6v-2.6H6.5A1.5 1.5 0 0 1 5 15V9a1.5 1.5 0 0 1 1.5-1.5z"/><path ${W} stroke-width="1.6" d="M10.6 10.6a1.45 1.45 0 1 1 2.1 1.3c-.5.25-.7.55-.7 1v.2"/><circle cx="12" cy="14.6" r=".85" fill="#fff"/>`,
    // eye: needs him to look at images / video
    feedback: `<path ${W} d="M4.5 12s2.8-4.8 7.5-4.8 7.5 4.8 7.5 4.8-2.8 4.8-7.5 4.8S4.5 12 4.5 12z"/><circle cx="12" cy="12" r="2.3" fill="#fff"/>`,
    // lightning bolt
    quick: `<path fill="#fff" d="M13.4 4.5 7 13h4.3l-1 6.5L17 11h-4.4z"/>`,
    // stop-sign octagon with !
    stuck: `<path ${W} d="M9.4 5.2h5.2l3.7 3.7v5.2l-3.7 3.7H9.4l-3.7-3.7V8.9z"/><path ${W} stroke-width="2.1" d="M12 8.6v4"/><circle cx="12" cy="15.3" r="1.05" fill="#fff"/>`,
    // gear
    working: `<circle ${W} cx="12" cy="12" r="2.4"/><path ${W} d="M12 5.2v1.9M12 16.9v1.9M5.2 12h1.9M16.9 12h1.9M7.2 7.2l1.35 1.35M15.45 15.45l1.35 1.35M7.2 16.8l1.35-1.35M15.45 8.55l1.35-1.35"/><circle ${W} cx="12" cy="12" r="4.6"/>`,
    // check mark
    done: `<path ${W} stroke-width="2.4" d="M7.2 12.4l3.1 3.1 6.5-6.7"/>`,
    // i
    info: `<circle cx="12" cy="7.9" r="1.25" fill="#fff"/><path ${W} stroke-width="2.3" d="M12 11v6"/>`,
  };
  window.cnColor = (item) => (item.kind === 'done' || item.status === 'closed' && item.kind === 'done') ? DONE : (URGENCY[item.importance] || URGENCY.normal);
  window.cnIcon = (item, size = 30, title = '') =>
    `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${title ? `<title>${title}</title>` : ''}<circle cx="12" cy="12" r="12" fill="${window.cnColor(item)}"/>${GLYPH[item.kind] || GLYPH.info}</svg>`;
  window.cnLegend = () => {
    const types = [['waiting', 'Waiting on you'], ['feedback', 'Needs your eyes'], ['quick', 'Quick answer'], ['stuck', 'Stuck'], ['working', 'Working'], ['done', 'Done'], ['info', 'Message']];
    const urg = [['critical', 'Critical'], ['high', 'High'], ['normal', 'Normal'], ['low', 'Low']];
    return `<div class="legend"><div>${types.map(([k, l]) => `<span>${window.cnIcon({ kind: k, importance: 'normal' }, 18)} ${l}</span>`).join('')}</div>
      <div>${urg.map(([k, l]) => `<span><i style="background:${URGENCY[k]}"></i>${l}</span>`).join('')}<span><i style="background:${DONE}"></i>Done</span></div></div>`;
  };
})();
