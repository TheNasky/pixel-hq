// The cast: everyone who can work in the office. 168 base personas are generated here from a fixed
// seed (the same on every PC and in every version), and each office adds its own over time: people
// carried over from older versions, and new hires made when nobody of the right rank was free.
// Sessions are bound to personas in people.js; this file knows who the personas are, what they are
// like, and where they have worked. Personas come back for new jobs, so the office feels staffed by
// the same people.
//
// For the art (ui/office/js/chibi.js): genes = { skin, hair, style, extra, acc, eyes, top, kind } are
// indexes into chibi.js's arrays (style 0-19, hair 0-15, extra 0-3 with 3 = round glasses), plus
//   age   0 young adult, 1 middle-aged, 2 older (grey hair)
//   beard 0 none, 1 stubble, 2 short beard, 3 full beard or moustache
//   build 0 average, 1 slim, 2 broad
// People carried over from the version without a cast have none of age, beard or build (their genes
// stay exactly as they were), so their sprites stay pixel-identical.
// person.seed: the id the rest of the look (pants, shoes, mug, idle habits) can be seeded from, so a
// persona looks the same at every desk. People carried over keep the session id they were drawn from.
//
// FROZEN: the base cast must not change between versions (offices store persona ids). Never reorder
// or edit HUMANS, ROBOTS, the bio lists or the tier slots; add new names to the SPARE lists only.
'use strict';

const MODELS = ['opus', 'fable', 'sonnet', 'haiku'];
const BANDS = ['junior', 'staff', 'senior', 'expert'];
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const QUIRKS = ['coffee', 'arcade', 'pingpong', 'read', 'chat', 'nap', 'snack', 'phone'];
const MODEL_LABEL = { opus: 'Opus', fable: 'Fable', sonnet: 'Sonnet', haiku: 'Haiku', other: 'Claude' };
const HOLD_MS = 15 * 60000; // a hire made in HQ waits this long for its thread

// ---------- deterministic randomness and genes (shared with people.js) ----------
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed || 1; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Gene ranges: indexes into the arrays in ui/office/js/chibi.js (append-only there).
const GENES = { hair: 16, style: 20, extra: 4, acc: 8, eyes: 5, top: 14, kind: 5, age: 3, beard: 4, build: 3 };
const WIDE_GENES = ['age', 'beard', 'build']; // only on cast members generated here (see above)
const SKIN_COUNT = 6;
// How common each skin tone is (lightest to darkest), for the base cast and every new hire.
const DEFAULT_SKIN_WEIGHTS = [3, 4, 4, 1, 1, 1];

function weightedSkin(r, weights) {
  const w = Array.from({ length: SKIN_COUNT }, (_, i) => Math.max(0, Number(weights && weights[i]) || 0));
  const sum = w.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return Math.floor(r() * SKIN_COUNT);
  let x = r() * sum;
  for (let i = 0; i < SKIN_COUNT; i++) { x -= w[i]; if (x < 0) return i; }
  return SKIN_COUNT - 1;
}

// ---------- rank: what a session is, from its record ----------
function modelOf(s) { const m = /(opus|fable|sonnet|haiku)/i.exec(String(s || '')); return m ? m[1].toLowerCase() : 'other'; }
function bandOf(model, effort) {
  if (model === 'sonnet' || model === 'haiku' || effort === 'low') return 'junior';
  if (effort === 'high') return 'senior';
  if (effort === 'xhigh' || effort === 'max') return 'expert';
  return 'staff';
}
// rec: a slim session record (sources.js). vip is completed by the engine once the persona is known.
function rankOf(rec) {
  const model = modelOf(rec && rec.model);
  const effort = EFFORTS.includes(rec && rec.effort) ? rec.effort : 'medium';
  const starred = !!(rec && rec.isStarred);
  return { model, effort, band: bandOf(model, effort), robot: !!(rec && rec.ultracode), vip: starred, starred, label: `${MODEL_LABEL[model]} · ${effort}` };
}
// The coordinator runs on claude.ai: its model is not written anywhere on this PC.
function pmRank() { return { model: 'other', effort: 'medium', band: 'staff', robot: false, vip: false, starred: false, label: 'Coordinator' }; }

