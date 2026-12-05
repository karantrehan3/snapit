<p align="center">
  <img src="build/icon.png" alt="snapit" width="128" height="128" />
</p>

<h1 align="center">Snap It</h1>

<p align="center">
  A local-only capture tool for QA — screenshots, recordings and full web-app sessions
  (console, network, every click), kept in a library and turned into a report you can send.
</p>

<p align="center">
  <img alt="platform" src="https://img.shields.io/badge/macOS-supported-success" />
  <img alt="windows-linux" src="https://img.shields.io/badge/Windows%20%7C%20Linux-experimental-orange" />
  <img alt="electron" src="https://img.shields.io/badge/Electron-42-47848F?logo=electron&logoColor=white" />
  <img alt="react" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" />
  <img alt="license" src="https://img.shields.io/badge/license-MIT-green" />
</p>

---

## Demo

<!-- TODO: record a short capture → annotate → copy/record clip (snapit snapping itself!),
     save it as docs/demo.gif, and uncomment:
<p align="center"><img src="docs/demo.gif" alt="snapit in action" width="760" /></p> -->

> 🎬 _A short demo GIF is on the way — snapit, snapping itself._

## What it is

**snapit** is a desktop app with one window — Overview, Captures, Analytics, Claude Code,
Settings, About — that stays resident in the menu bar when closed, so its global hotkeys keep
working. It gives you three capture modes behind those hotkeys, a fourth for web apps, and an
editor for images you already have:

- **Screenshot** (`⌘⇧9`) — freeze the screen, drag a resizable selection box, annotate it, then
  copy or save.
- **Record** (`⌘⇧8`) — pick any screen or window, optionally crop to a region, choose 30/60 fps and
  audio, and record to a native `.mp4`.
- **Record silent** (`⌘⇧7`) — same source/region picker and frame rate, with no audio. Saves a
  silent `.mp4` by default, or an animated `.gif` if you switch the format toggle.
- **Capture a web app** — opens Chrome under snapit's control and records the console, network,
  navigations and every click and form fill into one bundle, with a report and a Playwright
  skeleton.
- **Open image** — right-click a `PNG` / `JPG` / `WEBP` in Finder → **Open With → snapit** (or
  **New capture → Open an image** in the app), annotate it with the full toolset, and save a copy or
  overwrite the original.

Everything stays on your machine — captures go to the clipboard or a folder you choose, and every
capture in that folder shows up in the app's library. Nothing is uploaded anywhere.

## Features

**Screenshot & annotate**

- Freeze-frame capture of the display under the cursor, at native (Retina) resolution.
- A selection box that's a live window into the frozen screen — **movable** and **corner-resizable**.
- Annotation tools: rectangle, ellipse, arrow, line, pen and text (`T`).
- **Redaction** — solid or pixelated, for QA environments that mirror production data.
- Color presets plus a custom-color popover; **Cmd+Scroll** adjusts stroke thickness with a live
  size preview.
- Move / select / delete shapes, resize via handles, and full **undo / redo**.
- Output: **Copy** (or `⌘C`), **Save** (timestamped PNG to your folder), or **Save As…** (dialog).

**Screen recording**

- Source picker for any screen or window; full-screen or **region** crop.
- **30 / 60 fps**, with optional system audio and microphone (mixed when both are on).
- **Quality** — `High` / `Balanced` / `Small`, setting the frame size and the encoder's quality
  target together. **Balanced** (default) aims at the size and clarity OBS achieves on the same
  footage.
- Native **`.mp4`** (H.264 High profile / AAC), encoded with **WebCodecs at constant quality** — bits
  follow the content, so a static screen costs almost nothing and a fast scroll gets what it needs.
- **Mark moments while recording** — markers land on the recording's timeline and can be renamed
  or deleted afterwards in the app.
- **Keep only the last N seconds** — choose the window before you record; older footage is
  dropped.
- **Annotate while recording**, burnt into the frame.
- The record bar remembers your fps, quality, retro window and audio choices.
- A **draggable Stop pill** floats over the screen; the rest of the overlay is click-through. The
  pill is excluded from the recording itself, so your captures stay clean.

**Silent recording — MP4 or GIF**

