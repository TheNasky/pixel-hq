// Pixel HQ demo shim: lets a static copy of the office UI run the demo with no server at all.
// Load demo/sim.js first, then this file, before the UI's own scripts. Every request to /office/...
// (fetch and EventSource) is answered by the simulator in this page; nothing goes over the network.
(function () {
  'use strict';
  if (!window.PixelSim) { console.warn('Pixel HQ demo: load sim.js before shim.js'); return; }
  const sim = window.PixelSim.createSim({}).start();
  window.pixelDemo = sim;

  const office = (u) => {
    try { const url = new URL(String(u), location.href); return url.origin === location.origin && url.pathname.startsWith('/office/') ? url : null; } catch { return null; }
  };
  const wait = () => new Promise((r) => setTimeout(r, 25 + Math.random() * 70)); // feels like a local server

  const realFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = office(typeof input === 'string' || input instanceof URL ? input : input && input.url);
    if (!url) return realFetch(input, init);
    const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    let status = 200, body;
    if (method === 'POST') {
      let j = {};
      try { j = JSON.parse((init && init.body) || '{}'); } catch {}
      body = sim.post(url.pathname, j);
    } else {
      const r = sim.get(url.pathname, Object.fromEntries(url.searchParams));
      status = r.status; body = r.body;
    }
    await wait();
    return new Response(body == null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  };

  // EventSource for /office/events: the model on connect, then every change (only real changes, like
  // the server), plus "transitions" events.
  const RealES = window.EventSource;
  function DemoEventSource(u, cfg) {
    const url = office(u);
    if (!url) return new RealES(u, cfg);
    const es = new EventTarget();
    Object.assign(es, { url: url.href, readyState: 0, withCredentials: false, onopen: null, onmessage: null, onerror: null });
    let last = '';
    const fire = (type, data) => {
      const ev = new MessageEvent(type, { data: JSON.stringify(data), origin: location.origin });
      if (type === 'message' && typeof es.onmessage === 'function') es.onmessage(ev);
      es.dispatchEvent(ev);
    };
    const send = (m) => { const s = JSON.stringify(m.accounts); if (s === last) return; last = s; fire('message', m); };
    const offs = [sim.on('change', send), sim.on('transitions', (t) => fire('transitions', t))];
    es.close = () => { offs.forEach((f) => f()); es.readyState = 2; };
    setTimeout(() => {
      if (es.readyState === 2) return;
      es.readyState = 1;
      if (typeof es.onopen === 'function') es.onopen(new Event('open'));
      es.dispatchEvent(new Event('open'));
      send(sim.model());
    }, 40);
    return es;
  }
  DemoEventSource.CONNECTING = 0; DemoEventSource.OPEN = 1; DemoEventSource.CLOSED = 2;
  window.EventSource = DemoEventSource;
})();