function tierOfRank(rank) { const t = { model: rank.model, band: rank.band }; if (rank.robot) t.robot = true; return t; }
// A persona fits a session when band, robot-ness and model agree (an unknown model fits any model).
function tierMatches(t, want) {
  return !!t && t.band === want.band && !!t.robot === !!want.robot && (want.model === 'other' || t.model === want.model);
}
function tierLabel(t) { return t ? `${MODEL_LABEL[t.model] || 'Claude'} · ${t.band}${t.robot ? ' · robot' : ''}` : ''; }
function cleanTier(t) {
  if (!t || typeof t !== 'object' || !MODELS.includes(t.model) || !BANDS.includes(t.band)) return null;
  const out = { model: t.model, band: t.model === 'sonnet' || t.model === 'haiku' ? 'junior' : t.band };
  if (t.robot) out.robot = true;
  return out;
}

// ---------- the base cast ----------
// name + m/f/n (only used to keep beards off names usually given to women). ASCII only: the in-scene
// pixel font has no accents.
const HUMANS = `Diego m, Lucia f, Kenji m, Santiago m, Amara f, Florencia f, Joaquin m, Freya f, Camila f, Arjun m,
Tomas m, Martina f, Kofi m, Valeria f, Lautaro m, Giulia f, Facundo m, Mei f, Renata f, Lars m, Agustin m, Ximena f,
Priya f, Nicolas m, Micaela f, Declan m, Julieta f, Ignacio m, Yuki f, Catalina f, Gonzalo m, Ingrid f, Rodrigo m,
Constanza f, Tariq m, Delfina f, Federico m, Aiko f, Paula f, Sebastian m, Chidi m, Milagros f, Alejandro m, Siobhan f,
Andres m, Pilar f, Rohan m, Itziar f, Pablo m, Astrid f, Ramiro m, Soledad f, Hiro m, Carmen f, Emiliano m, Noor f,
Dolores f, Bautista m, Margot f, Felipe m, Fernanda f, Thabo m, Gabriela f, Gaspar m, Seoyeon f, Isabel f, Hernan m,
Karim m, Lorena f, Ezequiel m, Chiara f, Mariana f, Leandro m, Nikolai m, Paloma f, Octavio m, Kavya f, Rosario f,
Esteban m, Zofia f, Tamara f, Horacio m, Wei m, Yamila f, Javier m, Niamh f, Alma f, Luciano m, Tunde m, Candela f,
Mariano m, Anya f, Emilia f, Nahuel m, Amelie f, Guadalupe f, Ruben m, Selin f, Josefina f, Ulises m, Soren m,
Malena f, Vicente m, Ngozi f, Abril f, Camilo m, Eleni f, Belen f, Dario m, Minjun m, Celeste f, Gael m, Maeve f,
Jazmin f, Lisandro m, Yasmin f, Matias m, Greta f, Ramon m, Petra f, Tadeo m, Callum m, Larissa f, Dante m,
Ananya f, Emilio m, Zola f, Franco m, Jakub m, Hector m, Isla f, Lorenzo m, Amira f, Renzo m, Bjorn m, Ciro m,
Nia f, Elias m, Luca m, Joao m, Bianca f, Iara f, Pierre m, Caio m, Emre m, Lena f, Marco m, Dmitri m, Deniz n,
Jonas m, Rory m, Enzo m, Luc m, Emil m, Otto m, Nikos m, Leonor f, Marcelo m`;
// The robots: sessions with ultracode on.
const ROBOTS = 'Tuerca, Chispa, Tornillo, Voltio, Circuito, Bujia, Piston, Diodo, Resorte, Turbina';
// Names for new hires once the base cast is busy (append only).
const SPARE = `Alonso m, Ana f, Bruno m, Beatriz f, Fabricio m, Elena f, Ivan m, Juana f, Jorge m, Natalia f, Marcos m,
Olivia f, Nestor m, Sara f, Oscar m, Ursula f, Pedro m, Vera f, Raul m, Zoe f, Sergio m, Daniela f, Victor m, Frida f,
Walter m, Ines f, Ariel n, Lola f, Gerardo m, Luz f, Ismael m, Noelia f, Jeronimo m, Oriana f, Leonel m, Pia f,
Lucio m, Regina f, Mauro m, Trinidad f, Moises m, Victoria f, Omar m, Antonella f, Pascual m, Carla f, Rocco m,
Clara f, Tobias m, Elisa f, Uriel m, Estela f, Abel m, Eugenia f, Adrian m, Graciela f, Anibal m, Iris f, Bernardo m,
Karina f, Cristian m, Lourdes f, Damian m, Marisol f, Eduardo m, Mercedes f, Ernesto m, Nadia f, Fausto m, Perla f,
Genaro m, Rosa f, Guido m, Silvina f, Maximo m, Tatiana f, Norberto m, Violeta f, Orlando m, Ailen f, Salvador m,
Brisa f, Hugo m, Celia f, Xavi m, Dalia f, Iker m, Esperanza f, Hazel f, Klaus m, Idris m, Jiwoo n, Ravi m, Leila f,
Malik m, Imani f, Femi m, Ayana f, Sigrid f, Nils m, Felix m, Marlene f, Louis m, Camille n, Chloe f, Paolo m,
Francesca f, Fionn m, Aoife f, Ivy f, Wren n, Hamish m, Mila f, Katya f, Oksana f, Bogdan m, Marek m, Andrei m,
Ioana f, Elif f, Ayla f, Yannis m, Daphne f, Tane m, Aroha f, Moana f, Leilani f, Malia f, Sione m, Hana f, Ezra m,
Talia f, Noa n, Avi m, Miriam f, Jasper m, Milo m, Juno n, Quinn n, Rhea f, Basil m, Otis m, Mabel f, Rufus m,
Edie f, Tessa f, Vinicius m, Leticia f, Bruna f, Murilo m, Raoni m, Gabriel m, Kai n, Gisela f, Ivana f, Liliana f,
Maite f, Nerea f, Rebeca f, Romina f, Sabrina f, Teresa f, Yanina f, Ainhoa f, Lucila f, Morena f, Aitana f`;
const SPARE_ROBOTS = 'Pila, Cable, Engrane, Fusible, Manivela, Bobina, Palanca, Perno, Rotor, Sensor, Bateria, Antena, Chip, Servo, Dinamo';

