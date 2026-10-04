# snapit — Roadmap

> Supersedes the Phase 3–4 roadmap in [`DESIGN.md`](DESIGN.md), which is stale.
> Last updated: 2026-09-19. Current release: 4.0.0.

## Direction

snapit is a local-first capture tool that becomes the **verification layer** for software written by
agents. Three phases:

1. **Jam parity** — a capture stops being a loose file and becomes a bug report with context.
2. **Test writing** — the same captured context becomes Playwright integration tests, authored by
   Claude Code.
3. **Teams** — a second person can see the capture, on infrastructure the customer runs.

The first two are sequenced deliberately: Phase 2 needs a superset of what Phase 1 collects. Build
Phase 1's collector to Phase 2's requirements and Phase 2 is mostly a new MCP surface over data you
already have.

Phase 3 is not sequenced by data, it is sequenced by judgement, and the recommendation is that it
comes last — see its own _Decisions to settle_. It also does not displace the first two: **local-first
is the product, and a default install still has no server, no login and no network.**

---

## The build-once rule

Phase 1 must capture four things it does not strictly need, because Phase 2 cannot be built without
them and retrofitting means re-recording every session.

| Captured in Phase 1                    | Phase 1 uses it for       | Phase 2 needs it for                                            |
| -------------------------------------- | ------------------------- | --------------------------------------------------------------- |
| Timestamped action events              | Repro steps in the report | Correlating each step to a frame, a network window and a marker |
| ARIA snapshot before/after each action | The "what changed" line   | Generating assertions                                           |
| Marker notes (human intent)            | Human context on a report | Test naming and scenario boundaries                             |
| Network HAR + console, timestamped     | Failed-request list       | Asserting on API calls                                          |

Video plus a monotonic timeline serves both: watching the bug in Phase 1, baseline frames and
healing ground truth in Phase 2.

---

## Phase 1 — Jam parity

**Exit criteria:** a developer hits a bug, presses one key, and Claude Code receives the frame, the
console error, the failed request and the repro steps — without typing a description. A human opens
`report.html` and sees the same thing.

**Met, 2026-08-22.** M1.0 through M1.5 are built, and failed responses carry their bodies as of
2026-08-23.

Two gaps remain, both deliberate rather than forgotten:

- ~~A recording and a browser session write separate bundles.~~ **Fixed 2026-08-23.** A session owns
  one bundle and one origin; a recording started while it runs writes its media there and reports
  where it began relative to that origin. `videoTimeSec` converts any session-clock moment onto the
  video's clock, so a repro step or a console error seeks the recording to the frame it happened on.
  A recording taken with no session open still writes its own bundle exactly as before.
- ~~The retro buffer cannot be armed in the background.~~ **Fixed 2026-10-05.** Instant replay
  buffers with no session at all — off by default, armed from Settings, saved with `⌘⇧6`. See M1.2.

### M1.0 — Hygiene

No new features.

- **Re-enable the `T` text tool.** `STATUS.md` calls this an open blocker, but the fixes it lists as
  "already tried" are now in the code with comments asserting they work — the non-`screen-saver`
  always-on-top level (`main/index.ts:167`), `app.focus({ steal: true })` on reveal (`:182`) and a
  deferred textarea focus (`useAnnotationEditor.ts:125`). The tool is still filtered out of the
  toolbar (`Toolbar.tsx:69`) by a TODO pointing at the stale doc. Verify, then delete the filter. If
  it does still blur, the one untried fix is `preventDefault` on the stage mousedown in the text
  branch (`:244`) so the Konva canvas cannot take first-responder back inside the same gesture.
- **Redaction shape.** QA environments mirror production; redaction is table stakes. The background
  is a Konva `Image`, so this is a cropped second copy of it with a filter — mirror
  `mcp/region.ts`'s `toNativeCropRect` for the logical→source-pixel conversion, and cache at the
  export `pixelRatio` or the result comes out soft. Two modes, **solid by default** — pixelated and
  blurred text are both recoverable in some cases, so the safe one is not the opt-in.

**Notarization is the last item, immediately before a wider release.** Deferred 2026-08-21, position
fixed 2026-08-23. It gates nothing else — no feature depends on it — so it earns nothing by being
done earlier, and doing it now would mean carrying a paid certificate and a notarisation step
through every build in between. Meanwhile first launch needs `xattr -dr com.apple.quarantine` and
ad-hoc-signed builds reset Privacy grants on every update, which is a drag on development but only
a real cost once other people are installing it.

When it comes back, the trap is not the config: `build/afterPack.cjs` codesigns manually with
`--deep` while `electron-builder.yml` sets `identity: null`, and notarization needs electron-builder
to sign inside-out with hardened runtime and entitlements, with `--deep` discouraged by Apple. That
conflict has to be resolved first.

### M1.1 — The bundle

- `<name>.snapit/` directory containing `capture.mp4` (or `.png`), `meta.json`,
  `annotations.json`, `report.html`, and later `console.json` / `network.har` / `actions.json`.
- `meta.json`: app version, OS and version, arch, displays with bounds and scale factors, locale,
  timezone, session start, duration, focused app/window trail, markers. All available from APIs
  already imported.
- `report.html` is self-contained: video, synced log gutter, metadata. No server, no viewer app,
  opens in any browser.
- **Do not slow the fast path.** The `⌘⇧9` screenshot-to-clipboard loop is what makes snapit good
  today. Bundles are a session mode, not a tax on every capture.
- `recent_captures` needs to understand directories, not just the four file extensions it filters on
  today.

### M1.2 — Markers and retro-buffer

- **`⌘⇧M` marker** during a session: one-line note, timestamped into the trail. This is also Phase
  2's intent channel — the single highest-value input to test generation, and it costs one text
  field.
