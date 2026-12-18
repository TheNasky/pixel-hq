<div align="center">

<img src="assets/hq.png" width="96" alt="Pixel HQ icon">

# Pixel HQ

### A pixel-art office for your Claude Code agents.

Every Claude Code session gets a desk, a name and a face. See at a glance who is working, who has a question for you, who has something to show and who is stuck.<br>
Pixel HQ only reads the files Claude already writes on your PC: **zero tokens, nothing leaves your machine.**

[**Download for Windows**](https://github.com/TheNasky/pixel-hq/releases/latest) · [**Live demo**](https://pixelhq.vercel.app) · [Leer en español](README.es.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-e07a5f)](LICENSE)
![Platform: Windows](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-5db6ef)
![Zero tokens](https://img.shields.io/badge/tokens%20used-0-6fd38f)
![Status: beta](https://img.shields.io/badge/status-beta-f7c948)

<img src="docs/media/office.gif" alt="Pixel HQ: an office floor full of Claude Code agents at work" width="100%">

<sub>Every screenshot here comes from demo mode: a made-up studio, no real sessions.</sub>

</div>

---

## Why

Running five, ten, twenty Claude Code sessions at once is a superpower, until you lose track of them. Which one is waiting for an answer? Which one finished an hour ago? Which one has been stuck since lunch?

Pixel HQ turns them into an office you can read in one look. It sits in your tray, costs nothing to run and tells you the moment someone needs you.

## What the floor shows

| At the desk | Bubble | Meaning |
|---|:---:|---|
| typing | | working on it |
| hand up | **?** | a question for you: an answer, a plan to approve, a permission |
| holding up a page | **!** | finished something you should look at |
| asleep, on the phone, tossing paper | **X** | stuck: no progress for a while, or failing again and again |
| stretching | **✓** | just finished, nothing for you |
| in the break room | | done a while ago, nothing assigned |

Click anyone to read their thread. Press <kbd>N</kbd> to jump to the next one who needs you.

## Features

- **A live floor plan.** Each project is a floor: the project manager's office, offices for the top agents, open-plan desks and a break room, along a corridor. New hires arrive by elevator, people who finish walk to the break room, and the ones idle for hours leave the building until their thread wakes up.
- **Ranks you can see.** Model and effort show in the outfit: Opus and Fable badges, a blazer for senior, a sharp suit for expert, cat-ear hoodies for juniors, robots for ultracode sessions, a gold nameplate for your starred threads.
- **A cast with personality.** Over 160 characters with names, looks, a bio and a favourite break activity. They come back for new jobs. Rename, restyle or promote anyone.
- **The thread, right there.** The side panel shows the session the way the Claude app does: messages, steps, its checklist, helper agents, and questions with their options. Turn on *Details* to see every tool call.
- **Next one that needs you.** <kbd>N</kbd> walks through every **?**, **!** and **X**, across all your projects and Claude accounts.
- **Popups, tray and hotkeys.** A small card when a session starts needing you, a count on the taskbar icon, <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>H</kbd> to show the office and <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>N</kbd> for the next one. All optional.
- **Activity log.** What finished and who asked for you while you were away, newest first.
- **Reply from the office (optional).** Answer a project thread from the panel. It is typed into claude.ai in the app's own signed-in window, exactly as if you replied there.
- **In the browser too.** The same office runs at `http://127.0.0.1:8791` while the app is open.

<table>
<tr>
<td width="50%"><img src="docs/media/thread.png" alt="A thread with a question"><br><sub>A thread that has a question for you</sub></td>
<td width="50%"><img src="docs/media/floor2.png" alt="A second project"><br><sub>Each project is its own floor</sub></td>
</tr>
<tr>
<td><img src="docs/media/office.png" alt="The office floor"><br><sub>Offices by rank, open plan, break room</sub></td>
<td><img src="docs/media/activity.png" alt="The Activity log"><br><sub>Activity: what happened while you were away</sub></td>
</tr>
</table>

## How it works

No API keys, no plugins, no tokens. Claude Code and the Claude desktop app already keep a record of every session on your PC; Pixel HQ reads it every few seconds.

| Source | Where | What it tells |
|---|---|---|
| Session records | `%LOCALAPPDATA%\Claude-Data\…\claude-code-sessions` | every thread in the Claude app: title, model, effort, archived, starred, last turn |
| Live processes | `~\.claude\sessions` | which sessions are running right now, and whether they wait on you |
| Transcripts | `~\.claude\projects\*.jsonl` | what each one is doing (only the start and the end are read) |
| App storage | the Claude app's local storage | project names |

From that, a small engine (`src/office`) works out each session's state and serves the office on `127.0.0.1`. The window is an Electron app; the same page opens in any browser.

### Privacy

- **Zero tokens.** It never calls a model or any API.
- **Read-only.** It never writes to Claude's files.
- **Local only.** The office server listens on `127.0.0.1` and refuses pages from other sites. No account, no telemetry, no analytics, no update pings.
- **Your settings stay yours.** Names, looks and preferences live in `%APPDATA%\Pixel HQ`, never in the code.
- **The connector is off by default** (see below).

## Install

### Windows app

Download from [**Releases**](https://github.com/TheNasky/pixel-hq/releases/latest):

- `Pixel-HQ-Setup-<version>.exe`: installs for your user (no admin), adds Start menu and desktop shortcuts, starts with Windows in the tray.
- `Pixel-HQ-<version>-portable.exe`: one file, nothing installed.

> **Beta:** the .exe is not code-signed yet, so Windows SmartScreen may warn you the first time. Click **More info**, then **Run anyway**.

You need Windows 10 or 11 and Claude Code sessions in the [Claude desktop app](https://claude.ai/download).

### From source

```bash
git clone https://github.com/TheNasky/pixel-hq
cd pixel-hq
npm install
npm start          # the desktop app
```

| Command | What it does |
|---|---|
| `npm start` | the desktop app (tray, popups, office window) |
| `npm run office` | only the office server, for your browser: http://127.0.0.1:8791 |
| `npm run dev` | the office with live reload on http://127.0.0.1:8792 |
| `npm run demo` | the simulated office on http://127.0.0.1:8795, no Claude needed |
| `npm run state` | prints what the engine sees |
| `npm run dist` | builds the installer and the portable .exe into `dist/` |
| `npm run site` | builds the landing page into `site/` (live demo included) |

## Try it without Claude

```bash
npm run demo
```

opens a made-up game studio with about fifteen agents at work and forty on a break. Questions come up, things get finished, someone gets stuck, new hires walk in. It is the same UI, fed by a simulator (`demo/sim.js`) instead of your sessions. It runs fully in the browser too: that is the [live demo](https://pixelhq.vercel.app).

## The optional connector

Pixel HQ also has a small notification feed that Claude sessions can post to (an MCP server: "I need your answer", "done", "stuck"), with its own popups. It listens on `127.0.0.1:8790` at `/mcp/<secret>`; the secret is generated on first run and kept in `%APPDATA%\Pixel HQ\config.json`.

To reach it from **cloud** sessions on claude.ai, Pixel HQ can run your own Cloudflare tunnel. It does nothing until you set it up:

1. Install `cloudflared` and log in once (`cloudflared tunnel login`), with a domain on your Cloudflare account.
2. In `config.json`, set `"hostname": "notify.your-domain.com"` (and optionally `"tunnelName"`, `"userName"`).
3. Restart Pixel HQ, then use **Copy connector URL** in the tray menu and add it to Claude as a custom connector.

Leave `hostname` empty and no tunnel is ever started.

## Settings and data

Everything lives in `%APPDATA%\Pixel HQ`:

| File | What |
|---|---|
| `office.json` | your office: cast edits, project names, seen marks, look preferences |
| `office-log.json` | the Activity log |
| `config.json` | app settings (popups, sound, hotkeys) and the connector secret |
| `state.json` | the notification feed |
| `app.log` | a short log for troubleshooting |

## Project layout

```
src/main.js        Electron app: window, tray, popups, hotkeys, connector
src/office/        the engine: sources.js (reads Claude's files), engine.js (states), people.js + cast.js
                   (the cast), server.js (127.0.0.1 server), thread.js (transcripts for the panel)
ui/office/         the office UI: rooms, furniture, characters (chibi.js), side panel, settings
demo/              the simulator, its server and the browser shim (no Claude data)
site/              the landing page (static, with the live demo)
tools/             icon, screenshots (capture.js), site build
```

## Roadmap

- macOS and Linux
- Claude Code sessions started from a terminal only (without the desktop app)
- Signed installer and auto-update
- The office in Spanish (the site already is)
- More floor presets and decorations

Ideas and votes welcome in [Issues](https://github.com/TheNasky/pixel-hq/issues).

## Contributing

Issues and pull requests are welcome.

- `npm run dev` serves the office with live reload; `npm run demo` gives you a busy office to work against.
- Keep it cheap to run: static layers are cached and only moving things are redrawn. The target is well under 15% of one CPU core with 40 people on screen.
- Never put personal data in code, fixtures or screenshots. Public screenshots come from demo mode (`npm run capture` makes them).
- Plain JavaScript, no build step for the app.

## License and credits

[MIT](LICENSE) © TheNasky. All art is drawn in code, pixel by pixel.

Pixel HQ is an independent open-source project. It is **not affiliated with, endorsed by or sponsored by Anthropic**. Claude and Claude Code are trademarks of Anthropic, PBC.