// Names to keep out of the office (none built in; the cast below is checked against it).
const BANNED = null;
const parseNames = (s) => s.split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [name, g] = x.split(/\s+/); return { name, g: g || 'n' }; });

// Bios: a background and a habit for grown-ups, whole lines for juniors and robots.
const BG = ['Ex-barista.', 'Former magician.', 'Raised by librarians.', 'Retired DJ.', 'Ex-tango teacher.',
  'Two-time chess club champion.', 'Former goalkeeper.', 'Self-taught on a borrowed laptop.', 'Ex-sommelier.',
  'Grew up above a bakery.', 'Former radio host.', 'Ex-park ranger.', 'Recovering perfectionist.', 'Former street mime.',
  'Studied philosophy, regrets nothing.', 'Ex-air traffic controller.', 'Former theatre stagehand.',
  'Once built a robot out of a toaster.', 'Ex-food truck owner.', 'Former competitive yo-yo player.', 'Ex-lighthouse keeper.',
  'Former wedding photographer.', 'Grew up in a circus.', 'Ex-postal worker.', 'Former physics teacher.',
  'Ex-football commentator.', 'Former crossword setter.', 'Ex-museum guard.', 'Reformed spreadsheet wizard.',
  'Former sailor.', 'Ex-pastry chef.', 'Former cumbia band drummer.', 'Ex-bookshop owner.', 'Former call-centre legend.',
  'Ex-ski instructor.', 'Former archaeologist.', 'Certified mate sommelier.', 'Former escape-room designer.',
  'Ex-taxi driver who knows every shortcut.', 'Former opera understudy.', 'Ex-beekeeper.', 'Former puppeteer.',
  'Ex-locksmith.', 'Former tour guide.', 'Ex-carpenter.', 'Former speedcuber.', 'Ex-gardener.', 'Former stand-up comic.',
  'Ex-cartographer.', 'Former lifeguard.', 'Ex-florist.', 'Former sports journalist.', 'Ex-watchmaker.',
  'Former choir soloist.', 'Ex-video store clerk.', 'Former zookeeper.', 'Ex-asado grill master.', 'Former telenovela extra.',
  'Ex-bike messenger.', 'Former quiz show champion.', 'Ex-astronomy club president.', 'Speaks four languages, debugs in a fifth.',
  'Ex-gym teacher.', 'Former weather presenter.', 'Ex-luthier.', 'Former tarot reader, now does estimates.',
  'Ex-ice cream scooper.', 'Former marathon runner.', 'Ex-origami teacher.', 'Former film projectionist.'];