- **Retro-buffer:** "save the last N seconds." Bugs are noticed _after_ they happen. This is the one
  capture feature Jam has and snapit does not.

  **Finding (2026-08-22): not a small change, and audio is the blocker.** `mp4Encoder` is a
  single-shot pipeline — `Output` + `BufferTarget` accumulates the whole muxed file, every packet
  goes straight into `EncodedVideoPacketSource`, and finalize writes an index over all of it. There
  is no way to drop the beginning. The right shape is to hold packets in a ring trimmed at keyframe
  boundaries (`KEY_FRAME_INTERVAL_SEC` already gives regular ones) and only create the `Output` at
  save time, rebasing timestamps to zero — `videoSource.add()` is already the funnel, it just gets
  deferred. But audio is handed to mediabunny wholesale via `MediaStreamAudioTrackSource`, which
  pulls from the live track and encodes AAC itself, with no packet-level hook to trim. So:

  - **silent recording** (⌘⇧7) — clean, the ring-buffer approach works as-is;
  - **video with audio** (⌘⇧8) — needs the audio path rebuilt around `AudioEncoder` so its packets
    can be buffered too, or video starts N seconds back while audio starts at zero and the two
    desync.

  **Built (2026-08-22).** `createRetroEncoder` defers all muxing to `finish()`, holding encoded
  video packets and raw PCM in a ring pruned at each keyframe. Audio moved off
  `MediaStreamAudioTrackSource` onto `MediaStreamTrackProcessor` + `AudioSampleSource`, so mediabunny
  still does the AAC encoding but only over the retained window. `createMp4Encoder` is untouched and
  still handles every untrimmed recording. Trimming also rebases the reported duration and the
  markers, which would otherwise both point past the end of the file.

  **Armed in the background (2026-10-05).** The posture change is made. A hidden window holds the
  ring buffer and `instantReplay.ts` arms it from Settings; `⌘⇧6` writes whatever it is holding as a
  normal capture bundle. Three things were made deliberately cheap, because this runs for hours and
  the cost is paid by somebody not thinking about snapit at all: 10 fps, downscaled to a 1280px long
  edge, and no audio — a microphone open permanently is a different product.

  **Off by default, and that default should not change lightly.** Armed, snapit is capturing a
  display continuously and macOS shows its screen-recording indicator the whole time. That is
  correct and is not worked around: somebody who has forgotten this is on should be reminded by
  their own menu bar rather than by a file.

  The failure this feature cannot afford is silence — a buffer that reports armed and is not
  running. So arming logs, a renderer failure outranks a later "off" report, and the re-arm after a
  save goes through a path that cannot be skipped. That last one was a real bug, caught by its test:
  the buffer stopped at the first save while snapit went on reporting it as running.

### M1.3 — The browser collector

- Launch Chrome with `--remote-debugging-port` and a **persistent** `--user-data-dir` (Chrome
  refuses remote debugging on the default profile; persisting our own means logins survive
  sessions). Connect with `playwright-core`'s `connectOverCDP` — one dependency that serves both
  phases, no bundled browser download needed.
- Collect console (`Runtime.consoleAPICalled`, `Log.entryAdded`), network (→ HAR, evaluate
  `chrome-har` before hand-rolling), navigations (`Page.frameNavigated`).
- **Action trail — encapsulate Playwright's recorder.** Do not hand-roll selector generation.
  Playwright's engine (testid preference, role + accessible name, disambiguation by nth) is years of
  tuning and is the single best thing to reuse here. snapit contributes the one thing the recorder
  has no notion of: a **timestamp per action**, so every step correlates to a video frame, a network
  window and a marker. That correlation is what makes assertions inferable, and codegen cannot
  supply it.
- **Spike run 2026-08-22 — every question came back yes.** Against installed Chrome 151 with
  `playwright-core` 1.62.1 and a throwaway profile:

  | Question                                      | Result                                                    |
  | --------------------------------------------- | --------------------------------------------------------- |
  | `connectOverCDP` without `playwright install` | Works. `playwright-core` downloads no browser at all      |
  | `context.tracing` fidelity over CDP           | Full trace: 7 screenshots, `trace.network`, DOM snapshots |
  | `locator.ariaSnapshot()`                      | Works, and reflects post-action state                     |
  | `context._enableRecorder()` (internal)        | Present and callable                                      |
  | Raw CDP console / network                     | Both captured                                             |
  | `Runtime.addBinding` action trail             | Fires with our payload                                    |

  **The important consequence: `_enableRecorder` is optional.** Raw CDP plus `addBinding` plus
  `ariaSnapshot` already covers everything the collector needs, all on supported APIs. And an ARIA
  snapshot yields role and accessible name, which is most of a good selector — `getByRole('button',
{ name: 'Add item' })` — so selector generation does not have to depend on the unsupported
  internal either. Reach for `_enableRecorder` only for disambiguation, pinned, behind a smoke test.

- **ARIA snapshot before and after each action** via `locator.ariaSnapshot()` — public, stable API.
  This is the assertion engine in Phase 2. See the build-once rule.
- **Redaction pass** before anything is written: strip auth headers, cookies and tokens from the HAR.
- ~~Verify tracing fidelity over `connectOverCDP`~~ — done, see the spike table. Screenshots are
  present, so the trace can stand alongside snapit's own video rather than replacing it.

**Built (2026-08-22).** Tray → "Start browser session…" launches Chrome under snapit's control;
stopping it writes a bundle with `console.json`, `network.har`, `actions.json`, `meta.json` and a
report showing steps to reproduce, failed requests and the console. Verified end-to-end against real
Chrome by driving the collector's own browser with Playwright.

Two leaks the live runs caught that reasoning had not:

- Passing the target URL at launch lost every request the first page load made, because Chrome
  starts fetching the moment it has a URL and `Network.enable` is per-session. Launch blank, attach,
  then navigate.
- `ariaSnapshot()` includes input values, so a snapshot taken after someone types into a login form
  carried their password in plain text — a second route entirely from the action trail, which
  redacts properly. All typed values are now stripped from snapshots.

~~**Still open:** response bodies are absent from the HAR, and a recording and a session write
separate bundles.~~ **Both closed.** One bundle per session since 2026-08-23. Bodies arrived for
failures on 2026-08-23 and widened on 2026-08-31 to every XHR/fetch under 32 KB — resource type
first, size second, the line Jam draws. `STATUS.md` has the measurements.

**Verified end to end 2026-09-03**, against real Chrome over CDP with a loopback fixture making one
request of every shape the policy sorts on. It caught a third leak that reasoning had not, in the
same family as the first two: `stop()` disconnected before the response bodies it had asked for came
back, and before the events that decide whether to ask. Stopping straight after the last request lost
all of them — invisible from the tray, where a human takes seconds to click, and exactly what
`stop_browser_session` does when an agent is driving. `stop()` now flushes and drains, both capped.
See `STATUS.md`.

### M1.4 — MCP surface

**Built (2026-08-22).** Six tools: `start_browser_session`, `stop_browser_session`,
`get_session_summary`, `get_console_errors`, `get_failed_requests`, `get_steps`. `bundle` is optional
everywhere and defaults to the most recent, since that is almost always the one being asked about.

