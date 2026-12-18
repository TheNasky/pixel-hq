// MCP server (Streamable HTTP, stateless) on localhost. The Cloudflare tunnel exposes it.
// URL: /mcp/<secret>  (optionally /mcp/<secret>/<account-label> to tag one Claude account)
const http = require('http');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { z } = require('zod');
const { KINDS, IMPORTANCE, SIZES } = require('./store');

// Who the sessions are working for: the name set in config.json ("userName"), else "the user".
// Nothing personal is written in the code.
const instructions = (u) => `This is ${u}'s desktop notification app. Every call shows up on their PC (toast with sound + feed).
Use it to keep important work moving and make sure ${u} never loses track of anything:
- post_update whenever you start real work ("working"), need their answer ("waiting"), need them to look at images/videos ("feedback"), have a one-line question ("quick"), are blocked ("stuck"), or finish ("done").
- detail = a brief description of the issue / what you need from them, so they can tell what it is from the card alone.
- Give each piece of work a stable key (e.g. "login-redirect-fix") and reuse it, so updates replace the old item instead of piling up.
- Always pass project (the project or repo name) and model (the model you run on).
- Always pass link: the claude.ai URL of your own conversation/thread (e.g. https://claude.ai/code/project/<id>?thread=<id>, https://claude.ai/chat/<id>, https://claude.ai/code/session_<id>).
- Keep every item accurate: the moment something is answered or changes, update or close its item (title and detail must say what is needed NOW). Stale items produce wrong popups.
- Call user_active every time ${u} sends you a message, AFTER updating/closing your own items for what they just answered, and pass your item key and thread URL. Any open CRITICAL item elsewhere then reminds them on every message until it's answered, so mark only true top priorities critical and close them the moment they're answered.
- Only critical items repeat; everything else pops up once when posted or changed.
- Close items with close_item when they no longer need ${u}. They answer in Claude, not in the app.
- list_items shows what is open (and what they snoozed / acknowledged).`;

function textResult(obj) {
  return { content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 1) }] };
}

function brief(i) {
  return { key: i.key || i.id, project: i.project, account: i.account, title: i.title, kind: i.kind, importance: i.importance, size: i.size, model: i.model, status: i.status,
    waiting_min: i.needSince ? Math.round((Date.now() - i.needSince) / 60000) : null, reminders_sent: i.pings || 0,
    user_acknowledged: !!i.ackAt, snoozed: i.snoozeUntil > Date.now(), dismissed_by_user: !!i.dismissedByUser };
}

