// Pixel HQ demo: a made-up game studio that runs with no Claude data at all.
// It produces the same model the office UI reads from /office/state (accounts -> floors -> workers,
// with rank and person on everyone), threads for the side panel, and the Activity log. States move
// on their own: questions, things to review, a stuck one, people finishing, new hires arriving.
// Works in node (require) and in the browser (window.PixelSim). Everything here is fiction.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PixelSim = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------- small helpers ----------
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed || 1; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const base = (p) => String(p).split(/[\\/]/).pop();

  // Same roles as src/office/people.js (they pick the uniform).
  const ROLE_LIST = [
    ['lore', 'Lore keeper'], ['animation', 'Animator'], ['modeling', '3D modeler'], ['level', 'Level designer'], ['art', 'Artist'],
    ['audio', 'Sound designer'], ['tech', 'Tech artist'], ['gameplay', 'Gameplay programmer'], ['ui', 'UI designer'], ['design', 'Game designer'],
    ['qa', 'QA tester'], ['research', 'Researcher'], ['devops', 'Build engineer'], ['producer', 'Producer'], ['engineer', 'Engineer'],
  ].map(([key, label]) => ({ key, label }));
  const ROLE_LABEL = Object.fromEntries(ROLE_LIST.map((r) => [r.key, r.label]));

  // ---------- ranks (see the data contract) ----------
  const MODEL_NAME = { opus: 'Opus', fable: 'Fable', sonnet: 'Sonnet', haiku: 'Haiku', other: 'Other' };
  function bandOf(model, effort) {
    if (model === 'sonnet' || model === 'haiku' || effort === 'low') return 'junior';
    if (effort === 'medium') return 'staff';
    if (effort === 'high') return 'senior';
    return 'expert';
  }
  function rankOf(tier) {
    return { model: tier.model, effort: tier.effort, band: bandOf(tier.model, tier.effort), robot: !!tier.robot, vip: !!tier.vip, label: `${MODEL_NAME[tier.model]} · ${tier.effort}` };
  }

  // ---------- the cast (fictional) ----------
  const NAMES = ['Diego', 'Valeria', 'Camila', 'Mateo', 'Lucia', 'Santiago', 'Sofia', 'Joaquin', 'Martina', 'Tomas', 'Renata', 'Emiliano',
    'Ximena', 'Bruno', 'Paula', 'Facundo', 'Julieta', 'Agustin', 'Florencia', 'Nicolas', 'Catalina', 'Gael', 'Isabella', 'Thiago', 'Antonella',
    'Benjamin', 'Mia', 'Lautaro', 'Abril', 'Ignacio', 'Pilar', 'Rodrigo', 'Daniela', 'Andres', 'Mariana', 'Felipe', 'Carolina', 'Ivan', 'Itziar',
    'Hugo', 'Luciana', 'Maximo', 'Guadalupe', 'Franco', 'Micaela', 'Emilia', 'Sebastian', 'Josefina', 'Marcos', 'Candela', 'Ramiro', 'Victoria',
    'Esteban', 'Aiko', 'Kofi', 'Priya', 'Lars', 'Noor', 'Yuki', 'Amara', 'Omar', 'Ingrid', 'Chen', 'Ravi', 'Freya', 'Malik', 'Elif', 'Tariq',
    'Hana', 'Soren', 'Zara', 'Kenji', 'Leila', 'Mei', 'Arjun', 'Olga', 'Emeka', 'Sven', 'Nadia', 'Pierre', 'Giulia', 'Luca', 'Ana', 'Theo',
    'Wren', 'Ada', 'Jonas', 'Selin'];
  const ROBOT_NAMES = ['Bolt', 'Rivet', 'Servo', 'Gizmo', 'Sprocket', 'Widget', 'Tinker', 'Cog', 'Diode', 'Byte'];
  const BIOS = ['Ex-barista. Refactors when nervous.', 'Writes tests before breakfast.', 'Collects mechanical keyboards. Owns eleven.',
    'Speaks four languages, dreams in regex.', 'Former speedrunner. Finds every shortcut.', 'Draws tiny frogs in the margins of every spec.',
    'Believes every bug has a sad backstory.', 'Keeps a cactus named Merge Conflict.', 'Will benchmark your coffee machine.',
    'Reads patch notes for fun.', 'Learned to code by modding an old RPG.', 'Has strong opinions about tabs. Mostly keeps them quiet.',
    'Ex-sound engineer. Can hear the fan curve.', 'Leaves every file cleaner than found.', 'Knows the build system\'s secret handshake.',
    'Plays bass in a band nobody has heard of.', 'Names variables like poetry.', 'Once fixed a bug by deleting 4,000 lines.',
    'Bakes bread on weekends. Very on brand.', 'Asks "why?" five times, politely.', 'Brings snacks to every standup.',
    'Has a rubber duck for every mood.', 'Retired chess hustler. Thinks ten moves ahead.', 'Sketches UI on napkins, ships it on Friday.',
    'Collects bugs like trading cards.', 'Thinks in shaders, talks in metaphors.', 'Writes commit messages you can read aloud.',
    'Former teacher. Explains things twice, kindly.', 'Keeps a spreadsheet of every playtest laugh.', 'Grew up on handheld consoles.',
    'Says "quick fix" and actually means it.', 'Wants every menu one click shorter.', 'Annotates screenshots with tiny arrows.',
    'Tunes difficulty curves by ear.', 'Has a plant on the desk and a plan for everything.', 'Hums while debugging. Loudly when it works.'];
  const ROBOT_BIOS = ['Runs on ultracode and optimism.', 'Beeps once for yes, twice for "ship it".', 'Has never slept. Has never needed to.',
    'Polishes its chassis between compiles.', 'Counts in hexadecimal to relax.', 'Dreams of electric croissants.'];
  const QUIRKS = ['coffee', 'arcade', 'pingpong', 'read', 'chat', 'nap', 'snack', 'phone'];
  // Gene ranges: indexes into the arrays in ui/office/js/chibi.js.
  const GENES = { skin: 6, hair: 12, style: 11, extra: 3, acc: 8, eyes: 5, top: 14, kind: 5 };

  // ---------- the studio ----------
  const ACCOUNT = { key: 'demo', label: 'Demo studio' };
  const FLOORS = {
    orbit: { id: 'orbit', kind: 'project', name: 'Orbit Bakery', cwd: 'D:\\games\\orbit-bakery', pm: { name: 'Margot', tier: { model: 'opus', effort: 'high', vip: true } } },
    deep: { id: 'deep', kind: 'project', name: 'Deepwater Rangers', cwd: 'D:\\games\\deepwater-rangers', pm: { name: 'Ruben', tier: { model: 'fable', effort: 'high', vip: true } } },
    free: { id: 'freelance', kind: 'freelance', name: 'Freelancers', cwd: 'D:\\games' },
  };
  const tier = (model, effort, extra) => ({ model, effort, ...(extra || {}) });

  // Who is at a desk when the demo opens. `cur` = the checklist item being worked on.
  const DESK = [
    { key: 'dough', floor: 'orbit', role: 'gameplay', tier: tier('opus', 'high'), state: 'working', age: 95, cur: 3,
      title: 'Zero-g dough: proofing that floats',
      brief: 'Dough on the station should rise *and drift*. Make proofing respect each module\'s gravity, keep it deterministic for replays, and add a test that a loaf proofed at 0.2 g lands within 5% of the design curve.',
      plan: ['Read the current proofing code', 'Add gravity to the rise curve', 'Fixed-step update so replays match', 'Drift: dough nudges toward the nearest wall', 'Test: 0.2 g loaf within 5% of the curve', 'Tune with the designer\'s numbers'],
      files: ['scripts/baking/proofing.gd', 'scripts/station/gravity.gd', 'tests/test_proofing.gd', 'data/doughs.tres'],
      greps: ['rise_rate', 'gravity_scale', 'func _physics_process'],
      cmds: [{ d: 'Run the proofing tests', c: 'godot --headless -s addons/gut/gut_cmdln.gd -gtest=res://tests/test_proofing.gd', out: 'Run Summary\n  Tests    12\n  Passing  12\n  Failing  0' }],
      posts: ['On it. Proofing lives in `proofing.gd` and gravity is a per-module resource, so I can read it without a new singleton.', 'The rise curve now scales with gravity (`k * (0.6 + 0.4 * g)`) on a fixed 1/60 step, so replays match. Starting on the drift.'],
      helpers: [{ desc: 'Find every place that reads gravity_scale', type: 'Explore', state: 'done', ago: 40 }, { desc: 'Plot the rise curve at 0, 0.2, 0.5 and 1 g', type: 'general-purpose', state: 'working', ago: 4 }] },
    { key: 'moods', floor: 'orbit', role: 'design', tier: tier('opus', 'medium'), state: 'question', age: 70, cur: 3,
      title: 'Regulars remember your recipes',
      brief: 'Customers who come back should remember what you served them. Design a small memory system: what they remember, for how long, and how it shows on their faces.',
      plan: ['List what a regular can remember', 'Draft the mood rules', 'Prototype in data/customers.tres', 'Decide the forgiveness rule', 'Write it up in the design doc'],
      files: ['docs/design/regulars.md', 'data/customers.tres', 'scripts/customers/memory.gd'],
      greps: ['favorite_recipe', 'mood_'],
      cmds: [{ d: 'Simulate a week of regulars', c: 'godot --headless --script tools/sim_week.gd', out: 'day 1  happy 14  neutral 3  grumpy 0\nday 4  happy 11  neutral 5  grumpy 1\nday 7  happy 15  neutral 2  grumpy 0' }],
      posts: ['Here is the shape I\'d like: each regular remembers their **last 3 orders** and **one favorite**. Moods drift back to neutral over 2 in-game days.'],
      ask: { header: 'Forgiveness', q: 'A regular got a burnt croissant. How many good orders until they forgive it?', options: [
        { label: '1 good order', description: 'Cozy: mistakes fade fast' }, { label: '3 good orders', description: 'It matters, but not for long (recommended)' }, { label: 'Never fully', description: 'They bring it up forever, as a running joke' }] } },
    { key: 'ovens', floor: 'orbit', role: 'art', tier: tier('fable', 'medium'), state: 'review', age: 55, cur: 4,
      title: 'Oven sprites, 4 directions x 3 heat states',
      brief: 'We need the station oven as pixel art: 4 facing directions, and 3 heat states (cold, warm, roaring). Match the kitchen palette.',
      plan: ['Block out the silhouette', 'Front and back views', 'Side views', 'Heat glow, 3 states', 'Pack the sheet and the .tres'],
      files: ['art/ovens.aseprite', 'art/ovens.png', 'art/ovens.tres', 'art/palette.gpl'],
      greps: ['oven_'],
      cmds: [{ d: 'Export the sprite sheet', c: 'aseprite -b art/ovens.aseprite --sheet art/ovens.png --data art/ovens.json', out: 'Exported 12 frames (16x24) to art/ovens.png' }],
      posts: ['Blocking out the oven at 16x24 so it lines up with the counters.'],
      wrap: { recap: 'Oven sprites are in: 4 directions x 3 heat states, 16x24 each, packed into `art/ovens.png` with a matching `.tres`. The glow uses only the palette\'s three warm tones.', ask: 'Want the door-open frames too?' } },
    { key: 'deck', floor: 'orbit', role: 'devops', tier: tier('opus', 'xhigh'), state: 'working', age: 140, cur: 2,
      title: 'Handheld build: fix the launch crash',
      brief: 'The Linux build crashes at launch on handheld PCs but works on desktop Linux. Find out why, fix it, and make CI build that artifact too.',
      plan: ['Reproduce from the crash log', 'Find the cause', 'Fix and rebuild', 'CI: add the linux-x64 export job', 'Verify the artifact boots'],
      files: ['export_presets.cfg', '.github/workflows/build.yml', 'scripts/boot/renderer_probe.gd', 'logs/crash-0412.txt'],
      greps: ['rendering_method', 'vulkan', 'gl_compatibility'],
      cmds: [{ d: 'Export the Linux build', c: 'godot --headless --export-release "Linux" build/linux/orbit-bakery.x86_64', out: 'Export finished: build/linux/orbit-bakery.x86_64 (84.2 MB)' },
        { d: 'Check the crash log', c: 'Get-Content logs/crash-0412.txt -Tail 20', out: 'ERROR: Vulkan: No suitable device found with the required features\n   at: _initialize_device (rendering_device_vulkan.cpp:1923)\nFalling back... failed.' }],
      posts: ['Reproduced: the handheld\'s driver lacks one Vulkan feature we ask for at boot, and the fallback path never runs.', 'Cause found: `rendering_method` is forced in the export preset, so the fallback to compatibility is skipped. Fixing the preset and adding a probe at boot.'],
      prs: [{ number: 128 }] },
    { key: 'sfx', floor: 'orbit', role: 'audio', tier: tier('sonnet', 'medium'), state: 'working', age: 35, cur: 1,
      title: 'Station hum and mixer bell SFX',
      brief: 'Two sounds for the kitchen: a soft station hum loop (seamless, 8 s) and a bright bell when the mixer finishes.',
      plan: ['Find the right hum reference', 'Make the 8 s seamless loop', 'Mixer bell', 'Hook both into the audio bus'],
      files: ['audio/sfx/station_hum.ogg', 'audio/sfx/mixer_bell.ogg', 'scripts/audio/kitchen_bus.gd'],
      greps: ['AudioStreamPlayer', 'bus = "Kitchen"'],
      cmds: [{ d: 'Check the loop point', c: 'ffprobe -hide_banner audio/sfx/station_hum.ogg', out: 'Duration: 00:00:08.00, bitrate: 96 kb/s\nStream #0:0: Audio: vorbis, 48000 Hz, stereo' }],
      posts: ['Starting with the hum: low, warm, and quiet enough to forget it is there.'] },
    { key: 'tut', floor: 'orbit', role: 'qa', tier: tier('haiku', 'medium'), state: 'done', age: 45, cur: 4, parent: 'dough',
      title: 'Playtest: proofing at low gravity',
      brief: 'Play the first three days at 0.2 g and note anything that feels off with the dough.',
      plan: ['Day 1 at 0.2 g', 'Day 2 at 0.2 g', 'Day 3 at 0.2 g', 'Write up the notes'],
      files: ['tests/playtest/day1-3.md', 'logs/playtest-0.2g.txt'],
      greps: ['WARN'],
      cmds: [{ d: 'Run the scripted playtest', c: 'godot --headless --script tools/autoplay.gd -- --days 3 --gravity 0.2', out: 'day 1 ok  day 2 ok  day 3 ok\n2 warnings (see logs/playtest-0.2g.txt)' }],
      posts: ['Three days played at 0.2 g. Two small things, both written up.'],
      wrap: { recap: 'Days 1 to 3 played at 0.2 g. Dough feels right; two small notes: loaves drift through the tray edge once, and the timer bar hides behind the oven glow.', ask: '' } },
    { key: 'saves', floor: 'orbit', role: 'engineer', tier: tier('opus', 'max', { vip: true }), state: 'stuck', age: 120, cur: 2,
      title: 'Save files v3 to v4 without losing pantries',
      brief: 'v4 saves split the pantry into shelves. Migrate v3 saves so nobody loses a single jar, and prove it on the 40 sample saves.',
      plan: ['Map v3 fields to v4', 'Write the migration', 'Run it on the 40 sample saves', 'Round-trip test', 'Ship behind a backup'],
      files: ['scripts/save/migrate_v3_v4.gd', 'scripts/save/schema_v4.gd', 'tests/test_migration.gd', 'tests/saves/'],
      greps: ['pantry', 'schema_version'],
      cmds: [{ d: 'Migrate the sample saves', c: 'godot --headless --script tools/migrate_all.gd -- tests/saves', out: 'migrated 37/40\nFAILED save_19.json: shelf index out of range (pantry has 13 jars, shelf holds 12)', err: true }],
      posts: ['Mapping is done; 37 of 40 sample saves migrate cleanly.'],
      stuckWhy: '4 failed tool calls in a row' },
    { key: 'rust', floor: 'orbit', role: 'engineer', tier: tier('opus', 'xhigh', { robot: true }), state: 'working', age: 60, cur: 2,
      title: 'Port the recipe parser to Rust',
      brief: 'The recipe parser is our hottest GDScript path. Port it to a Rust GDExtension with the same API and the same output on every recipe file.',
      plan: ['Pin down the parser\'s API', 'Rust crate + GDExtension glue', 'Port the grammar', 'Golden test: same output on all 212 recipes', 'Benchmark'],
      files: ['native/recipes/src/lib.rs', 'native/recipes/src/grammar.rs', 'native/recipes/Cargo.toml', 'scripts/recipes/parser.gd'],
      greps: ['func parse_recipe', 'Ingredient'],
      cmds: [{ d: 'Build the extension', c: 'cargo build --release -p recipes', out: '   Compiling recipes v0.1.0 (native/recipes)\n    Finished `release` profile [optimized] target(s) in 18.42s' },
        { d: 'Run the golden test', c: 'cargo test -p recipes golden', out: 'running 1 test\ntest golden_all_recipes ... ok\n\ntest result: ok. 1 passed; 0 failed' }],
      posts: ['API pinned: `parse_recipe(text) -> Dictionary`, same keys, same order. Building the crate now.'],
      helpers: [{ desc: 'Collect all 212 recipe files as golden inputs', type: 'general-purpose', state: 'done', ago: 30 }] },
    { key: 'sonar', floor: 'deep', role: 'tech', tier: tier('fable', 'high'), state: 'working', age: 85, cur: 2,
      title: 'Sonar ping shader with depth falloff',
      brief: 'The sonar ping should sweep out as a ring, light up silhouettes, and fade with depth. It must stay cheap on low-end GPUs.',
      plan: ['Ring sweep in screen space', 'Silhouette highlight', 'Depth falloff', 'Low-end fallback', 'Profile on the min-spec PC'],
      files: ['shaders/sonar_ping.gdshader', 'scripts/player/sonar.gd', 'scenes/fx/sonar.tscn'],
      greps: ['DEPTH_TEXTURE', 'ping_radius'],
      cmds: [{ d: 'Profile the reef scene', c: 'godot --headless --script tools/bench.gd -- scenes/reef.tscn 600', out: 'frames 600  avg 6.8 ms  p99 9.1 ms  (sonar on)' }],
      posts: ['The ring sweep works in screen space, so it costs the same no matter how much is on screen.'],
      helpers: [{ desc: 'Check depth texture support on the compatibility renderer', type: 'Explore', state: 'working', ago: 2 }] },
    { key: 'levi', floor: 'deep', role: 'gameplay', tier: tier('opus', 'high'), state: 'question', age: 50, cur: 2, approval: 'PowerShell',
      title: 'Leviathan boss: phase 2 bite pattern',
      brief: 'Phase 2 of the Leviathan needs a readable bite pattern: a tell, a lunge, a recovery window. Co-op friendly: it should pick a target the others can save.',
      plan: ['Read the phase 1 state machine', 'Tell + lunge + recovery', 'Target picking for co-op', 'Playtest with bots'],
      files: ['scripts/bosses/leviathan.gd', 'scripts/bosses/leviathan_phase2.gd', 'scenes/bosses/leviathan.tscn'],
      greps: ['enum Phase', 'func _pick_target'],
      cmds: [{ d: 'Run the bot playtest', c: 'godot --headless --script tools/bot_fight.gd -- leviathan 20', out: 'fights 20  wins 13  avg 3m41s\nbites dodged 71%  saves by teammates 9' }],
      posts: ['The tell is a 0.6 s jaw shimmer, then a lunge along a straight line, then 1.2 s stuck in the sand: plenty of time for a teammate to harpoon it.'] },
    { key: 'kelp', floor: 'deep', role: 'level', tier: tier('opus', 'medium'), state: 'working', age: 40, cur: 1,
      title: 'Level 4: kelp maze layout',
      brief: 'Lay out the kelp maze for level 4: three routes, one secret, and nowhere a player can get truly lost.',
      plan: ['Block out the three routes', 'Landmarks at each fork', 'The secret route', 'Lighting pass', 'Bot walk-through'],
      files: ['scenes/levels/level4_kelp.tscn', 'scripts/levels/kelp_sway.gd', 'docs/levels/level4.md'],
      greps: ['Landmark', 'spawn_point'],
      cmds: [{ d: 'Walk the routes with a bot', c: 'godot --headless --script tools/walk_routes.gd -- level4', out: 'route A 2m10s  route B 2m48s  route C 1m55s\nlongest time without a landmark in view: 14 s' }],
      posts: ['Three routes blocked out. Each fork gets a landmark you can see from the last one.'] },
    { key: 'dock', floor: 'deep', role: 'lore', tier: tier('opus', 'low'), state: 'working', age: 25, cur: 1,
      title: 'Dockmaster quest dialogue, first pass',
      brief: 'First pass at the Dockmaster\'s three quests. Short lines, a bit grumpy, secretly kind.',
      plan: ['Voice and tone notes', 'Quest 1: lost buoy', 'Quest 2: the night ferry', 'Quest 3: an old friend'],
      files: ['dialogue/dockmaster.yarn', 'docs/lore/dockmaster.md'],
      greps: ['<<set $dock'],
      cmds: [{ d: 'Lint the dialogue', c: 'node tools/yarn-lint.js dialogue/dockmaster.yarn', out: '42 lines, 0 errors, 1 warning (line 17 is over 90 characters)' }],
      posts: ['Tone notes first: he complains about everything except the sea.'] },
    { key: 'net', floor: 'deep', role: 'engineer', tier: tier('fable', 'xhigh', { vip: true }), state: 'review', age: 160, cur: 5,
      title: 'Rollback netcode for harpoon hits',
      brief: 'Harpoon hits disagree between players on high ping. Add rollback for hits only, keep the rest of the sim as is.',
      plan: ['Record inputs per tick', 'Snapshot + restore for hit checks', 'Resimulate on late input', 'Test at 150 ms with 2% loss', 'Clean up and document'],
      files: ['scripts/net/rollback.gd', 'scripts/net/snapshot.gd', 'scripts/weapons/harpoon.gd', 'tests/test_rollback.gd'],
      greps: ['func _on_hit', 'NetworkTick'],
      cmds: [{ d: 'Run the lag test', c: 'godot --headless --script tools/netsim.gd -- --ping 150 --loss 2 --minutes 5', out: 'hits 1,204  disagreements 0  rollbacks 311  worst resim 3 ticks' }],
      posts: ['Rollback only covers hit checks, so the rest of the simulation is untouched.'],
      wrap: { recap: 'Harpoon hits now roll back: 0 disagreements in 5 minutes at 150 ms ping with 2% loss, worst resimulation 3 ticks. Docs are in `docs/net/rollback.md`.', ask: 'Merge it, or try it in a real 4-player session first?' } },
    { key: 'fest', floor: 'free', role: 'research', tier: tier('opus', 'medium'), state: 'working', age: 30, cur: 1,
      title: 'When to show the demo at a game festival',
      brief: 'Research when small studios show demos at online game festivals, and what they wish they had done first.',
      plan: ['Collect postmortems', 'What worked, what didn\'t', 'Wishlist numbers before and after', 'Recommendation'],
      files: ['notes/festival-research.md'],
      greps: ['wishlist'],
      cmds: [{ d: 'Count the sources', c: 'Get-ChildItem notes/sources | Measure-Object', out: 'Count : 18' }],
      posts: [] },
  ];

  // Who might walk in next (a thread that starts while the demo runs).
  const HIRES = [
    { floor: 'orbit', role: 'ui', tier: tier('sonnet', 'medium'), title: 'Hotbar tooltips: show bake times', brief: 'Hovering a recipe in the hotbar should show its bake time and the oven it needs.', plan: ['Find the hotbar code', 'Tooltip with bake time', 'Oven icon', 'Gamepad focus'], files: ['scripts/ui/hotbar.gd', 'scenes/ui/tooltip.tscn'] },
    { floor: 'orbit', role: 'gameplay', tier: tier('opus', 'medium'), title: 'Fix: croissants clip through trays', brief: 'Croissants sometimes fall through trays when the station turns. Fix it.', plan: ['Reproduce', 'Find the cause', 'Fix', 'Regression test'], files: ['scripts/baking/tray.gd', 'tests/test_tray.gd'] },
    { floor: 'deep', role: 'tech', tier: tier('fable', 'high'), title: 'God rays through the surface', brief: 'Soft light shafts from the surface in shallow levels, off on low settings.', plan: ['Prototype the shafts', 'Fade with depth', 'Low-settings switch', 'Profile'], files: ['shaders/god_rays.gdshader', 'scripts/env/surface_light.gd'] },
    { floor: 'deep', role: 'animation', tier: tier('opus', 'high'), title: 'Diver rig: flipper kick cycle', brief: 'A proper flipper kick for the diver: slow cruise and a fast burst.', plan: ['Cruise cycle', 'Burst cycle', 'Blend between them', 'Check in game'], files: ['art/diver/diver_rig.blend', 'scripts/player/diver_anim.gd'] },
    { floor: 'orbit', role: 'design', tier: tier('haiku', 'medium'), title: 'Achievements, first list', brief: 'Draft 20 achievements that reward cozy play, not grinding.', plan: ['Brainstorm 40', 'Cut to 20', 'Write the copy'], files: ['docs/design/achievements.md'] },
    { floor: 'deep', role: 'gameplay', tier: tier('fable', 'medium'), title: 'More eels in chapter 2', brief: 'Chapter 2 feels empty. Add eel waves that pressure the group without walling it.', plan: ['Read the spawner', 'Eel wave table', 'Tune with bots'], files: ['scripts/spawn/wave_spawner.gd', 'data/waves_ch2.tres'] },
    { floor: 'orbit', role: 'lore', tier: tier('opus', 'low'), title: 'Translate the menus to Spanish', brief: 'Spanish for every menu string. Keep it warm and short.', plan: ['Extract strings', 'Translate', 'Check what overflows'], files: ['i18n/menus.es.po', 'i18n/menus.pot'] },
    { floor: 'deep', role: 'tech', tier: tier('opus', 'xhigh'), title: 'Perf: 60 fps on the reef level', brief: 'The reef drops to 45 fps on min spec. Find the cost and get it to a steady 60.', plan: ['Profile', 'Find the top 3 costs', 'Fix them', 'Re-profile'], files: ['scenes/levels/reef.tscn', 'scripts/env/fish_school.gd'] },
    { floor: 'free', role: 'art', tier: tier('sonnet', 'medium'), title: 'Press kit screenshots', brief: 'Eight clean screenshots for the press kit, no UI, 16:9.', plan: ['Pick the eight moments', 'Capture', 'Crop and export'], files: ['press/screens/', 'tools/capture.gd'] },
    { floor: 'orbit', role: 'devops', tier: tier('opus', 'medium'), title: 'Merge the save-slot UI branch', brief: 'Rebase the save-slot UI branch on main and get CI green.', plan: ['Rebase', 'Fix conflicts', 'CI green'], files: ['.github/workflows/build.yml', 'scenes/ui/save_slots.tscn'] },
    { floor: 'deep', role: 'modeling', tier: tier('opus', 'high', { robot: true }), title: 'Collision meshes for 40 reef props', brief: 'Generate simple collision shapes for the 40 reef props and check none of them trap the diver.', plan: ['List the props', 'Generate the shapes', 'Trap test with bots'], files: ['art/reef/props/', 'tools/gen_collision.gd'] },
    { floor: 'orbit', role: 'qa', tier: tier('haiku', 'medium'), title: 'Smoke test the nightly build', brief: 'Boot the nightly, bake one of each recipe, save, load. Report anything odd.', plan: ['Boot', 'Bake one of each', 'Save and load'], files: ['tests/smoke/nightly.md'] },
    { floor: 'deep', role: 'ui', tier: tier('opus', 'medium'), title: 'Oxygen meter that reads at a glance', brief: 'The oxygen meter should be readable in the corner of your eye, colour-blind safe.', plan: ['Three mockups', 'Pick one', 'Build it', 'Colour-blind check'], files: ['scenes/ui/oxygen.tscn', 'scripts/ui/oxygen_meter.gd'] },
    { floor: 'orbit', role: 'producer', tier: tier('fable', 'medium'), title: 'Milestone 3 burn-down', brief: 'Where are we on milestone 3? List what is left, what is at risk, and what can slip.', plan: ['Collect open tasks', 'Risks', 'Proposal'], files: ['docs/milestones/m3.md'] },
  ];

  // Finished a while ago: in the break room. [floor, role, model, effort, title, what it did]
  const IDLE = [
    ['orbit', 'ui', 'opus', 'medium', 'Pause menu: resume on any key', 'Pause menu resumes on any key now, including the gamepad.'],
    ['orbit', 'gameplay', 'opus', 'high', 'Bread crust browning curve', 'Crust browns on a curve that matches the reference photos.'],
    ['orbit', 'art', 'fable', 'medium', 'Flour sack props', 'Six flour sack props, two of them slumped.'],
    ['orbit', 'qa', 'haiku', 'medium', 'Check the recipe book for typos', 'Fixed 14 typos in the recipe book.'],
    ['orbit', 'audio', 'sonnet', 'medium', 'Door whoosh for the airlock', 'Airlock whoosh in, with a softer variant for night.'],
    ['orbit', 'devops', 'opus', 'medium', 'Cache the export templates in CI', 'CI builds are 4 minutes faster with cached templates.'],
    ['orbit', 'design', 'opus', 'high', 'Economy: price of rare spices', 'Rare spices cost 3x and show up twice a week.'],
    ['orbit', 'lore', 'opus', 'medium', 'Station radio jingles', 'Eight radio jingles written, all under 12 seconds.'],
    ['orbit', 'engineer', 'opus', 'xhigh', 'Deterministic random for replays', 'One seeded RNG per system; replays are byte-identical.'],
    ['orbit', 'tech', 'fable', 'high', 'Steam from the coffee machine', 'Coffee steam particles, 40 max, fade in 2 s.'],
    ['orbit', 'level', 'opus', 'medium', 'Second kitchen module layout', 'Second kitchen module laid out with two oven slots.'],
    ['orbit', 'ui', 'sonnet', 'medium', 'Bigger font option', 'Added a "large text" option that scales every label.'],
    ['orbit', 'research', 'opus', 'medium', 'How other cozy games do tutorials', 'Summary of 9 cozy tutorials and what to borrow.'],
    ['orbit', 'gameplay', 'opus', 'low', 'Tray snapping on the counter', 'Trays snap to the counter grid.'],
    ['orbit', 'qa', 'haiku', 'medium', 'Controller remap test', 'All actions remap on keyboard and gamepad.'],
    ['orbit', 'art', 'fable', 'high', 'Customer portraits, batch 2', 'Twelve new customer portraits in the palette.'],
    ['orbit', 'engineer', 'opus', 'high', 'Autosave every in-game morning', 'Autosave runs every morning, keeps the last 3.'],
    ['orbit', 'producer', 'opus', 'medium', 'Sprint notes for week 14', 'Sprint notes written and shared.'],
    ['orbit', 'devops', 'opus', 'high', 'Crash reports with symbols', 'Crash reports now come with symbols.'],
    ['orbit', 'design', 'fable', 'medium', 'Weekly market day', 'Market day every 7 days with 3 rotating stalls.'],
    ['orbit', 'audio', 'sonnet', 'medium', 'Mixer motor loop', 'Mixer motor loop, seamless, 3 speeds.'],
    ['orbit', 'gameplay', 'opus', 'medium', 'Ingredient spoilage timers', 'Ingredients spoil on timers you can see on the jar.'],
    ['deep', 'gameplay', 'opus', 'high', 'Harpoon reel-in feel', 'Reel-in eases out and kicks the camera a little.'],
    ['deep', 'level', 'opus', 'medium', 'Level 3 cave shortcuts', 'Two shortcuts in the caves, both one-way.'],
    ['deep', 'art', 'fable', 'medium', 'Bioluminescent coral set', 'Nine glowing coral pieces with 2 animation frames.'],
    ['deep', 'tech', 'fable', 'high', 'Caustics on the sea floor', 'Caustics projected on the floor, 0.4 ms on min spec.'],
    ['deep', 'audio', 'sonnet', 'medium', 'Muffled underwater mix', 'Low-pass mix under water, clear above.'],
    ['deep', 'engineer', 'opus', 'xhigh', 'Lobby join codes', 'Lobbies have 6-letter join codes.'],
    ['deep', 'ui', 'opus', 'medium', 'Ping wheel for co-op', 'Ping wheel with 6 calls, gamepad friendly.'],
    ['deep', 'qa', 'haiku', 'medium', 'Four-player soak test', 'Four bots played 2 hours with no desync.'],
    ['deep', 'lore', 'opus', 'medium', 'Shipwreck logbooks', 'Five logbooks for the shipwreck level.'],
    ['deep', 'animation', 'opus', 'high', 'Eel attack animation', 'Eel lunge and retreat, 14 frames.'],
    ['deep', 'design', 'opus', 'high', 'Revive rules in co-op', 'Revives take 3 s and cost a little oxygen.'],
    ['deep', 'modeling', 'opus', 'medium', 'Submarine dock model', 'Dock model with 3 LODs.'],
    ['deep', 'devops', 'opus', 'medium', 'Dedicated server build', 'Headless server build runs in Docker.'],
    ['deep', 'gameplay', 'sonnet', 'medium', 'Oxygen pickups', 'Oxygen bubbles you can pop for 10%.'],
    ['deep', 'research', 'opus', 'medium', 'Co-op revive designs in other games', 'Compared revive rules in 7 co-op games.'],
    ['free', 'research', 'opus', 'medium', 'Engine license comparison', 'Compared licenses of 4 engines for the next project.'],
    ['free', 'devops', 'opus', 'medium', 'Clean up old build artifacts', 'Freed 38 GB of old build artifacts.'],
    ['free', 'design', 'haiku', 'medium', 'Studio name ideas', '30 name ideas, 5 favorites.'],
    ['free', 'art', 'fable', 'medium', 'Studio logo in pixel art', 'Logo at 32, 64 and 128 px.'],
  ];
  // Long gone: only counted and searched.
  const ALUMNI = [['orbit', 'Prototype: bakery on a moon'], ['orbit', 'First pass at the HUD'], ['orbit', 'Godot 4 upgrade'],
    ['deep', 'Pitch deck notes'], ['deep', 'Swim controller prototype'], ['deep', 'Water shader v1'], ['free', 'Set up the repo'], ['free', 'Backups to the NAS']];

  // Questions a working thread might raise.
  const ASKS = [
    { header: 'Scope', q: 'This touches the save format too. Change it now, or keep it for the next milestone?', options: [{ label: 'Now', description: 'One migration instead of two' }, { label: 'Next milestone', description: 'Keep this change small' }] },
    { header: 'Naming', q: 'Two names fit. Which one should the code and the UI use?', options: [{ label: 'Pantry', description: 'Matches the design doc' }, { label: 'Larder', description: 'Shorter on small screens' }] },
    { header: 'Approach', q: 'I can make it fast or make it simple. Which matters more here?', options: [{ label: 'Simple', description: 'Easy to change later' }, { label: 'Fast', description: 'Runs every frame, worth it' }, { label: 'Both, later', description: 'Simple now, profile next week' }] },
    { header: 'Art', q: 'Should this match the old style or the new palette?', options: [{ label: 'New palette', description: 'Where the game is going' }, { label: 'Old style', description: 'Consistent with what ships today' }] },
  ];
  const STUCK_WHY = ['busy with no progress for 17 min', '4 failed tool calls in a row', 'stopped in the middle of a turn'];
  const GENERIC_CMDS = [{ d: 'Run the tests', c: 'godot --headless -s addons/gut/gut_cmdln.gd -gdir=res://tests', out: 'Run Summary\n  Tests    86\n  Passing  86\n  Failing  0' },
    { d: 'Check what changed', c: 'git status --short', out: ' M scripts/main.gd\n M data/settings.tres\n?? tests/test_new.gd' },
    { d: 'Lint the scripts', c: 'gdlint scripts/', out: 'Success: no problems found' }];

  // ---------- the simulator ----------
  function createSim(opts) {
    opts = opts || {};
    const clock = opts.now || (() => Date.now());
    const r = rng(opts.seed || 20261217);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const between = (a, b) => a + r() * (b - a);
    const T0 = clock();
    const listeners = { change: [], transitions: [] };
    const emit = (k, v) => { for (const f of listeners[k]) { try { f(v); } catch (e) { /* a listener's problem */ } } };

    const prefs = {};
    const settings = { cafeteriaMin: 10, stuckMin: 15, officePopups: true, notifyStyle: 'custom', volume: 0.7, hotkeys: true, hotkeysOk: true };
    const floorNames = {};

    // --- cast ---
    const cast = [];
    const usedNames = new Set();
    function newPersona(t, robot) {
      const id = 'p' + String(cast.length + 1).padStart(3, '0');
      let name;
      const list = robot ? ROBOT_NAMES : NAMES;
      for (let i = 0; i < list.length && !name; i++) { const n = list[(hash(id) + i) % list.length]; if (!usedNames.has(n)) name = n; }
      if (!name) name = (robot ? 'Unit ' : 'Agent ') + id.slice(1);
      usedNames.add(name);
      const g = rng(hash('genes:' + id));
      const genes = {}; for (const [k, n] of Object.entries(GENES)) genes[k] = Math.floor(g() * n);
      genes.extra = g() < 0.22 ? 1 : g() < 0.12 ? 2 : 0;
      const p = { id, name, role: 'engineer', genes, custom: null, since: T0 - Math.floor(between(1, 40)) * DAY,
        bio: robot ? ROBOT_BIOS[hash(id) % ROBOT_BIOS.length] : BIOS[hash(id + 'bio') % BIOS.length], quirk: QUIRKS[hash(id + 'q') % QUIRKS.length],
        tier: { model: t.model, band: bandOf(t.model, t.effort), ...(robot ? { robot: true } : {}) }, jobs: Math.floor(between(0, 9)), lastJob: 0, floors: [] };
      cast.push(p);
      return p;
    }
    // A free persona whose usual tier matches this thread's rank (one who worked this floor first,
    // else whoever has waited longest); a new one if nobody fits.
    function hire(t) {
      const band = bandOf(t.tier.model, t.tier.effort), robot = !!t.tier.robot;
      const busy = new Set(threads.filter((x) => x.personId && x.state !== 'alumni').map((x) => x.personId));
      const fit = cast.filter((p) => !busy.has(p.id) && p.tier.model === t.tier.model && p.tier.band === band && !!p.tier.robot === robot);
      fit.sort((a, b) => (b.floors.includes(t.floor) - a.floors.includes(t.floor)) || a.lastJob - b.lastJob);
      const p = fit[0] || newPersona(t.tier, robot);
      p.jobs++; p.lastJob = clock(); if (!p.floors.includes(t.floor)) p.floors.push(t.floor);
      p.role = t.role;
      return p.id;
    }
    // Enough people that most hires recycle someone ("Diego is back").
    const seedTiers = [];
    const addT = (n, model, effort, robot) => { for (let i = 0; i < n; i++) seedTiers.push([{ model, effort }, robot]); };
    addT(26, 'opus', 'medium'); addT(9, 'fable', 'medium'); addT(9, 'opus', 'high'); addT(5, 'fable', 'high'); addT(5, 'opus', 'xhigh');
    addT(3, 'fable', 'xhigh'); addT(2, 'opus', 'max'); addT(6, 'sonnet', 'medium'); addT(5, 'haiku', 'medium'); addT(4, 'opus', 'low');
    addT(3, 'opus', 'xhigh', true); addT(2, 'opus', 'high', true);
    for (const [t, robot] of seedTiers) newPersona(t, robot);

    // --- threads ---
    const threads = [];
    let nextId = 1;
    const byId = (id) => threads.find((t) => t.id === id);
    function newThread(spec, state, createdAt) {
      const fl = FLOORS[spec.floor];
      const t = {
        id: 'demo_' + String(nextId++).padStart(3, '0'), spec, floor: spec.floor, title: spec.title, role: spec.role,
        tier: { ...spec.tier }, state, why: '', question: null, waitKind: null, dismissedFrom: null,
        brief: fl.kind === 'project' ? spec.brief || '' : '', cwd: fl.cwd + (spec.sub ? '\\' + spec.sub : ''),
        createdAt, lastActivityAt: createdAt, helpers: [], spawnedFrom: null, prs: spec.prs || [],
        plan: null, events: [], o: 0, personId: null, doing: null, until: 0, cur: 0,
      };
      threads.push(t);
      return t;
    }

    // --- thread events (the same shapes src/office/thread.js produces) ---
    const push = (t, e) => { e.o = t.o; t.o += 1 + Math.ceil(String(e.text || e.label || '').length / 60); t.events.push(e); return e; };
    const tid = (t) => `toolu_${t.id}_${t.o}`;
    function tool(t, kind, at, x) {
      const id = tid(t);
      let e, res;
      if (kind === 'read') { e = { name: 'Read', label: `Read ${base(x)}`, detail: x, icon: 'file' }; res = `(${Math.floor(between(40, 400))} lines)`; }
      else if (kind === 'edit') { const add = Math.floor(between(2, 40)), del = Math.floor(between(0, 14)); e = { name: 'Edit', label: `Edited ${base(x)}`, detail: x, icon: 'edit', diff: { add, del } }; res = `The file ${x} has been updated successfully.`; }
      else if (kind === 'grep') { e = { name: 'Grep', label: `Searched for "${x}"`, detail: 'scripts/', icon: 'search' }; res = `Found ${Math.floor(between(2, 12))} files`; }
      else if (kind === 'bash') { e = { name: 'PowerShell', label: x.d, detail: x.c, icon: 'term' }; res = x.out; }
      else if (kind === 'agent') { e = { name: 'Agent', label: `Sent a helper: ${x}`, detail: x, icon: 'agent' }; res = 'Done. Summary returned to the thread.'; }
      else { e = { name: 'WebSearch', label: `Searched the web: ${x}`, icon: 'web' }; res = 'Found 8 results'; }
      push(t, { t: 'tool', id, at, ...e });
      push(t, { t: 'res', id, err: !!(x && x.err), text: res, imgs: [], at: at + 1500 });
      t.doing = { lastText: '', lastTool: e.name, toBoss: '', posted: '' };
      return id;
    }
    function planItems(t) { return t.spec.plan.map((content, i) => ({ content, status: i < t.cur ? 'completed' : i === t.cur ? 'in_progress' : 'pending' })); }
    function pushPlan(t, at) {
      const items = planItems(t);
      t.plan = { items, intro: '', at };
      push(t, { t: 'tool', id: tid(t), name: 'TodoWrite', special: 'plan', label: 'Updated its plan', plan: { items: items.map((x) => ({ ...x })) }, at });
    }
    const posted = (t, text, at) => { push(t, { t: 'msg', who: 'claude', posted: true, text, at }); t.doing = { ...(t.doing || {}), lastText: text, posted: text }; };
    const fileOf = (t) => pick(t.spec.files || ['scripts/main.gd']);
    function randomStep(t, at) {
      const s = t.spec, k = r();
      if (k < 0.3) return tool(t, 'read', at, fileOf(t));
      if (k < 0.55) return tool(t, 'edit', at, fileOf(t));
      if (k < 0.7) return tool(t, 'grep', at, pick(s.greps || ['TODO']));
      if (k < 0.95) return tool(t, 'bash', at, (s.cmds && s.cmds.filter((c) => !c.err).length && r() < 0.7) ? pick(s.cmds.filter((c) => !c.err)) : pick(GENERIC_CMDS));
      return tool(t, 'read', at, fileOf(t));
    }

    // The story so far: the brief, its first reply, the plan, steps, then whatever it is doing now.
    function writeStory(t) {
      const s = t.spec, a = t.createdAt, b = t.lastActivityAt;
      const steps = 5 + t.cur * 3;
      const at = (i, n) => Math.round(a + ((b - a) * i) / n);
      const n = steps + 6;
      let i = 0;
      if (FLOORS[t.floor].kind === 'project') push(t, { t: 'msg', who: 'boss', note: true, spawn: true, text: s.brief, at: at(i++, n) });
      else push(t, { t: 'msg', who: 'you', text: s.brief, at: at(i++, n) });
      if (s.posts && s.posts[0]) posted(t, s.posts[0], at(i++, n));
      const cur = t.cur;
      t.cur = 0; pushPlan(t, at(i++, n));
      for (let k = 0; k < steps; k++) {
        randomStep(t, at(i++, n));
        if (k % 3 === 2 && t.cur < cur) { t.cur++; pushPlan(t, at(i, n)); }
      }
      t.cur = cur; pushPlan(t, at(i++, n));
      if (s.posts && s.posts[1]) posted(t, s.posts[1], at(i++, n));
    }

    // --- states ---
    function enter(t, to, now) {
      const s = t.spec;
      t.question = null; t.waitKind = null; t.until = 0;
      if (to === 'working') {
        t.why = t.doing && t.doing.lastTool ? `using ${t.doing.lastTool}` : 'working';
      } else if (to === 'question') {
        if (s.approval && !t.approvalUsed) {
          t.approvalUsed = true;
          push(t, { t: 'tool', id: tid(t), name: s.approval, label: 'Run the bot playtest with the new bite timings', detail: 'godot --headless --script tools/bot_fight.gd -- leviathan 50', icon: 'term', at: now });
          t.why = `Waiting for your OK to use ${s.approval}. Approve or deny it in the Claude app.`; t.waitKind = 'approval';
        } else {
          const q = s.ask && !t.askUsed ? s.ask : pick(ASKS);
          t.askUsed = true;
          push(t, { t: 'tool', id: tid(t), name: 'AskUserQuestion', special: 'ask', label: 'Asked you', questions: [{ q: q.q, header: q.header, multi: false, options: q.options }], at: now });
          t.question = { text: q.q, options: q.options.map((o) => o.label) };
          t.why = 'asked you a question';
          t.ask = q;
        }
        t.until = now + between(35, 75) * 1000;
      } else if (to === 'stuck') {
        const failing = (s.cmds || []).find((c) => c.err) || { d: 'Run the tests', c: 'godot --headless -s addons/gut/gut_cmdln.gd -gdir=res://tests', out: 'Failing  2\n  test_edge_case: expected 12 got 13', err: true };
        for (let k = 0; k < 2; k++) tool(t, 'bash', now - (2 - k) * 40000, failing);
        t.why = s.stuckWhy && !t.stuckUsed ? s.stuckWhy : pick(STUCK_WHY);
        t.stuckUsed = true;
        t.until = now + between(45, 90) * 1000;
      } else if (to === 'review' || to === 'done') {
        t.cur = s.plan.length; pushPlan(t, now);
        const w = s.wrap || { recap: `${s.title}: done. ${s.plan[s.plan.length - 1]} is finished and checked.`, ask: to === 'review' ? 'Have a look when you can?' : '' };
        push(t, { t: 'tool', id: tid(t), name: 'mcp__ccd_turn__wrap_up', special: 'wrap', label: 'Wrapped up', recap: w.recap, ask: w.ask || '', actions: [], at: now });
        posted(t, w.recap + (w.ask ? `\n\n${w.ask}` : ''), now);
        t.why = w.recap;
        t.until = now + (to === 'review' ? between(50, 110) : between(20, 40)) * 1000;
        t.helpers.forEach((h) => { if (h.state === 'working') { h.state = 'done'; h.doneAt = now; } });
      } else if (to === 'cafeteria') {
        t.why = (s.wrap && s.wrap.recap) || s.done || `Finished: ${s.title}`;
        t.helpers = [];
      }
    }
    const transitions = [];
    function go(t, to, now, quiet) {
      const from = t.state;
      if (from === to) return;
      enter(t, to, now);
      t.state = to;
      if (to !== 'cafeteria' && to !== 'alumni') t.lastActivityAt = now;
      if (!quiet) transitions.push({ id: t.id, from, to, title: t.title, why: t.why, floor: FLOORS[t.floor].id, account: ACCOUNT.key });
    }

    // --- the opening scene ---
    // Break room first (older), then the desks.
    IDLE.forEach(([floor, role, model, effort, title, done], i) => {
      const end = T0 - Math.round((12 + i * 7 + between(0, 6)) * MIN);
      const spec = { floor, role, tier: tier(model, effort), title, brief: `${title}. Keep it small and tell me when it is done.`, plan: ['Look at what is there', 'Make the change', 'Check it'], files: ['scripts/main.gd'], done };
      const t = newThread(spec, 'working', end - Math.round(between(20, 90) * MIN));
      t.lastActivityAt = end; t.cur = 2;
      writeStory(t);
      t.personId = hire(t);
      enter(t, 'done', end); t.state = 'cafeteria'; enter(t, 'cafeteria', end);
      t.why = done;
    });
    ALUMNI.forEach(([floor, title], i) => {
      const t = newThread({ floor, role: 'engineer', tier: tier('opus', 'medium'), title, plan: ['Done'] }, 'alumni', T0 - (9 + i * 3) * DAY);
      t.lastActivityAt = t.createdAt + 2 * HOUR; t.why = 'done';
    });
    const deskByKey = {};
    for (const d of DESK) {
      const t = newThread(d, 'working', T0 - d.age * MIN);
      t.lastActivityAt = T0 - Math.round(between(0.2, 3) * MIN);
      t.cur = Math.min(d.cur, d.plan.length - 1);
      writeStory(t);
      t.personId = hire(t);
      for (const h of d.helpers || []) t.helpers.push({ id: 'h_' + t.id + '_' + t.helpers.length, desc: h.desc, type: h.type, state: h.state, at: T0 - h.ago * MIN, doneAt: h.state === 'done' ? T0 - (h.ago - 3) * MIN : 0 });
      if (d.state !== 'working') { const back = t.lastActivityAt; go(t, d.state, back, true); t.lastActivityAt = back; }
      else enter(t, 'working', t.lastActivityAt);
      // Opening states stay a while so the first look has a bit of everything.
      if (t.until) t.until = T0 + between(40, 120) * 1000;
      deskByKey[d.key] = t;
    }
    for (const d of DESK) if (d.parent && deskByKey[d.parent]) { const p = deskByKey[d.parent]; deskByKey[d.key].spawnedFrom = { id: p.id, title: p.title }; }

    // The Activity list: what happened over the last few hours.
    const activity = [];
    for (const t of threads) {
      if (t.state === 'alumni') continue;
      if (t.createdAt > T0 - 6 * HOUR) activity.push({ at: t.createdAt, id: t.id, title: t.title, from: 'new', to: 'working', why: '', floor: FLOORS[t.floor].id, account: ACCOUNT.key });
      if (t.state === 'cafeteria') activity.push({ at: t.lastActivityAt, id: t.id, title: t.title, from: 'working', to: 'done', why: t.why, floor: FLOORS[t.floor].id, account: ACCOUNT.key });
      else if (t.state !== 'working') activity.push({ at: t.lastActivityAt, id: t.id, title: t.title, from: 'working', to: t.state, why: t.why, floor: FLOORS[t.floor].id, account: ACCOUNT.key });
    }
    activity.sort((a, b) => a.at - b.at);
    function record(list) {
      for (const t of list) {
        if (t.from === t.to || t.to === 'alumni' || t.to === 'cafeteria') continue;
        if (t.to === 'working' && !['new', 'cafeteria', 'done'].includes(t.from)) continue;
        activity.push({ at: clock(), ...t, why: String(t.why || '').slice(0, 240) });
      }
      if (activity.length > 400) activity.splice(0, activity.length - 400);
    }

    // --- one beat of office life ---
    let hireIdx = Math.floor(r() * HIRES.length);
    const deskStates = new Set(['working', 'question', 'stuck', 'review', 'done']);
    const atDesk = () => threads.filter((t) => deskStates.has(t.state));
    function newHire(now, spec) {
      spec = spec || HIRES[hireIdx++ % HIRES.length];
      const t = newThread(spec, 'working', now);
      t.lastActivityAt = now; t.cur = 0;
      if (FLOORS[t.floor].kind === 'project') push(t, { t: 'msg', who: 'boss', note: true, spawn: true, text: spec.brief, at: now });
      else push(t, { t: 'msg', who: 'you', text: spec.brief, at: now });
      posted(t, 'On it. Reading what is there first.', now + 500);
      pushPlan(t, now + 800);
      t.personId = hire(t);
      enter(t, 'working', now);
      transitions.push({ id: t.id, from: 'new', to: 'working', title: t.title, why: t.why, floor: FLOORS[t.floor].id, account: ACCOUNT.key });
      return t;
    }
    function advance(t, now) {
      if (t.cur < t.spec.plan.length - 1) {
        t.cur++; pushPlan(t, now);
        if (r() < 0.4) posted(t, `${t.spec.plan[t.cur - 1]}: done. Next: ${t.spec.plan[t.cur].charAt(0).toLowerCase() + t.spec.plan[t.cur].slice(1)}.`, now + 200);
      } else go(t, r() < 0.55 ? 'review' : 'done', now);
    }
    function beat() {
      const now = clock();
      // Things that were waiting on a timer.
      for (const t of threads) {
        if (!t.until || now < t.until) continue;
        if (t.state === 'question') {
          const opt = t.ask ? t.ask.options[Math.min(1, t.ask.options.length - 1)].label : 'Yes, go ahead';
          push(t, { t: 'msg', who: 'you', text: t.waitKind === 'approval' ? 'Approved.' : opt, at: now });
          if (t.waitKind === 'approval') push(t, { t: 'res', id: t.events.filter((e) => e.t === 'tool').pop().id, err: false, text: 'fights 50  wins 34  avg 3m12s\nbites dodged 74%  saves by teammates 21', imgs: [], at: now + 1000 });
          else posted(t, `Thanks. Going with **${opt}**.`, now + 400);
          go(t, 'working', now);
        } else if (t.state === 'stuck') {
          posted(t, 'Found it: an off-by-one in the shelf index. Fixed, rerunning everything.', now);
          tool(t, 'edit', now + 300, fileOf(t));
          go(t, 'working', now);
        } else if (t.state === 'review' || t.state === 'done') go(t, 'cafeteria', now);
      }
      // Someone at a desk does something.
      const working = threads.filter((t) => t.state === 'working');
      if (working.length) {
        const t = pick(working);
        if (r() < 0.16) advance(t, now); else { randomStep(t, now); t.why = `using ${t.doing.lastTool}`; }
        t.lastActivityAt = now;
        for (const h of t.helpers) if (h.state === 'working' && r() < 0.08) { h.state = 'done'; h.doneAt = now; }
        if (r() < 0.04 && t.helpers.length < 3) t.helpers.push({ id: 'h_' + t.id + '_' + t.helpers.length + '_' + now, desc: `Check ${base(fileOf(t))} for side effects`, type: 'Explore', state: 'working', at: now, doneAt: 0 });
      }
      // Now and then, something that needs you, a new hire, or someone back from the break room.
      if (r() < 0.18) {
        const desk = atDesk().length;
        const roll = r();
        if (roll < 0.3 && desk < 17) newHire(now);
        else if (roll < 0.5 && working.length > 3) go(pick(working), 'question', now);
        else if (roll < 0.6 && working.length > 3) go(pick(working), 'stuck', now);
        else if (roll < 0.8 && working.length > 3) go(pick(working), r() < 0.5 ? 'review' : 'done', now);
        else if (desk < 13) {
          const idle = threads.filter((t) => t.state === 'cafeteria');
          if (idle.length) {
            const t = pick(idle);
            push(t, { t: 'msg', who: FLOORS[t.floor].kind === 'project' ? 'boss' : 'you', note: FLOORS[t.floor].kind === 'project', text: 'One more thing: can you also cover the edge case we talked about?', at: now });
            t.cur = Math.max(0, t.spec.plan.length - 2); pushPlan(t, now + 300);
            go(t, 'working', now);
          } else newHire(now);
        } else if (desk < 17) newHire(now);
      }
      // The break room has room for about forty; the oldest go home.
      const idle = threads.filter((t) => t.state === 'cafeteria').sort((a, b) => a.lastActivityAt - b.lastActivityAt);
      while (idle.length > 44) { const t = idle.shift(); go(t, 'alumni', now, true); t.events = []; }
      // Alumni only count; keep the newest few so a demo left open for hours stays light.
      const gone = threads.filter((t) => t.state === 'alumni');
      for (let k = 0; k < gone.length - 30; k++) threads.splice(threads.indexOf(gone[k]), 1);
      flush();
    }

    // --- the model, shaped like src/office/engine.js ---
    const STATE_ORDER = ['question', 'stuck', 'review', 'working', 'done', 'cafeteria', 'gone'];
    function personOut(id, t) {
      const p = cast.find((x) => x.id === id);
      if (!p) return null;
      return { id: p.id, name: p.name, role: t ? t.role : p.role, roleLabel: ROLE_LABEL[t ? t.role : p.role] || p.role, genes: p.genes, custom: p.custom, since: p.since, bio: p.bio, quirk: p.quirk, tier: { ...p.tier }, jobs: p.jobs };
    }
    function planOut(t) {
      if (!t.plan || !t.plan.items.length) return null;
      const cur = t.plan.items.find((x) => x.status === 'in_progress');
      return { done: t.plan.items.filter((x) => x.status === 'completed').length, total: t.plan.items.length, current: cur ? cur.content : '', at: t.plan.at };
    }
    function workerOut(t) {
      const fl = FLOORS[t.floor];
      const gone = t.state === 'alumni';
      const base = { id: t.id, title: t.title, state: t.state, why: t.why, cwd: t.cwd, createdAt: t.createdAt, lastActivityAt: t.lastActivityAt, link: '#', helpers: [] };
      if (gone) return { ...base, why: t.why.slice(0, 120), person: null, rank: rankOf(t.tier) };
      const desk = deskStates.has(t.state);
      return {
        ...base, threadId: 'thr_' + t.id, helpers: t.helpers.map((h) => ({ ...h })), brief: t.brief, model: t.tier.model,
        question: t.question, waitKind: t.waitKind, dismissedFrom: t.dismissedFrom,
        doing: t.doing ? { ...t.doing } : null,
        live: desk ? { pid: 10000 + (hash(t.id) % 50000), status: t.state === 'working' ? 'busy' : t.waitKind === 'approval' ? 'waiting' : 'idle', alive: true } : null,
        coordinatorId: fl.kind === 'project' ? 'pm-' + fl.id : null, spawnedFrom: t.spawnedFrom, prs: t.prs, sessionLink: '#',
        canReply: fl.kind === 'project', plan: desk ? planOut(t) : null,
        person: personOut(t.personId, t), rank: rankOf(t.tier),
      };
    }
    let pmPeople = null;
    function pmOf(fl, now) {
      if (!pmPeople) pmPeople = {};
      if (!pmPeople[fl.id]) {
        const g = rng(hash('pm:' + fl.id)), genes = {};
        for (const [k, n] of Object.entries(GENES)) genes[k] = Math.floor(g() * n);
        pmPeople[fl.id] = { id: 'pm-' + fl.id, name: fl.pm.name, role: 'producer', roleLabel: 'Project Manager', genes, custom: null, since: T0 - 30 * DAY, bio: 'Keeps the board tidy and the coffee warm.', quirk: 'coffee', tier: { model: fl.pm.tier.model, band: bandOf(fl.pm.tier.model, fl.pm.tier.effort) }, jobs: 12 };
      }
      return { coordinatorId: 'pm-' + fl.id, lastSeenAt: now, id: 'pm-' + fl.id, isPM: true, title: `${floorNames[fl.id] || fl.name}: project chat`, state: 'working', person: pmPeople[fl.id], rank: rankOf(fl.pm.tier) };
    }
    function model() {
      const now = clock();
      const projects = [];
      for (const fl of Object.values(FLOORS)) {
        const ws = threads.filter((t) => t.floor === (fl.id === 'freelance' ? 'free' : fl.id));
        const sorted = [...ws].sort((a, b) => a.createdAt - b.createdAt);
        const nums = new Map(sorted.map((t, i) => [t.id, i + 1]));
        const workers = ws.map((t) => ({ ...workerOut(t), num: nums.get(t.id) }))
          .sort((a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state) || b.lastActivityAt - a.lastActivityAt);
        const counts = {};
        for (const w of workers) if (w.state !== 'alumni' && w.state !== 'gone') counts[w.state] = (counts[w.state] || 0) + 1;
        const pm = fl.kind === 'project' ? pmOf(fl, now) : null;
        projects.push({ id: fl.id, kind: fl.kind, name: floorNames[fl.id] || fl.name, named: true, href: null, boss: pm, pm, workers, counts,
          lastActivityAt: Math.max(0, ...workers.map((w) => w.lastActivityAt)), active: workers.filter((w) => w.state !== 'alumni' && w.state !== 'gone').length });
      }
      projects.sort((a, b) => (b.active > 0) - (a.active > 0) || (a.kind === 'freelance') - (b.kind === 'freelance'));
      const counts = {};
      for (const p of projects) for (const [k, v] of Object.entries(p.counts)) counts[k] = (counts[k] || 0) + v;
      return {
        at: now, demo: true,
        accounts: [{ key: ACCOUNT.key, label: ACCOUNT.label, partition: 'persist:claude-demo', projects, counts, lastActivityAt: Math.max(...projects.map((p) => p.lastActivityAt)) }],
        health: [], settings: { cafeteriaMin: settings.cafeteriaMin, stuckMin: settings.stuckMin }, prefs, roles: ROLE_LIST,
      };
    }

    let cached = null;
    function flush() {
      if (transitions.length) { const list = transitions.splice(0); record(list); emit('transitions', list); }
      cached = model();
      emit('change', cached);
    }

    // --- what the UI asks ---
    function thread(id, q) {
      q = q || {};
      const t = byId(id);
      if (!t || t.state === 'alumni') return null;
      const size = t.o;
      let events = t.events;
      if (q.after != null) events = events.filter((e) => e.o >= q.after);
      else if (q.before != null) events = [];
      return { events: JSON.parse(JSON.stringify(events)), start: q.after != null ? +q.after : 0, end: size, size, plan: t.plan ? JSON.parse(JSON.stringify(t.plan)) : null, fid: 'demo-' + t.id };
    }
    function appSettings() { return { ...settings, app: true }; }

    // POSTs: harmless. They change the simulated office only (nothing is sent anywhere).
    function post(path, j) {
      j = j || {};
      const now = clock();
      const t = j.id ? byId(String(j.id)) : null;
      let out = { ok: true };
      if (path === '/office/seen') { if (t && (t.state === 'review' || t.state === 'done')) go(t, 'cafeteria', now, true); }
      else if (path === '/office/dismiss') {
        if (t && !j.undo && ['question', 'stuck', 'review', 'done'].includes(t.state)) { const from = t.state; go(t, 'cafeteria', now, true); t.dismissedFrom = from; }
        else if (t && j.undo && t.dismissedFrom) { const back = t.dismissedFrom; t.dismissedFrom = null; t.state = 'working'; go(t, back, now, true); }
      } else if (path === '/office/reply') {
        const text = typeof j.text === 'string' ? j.text.trim().slice(0, 2000) : '';
        if (!t || !text) return { ok: false, reason: 'empty' };
        push(t, { t: 'msg', who: 'you', text, at: now + 1200 });
        if (t.state === 'question' || t.state === 'stuck' || t.state === 'review' || t.state === 'done' || t.state === 'cafeteria') {
          posted(t, 'Got it, thanks. Back on it.', now + 2500);
          setTimer(() => { go(t, 'working', clock()); flush(); }, 2600);
        }
      } else if (path === '/office/project-name') { const key = j.id === 'freelance' ? 'freelance' : String(j.id || ''); if (key) floorNames[key] = String(j.name || '').slice(0, 80); }
      else if (path === '/office/prefs') {
        if (j.me && typeof j.me === 'object') prefs.me = j.me;
        if (j.bosses && typeof j.bosses === 'object') { prefs.bosses = { ...(prefs.bosses || {}) }; for (const [k, v] of Object.entries(j.bosses)) { if (v === null) delete prefs.bosses[k]; else prefs.bosses[k] = v; } }
        for (const [k, v] of Object.entries(j)) if (!['me', 'bosses'].includes(k) && (typeof v !== 'object' || v === null)) prefs[k] = v;
      } else if (path === '/office/person') {
        const p = t && cast.find((x) => x.id === t.personId);
        if (p) {
          if (typeof j.name === 'string' && j.name.trim()) p.name = j.name.trim().slice(0, 24);
          if (typeof j.role === 'string' && ROLE_LABEL[j.role]) t.role = j.role;
          if (j.look === null) p.custom = null; else if (j.look && typeof j.look === 'object') p.custom = j.look;
          if (typeof j.bio === 'string') p.bio = j.bio.slice(0, 120);
          if (typeof j.vip === 'boolean') t.tier.vip = j.vip;
        }
      }
      else if (path === '/office/settings') {
        for (const k of ['cafeteriaMin', 'stuckMin', 'volume']) if (typeof j[k] === 'number') settings[k] = j[k];
        for (const k of ['officePopups', 'hotkeys']) if (typeof j[k] === 'boolean') settings[k] = j[k];
        if (typeof j.notifyStyle === 'string') settings.notifyStyle = j.notifyStyle;
        flush();
        return appSettings();
      } else if (/hire/.test(path)) {
        // The Hire flow: someone new walks in (made up, like everything here).
        const h = newHire(now);
        out = { ok: true, id: h.id, demo: true };
      } else if (path === '/office/open') return { error: 'Files are not part of the demo.' };
      else out = { ok: true, demo: true };
      flush();
      return out;
    }

    // Answers a GET the way src/office/server.js does: { status, body } (body = object, or null).
    function get(path, params) {
      params = params || {};
      const num = (k) => (params[k] == null || params[k] === '' ? null : Math.max(0, parseInt(params[k], 10) || 0));
      if (path === '/office/state') return { status: 200, body: cached || model() };
      if (path === '/office/thread') { const r2 = thread(params.id || '', { before: num('before'), after: num('after') }); return r2 ? { status: 200, body: r2 } : { status: 404, body: { error: 'no transcript for this session' } }; }
      if (path === '/office/activity') { const since = Number(params.since) || 0; return { status: 200, body: { events: activity.filter((e) => e.at > since), seenAt: 0 } }; }
      if (path === '/office/settings') return { status: 200, body: appSettings() };
      if (path === '/office/signin') return { status: 200, body: { signedIn: true, app: true } };
      if (path === '/office/reply-probe') return { status: 200, body: { ok: true } };
      if (path === '/office/cast') return { status: 200, body: { cast: cast.map((p) => personOut(p.id)) } };
      if (path === '/office/thread/image') return { status: 404, body: null };
      return { status: 200, body: {} };
    }

    // --- timers ---
    const timers = [];
    function setTimer(fn, ms) { const h = setTimeout(fn, ms); timers.push(h); return h; }
    let iv = null;
    // One beat every 2.5 s, like the real engine's poll.
    function start(ms) { if (!iv) iv = setInterval(beat, ms || opts.beatMs || 2500); return api; }
    function stop() { clearInterval(iv); iv = null; for (const h of timers.splice(0)) clearTimeout(h); }

    flush();
    const api = {
      start, stop, beat, model: () => cached, thread, get, post, activity: () => activity.slice(),
      cast: () => cast.map((p) => personOut(p.id)),
      on(k, f) { (listeners[k] || (listeners[k] = [])).push(f); return () => { listeners[k] = listeners[k].filter((x) => x !== f); }; },
    };
    return api;
  }

  return { createSim, ROLE_LIST };
});