Token discipline drove every shape: `get_steps` lists one line per action with no selectors and no
snapshots, and the same tool with a `step` returns that step's detail — the progressive disclosure
`include_image` already applies to screenshots. Console output collapses identical messages into one
line with a count, because a loop logging the same failure four hundred times is one problem.

`mark` was deliberately dropped. Every tool costs context in every session that connects, and an
agent marking a moment in a recording it is not watching earns less than it costs — the ⌘⇧M hotkey
covers the case that matters.

A bundle name arriving from a model is untrusted: `resolveBundleDir` refuses anything resolving
outside the save folder rather than clamping it, since a silently rewritten path would read the
wrong bundle and look like it worked.

### M1.5 — Handoff

**Built (2026-08-22).** Tray → "Copy last report as Markdown" puts the newest bundle on the clipboard
as a paste-ready report: repro steps, failed requests, console with repeat counts, markers, and the
environment. Console output is fenced because it is arbitrary text from someone else's application,
and URLs go in inline code with backticks swapped out — an unbalanced one would end the span early
and spill raw text into whatever it was pasted into.

Tray only, no MCP tool: an agent already has `get_steps`, `get_console_errors` and
`get_failed_requests` and can compose a better ticket than a fixed template, and every tool costs
context in every session that connects.

No Jira/Linear/Slack integrations, as planned. Whoever files the ticket is already signed in to it,
and a paste costs them one keystroke against an OAuth flow and a token to keep alive here.

### M1.6 — Sharing a capture

**The tension, before it is resolved.** A capture is a folder, and everything in it is addressed by
relative path, so it works where it was written and nowhere else. The only way to hand one to
somebody today is Copy as Markdown, which drops the video, the timeline and the network. That is a
real gap — and closing it looks exactly like the thing this roadmap refuses. "Cloud upload,
shareable URLs" is listed under Not in scope, and "cloud bug reports with shareable links" is one of
the three fights to refuse.

**Recommendation: build the file, keep refusing the service.** What Scope discipline is protecting
is not sharing, it is not operating infrastructure — an account system, a bucket, a retention
policy, and a PII posture over QA environments that mirror production. None of that is required to
put a whole report in someone else's hands. A single self-contained `.html` reaches the recipient
with no server, no account and nothing leaving the machine except the file the user sent
themselves. It makes the existing position — "the bundle is the shareable unit" — true, where today
the bundle is shareable only in the sense that a folder can be zipped and reassembled by someone who
knows what to do with it.

So the refusal narrows to what it always meant, and nothing in it is reversed: snapit does not
upload, does not mint URLs, does not host, and never learns who opened a report. `Not in scope`
keeps "cloud upload" and "customer-facing recording links" and loses nothing.

The cost is honest and it is size. Base64 inflates the recording by a third, and the recording is
almost all of the file — measured numbers and the thresholds derived from them are in
`STATUS.md`. Above the threshold the export offers to leave the video out rather than producing an
attachment nobody can send.

**Built (2026-08-25).** Library → Share. One `.html` holding the video as a data URI, the report,
and `meta.json` / `console.json` / `network.har` / `actions.json` / `generated.spec.ts` as
download links off data URIs, so the recipient can still hand the HAR to a viewer or the trail to
their own agent. The media is streamed through a base64 encoder into the output file rather than
`readFile` → `toString('base64')`: measured on a 167 MB recording, 215 MB of resident memory
against 1.15 GB, and 280 ms against 1598 ms. The peak does not grow with the recording — a 560 MB
one costs the same 213 MB.

### M1.7 — A link, without snapit operating a service

Not built. Proposed only, and deliberately: it needs a decision, and the single file may well make
it unnecessary.

The single file solves distribution the way an attachment does. What it does not solve is the case
where the destination only takes a URL — a Jira description, a Slack channel where a 30 MB
attachment is refused, a PR comment. Jam's answer is its own cloud. snapit's, if it wants one at
all, is to upload the same file to infrastructure the user already trusts and already pays for:

| Target                  | What snapit would need           | What it costs                                     |
| ----------------------- | -------------------------------- | ------------------------------------------------- |
| User's S3 bucket        | Credentials, a PUT, a URL scheme | A credential in settings, and the AWS SDK         |
| GitHub gist             | A token, `gh gist create`        | Gists are not private enough for a QA environment |
| Internal share / WebDAV | A path, or a PUT with basic auth | Nothing; it is a file copy                        |

The honest costs, in order:

1. **A stored credential.** snapit holds no user secret today beyond its own MCP token. An S3 key in
   `settings.json` is a new class of thing to protect, and the first thing an attacker with read
   access to the machine would want.
2. **Support surface without control.** A bucket with the wrong CORS or ACL produces a link that
   works for the user and 403s for everyone else, and snapit gets blamed for it.
3. **The retention problem moves, it does not go away.** A report with a real session's URLs and
   error bodies now sits at a guessable URL for as long as the bucket keeps it, and snapit has no
   way to expire it.
4. **It is one line from being the service.** Once uploading exists, "just host it for people who
   have no bucket" is a small feature request and a large reversal.

How often is the wall actually hit? Measured on the captures in the save folder, a browser session
with a recording exports at 4 MB and a session without one at 1 MB. The 25 MB line is five or six
minutes of recording, and a bug report is rarely that. So the honest expectation is that the file
covers most of it, and M1.7 exists for the Jira description that takes no attachment at all.

Recommendation: do not build it until someone hits the wall. If they do, the cheapest version that
is not a reversal is a **user-supplied upload command** — a shell template in settings
(`aws s3 cp {file} s3://bucket/{name} && echo https://…/{name}`) that snapit runs and whose stdout
it treats as the link. snapit stores no credential, implements no protocol, and supports no bucket;
the user's own tooling does all four. It is also the version that works for the internal share and
the artifact store nobody has heard of.

Two costs that version carries and the table above does not. It puts an arbitrary shell command in
`settings.json` and runs it, which is a code-execution surface — self-inflicted, but a file anything
on the machine can write is now a file that runs things. And it fits badly with notarization: a
hardened runtime and a sandbox are exactly the things that make spawning the user's `aws` binary
awkward, and notarization is already the last item on this roadmap. Decide M1.7 after it, not
before.

### M1.8 — A home for reviewing