const HABIT = ['Refactors when nervous.', 'Names branches after tango songs.', 'Writes tests before breakfast.',
  'Talks to the rubber duck. The duck talks back.', 'Keeps a mate gourd on the desk at all times.', 'Hums while debugging.',
  'Never closes a browser tab.', 'Comments every line, including this one.', 'Brings empanadas on Fridays.',
  'Measures time in coffees.', 'Swears the bug was there before.', 'Alphabetises the snack drawer.',
  'Reads error messages out loud, dramatically.', 'Has strong opinions about tabs.', 'Deletes more code than they write.',
  'Draws diagrams on napkins.', 'Uses dark mode in real life.', 'Celebrates green builds with a little dance.',
  'Keeps a cactus named Kubernetes.', "Fixes typos in other people's commits.", 'Answers questions with questions.',
  "Says 'quick fix' and means a week.", "Can't resist a good regex.", 'Labels everything in the fridge.',
  'Writes commit messages as haiku.', 'Hoards sticky notes.', 'Knows every keyboard shortcut.', "Takes naps that are 'thinking'.",
  'Argues about the best alfajor.', 'Plays cumbia at exactly 4 pm.', 'Leaves every desk cleaner than they found it.',
  'Counts lines of code like sheep.', 'Wears headphones with nothing playing.', 'Narrates their own code reviews.',
  'Treats every bug as a mystery novel.', 'Writes the docs nobody else will.', 'Collects mechanical keyboards.',
  "Remembers everyone's birthday.", 'Cannot leave a TODO alone.', 'Speaks fluent stack trace.',
  'Brings dulce de leche to every meeting.', 'Renames variables for fun.', 'Owns seven identical hoodies.',
  'Laughs at their own logs.', "Says 'works on my machine' with a straight face.", 'Always has a spare charger.',
  'Sorts the bookshelf by colour.', 'Turns every standup into a story.', 'Benchmarks the coffee machine.',
  'Keeps a diary of solved bugs.', 'Pairs well with anyone.', 'Saves everything twice.', "Tidies other people's imports.",
  'Waters the plants nobody owns.', 'Prefers spreadsheets to people, politely.', "Uses 'vamos' as a status update.",
  'Reviews pull requests in record time.', "Can fix the printer. Won't say how.", 'Writes a README for everything, even lunch.',
  'Hates meetings, loves the meeting snacks.', 'Keeps receipts. All of them.', 'Answers messages in under four seconds.',
  'Collects stickers for a laptop that is already full.', 'Has a playlist for every kind of bug.', 'Thinks in flowcharts.',
  'Never merges on a Friday.', 'Merges on Fridays, on purpose.', 'Drinks tea, fiercely.', 'Draws tiny cats in the margins.',
  'Keeps a spare umbrella for whoever forgot theirs.'];
const JUNIOR_BIO = ["Summer intern. Asks 'why' forty times an hour.", 'First week here. Already has a favourite chair.',
  'Learns fast, snacks faster.', 'Brought a lunchbox with their name on it.', 'Thinks git is a magic spell. Is not wrong.',
  "Draws the architecture in crayon. It's accurate.", 'Fastest typist on the floor, mostly vowels.',
  'Wants to be a senior by Tuesday.', 'Keeps a sticker chart of fixed bugs.', 'Asks to push the big red button. Every day.',
  'Small hoodie, big ideas.', 'Napped through onboarding. Still nailed it.', 'Has a pet goldfish named Merge.',
  'Reads the manual. All of it. Twice.', "Says 'easy' before reading the ticket.", 'Brought cookies on day one. Instantly beloved.',
  "Copies the seniors' keyboard shortcuts.", 'Tests everything by pressing it really hard.', 'Already knows where the good snacks are.',
  'Speedruns small tickets.', 'Asks the coffee machine for advice.', 'Writes TODOs in glitter pen.',
  'Thinks every bug is a secret level.', 'Follows the robots around taking notes.', 'Raises a hand before speaking in chat.',
  'Collects every free pen in the building.', 'Quiet, curious, quietly curious.', 'Brought cat-ear hoodies for everyone.'];
