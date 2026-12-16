# Architecture Visualization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Capture one real shutter-fire round trip and ship it as (a) a Superglass 3D diagram exported to MP4 (or stills) in the README and (b) an orbitable click-through page on GitHub Pages.

**Architecture:** One derived artifact — `viz/scene.json` — is the single contract: hops, bytes, timings from the real capture. A Superglass CLI build script generates `docs/viz/shutter-fire.superglass.json` from it; `viz.html` renders it with three.js (CDN). README embeds the video export plus a badge to `viz.html`.

**Tech Stack:** btmon + Chrome CDP (port 9223) for capture; `npx @inceptionstack/superglass` CLI for the diagram/exports; three.js from CDN for the interactive page; plain ES modules, no build step.

**Spec:** `docs/superpowers/specs/2026-12-15-architecture-visualization-design.md`

## Global Constraints

- No glow anywhere (DESIGN.md bans it): packets are solid `#f53e39` markers; trails by position/opacity fade only, never shadow/blur/luminosity.
- Dark theme tokens from `tokens.css` / DESIGN.md for all visuals.
- The app itself (`app.js` and friends) is untouched; zero dependencies stay zero. three.js is allowed only in `viz.html` via CDN.
- Node stays 25.5; no `npx playwright-core install chromium` — if MP4 export fails without it, export PNG stills instead (Spencer's call).
- Camera MAC / random addresses must not appear in any committed file; scrub to `ILCE-6400` / `xx:xx:...`.
- Real bytes only: shutter burst is `01 07`, `01 09`, `01 08`, `01 06` writes on `FF01`, notify `02 A0 20` on `FF02` (verified in `app.js:219,100`). If capture is synthetic, every timing field is `null` and `"source": "reconstructed"`.
- Commits: conventional style, one per task; no push/PR in this plan.

## Review Focus

- Camera off / out of range during capture → capture step fails loudly with a printed reason; plan must fall back to reconstructed mode, never fabricate timings.
- btmon output contains the camera's real MAC and IRK → scene/derived files scrub identity; raw pcap stays out of the commit unless scrubbed.
- CDP `DeviceRequestPrompt` missing on this Chrome build → documented one-click fallback (user taps camera name in chooser once).
- Superglass export unavailable (no Chromium) → README ships a PNG hero (and strip) instead of MP4; badge text unchanged.
- A reader opening `viz.html` from GitHub Pages with no network to npm CDN → page shows the hop list as plain text (graceful degradation), not a blank canvas.

---

### Task 1: Capture pipeline and scene.json

**Files:**
- Create: `docs/viz/capture/record.sh` (btmon wrapper)
- Create: `docs/viz/capture/drive.mjs` (CDP 9223 driver: open PWA, connect, fire shutter)
- Create: `docs/viz/capture/extract.mjs` (parse btmon log → `viz/scene.json`)
- Create: `viz/scene.json` (generated; committed)
- Create: `docs/viz/capture/README.md` (the recording recipe)
- Test: `tests/scene.test.mjs` (extend existing zero-dep test runner)

**Interfaces:**
- Produces `viz/scene.json`:
  ```json
  { "action": "shutter-fire", "source": "live", "capturedAt": "ISO",
    "layers": [{"id": "pwa", "name": "PWA UI"}, {"id": "chrome", "name": "Chrome Web Bluetooth"},
               {"id": "bluez", "name": "BlueZ + D-Bus"}, {"id": "ble", "name": "BLE link"},
               {"id": "camera", "name": "a6400 RC service"}],
    "hops": [{"id": "h1", "tMs": 0, "dir": "down", "from": "pwa", "to": "chrome",
              "bytes": "0107", "decoded": "RC write: shutter half-press", "note": "…"}],
    "notify": {"bytes": "02A020", "decoded": "status: shutter fired"} }
  ```
  Hops cover the four writes down (each crossing all four boundaries) and the notify back up; `tMs` relative to first write.

- [ ] **Step 1:** Write `tests/scene.test.mjs` asserting: scene.json parses; `action === "shutter-fire"`; layers are exactly the five ids above in order; write hops contain bytes `0107 0109 0108 0106` in order; notify bytes `02A020`; no string matches `/([0-9A-F]{2}:){5}[0-9A-F]{2}/i` anywhere in the file; `source` is `"live"` or `"reconstructed"`.
- [ ] **Step 2:** Run it; expect FAIL (no scene.json yet).
- [ ] **Step 3:** Write `drive.mjs`: connect to `http://127.0.0.1:9223`, open `http://localhost:8080` (serve repo with `python3 -m http.server 8080`), click `#connect` (or app's connect button — read `index.html` for the id), handle `DeviceRequestPrompt.selectPrompt` for `ILCE-6400` (if the domain errors, print `MANUAL: pick camera in Chrome chooser`), wait for connected state, click `#shutter`, wait 1.5 s, print hop timestamps collected from the page's log element.
- [ ] **Step 4:** Write `record.sh`: `sudo btmon -w /tmp/sg-capture.log` started before, stopped after; print a reminder that the camera must be ON and in range, and that `sudo` needs the user present.
- [ ] **Step 5:** Write `extract.mjs`: parse the btmon log's ATT write/notify PDUs on the RC characteristic (`8000FF01` write / `8000FF02` notify — service/char UUIDs per README table), build `scene.json` per the contract, assign `tMs` from packet timestamps, scrub any MAC/IRK to placeholders, set `source: "live"`.
- [ ] **Step 6:** Run the capture for real: `record.sh` + `drive.mjs` (user present for sudo/chooser). Then `extract.mjs`. If the camera or sudo is unavailable, produce scene.json from `extract.mjs --synthetic` (hardcoded verified bytes, `tMs: null`, `source: "reconstructed"`) and say so in the final report.
- [ ] **Step 7:** Run tests; expect PASS. Write `capture/README.md`: exact commands in order, one paragraph.
- [ ] **Step 8:** Commit `feat: capture shutter-fire session and scene contract`.

### Task 2: Superglass diagram + export

**Files:**
- Create: `docs/viz/build-diagram.mjs` (reads `viz/scene.json`, shells `npx superglass` commands)
- Create: `docs/viz/shutter-fire.superglass.json`
- Create: `docs/viz/shutter-fire.mp4` **or** `docs/viz/shutter-fire-*.png` (whichever export works)

**Interfaces:**
- Consumes: `viz/scene.json` (Task 1).
- Produces: the committed diagram file; one media file consumed by Task 4.

- [ ] **Step 1:** `npx @inceptionstack/superglass start`; `superglass new shutter-fire --file docs/viz/shutter-fire.superglass.json`.
- [ ] **Step 2:** `build-diagram.mjs`: one layer per scene layer (bottom→top = camera→pwa), one shape per hop endpoint, connectors in burst order colored `#f53e39` for writes, muted tone for the notify return; run `layout` then `check` and fix reported overlaps until exit 0.
- [ ] **Step 3:** Attempt MP4 export via `superglass export … mp4` with a 3D viewpoint. Exit non-zero (missing Chromium) → export PNG hero (`3d` iso viewpoint) + per-hop stills instead. Do NOT install Chromium.
- [ ] **Step 4:** `superglass stop`. Verify media file exists, <10 MB, and `superglass outline` shows 5 layers.
- [ ] **Step 5:** Commit `feat: superglass 3D diagram of shutter-fire round trip`.

### Task 3: Interactive page `viz.html`

**Files:**
- Create: `viz.html`
- Create: `viz/scene.mjs` (loader + three.js scene builder, CDN import map)
- Modify: `index.html` only if adding a footer link is needed — otherwise no app files.

**Interfaces:**
- Consumes: `viz/scene.json` (fetch).
- Produces: `#viz-canvas`, `#hop-panel` (data-driven side panel), `#hop-list` (plain-text fallback list), play/pause `#play-btn` stepping through `hops[].tMs`.

- [ ] **Step 1:** Write `tests/viz.test.mjs` (no browser): fetch `viz.html` text, assert it contains ids `viz-canvas`, `hop-panel`, `hop-list`, `play-btn`, references `viz/scene.json`, and contains `<noscript` or a no-WebGL fallback branch; assert `viz/scene.mjs` imports three via a CDN URL pinned to a version.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement: stacked planes (one per scene layer, dark fills from tokens), raycast click on node/packet → `#hop-panel` shows hop id, layer boundary crossed, hex bytes, decoded text, note; `#play-btn` animates a `#f53e39` marker through hops in `tMs` order (reconstructed mode: fixed 300 ms spacing with a visible "reconstructed timings" badge); `#hop-list` renders from scene.json before three.js loads and stays visible if WebGL/import fails.
- [ ] **Step 4:** Run tests; expect PASS.
- [ ] **Step 5:** Manual check via CDP 9223 on `http://localhost:8080/viz.html`: page renders, clicking the top node shows hop h1 bytes. Report screenshot path.
- [ ] **Step 6:** Commit `feat: interactive 3D click-through of shutter-fire flow`.

### Task 4: README integration

**Files:**
- Modify: `README.md` (after the "What it does" table)

- [ ] **Step 1:** Insert one section: `<video>` (or hero PNG) linking the repo-hosted media, alt text "One shutter press traveling from PWA to camera", plus a badge-style link `[Interactive 3D](https://skittleson.github.io/sony-ble-remote/viz.html)` and one sentence. No other README changes.
- [ ] **Step 2:** Verify links resolve locally (`viz.html` path; media path relative).
- [ ] **Step 3:** Commit `docs: add 3D architecture visualization to README`.