**Built (2026-09-03).** The library window became a home: the capture list on the left, the capture
itself beside it. Until now snapit had no surface of its own for the thing it exists to produce — you
made a capture in snapit and reviewed it in Chrome, so the moment the work got interesting you left.

**This is not the hosted version, and nothing here reverses M1.6 or M1.7.** No upload, no URL, no
account. The shape borrows from Jam and Loom; the hosting does not. The report is rendered from the
bundle on this machine and shown in a frame on a local scheme.

The decision worth knowing about is that the report is **framed**, not rebuilt in React. Rebuilding
would mean two renderers for one thing — the sortable Network table with its four detail tabs, the
console with its repeat collapsing, the seek script, the sticky player — kept in step by hand. What
framing gives up is that the app cannot put its own controls around the player, since the player is
inside the frame; what it buys is that the in-app view cannot drift from the file a Share sends,
because both come from the same `renderReport` call. `STATUS.md` has the full comparison, the
sandbox the frame runs under, and the two silent bugs that had to be fixed to make it work.

It also retired the report-staleness wart. `report.html` is still written once at capture time and
still never rewritten — a window that reads a capture must not mutate it — but nothing in the app
reads that file any more, and as of M1.10 a shared _folder_ re-renders too.

**Extended 2026-09-03 into the app shell it should have been.** The first pass built a two-pane
window and left the other four windows and the menu-bar navigation in place, which was the wrong
shape: snapit is one window now, with Overview, Captures, Analytics, Checks (listed, not built),
Claude Code, Settings and About as routes. The tray is actions only. First run and the image editor
are still windows, deliberately. `STATUS.md` has the reasoning and the measurements.

### M1.9 — Analytics across captures

**Built (2026-09-03).** The one question snapit can answer and DevTools cannot: DevTools has the
session that is open, snapit has all of them. So the page leads on **which endpoint failed in more
than one capture**, not on how many captures exist.

Local by construction — `analytics.ts` is pure and imports nothing that could reach the network.
The decision was to build the local insight and leave a clean seam for opt-in telemetry without
wiring any of it up; that seam is that a sender would be a separate module consuming this one's
output, with its own setting and its own visible log. Nothing in `Not in scope` moves.

Run against a real save folder it read 55 captures in 29 ms and surfaced a login endpoint failing
across four separate sessions, which no single report showed. The endpoint normalisation is what
makes that possible and is the part to be careful with — see `STATUS.md`.

### M1.10 — Sharing a complete package

**Built (2026-09-03).** M1.6's single file is right while it fits and stops fitting early: base64
costs a third of the recording, so a 33-minute capture is 153 MB on disk and 204 MB as one page.
Share now offers a `.zip` of the bundle as well, where the media is a file at its own size, and it
needed no change to the report because `report.html` already addresses its media by bare filename.

Still no upload, no link, no service. Both shapes are files the user sends by whatever means they
were going to use anyway, so M1.6's argument and M1.7's refusal both stand unchanged.

### M1.11 — The collector as a Chrome extension

**Spike built 2026-10-04; the extension is not wired up.** `Decisions to settle` #3 left an
MV3 extension as the escape hatch "if the friction proves fatal". It has: a snapit-launched
profile means signing in to the app under test again, in a window that is not the one the
tester already works in — and that cost falls on the people least willing to pay it.

**It is a swap, not a rewrite, because `chrome.debugger` speaks CDP.** The same `Network.*`
and `Page.*` events arrive with the same names and params, so of the collector's 1,299
lines roughly 800 are untouched: `har.ts`, `redact.ts` and `levels.ts` entirely, and
`actions.ts` apart from the line that calls the injected binding — `INJECTED_SCRIPT` is
already a content script in all but name. What goes is `chrome.ts` (binary discovery, launch
args) and `landing.ts` (no snapit-launched window to identify), plus the attach half of
`session.ts`.

**The finding that justified spiking it before committing.** `chrome-har` creates a page
only from `frameStartedLoading`, `frameRequestedNavigation` or `navigatedWithinDocument` —
**not** from `frameNavigated`. Forward only the latter and every request lands in its
`entriesWithoutPage` bucket and is dropped: a HAR with zero entries and no error anywhere.
Both are required, for different halves. `collector/tests/relayedHar.spec.ts` pins it by
running a real event sequence through the actual `chrome-har` and asserting the 500 and the
redacted cookie survive.

Three costs, priced:

1. **The debugging infobar.** `chrome.debugger` puts a banner on every attached tab, and it
   lands inside every screen recording; today's launched Chrome shows nothing, since
   `launchArgs` deliberately omits `--enable-automation`. It is dismissable with Cancel but
   returns on tab switches, so dismissing is not a fix. Two real escapes: launching with
   `--silent-debugger-extension-api`, which means controlling the launch and so defeats the
   point; or **installing by enterprise policy, which suppresses the banner entirely** —
   which ties this cost to the distribution choice rather than making it unconditional.
   Not an escape: `chrome.webRequest`, which **cannot read response bodies at all** —
   confirmed against the API reference, which exposes headers, status and timing only.
   That is the signal `a1f4044` went out of its way to capture.
2. **MV3 service-worker death**, the risk `DESIGN.md` §10 flagged, and the one the spike got
   wrong first. The worker is killed after 30s idle — and **`fetch()` does not reset that
   timer**; Chrome's lifecycle docs are explicit that it has its own separate 30s limit.
   What resets the timer is receiving an event or calling an extension API (Chrome 110+).
   So the flush tick also writes to `chrome.storage.session`, and a `chrome.alarms` backstop
   revives the worker if it dies anyway, since `setInterval` does not survive termination.
   Relying on the fetch would have worked while the tab was busy and died the moment a
   tester stopped to read something — the worst possible failure shape for a recording.
3. **A tab allows one debugger client.** Attach rejects when DevTools is already open on it,
   and Chrome detaches the extension if DevTools is opened later. Enterprise host or DLP
   policy can refuse too. All three are states the UI has to explain rather than fail
   silently in — and all three are reasons the launched-Chrome collector stays.
4. **Distribution, undecided** — and now coupled to cost 1, since a policy install is also
   what removes the banner. The spike is a plain MV3 folder so it can be loaded unpacked,
   zipped for the Web Store, or force-installed by policy. Packaging is the last step.

**What it does not change.** `DESIGN.md` §3's fault line still holds: screenshots are
OS-level and the DOM is browser-level. The extension is a better answer to the browser half,
not a replacement for snapit — screen capture, annotation, bundling, reports and MCP are
untouched, and a native dialog or an IDE is still capturable. The shell-plus-modules shape is
doing exactly what it was designed for: one module is being swapped.