const ROBOT_BIO = ['Runs on ultracode and optimism.', "Beeps once for yes, twice for 'add a test'.", "Has never slept. Doesn't plan to.",
  'Calculates the odds of a merge conflict for fun.', 'Polite to a fault. Logs every fault, too.',
  'Came for the compute, stayed for the coworkers.', 'Dreams in hexadecimal.', 'Writes the printer little love letters.',
  'Learned humour from the error logs.', "Refuses to say 'I'll be back'. Comes back anyway.",
  'Recharges next to the coffee machine, out of solidarity.', 'Laughs in binary.'];

// Tier slots, by real use: most threads are Opus at medium effort.
const HUMAN_SLOTS = [
  ...rep({ model: 'sonnet', band: 'junior' }, 11), ...rep({ model: 'haiku', band: 'junior' }, 6), ...rep({ model: 'opus', band: 'junior' }, 6), ...rep({ model: 'fable', band: 'junior' }, 2),
  ...rep({ model: 'opus', band: 'staff' }, 78), ...rep({ model: 'fable', band: 'staff' }, 10),
  ...rep({ model: 'opus', band: 'senior' }, 16), ...rep({ model: 'fable', band: 'senior' }, 6),
  ...rep({ model: 'opus', band: 'expert' }, 15), ...rep({ model: 'fable', band: 'expert' }, 8),
];
const ROBOT_SLOTS = [...rep({ model: 'opus', band: 'staff', robot: true }, 5), ...rep({ model: 'opus', band: 'senior', robot: true }, 2), ...rep({ model: 'opus', band: 'expert', robot: true }, 2), { model: 'fable', band: 'staff', robot: true }];
function rep(x, n) { return Array.from({ length: n }, () => ({ ...x })); }
function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function genesFor(r, tier, g, skinWeights) {
  const roll = r();
  const genes = {
    skin: weightedSkin(r, skinWeights),
    hair: Math.floor(r() * GENES.hair), style: Math.floor(r() * GENES.style),
    // glasses, round glasses, headphones
    extra: roll < 0.13 ? 1 : roll < 0.23 ? 3 : roll < 0.33 ? 2 : 0, acc: Math.floor(r() * GENES.acc), eyes: Math.floor(r() * GENES.eyes),
    top: Math.floor(r() * GENES.top), kind: Math.floor(r() * GENES.kind),
  };
  const kid = tier.band === 'junior', old = tier.band === 'senior' || tier.band === 'expert';
  const a = r(), b = r(), c = r();
  genes.age = kid ? 0 : old ? (a < 0.4 ? 0 : a < 0.75 ? 1 : 2) : (a < 0.62 ? 0 : a < 0.88 ? 1 : 2);
  genes.beard = kid || g !== 'm' ? 0 : b < 0.5 ? 0 : b < 0.7 ? 1 : b < 0.85 ? 2 : 3;
  genes.build = kid ? 0 : c < 0.6 ? 0 : c < 0.8 ? 1 : 2;
  return genes;
}

function buildBase() {
  const humans = parseNames(HUMANS), robots = parseNames(ROBOTS);
  const slots = shuffle(HUMAN_SLOTS, rng(hash('cast:tiers:v1')));
  if (humans.length !== slots.length || robots.length !== ROBOT_SLOTS.length) throw new Error('cast: names and tier slots differ');
  const list = [...humans.map((h, i) => ({ ...h, tier: slots[i] })), ...robots.map((h, i) => ({ ...h, g: 'n', tier: ROBOT_SLOTS[i] }))];
  const juniorBios = shuffle(JUNIOR_BIO, rng(hash('cast:junior:v1'))), robotBios = shuffle(ROBOT_BIO, rng(hash('cast:robot:v1')));
  const pairR = rng(hash('cast:bios:v1'));
  const usedBg = new Array(BG.length).fill(0), usedHb = new Array(HABIT.length).fill(0), pairs = new Set();
  let jn = 0, rn = 0;
  return list.map((x, i) => {
    const id = 'p' + String(i + 1).padStart(3, '0');
    const r = rng(hash('cast:' + id));
    const genes = genesFor(r, x.tier, x.g, DEFAULT_SKIN_WEIGHTS);
    const quirk = QUIRKS[Math.floor(r() * QUIRKS.length)];
    let bio;
    if (x.tier.robot) bio = robotBios[rn++ % robotBios.length];
    else if (x.tier.band === 'junior') bio = juniorBios[jn++ % juniorBios.length];
    else {
      // A background and a habit, spreading both lists evenly and never repeating a pair.
      let best = null;
      for (let k = 0; k < 40; k++) {
        const a = Math.floor(pairR() * BG.length), b = Math.floor(pairR() * HABIT.length);
        const s = usedBg[a] + usedHb[b] + (pairs.has(a * 1000 + b) ? 100 : 0);
        if (!best || s < best.s) best = { a, b, s };
      }
      usedBg[best.a]++; usedHb[best.b]++; pairs.add(best.a * 1000 + best.b);
      bio = `${BG[best.a]} ${HABIT[best.b]}`;
    }
    return { id, name: x.name, g: x.g, genes, bio, quirk, tier: x.tier, seed: id };
  });
}