function buildServer(ctx, label) {
  const { store, reminders, notify } = ctx;
  const u = (ctx.userName && ctx.userName()) || 'the user';
  const server = new McpServer({ name: 'pixel-hq', version: '0.1.0' }, { instructions: instructions(u) });

  server.registerTool('post_update', {
    title: 'Post or update an item',
    description: `Create or update a tracked item and notify ${u} on their PC. Same project + key updates the existing item. kind: waiting (needs their answer), feedback (needs them to look at pictures/videos), quick (quick answer), stuck (blocked), working (in progress), done, info (plain message).`,
    inputSchema: {
      project: z.string().describe('Project or repo name, e.g. "My Game"'),
      title: z.string().describe('Short, specific: what it is, in their words'),
      kind: z.enum(KINDS),
      key: z.string().optional().describe('Stable id for this piece of work; reuse it for updates'),
      detail: z.string().optional().describe('One or two lines: what you need from them or what changed'),
      importance: z.enum(IMPORTANCE).optional().describe('critical = top priority, default normal'),
      size: z.enum(SIZES).optional().describe('How big the work/ask is'),
      model: z.string().optional().describe('Model you run on, e.g. "Opus 5.5"'),
      account: z.string().optional().describe('Which Claude account, if known'),
      link: z.string().optional().describe('claude.ai URL of your own thread (opens in Claude Desktop when they click), or a PR/page URL'),
      silent: z.boolean().optional().describe('true = feed only, no toast (for minor progress)'),
    },
  }, async (args) => {
    const { item, created, changed } = store.upsert({ ...args, account: args.account || label || '' });
    const shouldToast = !args.silent && (created || changed.includes('kind') || changed.includes('importance') || changed.includes('title') || changed.includes('detail'));
    if (shouldToast) notify(item, { reason: created ? 'new' : 'update' });
    const others = store.openNeedsMe().filter(i => i !== item).map(brief);
    return textResult({ ok: true, item: brief(item), other_open_items_needing_user: others });
  });

  server.registerTool('close_item', {
    title: 'Close an item',
    description: `Mark an item done / no longer needing ${u}. Shows a small "done" toast unless silent.`,
    inputSchema: { project: z.string(), key: z.string(), note: z.string().optional(), silent: z.boolean().optional() },
  }, async ({ project, key, note, silent }) => {
    const item = store.close(project, key, note);
    if (!item) return textResult({ ok: false, error: 'no such item in that project' });
    if (!silent) notify(item, { reason: 'done' });
    return textResult({ ok: true, item: brief(item) });
  });

  server.registerTool('list_items', {
    title: 'List items',
    description: `List tracked items (open by default). Shows whether ${u} acknowledged, snoozed or dismissed them.`,
    inputSchema: { project: z.string().optional(), include_closed: z.boolean().optional() },
  }, async ({ project, include_closed }) => textResult(store.list({ project, includeClosed: include_closed }).slice(0, 200).map(brief)));

  server.registerTool('user_active', {
    title: `${u} is active`,
    description: `Call each time ${u} sends you a message, AFTER updating or closing your own items for what they just answered. Pass key (your own item key, if you have one) and thread (your thread URL) so your own item is not counted. If any CRITICAL item that needs them is still open elsewhere, their PC shows a red "You still haven't answered" reminder right away, every time. Returns what is waiting so you can mention it too.`,
    inputSchema: {
      project: z.string().optional(),
      key: z.string().optional().describe('Key of your own item for the thread they are answering'),
      thread: z.string().optional().describe('claude.ai URL of the thread they are answering'),
      about: z.string().optional().describe('What they are working on right now'),
    },
  }, async ({ project, key, thread, about }) => {
    const r = reminders.userActive({ project, key, thread, about });
    return textResult({ ...r, critical_unanswered: reminders.unanswered({ project, key, thread }).map(brief), important_waiting: store.openNeedsMe().filter(i => i.kind === 'stuck' || ['high', 'critical'].includes(i.importance)).map(brief) });
  });

  return server;
}

function startHttp(ctx, { port, secret, secrets }) {
  // Every secret ever handed out stays valid, so a connector URL never breaks.
  const valid = new Set([secret, ...(secrets || [])].filter(Boolean));
  const srv = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
    const m = url.pathname.match(/^\/mcp\/([^/]+)(?:\/([^/]+))?\/?$/);
    if (!m || !valid.has(m[1])) { ctx.log?.(`404 ${req.method} ${url.pathname.replace(/\/mcp\/([^/]{4})[^/]*/, '/mcp/$1…')}`); res.writeHead(404); return res.end(); }
    const label = m[2] ? decodeURIComponent(m[2]) : '';
    if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); return res.end(); }
    let body = '';
    for await (const c of req) { body += c; if (body.length > 1e6) { res.writeHead(413); return res.end(); } }
    let parsed;
    try { parsed = JSON.parse(body); } catch { res.writeHead(400); return res.end('bad json'); }
    const server = buildServer(ctx, label);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); server.close(); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, parsed);
    } catch (e) {
      ctx.log?.('mcp error ' + e.stack);
      if (!res.headersSent) { res.writeHead(500); res.end(); }
    }
  });
  return new Promise((resolve, reject) => {
    srv.once('error', reject);
    srv.listen(port, '127.0.0.1', () => resolve(srv));
  });
}

module.exports = { startHttp };