**Both collectors stay — this is a second source, not a replacement.** They attach
differently and share everything after that, so the cost of keeping both is two attach paths
over one pipeline. Each covers the other's failure: the extension cannot attach to a tab with
DevTools open, is refused by some enterprise policy, and needs installing at all; the
launched profile cannot reach a session the tester is already signed in to. Which one a
capture used belongs in `meta.json`, because it changes what the trail can be trusted to
contain.

**Loaded and driven in Chrome 154, 2026-10-04.** It attaches, collects, batches to a
loopback receiver, and the events go through `chrome-har`, `redact.ts` and `har.ts`
untouched — a navigation, a `console.error` and a 404 all arrive where the report reads
them. The capture is committed as `collector/tests/fixtures/extension-session.json` so the
claim stays evidence rather than argument.

**And the thing that only shows up by trying it: `--load-extension` is gone.** Chrome 137
removed it from branded builds as an anti-malware measure, so nothing can load an unpacked
extension from the command line any more. Three consequences, and the third is the one that
matters:

- Tooling uses the CDP `Extensions.loadUnpacked` method instead, behind
  `--enable-unsafe-extension-debugging`. That is what the harness does.
- Chrome for Testing and Chromium still honour the flag; branded Chrome does not.
- **snapit cannot install or side-load the extension for anybody.** "Ship the folder inside
  the app and point Chrome at it" is not available. The routes are a human in
  `chrome://extensions` with Developer mode on, the Web Store, or enterprise policy.

#### Decided 2026-10-04: custom install, not the Web Store — for now

The Web Store is the only route that reaches a stranger, and the `debugger` permission
guarantees a manual review: weeks for a first submission, and every update behind the same
queue. For a tool that is not yet trying to reach strangers, that is a cadence tax paid for
nothing. So the extension ships as a folder the user loads themselves, and the Web Store is
revisited when there is an audience that cannot be handed a folder.

What that decision costs and requires, in the order it bites:

- **The extension is an upgrade, never a dependency.** The CDP-launch collector stays as
  the floor, so an install without the extension is a working snapit. Nobody is blocked by
  a route that needs Developer mode.
- **The id had to be pinned.** An unpacked extension's id is the hash of its _absolute
  folder path_, so it differs on every machine and changes if the folder moves — which
  breaks anything keyed to it. `manifest.key` pins it to a public key instead. Verified:
  Chrome loads it as `flhandipbjjgpogpdoemadcebhjlgneo`, the id computed from that key.
- **Pairing had to be inverted, because the first design could not work.** The app was to
  push a token over `chrome.runtime.onMessageExternal`, which only accepts messages from
  other extensions or from web origins in `externally_connectable` — an Electron main
  process is neither. The extension now fetches `/collector/pair` from a fixed loopback
  port and the app verifies the request's `Origin` is exactly that pinned id, which Chrome
  sets and a page cannot forge. The pinned id is what makes the check possible.
- **Unpacked extensions do not auto-update.** Updating the app does not update the
  extension, so the two can disagree about the protocol between them. The extension reports
  its version when it pairs, and a mismatch is the app's job to say out loud.
- **Packaging.** `asar: true` means the folder is not a real directory in the bundle; it has
  to go in `extraResources` so Chrome can be pointed at it, with a Reveal action in the app.
- **Enterprise policy stays documented as a customer option**, not a plan. It is the one
  route with no per-machine step, and it also suppresses the debugging banner — worth
  writing down for any org-sized user, worth nothing for an individual.

**Built 2026-10-04 and shipped in 5.0.0:** the bridge, the action trail, response bodies,
pairing, and the Browser page that explains the install.

### M1.12 — Video, without a second encoder

**Built 2026-10-04.** The extension collects; it does not record. The app does, with the
WebCodecs pipeline that was measured against OBS — so a capture made through the extension
is the same artifact as any other.

**What made it cheap is a measurement, not an API.** `chrome.tabCapture` is the obvious
route and it is the expensive one: a service worker has no DOM and therefore no
`MediaRecorder`, so it needs an offscreen document with its own lifecycle; it captures the
viewport rather than the window, losing the address bar that makes a bug report legible;
it would mean a second encoder to tune, inside an artifact that updates on Chrome's
schedule rather than snapit's; and the recording still has to cross to the app, tens of
megabytes at a time.

None of that is necessary, because of something that had to be checked rather than
assumed: **on macOS `desktopCapturer` reports a Chrome window by its active tab's title
alone** — `"Example Domain"`, with no browser suffix. So a tab title _is_ a window name.
The extension sends the title, `findTabWindow` resolves it to a source id, and the existing
recorder takes it from there. It is the same mechanism the launched browser already used
through its landing page, generalised.

Verified against real windows: an exact title resolves, a decorated one
(`"(478) … - YouTube 🔊"`) resolves by containment, and a title nothing holds resolves to
nothing — which is the case that matters, because it takes the no-video path rather than
recording the wrong window.

**And the recording bar waits.** Snapit launching a browser is a choice already made in
the app, so that path starts immediately. A click in Chrome is not: starting to record
somebody's screen on the strength of a button in another application, with no options and
no chance to decline, is a surprise. The extension path pre-selects the window and opens
the bar — quality, frame rate, microphone, system audio — and nothing starts until Record
is pressed.

**Known limit:** two windows showing the same title means the first is taken. Being wrong
there produces a recording of the wrong window, which is visible immediately, rather than a
silent failure — so it is left rather than guessed at. The source picker is already open at
that point and can be corrected by hand.

---

## Phase 2 — Playwright integration tests

Because M1.3 already captured a timestamped action trail, ARIA snapshots and intent markers, this
phase is mostly a new consumer of existing data.

**Division of labour:** snapit is the sensor, Claude Code is the author (it has the repo — fixtures,
conventions, existing specs), the user's repo is the runner. snapit never owns test execution or
ships its own Playwright version.

**Why not `playwright codegen`:** its recorder is fine, its generator is the weak half. Codegen
writes almost no assertions, guesses one selector with no knowledge of repo conventions, and emits a
linear script with no scenario structure. We reuse the recording approach and replace the generator.

### M2.0 — The skeleton spec