const BASE = buildBase();
const BASE_BY_ID = new Map(BASE.map((p) => [p.id, p]));
const BASE_IDS = BASE.map((p) => p.id);
const SPARE_NAMES = parseNames(SPARE), SPARE_ROBOT_NAMES = parseNames(SPARE_ROBOTS);
{
  const all = [...BASE.map((p) => p.name), ...SPARE_NAMES.map((n) => n.name), ...SPARE_ROBOT_NAMES.map((n) => n.name)];
  const seen = new Set();
  for (const n of all) {
    if (BANNED && BANNED.test(n)) throw new Error('cast: banned name ' + n);
    if (seen.has(n.toLowerCase())) throw new Error('cast: duplicate name ' + n);
    seen.add(n.toLowerCase());
  }
}

// A persona made for this office (a new hire, or someone carried over from an older version).
function makeExtra(id, tier, name, g, skinWeights) {
  const r = rng(hash('extra:' + id));
  const genes = genesFor(r, tier, g, skinWeights);
  const quirk = QUIRKS[Math.floor(r() * QUIRKS.length)];
  const bio = tier.robot ? ROBOT_BIO[Math.floor(r() * ROBOT_BIO.length)]
    : tier.band === 'junior' ? JUNIOR_BIO[Math.floor(r() * JUNIOR_BIO.length)]
      : `${BG[Math.floor(r() * BG.length)]} ${HABIT[Math.floor(r() * HABIT.length)]}`;
  return { name, genes, bio, quirk, tier, seed: id, at: Date.now() };
}

// ---------- the office's own cast data (office.json "cast") ----------
//   edits:   { personaId: { name?, bio?, quirk?, tier?, look?, vip?, genes?, seed?, editedAt } }  your changes win
//   extra:   { personaId: { name, genes, bio, quirk, tier, seed, look?, at } }  personas beyond the base cast
//   history: { personaId: { jobs, since, at, sid, floor, role, freedAt } }      where each has worked
//   holds:   { floorId: { pid, at, brief, tier, usedBy? } }                     hires made in HQ, waiting for their thread
//   reroll:  { at, weights }                                                    skin tones re-rolled by an older build (kept so nobody changes)
function emptyStore() { return { v: 1, edits: {}, extra: {}, history: {}, holds: {}, reroll: null }; }
const EMPTY = emptyStore();

