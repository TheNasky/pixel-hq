// Prints the office model once: `node src/office/cli.js [--all] [--json] [--data <folder>]`. For
// checking states, ranks and who sits where by hand. Without --data nothing is read or written
// besides the Claude app's own files; with it, that folder's office.json is used (and saved).
const path = require('path');
const { OfficeEngine } = require('./engine');

const all = process.argv.includes('--all');
const di = process.argv.indexOf('--data');
const dataDir = di > 0 ? path.resolve(process.argv[di + 1]) : undefined;
const t0 = Date.now();
const eng = new OfficeEngine({ dataDir });
if (dataDir) eng.mergeCfg();
const m = eng.build(Date.now());
const ms = Date.now() - t0;
if (process.argv.includes('--json')) { console.log(JSON.stringify(m, null, 1)); process.exit(0); }

const ICON = { question: '?', stuck: 'X', review: '!', working: '~', done: 'v', cafeteria: 'c', alumni: '.', gone: '-' };
const who = (w) => (w.person ? `${w.person.name}${w.person.former ? '*' : ''}` : '-').slice(0, 12).padEnd(12);
const rank = (r) => (r ? `${r.label}${r.robot ? ' bot' : ''}${r.vip ? ' VIP' : ''}` : '').padEnd(16);
for (const a of m.accounts) {
  console.log(`\n=== ${a.label}  ${JSON.stringify(a.counts)}`);
  for (const f of a.projects) {
    if (!all && !f.active) continue;
    console.log(`  [${f.id}] ${f.name}  active=${f.active} ${JSON.stringify(f.counts)}${f.boss ? ` PM=${f.boss.person ? f.boss.person.name : '?'} (${f.boss.coordinatorId.slice(-6)})` : ''}${f.hiring ? ` hiring=${f.hiring.name}` : ''}`);
    for (const w of f.workers) {
      if (!all && ['alumni', 'gone'].includes(w.state)) continue;
      console.log(`    ${ICON[w.state] || '?'} ${w.state.padEnd(9)} ${w.id.slice(6, 14)} ${rank(w.rank)} ${who(w)} ${(w.title || '').slice(0, 40).padEnd(40)} ${w.why.replace(/\s+/g, ' ').slice(0, 60)}`);
    }
  }
}
console.log(`\nbuilt in ${ms} ms; health: ${JSON.stringify(m.health)}`);