**Built 2026-08-23 — and not the way this was planned.** The milestone assumed `playwright codegen`
was needed for the mechanical part, Playwright's selector generation. The M1.3 spike then found
`_enableRecorder` optional, and M1.3 built a trail that is _richer_ than codegen's: timestamped, with
ranked selector candidates and an ARIA snapshot per action. Shelling out to codegen would now buy
less than we already have, at the cost of an unsupported internal API. The skeleton is generated
from our own trail instead.

`specgen.ts` emits a runnable Playwright file into every session bundle as `generated.spec.ts`. It
picks the best locator each element supports — test id, then role and accessible name, then label,
text, id, and a CSS path only as a last resort because it breaks on any refactor. Redacted fills
become `process.env.TEST_SECRET` rather than a literal. Markers land between the steps they fell
between, converted onto the session clock. Verified by generating from a real live session, not
fixtures.

**It asserts nothing, deliberately.** Which of an action's changes is worth asserting, and what the
test should be called, are judgements the generator has no basis for. The file's header points
whoever opens it — human or agent — at `actions.json`'s `ariaAfter` snapshots, the HAR and the
markers, and says what each is for. `get_session_summary` returns its path so an agent can read it
directly, rather than spending a tool on it.

### M2.1 — Assertion inference

The ARIA delta plus the network window is what codegen never looks at:

| Observed delta                        | Generated assertion                           |
| ------------------------------------- | --------------------------------------------- |
| URL changed                           | `await expect(page).toHaveURL(…)`             |
| New node with `role=alert` / `status` | `expect(getByRole('alert')).toContainText(…)` |
| Text changed in place                 | Assert the new value                          |
| Node disappeared                      | `await expect(…).toBeHidden()`                |
| Successful POST + new list row        | Assert the row exists                         |
| 4xx / 5xx in the window               | Not an assertion — that is a bug, surface it  |
| Nothing meaningfully changed          | Likely a setup step, do not assert            |

Playwright's own `toMatchAriaSnapshot` (1.49+) means the output is idiomatic rather than invented.

**Hard part:** ARIA snapshots are noisy on animations, virtualised lists and volatile ids. The
pruning pass gates this milestone — getting it wrong produces confidently wrong assertions, which is
worse than none.

### M2.2 — Generation skill

Ship a skill with snapit, installed into the user's project: how to read a trail, match repo
conventions, apply the delta rules, split a linear trail into scenarios. Generation happens in the
user's Claude Code, against their repo. No API key in snapit, no inference cost, and it improves as
the model does.

### M2.3 — `promote_to_check`

Write the spec into the user's repo at a configurable path, capture baseline frames, keep the
original recording beside the check as the record of intent.

### M2.4 — `run_checks` and heal

Re-run on demand, report visual diffs back through MCP so an agent can verify its own work before
claiming to be done. When a selector breaks, the agent repairs it against the original recording —
snapit is the only tool that would hold the video, the DOM at that moment and an agent in the same
process.

---

## Phase 3 — Teams, without becoming a service

**Not built. Proposed, with a prototype at [`server/`](../server/README.md) that exists to price it.**

**The tension, before it is resolved.** M1.7 refused to mint a link. `Scope discipline` names "cloud
bug reports with shareable links" as one of three fights to refuse. This phase reopens both, and the
reopening is narrower than it looks.

Read M1.7's four costs again and notice what they have in common. A stored credential, a support
surface without control, a retention problem that moves rather than going away, and "it is one line
from being the service" — every one of them is a cost of **snapit operating infrastructure**. None of
them is a cost of a customer operating it inside their own network, against their own bucket, under
their own retention policy, behind their own SSO.

So the position, and it is the whole phase in one sentence: **snapit ships a server; snapit never
operates one.** No hosted tier. No free-trial bucket. No snapit-owned storage at any price, for
anybody, ever. A team that wants shared captures runs the server themselves. That is the same
relationship snapit already has with the user's repo in Phase 2 — snapit emits, the customer runs —
and it is the reason this is not a reversal of M1.6 or M1.7 so much as a narrowing of what they were
protecting.

**Local mode does not become the degraded one.** This is the load-bearing commitment, and it is the
one worth breaking the phase over. The default install has no server, no login and no network; it is
the product `DESIGN.md` describes under Goals — "stay local-only at first: no servers, no data leaving
the machine" — and it must stay perfect for someone who never signs in. Connected mode is something a
second person's need pulls you into, not something the single user opts out of.

```
Default install                          Opt in, on-prem
───────────────                          ───────────────
snapit desktop                           snapit desktop
  ├── shell / capture / library            └── https ──► snapit server (the customer's)
  └── service ──► save folder                              ├── auth · roles · metadata
        ▲                                                  └── service ──► their S3 / Azure / GCS
        └── the same functions ──────────────────────────────────▲
```

**The service runs on the device by default; it is a separate process only on-prem.**
Settled 2026-09-23, and it is not a small distinction — it decides whether there is one
implementation of "what a capture is and who may touch it" or two. In local mode the app
calls the service functions directly, in its own process: no port, no token, no HTTP hop in
front of the user's own files, and no new way for the app to fail to start. On-prem, the
same functions sit behind a router.

What does _not_ change is that a `http://localhost/...` link is one nobody else can open, so
the local value of this layer is not links — locally a capture is still shared as a file
(M1.6, M1.10). The value is that going on-prem is a transport swap rather than a fork.

### M3.0 — The two seams, and nothing else

**Built 2026-09-23.** `src/main/identity.ts` and `src/main/captureStore.ts`, with only their local
implementations wired: 662 app tests, the app builds and launches, and nothing a user can see
changed. The one decision it forced is recorded below.

The refactor that must land before any team feature, because it is what stops connected mode being a
fork of the app.

Today three modules independently hard-code the same assumption — that the save folder is the truth.
`library.ts` reads it to list, `analytics.ts` reads it to summarise, `share.ts` writes a file out of
it. A server bolted onto that produces a second path through each, and then a third when the first
bug is found in only one of them.

Two interfaces, with only their local implementations wired and no behaviour change at all:

| Seam           | Local                                     | Connected (later)            |
| -------------- | ----------------------------------------- | ---------------------------- |
| `CaptureStore` | today's `library.ts` + `analytics.ts`     | HTTP to the server           |
| `Identity`     | the installer: owner, `can()` always true | role from the server's token |

The test that this was done right is that **no view branches on mode**. A component asks
`identity.can('analytics:read:workspace')`, never `if (connected && role === 'admin')`. In local mode
every answer is yes, because it is one person's own machine and their own save folder — a single user
must never meet a permission check.