class Cast {
  constructor(cfg) { this.cfg = cfg; this.views = new Map(); this.idList = null; }
  get store() { return this.cfg.cast || EMPTY; }
  ensure() {
    const s = this.cfg.cast;
    if (!s || typeof s !== 'object') { this.cfg.cast = emptyStore(); this.touch(); return this.cfg.cast; }
    for (const k of ['edits', 'extra', 'history', 'holds']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
    return s;
  }
  // Something changed (an edit, a merge from the other copy): views are rebuilt on demand.
  touch() { this.views.clear(); this.idList = null; }
  ids() { if (!this.idList) this.idList = [...BASE_IDS, ...Object.keys(this.store.extra || {}).sort()]; return this.idList; }
  has(pid) { return BASE_BY_ID.has(pid) || !!(this.store.extra && this.store.extra[pid]); }
  hist(pid) { return (this.store.history && this.store.history[pid]) || {}; }

  // Who a persona is now: the generated one with your edits on top.
  view(pid) {
    let v = this.views.get(pid);
    if (v) return v;
    const s = this.store;
    const b = BASE_BY_ID.get(pid) || (s.extra && s.extra[pid]);
    if (!b) return null;
    const e = (s.edits && s.edits[pid]) || {};
    // Someone carried over keeps exactly the genes they had (no age, beard or build: pixel-identical).
    const migrated = !!(e.migrated || b.migrated);
    const genes = migrated ? { ...(e.migrated && e.genes ? e.genes : { ...b.genes, ...(e.genes || {}) }) } : { ...b.genes, ...(e.genes || {}) };
    if (migrated) for (const k of WIDE_GENES) delete genes[k];
    if (s.reroll && s.reroll.at) genes.skin = weightedSkin(rng(hash(`skin:${pid}:${s.reroll.at}`)), s.reroll.weights);
    v = {
      id: pid, name: e.name || b.name, genes, look: 'look' in e ? e.look || null : b.look || null,
      bio: typeof e.bio === 'string' ? e.bio : b.bio || '', quirk: e.quirk || b.quirk || 'coffee', tier: e.tier || b.tier, vip: !!e.vip,
      seed: e.seed || b.seed || pid, base: BASE_BY_ID.has(pid), edited: !!(s.edits && s.edits[pid] && s.edits[pid].byYou),
    };
    this.views.set(pid, v);
    return v;
  }

  // Your edits (Cast editor, thread panel). Returns false for an unknown persona.
  edit(pid, patch, by = 'you') {
    if (!this.has(pid)) return false;
    const s = this.ensure();
    const e = { ...(s.edits[pid] || {}) };
    if (typeof patch.name === 'string' && patch.name.trim()) e.name = patch.name.trim().slice(0, 24);
    if (typeof patch.bio === 'string') e.bio = patch.bio.replace(/\s+/g, ' ').trim().slice(0, 160);
    if (typeof patch.quirk === 'string' && QUIRKS.includes(patch.quirk)) e.quirk = patch.quirk;
    if (patch.tier && typeof patch.tier === 'object') {
      // { model, band } from the Cast editor: a robot stays a robot unless robot is given.
      const cur = this.view(pid).tier || {};
      const t = cleanTier({ ...patch.tier, robot: 'robot' in patch.tier ? !!patch.tier.robot : !!cur.robot });
      if (t) e.tier = t;
    }
    if (patch.look === null) e.look = null; else if (patch.look && typeof patch.look === 'object') e.look = patch.look;
    if (typeof patch.vip === 'boolean') e.vip = patch.vip;
    if (patch.genes && typeof patch.genes === 'object') e.genes = { ...(e.genes || {}), ...patch.genes };
    if (typeof patch.seed === 'string') e.seed = patch.seed;
    if (by === 'you') e.byYou = true;
    e.editedAt = Math.max(Date.now(), (e.editedAt || 0) + 1);
    s.edits[pid] = e;
    this.touch();
    return true;
  }

  // A name nobody in the office has. Same answer on both running copies for the same roster.
  freeName(tier, key) {
    const used = new Set(this.ids().map((pid) => (this.view(pid).name || '').toLowerCase()));
    const pool = tier.robot ? SPARE_ROBOT_NAMES : SPARE_NAMES;
    const start = hash('name:' + key) % pool.length;
    for (let i = 0; i < pool.length; i++) { const n = pool[(start + i) % pool.length]; if (!used.has(n.name.toLowerCase())) return n; }
    const all = tier.robot ? [...parseNames(ROBOTS), ...SPARE_ROBOT_NAMES] : [...BASE.filter((p) => !p.tier.robot).map((p) => ({ name: p.name, g: p.g })), ...SPARE_NAMES];
    for (const suffix of ['II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']) {
      for (let i = 0; i < all.length; i++) { const n = all[(start + i) % all.length]; const name = `${n.name} ${suffix}`; if (!used.has(name.toLowerCase())) return { name, g: n.g }; }
    }
    return { name: 'Agent ' + String(key).slice(-4), g: 'n' };
  }

  // Nobody of this tier is free: the office hires someone new (the roster grows).
  create(tier, key, skinWeights) {
    const s = this.ensure();
    let id;
    for (let i = 0; ; i++) { id = 'x' + hash(`x:${key}:${i}`).toString(36); if (!this.has(id)) break; }
    const n = this.freeName(tier, key);
    s.extra[id] = makeExtra(id, cleanTier(tier) || { model: 'opus', band: 'staff' }, n.name, n.g, skinWeights);
    this.touch();
    return id;
  }

  // Someone carried over from an older version: the base persona of the same name if there is one
  // (so names stay unique), else a persona of their own. Their face, name and look do not change.
  adopt(sid, p, tier, taken) {
    const s = this.ensure();
    const genes = { ...(p.genes || {}) }; // exactly as drawn today (no age, beard or build)
    for (const k of WIDE_GENES) delete genes[k];
    const at = p.at || Date.now();
    const base = BASE.find((b) => b.name.toLowerCase() === String(p.name || '').toLowerCase() && !b.tier.robot);
    let pid;
    if (base && !taken.has(base.id) && !(s.history[base.id] && s.history[base.id].sid)) {
      pid = base.id;
      s.edits[pid] = { ...(s.edits[pid] || {}), genes, tier, seed: sid, ...(p.look ? { look: p.look } : {}), migrated: true, editedAt: Math.min(p.editedAt || at, at) };
    } else {
      for (let i = 0; ; i++) { pid = 'm' + hash(`m:${sid}:${i}`).toString(36); if (!this.has(pid)) break; }
      const x = makeExtra(pid, tier, String(p.name || 'Agent').slice(0, 24), 'n', null);
      s.extra[pid] = { ...x, genes, seed: sid, look: p.look || null, at, migrated: true };
    }
    taken.add(pid);
    this.touch();
    return pid;
  }
}

// The other running copy's cast data, merged into ours (both end up the same).
function mergeCast(cfg, other) {
  if (!other || typeof other !== 'object') return false;
  if (!cfg.cast) { cfg.cast = JSON.parse(JSON.stringify(other)); return true; }
  const m = cfg.cast;
  for (const k of ['edits', 'extra', 'history', 'holds']) if (!m[k] || typeof m[k] !== 'object') m[k] = {};
  let changed = false;
  for (const [pid, e] of Object.entries(other.edits || {})) {
    const x = m.edits[pid];
    if (!x || (e.editedAt || 0) > (x.editedAt || 0)) { m.edits[pid] = e; changed = true; }
  }
  // The first copy to create a persona wins (both pick the same id for the same session).
  for (const [pid, e] of Object.entries(other.extra || {})) {
    const x = m.extra[pid];
    if (!x || (e.at || 0) < (x.at || 0)) { m.extra[pid] = e; changed = true; }
  }
  for (const [pid, h] of Object.entries(other.history || {})) {
    const x = m.history[pid];
    if (!x) { m.history[pid] = { ...h }; changed = true; continue; }
    const before = JSON.stringify(x);
    const newer = (h.at || 0) > (x.at || 0) ? h : x;
    m.history[pid] = {
      ...x, jobs: Math.max(x.jobs || 0, h.jobs || 0), since: Math.min(x.since || Infinity, h.since || Infinity) === Infinity ? undefined : Math.min(x.since || Infinity, h.since || Infinity),
      at: newer.at, sid: newer.sid, floor: newer.floor, role: newer.role, freedAt: Math.max(x.freedAt || 0, h.freedAt || 0) || undefined,
    };
    if (JSON.stringify(m.history[pid]) !== before) changed = true;
  }
  for (const [fid, h] of Object.entries(other.holds || {})) {
    const x = m.holds[fid];
    if (!x || (h.at || 0) > (x.at || 0) || ((h.at || 0) === (x.at || 0) && h.usedBy && !x.usedBy)) { m.holds[fid] = h; changed = true; }
  }
  if (other.reroll && (!m.reroll || (other.reroll.at || 0) > (m.reroll.at || 0))) { m.reroll = other.reroll; changed = true; }
  if (other.migratedAt && !(m.migratedAt <= other.migratedAt)) { m.migratedAt = other.migratedAt; changed = true; }
  return changed;
}

module.exports = {
  BASE, BASE_IDS, Cast, mergeCast, emptyStore, rankOf, pmRank, tierOfRank, tierMatches, tierLabel, cleanTier, modelOf, bandOf,
  hash, rng, weightedSkin, GENES, SKIN_COUNT, DEFAULT_SKIN_WEIGHTS, MODELS, BANDS, EFFORTS, QUIRKS, MODEL_LABEL, HOLD_MS,
};
