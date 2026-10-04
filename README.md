<p align="center">
  <img src="build/icon.png" alt="snapit" width="128" height="128" />
</p>

<h1 align="center">Snap It</h1>

<p align="center">
  A fast, local-only screenshot &amp; screen-recording tool for QA — Lightshot-style capture,
  on-image annotation, and one-key recording, all from the menu bar.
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

**snapit** is a desktop tray app that lives in your menu bar and gives you four capture modes
behind global hotkeys — plus an editor for images you already have:

- **Screenshot** (`⌘⇧9`) — freeze the screen, drag a resizable selection box, annotate it, then
  copy or save.
- **Record** (`⌘⇧8`) — pick any screen or window, optionally crop to a region, choose 30/60 fps and
  audio, and record to a native `.mp4`.
- **Record silent** (`⌘⇧7`) — same source/region picker and frame rate, with no audio. Saves a
  silent `.mp4` by default, or an animated `.gif` if you switch the format toggle.
- **Instant replay** (`⌘⇧6`) — off by default. Turn it on in Settings and snapit keeps the last 30
  seconds, minute or three minutes of your screen, so a bug you have already hit does not have to
  happen twice. While it is armed snapit is capturing a display continuously, and macOS shows its
  screen-recording indicator the whole time.
- **Open image** — right-click a `PNG` / `JPG` / `WEBP` in Finder → **Open With → snapit** (or use
  the tray's **Open image…**), annotate it with the full toolset, and save a copy or overwrite the
  original.

Everything stays on your machine — captures go to the clipboard or a folder you choose. Nothing is
uploaded anywhere.

## Features

**Screenshot & annotate**

- Freeze-frame capture of the display under the cursor, at native (Retina) resolution.
- A selection box that's a live window into the frozen screen — **movable** and **corner-resizable**.
- Annotation tools: rectangle, ellipse, arrow, line, and pen.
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
  `.webp` (snapit registers as an _editor_, so it never becomes your default image handler), or the
  tray's **Open image…** picker.
- **Save a copy** (default, non-destructive) or **Overwrite original…** (confirmed first); exports at
  the image's native resolution and preserves its format.

**App**

- Background **menu-bar / tray app** (no dock icon) with a branded icon; the image editor is a normal
  window that appears in the Dock / taskbar while open.
- **Settings** window to edit both hotkeys and the save folder, persisted across launches.
- Capture overlays are excluded from screen capture (content-protected) so they never bleed into a
  recording.

### Record the browser you are already signed in to

snapit can launch its own Chrome, and that still works. But it is a fresh profile, so you
sign in to whatever you are testing again, every time. The companion Chrome extension
collects from the tab you are already in — your session, your cookies, your extensions.

1. In snapit, open **Browser** and press **Reveal folder**.
2. Go to `chrome://extensions`, turn on **Developer mode**, press **Load unpacked**, pick
   that folder.
3. Click snapit in Chrome's toolbar on any tab. The first time, snapit asks you to approve
   the connection.

It shows **REC** while collecting.

snapit then opens its recording bar, pointed at that Chrome window, and waits — pick
quality, frame rate and audio, then press Record. The video is recorded by the app, not the
extension, so it is the same quality as any other snapit capture and includes the address
bar.

Two things worth knowing before you try it:

- **Chrome shows a debugging banner** on the tab while snapit collects, because the
  extension uses Chrome's debugger to read the network and the console. It cannot be turned
  off for an extension you loaded yourself, and it will appear in screen recordings.
  Deploying the extension by enterprise policy removes it; nothing else does.
- **It does not update itself.** A folder is not an install, so updating snapit leaves the
  old extension loaded. Press Reload on `chrome://extensions` after an update — snapit
  refuses a session from a version it does not recognise rather than recording a short one.

snapit cannot do any of this for you: Chrome 137 removed the flag that let an application
load an unpacked extension. The extension is an upgrade, never a dependency — an install
that never opens `chrome://extensions` is a working snapit.

## Shortcuts

| Action                           | Shortcut               |
| -------------------------------- | ---------------------- |
| Open screenshot capture          | `⌘⇧9` _(configurable)_ |
| Open recording                   | `⌘⇧8` _(configurable)_ |
| Open silent recording (MP4/GIF)  | `⌘⇧7` _(configurable)_ |
| Save instant replay              | `⌘⇧6` _(configurable)_ |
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
2. Tray → **Claude Code (MCP)** → **Copy setup command**, then paste it into a terminal:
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
  the local client you configure with it (Tray → **Claude Code (MCP)** → **Copy setup command**).
- If the token ever leaks, Tray → **Claude Code (MCP)** → **Regenerate token…** invalidates it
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
> AppImageLauncher). Until then, **Open With → snapit** won't appear in your file manager — use the
> tray's **Open image…** instead, which works everywhere. macOS and Windows register the association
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
(`src/renderer/src/features/{screenshot,record,gif,settings}/`), with the Electron main process in
`src/main/`. See [`docs/STATUS.md`](docs/STATUS.md) and [`docs/DESIGN.md`](docs/DESIGN.md) for the
handoff notes and the longer-term roadmap.

## Declaration

snapit is an **independent, personal project**. It is **local-only**: screenshots and recordings
are written to your clipboard or a folder you choose, and the app makes no outbound network calls
and sends no telemetry. The optional [Claude Code (MCP)](#claude-code-mcp) server is the one
exception — a token-gated, `127.0.0.1`-only listener, off the network by construction. It is
provided **as-is**, with no warranty, under the MIT License.

## License

[MIT](LICENSE) © 2026 Karan Trehan