`share.ts` is deliberately not one of the seams. It is a file producer: it picks a shape and writes
bytes. Uploading is not a fourth shape, it is a different `CaptureStore`, and treating it as a shape
is how sharing becomes the only connected feature while listing, analytics, delete and rename stay
local forever.

#### Locally, the folder is the truth — and there is no local database

The decision M3.0 forced, and the one worth defending later when somebody proposes an index.

A capture is a folder. People move them, rename them in Finder, drop them on a colleague, delete them
out of the Trash — and today all of that works, because `listLibrary` re-reads the directory and
believes what it finds. A metadata store that claimed otherwise would be wrong within a week of
ordinary use, and its failure mode is the worst kind: a capture the app insists exists and cannot
open.

So `LocalCaptureStore` holds no state. It re-reads, exactly as 4.0.0 did. The cost is that anything
the folder cannot hold has nowhere to live locally — which has not bitten, because the mutable thing
that exists so far, a capture's markers, is already written _into the bundle_ by `markerStore.ts`.
That is the same decision one level down, and it is the pattern to follow: bundle-local state goes in
the bundle. If state ever appears that genuinely cannot, it belongs in a cache that reconciles against
the folder on startup, never in a store that outranks it.

**Connected mode is the opposite, and that is fine.** There the server's database is the truth,
because there the bytes are in a bucket nobody is dragging around in Finder. The two stores answer the
same questions from different sources of truth, which is exactly what an interface is for.

#### What the seam exposed

`open`, `reveal` and `edit` used to call `shell` with a path straight from the renderer. They now ask
`locate()`, which returns either a path or a URL — so a connected capture opens its share link, and
the editor, which works on pixels on this disk, refuses loudly rather than opening something empty.
That asymmetry is real and was invisible while everything was a path.

### M3.1 — Identity, starting with the owner nobody signs in as

Installing snapit writes one user record locally and marks it **owner**. No account, no email, no
network — it is a local identity, the same way `mcpToken` is a local secret. That record is what
later gets promoted if the owner chooses to sign in and stand a server up, which is why it exists
before there is anything to authenticate against.

Three roles, as few as will do:

|                                             | user | admin | owner |
| ------------------------------------------- | :--: | :---: | :---: |
| capture, and read the captures they can see |  ●   |   ●   |   ●   |
| file to Jira, Slack                         |  ●   |   ●   |   ●   |
| findings on their own captures              |  ●   |   ●   |   ●   |
| **the workspace-wide analytics roll-up**    |      |   ●   |   ●   |
| manage members, integrations, settings      |      |   ●   |   ●   |
| **mint or revoke a public link**            |      |   ●   |   ●   |
| transfer ownership; cannot be removed       |      |       |   ●   |

Two notes on that table, because both are choices rather than consequences:

1. **There is no read-only role.** A PM who should see bugs but not delete them has nowhere to sit.
   Three is the right number to start with and a fourth is cheap to add; four on day one is a
   permission model nobody can hold in their head. Revisit when someone asks.
2. **The analytics line is not two tiers of one page.** M1.9's whole point is the question DevTools
   cannot answer — _which endpoint failed across more than one capture_ — and that question is
   inherently about other people's sessions. So the split is by scope, not by depth: a `user` sees
   findings on captures they can already open, and the cross-capture roll-up is an admin view.

#### Signing in — built 2026-09-23, with OIDC shaped

`IdentityProvider` splits authentication in two, and the split is the design: **the provider
says who, the workspace says what.** An IdP proves an email; it does not know that the email
is an admin of Web QA, and a provider that could assert a role would be a provider that
could grant itself one. So membership decides, which also means offboarding is removing a
membership rather than touching the IdP.

Two providers. `dev` signs in as any seeded member by typing their email, authenticates
nothing, warns on every use — and `config.ts` refuses it against any storage but `local`, so
a server pointed at a customer's bucket cannot start with it whatever is in its env. `oidc`
is shaped, and `server/src/auth/oidc.ts` records the part worth deciding before anyone
starts: the flow for a desktop app is the **device authorization grant**, not the
authorization code flow, because an Electron app has no trustworthy redirect URI and
embedding a browser to collect a corporate password is the pattern IdPs are moving to block.

On the app side the token lives in the **OS keychain** via `safeStorage`, never in
`settings.json` — that file is world-readable, is written from the renderer's requests, and
gets pasted into bug reports. When no keychain is available snapit stores nothing and you
sign in again next launch, because a plaintext fallback would defeat asking for the keychain
at all.

**A server problem never costs you your own captures.** `session.ts` restores a stored
sign-in in the background and falls back to local when the server does not answer within
four seconds, keeping the session rather than clearing it — a flaky network is not a
sign-out. The app starts local and upgrades; nothing waits on a network call.

Two things connected mode cannot do yet, both recorded rather than hidden. Thumbnails are
absent, because the fix is the server rendering one at upload rather than the app
downloading a 41 MB recording per tile. And analytics keeps the totals it knows from each
manifest but leaves the endpoint tables empty, because M1.9's question — which endpoint
failed across more than one capture — needs every HAR. The fix there is also server-side:
derive the request facts once at `complete`, while the HAR is already in hand.

### M3.2 — Storage the customer owns