- Same source picker (screen / window) and region crop as video, but with no audio track.
- **Format toggle** — `MP4` (default) or `GIF`. MP4 is roughly **8× smaller than GIF at better
  quality**: measured on identical frames at the same resolution, GIF took 661 KB where H.264
  managed 110 KB and scored higher for fidelity. GIF has no lossy transform, no motion
  compensation and only 256 colours per frame, so no amount of tuning closes that gap. It stays
  available for the places that still insist on the format.
- **Frame rate** — 15 / 30 / 60 presets or a custom value (5–60 fps, default 30).
- **Quality** — the same `High` / `Balanced` / `Small` control as video, and it matters far more
  here: on 2.4s of real screen content a GIF ranges from **2022 KB** at High down to **314 KB** at
  Small. Neither format encodes the 2× Retina buffer, and GIF is capped harder than MP4 at every
  preset because its size tracks pixel count almost linearly.
- GIF specifics: encoded on-device with [`gifenc`](https://github.com/mattdesl/gifenc) — no external
  tools — using **per-frame palettes** (accurate screen colours, no banding) plus **inter-frame
  differencing** against the accumulated _displayed_ canvas, which keeps files small without leaving
  ghost trails on scrolling content.
- Either format is encoded incrementally while recording, so memory stays bounded.

**Open & edit an image**

- Edit an image that already exists on disk with the same annotation toolset as screenshots — the
  whole image is the canvas.
- Entry points: **Finder → right-click → Open With → snapit** for `.png` / `.jpg` / `.jpeg` /
  `.webp` (snapit registers as an _editor_, so it never becomes your default image handler), or
  **New capture → Open an image** in the app.
- **Save a copy** (default, non-destructive) or **Overwrite original…** (confirmed first); exports at
  the image's native resolution and preserves its format.

**Capture a web app**

- Chrome under snapit's control, collected over the Chrome DevTools Protocol: **console, network,
  navigations and every click and form fill**, with selectors and an ARIA snapshot per action.
- **Two phases.** Setup — signing in, navigating to the broken page — is thrown away. Press
  **Start capture** and the clock restarts, so your sign-in never reaches the report. The session
  bar always says which phase you are in.
- **Response bodies** on every failed request, and on successful `xhr` / `fetch` calls up to 32 KB.
- **A Playwright skeleton** of the session (`generated.spec.ts`), assertions left to you.
- A recording taken during a session lands in the same bundle, so a step or console error seeks
  the video to the moment it happened. Mic and system audio toggles are on the session bar.

**Library, reports and analytics**

- **A library** of every capture in the save folder — recordings, GIFs, stills and web sessions —
  newest first, grouped by day, with filters for Problems, Videos, GIFs, Shots and Web.
- Rows or browse-mode tiles; **rename in place** (renames the folder on disk), reveal, delete, copy
  as Markdown, share, or open in a real browser for its devtools.
- **A report** that reads like a bug report: what went wrong first, then where. A network table
  with a waterfall, a console tab beside it, and every timestamp seeks the video. Markers show as
  pins on a rail under the player.
- **Share** a single `.html` file, or a `.zip` of the bundle when the file would be too big to mail.
- **Analytics across every capture**, built locally from the files on disk.

**App**

- **One window** with a sidebar: Overview, Captures, Analytics, Claude Code, Settings, About. It
  carries a Dock icon; closing it hides it, and it comes back on the route you left.
- The **menu bar** keeps only actions: Screenshot, Record, Record GIF, Capture a web app (or Stop and
  save), Open snapit and Quit — plus an update notice when a newer release exists.
- **Settings** for the hotkeys, save folder and recording audio, persisted across launches.
- Capture overlays are excluded from screen capture (content-protected) so they never bleed into a
  recording.

## Shortcuts

| Action                           | Shortcut               |
| -------------------------------- | ---------------------- |
| Open screenshot capture          | `⌘⇧9` _(configurable)_ |
| Open recording                   | `⌘⇧8` _(configurable)_ |
| Open silent recording (MP4/GIF)  | `⌘⇧7` _(configurable)_ |
| Copy annotated image             | `⌘C`                   |
| Undo / Redo                      | `⌘Z` / `⌘⇧Z` (or `⌘Y`) |
| Delete selected shape            | `Delete` / `Backspace` |
| Adjust stroke thickness          | `⌘` + scroll           |
| Dismiss overlay / stop recording | `Esc`                  |

> Hotkeys use `Ctrl` instead of `⌘` on Windows and Linux.

## Claude Code (MCP)

snapit exposes two kinds of tool to [Claude Code](https://code.claude.com/) over MCP. Screenshots,
so Claude can capture a display or region or hand you the normal overlay and wait while you
select — recording is not exposed, because it produces a file for a human to watch rather than
something an LLM can look at. And **browser sessions**, which are the more useful half: Chrome
running under snapit's control, with its console, network, navigations and every click and form
fill collected, so Claude can be handed the frame, the console error, the failed request and the
repro steps instead of your prose description of them.

**Setup**

1. Run snapit — it starts a local MCP server automatically, no config needed.
2. Open snapit → **Claude Code** in the sidebar → copy the setup command, then paste it into a terminal:
   ```
   claude mcp add --transport http snapit http://127.0.0.1:47317/mcp --header "Authorization: Bearer <token>"
   ```
3. Approve snapit's tool calls the way you'd approve any other MCP tool — Claude Code prompts per
   call by default.

**Tools**

_Screen capture_

| Tool              | What it does                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------ |
| `list_displays`   | Lists connected displays with the ids/bounds the other tools need.                                     |
| `capture_screen`  | Silently captures a full display. Saves a PNG, returns its path.                                       |
| `capture_region`  | Silently captures a rectangle of a display.                                                            |
| `pick_region`     | Opens the normal capture overlay so **you** select (and optionally annotate); waits for you to finish. |
| `recent_captures` | Lists recent captures in the save folder, bundles included.                                            |

_Browser sessions_ — for when the question is why something fails, not what it looks like.

| Tool                    | What it does                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------- |
| `start_browser_session` | Opens Chrome under snapit's control and starts collecting.                                   |
| `stop_browser_session`  | Stops it and writes the bundle; returns what was collected.                                  |
| `get_session_summary`   | What a bundle holds — kind, duration, environment, and the counts worth drilling into.       |
| `get_console_errors`    | Errors and warnings, identical messages collapsed with a count. Info-level chatter left out. |
| `get_failed_requests`   | Requests that returned 4xx/5xx or failed outright. Method, status and URL only.              |
| `get_steps`             | The repro steps, one line each. Pass a step number for its selectors and an ARIA snapshot.   |

Every one of these is **compact by default**. A real session is hundreds of console lines and an ARIA
snapshot per action; returning that raw would spend a context window on noise. `get_steps` lists what
happened with no selectors and no snapshots, and `get_steps` _with_ a step number is how the detail
is fetched — the same discipline `include_image` applies to screenshots. `bundle` is optional
everywhere and defaults to the most recent.

Every capture tool takes an optional `include_image` flag to also return a downscaled inline
preview (capped at 1400px wide) instead of just a path. It's off by default — a full-resolution
screenshot is several MB of base64 and eats a large chunk of the conversation's context.

**Security**

- The server binds to **127.0.0.1 only**; nothing outside the machine can reach it, and Host /
  Origin headers are checked so a malicious webpage in your browser can't reach it via DNS
  rebinding either.
- Every request needs a **bearer token**, generated once per install and never sent anywhere but
  the local client you configure with it (snapit → **Claude Code** page).
- If the token ever leaks, **Regenerate token…** on the **Claude Code** page invalidates it
  immediately and disconnects any client still using the old one.
- `capture_screen` / `capture_region` are silent by design — whatever's on your screen becomes
  visible to Claude the moment it calls one. `pick_region` is the human-in-the-loop alternative if
  you'd rather choose what's shared each time. Grant this to Claude Code with that in mind.

## Install

Grab the latest build for your OS and run it:

| OS                       | File                                     | Notes                                             |
| ------------------------ | ---------------------------------------- | ------------------------------------------------- |
| macOS                    | `snapit-<version>-mac-<arch>.dmg`        | Open the `.dmg`, drag **snapit** to Applications. |
| Windows _(experimental)_ | `snapit-<version>-win-<arch>-setup.exe`  | Run the installer (NSIS).                         |
| Linux _(experimental)_   | `snapit-<version>-linux-<arch>.AppImage` | `chmod +x` and run.                               |

> **Platform support:** snapit is developed and tested on **macOS**. The Windows and Linux builds are
> produced by CI and are **experimental — not yet verified on real hardware**. They should work
> (standard Electron APIs), but expect rough edges, especially on **Linux/Wayland**, where screen
> capture goes through the PipeWire portal and the capture overlay can't be hidden from recordings.
> Unsigned-app warnings also apply (Windows SmartScreen → _More info → Run anyway_; Linux may need
> `libfuse2`). Bug reports from these platforms are welcome.

> **Linux "Open With":** a bare `.AppImage` doesn't register its file associations until it's
> integrated into the desktop (e.g. via [`appimaged`](https://github.com/probonopd/go-appimage) or
> AppImageLauncher). Until then, **Open With → snapit** won't appear in your file manager — use
> **New capture → Open an image** in the app instead, which works everywhere. macOS and Windows register the association
> automatically on install.

<details>
<summary><strong>macOS first-launch notes</strong> (Gatekeeper + Screen Recording)</summary>

snapit is signed with an ad-hoc signature but **not notarized** (notarization requires a paid Apple
Developer account). So macOS blocks the first launch with _"snapit is damaged"_ or _"Apple could not
verify… malware"_. The app is safe — macOS distrusts anything not notarized through the paid program.

- **Open it (easiest):** clear the download quarantine flag, then launch normally:
  ```bash
  xattr -dr com.apple.quarantine /Applications/snapit.app
  ```
- **Or via the UI:** **System Settings → Privacy & Security**, find the "snapit was blocked" notice →
  **Open Anyway**. (Right-click → **Open** also works on some macOS versions.)
- **Screen Recording permission:** grant it to snapit (System Settings → Privacy & Security →
  Screen Recording) on first capture, or frames come back black.
- **Permissions re-prompt after a reinstall/update:** builds are ad-hoc signed, so each new build
  can look like a different app to macOS and Privacy grants (Screen Recording / Microphone) reset.
  If capture stops working or you get stuck prompts, clear snapit's grants and re-grant on next
  launch:
  ```bash
  tccutil reset All com.karantrehan.snapit
  ```
  Then quit and relaunch snapit. _(This goes away once builds are signed with a stable identity.)_

</details>

## Develop

Requires **Node 22** (pinned via Volta).

```bash
npm install
npm run dev          # launch the app (tray + global hotkeys)
npm run typecheck    # type-check main, preload, and renderer
npm run build        # bundle main / preload / renderer into out/
npm run format       # prettier --write .
npm run icon         # regenerate the app + tray icons
```

Run from a terminal that has been granted **Screen Recording** permission (the permission belongs
to the launching process).

## Build installers

The icons live in `build/`; output lands in `dist/`.

```bash
npm run dist:mac     # → dist/snapit-<version>-mac-<arch>.dmg
npm run dist:win     # → dist/snapit-<version>-win-<arch>-setup.exe  (build on Windows)
npm run dist:linux   # → dist/snapit-<version>-linux-<arch>.AppImage
```

Packaging is handled by [`electron-builder`](https://www.electron.build/) via
[`electron-builder.yml`](electron-builder.yml). Each target is best built on its own OS.

### Releases

Pushing a version tag builds all three installers on their native runners and publishes them to the
matching GitHub Release, with notes pulled from [`CHANGELOG.md`](CHANGELOG.md)
([`.github/workflows/release.yml`](.github/workflows/release.yml)):

```bash
# 1. add a "## [x.y.z]" section to CHANGELOG.md, then:
git tag vX.Y.Z
git push --tags
```

## Tech stack

Electron 42 · TypeScript · electron-vite · React 19 · Konva 10. The renderer is **feature-based**
(`src/renderer/src/features/{screenshot,record,gif,session,captures,shell,…}/`), with the Electron main process in
`src/main/`. See [`docs/STATUS.md`](docs/STATUS.md) and [`docs/DESIGN.md`](docs/DESIGN.md) for the
handoff notes and the longer-term roadmap.

## Declaration

snapit is an **independent, personal project**. It is **local-only**: screenshots and recordings
are written to your clipboard or a folder you choose, and the app sends no telemetry. Its only
outbound call is an update check against this repo's latest GitHub release. The optional
[Claude Code (MCP)](#claude-code-mcp) server is a token-gated, `127.0.0.1`-only listener, off the
network by construction. It is
provided **as-is**, with no warranty, under the MIT License.

## License

[MIT](LICENSE) © 2026 Karan Trehan