`StorageProvider` — `put`, `get`, `head`, `delete`, `list`, `signedUrl` — with S3 (and therefore
MinIO, R2, Ceph, and GCS's S3 endpoint), Azure Blob, GCS, and a filesystem provider for development.
Nothing above the interface learns which one it got.

Three rules that are not negotiable, and the reason each exists:

1. **Bytes never pass through the server.** A recording is routinely 150 MB and a long one is 560 MB
   (`STATUS.md` has the numbers). The server mints a presigned `PUT` and the desktop uploads direct;
   playback redirects to a signed `GET`. A metadata service that streams recordings is a bandwidth
   bill for data snapit does not want and should never hold.
2. **A misconfigured bucket stops the server, not a viewer.** M1.7's second cost arrives exactly as
   predicted otherwise: wrong CORS or a wrong ACL produces a link that works for the uploader and
   403s for everybody else, and snapit gets blamed for someone else's policy. The server writes,
   reads back and deletes a probe object before it accepts a connection.
3. **The filesystem provider is for development.** It is real, it serves byte ranges, and a
   recording seeks in it — but it is the one provider where the bytes do transit the server,
   which is the property the other two rules exist to avoid. Labelled, not quietly shipped.

### M3.3 — A link, inside somebody else's perimeter

What M1.7 could not have without operating a service, M3.2 makes ownable. The link is off by
default, admin-only to mint, revocable, `no-store`, `noindex`, and its slug is 128 random bits rather
than anything enumerable.

M1.7's costs, revisited honestly:

| M1.7's cost                        | What this does to it                                                                                             | Settled?                                                                                                |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 1. A stored credential             | Moves it off the laptop. The customer's server holds the bucket key; the desktop holds a scoped, expiring token. | **Improved, not removed.** The secret still exists, somewhere with a better threat model.               |
| 2. Support surface without control | Preflight fails the boot rather than the viewer.                                                                 | **Mostly.** Preflight cannot see a CORS rule only a browser would trip.                                 |
| 3. Retention moves                 | Keys nest `orgs/…/workspaces/…/captures/…`, so the customer's own lifecycle rule can expire a prefix.            | **No — and deliberately so.** It is now the customer's problem because it is the customer's data.       |
| 4. One line from being the service | snapit stores no bytes, ever. "Just host it for people with no bucket" is a new subsystem, not a flag.           | **Yes. This is the real answer**, and it is why the no-hosted-tier rule is a rule and not a preference. |

### M3.4 — Integrations, once there is somewhere to keep a connection

`markdown.ts` made the right call for a local tool and says so in its own doc comment: whoever files
the ticket is already authenticated to Jira, and a paste beats an OAuth flow and a token to keep
alive. What changes in connected mode is not that pasting got worse — it is that a _workspace_ can
hold one connection instead of every developer holding their own.

One neutral payload, adapters that render it. The payload knows nothing about ADF or Block Kit; the
adapters know nothing about captures. A third target is then a file, not a project. Every target
gets a `preview` that sends nothing, because an integration whose output can only be seen by using it
is one people file once and then stop trusting.

### What the prototype at `server/` established

Built 2026-09-19, deliberately isolated: nothing in `src/` imports it, the Electron build does not
reference it, and it adds no dependency to the app.

Worth knowing before this phase starts:

- The two-phase direct upload works end to end, and `complete` must `HEAD` every object before
  marking a capture ready — otherwise a failed upload becomes a share link that renders a broken
  player to whoever it was sent to.
- **`report.html` addresses its media by bare filename**, which is what makes the folder, the `.zip`
  and M1.8's framed view all work from one `renderReport` call — and which breaks the moment the
  page is served from a URL. The prototype substitutes the one `src` attribute. The better fix is to
  re-render server-side with `ReportOptions.mediaSrc`, which `report.ts` already supports; that means
  sharing the renderer between app and server, and it is the one decision in this phase that touches
  the desktop app. **Undecided.**
- SigV4 presigning is ~120 lines and needs no AWS SDK, which keeps the dependency argument off the
  table. Verified against AWS's published canonical-request hash and differentially against `aws4`.
- What it does **not** establish: no live bucket, no live Jira or Slack call, no real auth (HMAC
  tokens stand in for OIDC), and a JSON file stands in for a database.

### Decisions to settle before M3.0

1. **Does Phase 3 come before or after Phase 2?** Phase 2 is the differentiator and Phase 3 is the
   business model, and they compete for the same attention. Recommend finishing Phase 2 first: teams
   are worth more on a tool that writes tests than tests are on a tool that has teams, and M3.0's
   seams are cheap to land at any point.
2. **Does the server share the app's renderer?** See above. It decides whether `report.ts` becomes a
   published contract between two artifacts that version independently.
3. **Is a workspace's storage per-org or per-workspace?** Per-org is simpler; per-workspace is what a
   customer with one regulated product and three unregulated ones will ask for on day two.
4. **What happens to a local library when someone signs in?** Nothing, is the safe answer — the
   server starts empty and only new captures go up. The alternative, a bulk import, means the first
   thing a new deployment does is move gigabytes.
5. **OIDC, or username and password?** OIDC. A customer who wants their own bucket and their own
   server is a customer who has SSO, and being an identity provider is M1.7's first cost in its worst
   form.

---

## Decisions to settle before M1.1

1. **Bundle as directory or zip?** Recommend directory (inspectable, diffable) with export-to-zip on
   demand.
2. **rrweb DOM replay instead of video for web sessions?** Recommend no. It is a second capture
   engine to maintain and it does not serve the any-application identity that is snapit's moat.
3. **Must the collector use a snapit-launched browser?** Yes for v1. Attaching to an already-open tab
   in the user's normal Chrome requires an MV3 extension; build one only if that friction proves
   fatal.
4. **Where do generated specs land?** User's repo, configurable path. snapit never runs them.
5. **How much of Playwright's recorder do we encapsulate?** Decided: all of its selector generation,
   none of its output format. The emitted code is a skeleton, not the source of truth — it carries no
   timestamps, so it cannot be correlated to frames, network windows or markers.

## Scope discipline

Three fights to refuse:

- **Automating a browser the agent controls** — Playwright MCP and chrome-devtools MCP own it, are
  first-party and free. Compose, never duplicate.
- **Operating a service** — the fight is not sharing and never was. The bundle is the shareable
  unit, and as of M1.6 it is one file that opens anywhere. What is refused is snapit running the
  infrastructure: no hosted tier, no snapit-owned bucket, no free-trial storage, at any price. Phase
  3 ships a server the _customer_ runs; it does not make snapit one. Read M1.6, M1.7 and Phase 3
  before reopening this, in that order.
- **Generating tests by reading the diff** — wrong end of the problem; it inherits the agent's own
  misreading of intent. snapit starts from an observed human demonstration.

## Not in scope

snapit-hosted storage of any kind, snapit-operated servers, accounts snapit holds, iOS capture,
customer-facing recording links, network capture for native applications (would need a
TLS-intercepting proxy).

Amended 2026-09-19: "cloud upload" and "shareable URLs" used to sit on this list. They moved into
Phase 3 unchanged in substance — a link exists only inside a deployment the customer operates,
against a bucket the customer owns. The line the list is drawing is _who runs it_, which is why the
first two entries are now phrased that way.

## Constraint carried forward

A native runtime port is still undecided, so keep collection at the protocol level. CDP over a
WebSocket is portable TypeScript; native input hooks are not. Nothing in M1.2–M1.3 should be built in
a way a port would have to throw away.
