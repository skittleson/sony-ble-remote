# Design: Interactive 3D Architecture Visualization for the README

Date: 2026-12-15
Status: approved-pending-review (builder check done; open calls marked)

## Intent and the why

The README explains the app in prose, but the thing that makes this project
special — a browser tab driving a camera through four software layers with no
bridge — only lands when you *see* one request travel the path. Spencer wants
the actual workflow, captured from a real session, shown in the README as a
3D visualization, and — as closely as GitHub allows — something readers can
operate themselves.

## What was decided in conversation (Spencer's calls)

- **Scope: one trip of a single action.** Not the whole session lifecycle.
  One "shutter fire" from button tap to actuator click and back.
- **Capture: live-first.** Drive the PWA in Chrome against the real a6400
  (in BLE range of the fw16 adapter, verified) while `btmon` records the
  wire. Fall back to a byte-accurate synthetic replay from the
  reverse-engineered transcripts if the camera won't cooperate.
- **README style: conceptual animation.** Packets glow and travel between
  stacked layers; hex payloads and ATT opcodes are NOT on screen in the loop.
  Bytes are visible only in the interactive click-through.
- **Interactivity: as far as GitHub allows.** GitHub READMEs strip iframes
  (platform fact, not a preference). So: looping MP4 in the README; the
  interactive click-through lives on GitHub Pages, linked by a badge.

## My calls (rejectable)

- **Recorded action: shutter fire.** Cleanest full round trip — a write going
  down, a state notify coming back up.
- **Interactive viewer: three.js from a CDN on a dedicated static page**
  (`viz.html` served from Pages). This is the only place the repo's
  zero-dependency rule bends, and only for docs — the app itself stays
  dependency-free. The page loads the scene data as plain JSON and does
  raycast-click → side panel with that hop's real payload and timing.
- **No hand-rolled video (Spencer's call).** If Superglass's MP4 export
  can't deliver, the README ships still frames exported from Superglass
  (PNG strip or single hero image) instead of a loop — no hand-authored
  three.js render, no Node upgrade chase, no playwright-core install.
  Node 25.5 stays as-is; anything Superglass needs that Node 25.5 can't do
  counts as "export failed" for this rule.
- **Glow vs DESIGN.md:** DESIGN.md bans glow, so the packets travel as
  solid live-red (`#f53e39`) markers with motion trails implied by
  position, not luminosity. DESIGN.md wins over the earlier concept
  wording.
- **Superglass as the authoring tool.** Installed via
  `npx @inceptionstack/superglass`, driven via its CLI/HTTP API against
  `127.0.0.1:4317`. The diagram is committed as one plain file (e.g.
  `docs/viz/shutter-fire.superglass.json`) so any future session can re-edit
  it. Exports: MP4 (README loop) + glTF/JSON (Pages scene).
- **Layers (bottom → top):** Camera (RC service, actuator) → BLE radio/link
  layer → BlueZ + D-Bus (Linux) → Chrome Web Bluetooth/ATT stack → PWA UI.
  Five stacked planes, one node per hop, one connector path per direction.

## Goals

- README: autoplaying 3D loop of one shutter-fire round trip, styled to
  DESIGN.md, with a badge linking to the interactive version.
- Pages: same scene, orbitable/clickable; each node shows hop name,
  timestamp, real captured bytes (hex + decoded), and one-line explanation
  in Spencer's voice.
- Source of truth committed: the `.superglass.json`, the raw capture
  (trimmed/anonymized — no random address of the camera beyond what's
  already public? MAC is already in README? verify before committing), and
  the derived scene JSON.
- Capture artifacts reproducible: a short script or documented command
  sequence showing how the session was recorded (`btmon` invocation, what
  was clicked).

## Non-goals

- Multi-action or lifecycle animation (scan/pair/connect/keepalive).
- Load simulation / "AI factory" bottleneck features of Superglass.
- Any interactivity claim inside the GitHub README itself beyond the video.
- Changing the app's code, dependency policy, or build.

## Anti-goals

- A diagram that lies: every byte, timing, and hop label must come from the
  real capture (or be marked as reconstructed if the synthetic fallback is
  used).
- A README that becomes a wall of media; one video, one badge.
- The app itself gaining any dependency or weight.

## Constraints

- GitHub README render surface: MP4 (linked from repo) + images only.
- Pages is static (GitHub Pages, no build step in CI today).
- Superglass 0.1: early software, CLI/API may shift; tested on Linux —
  fine here. Node v25.5 present.
- Capture needs: camera powered on, in range, RC service advertising;
  `btmon` needs a privileged run (user approves at execution time).
- Visual style follows DESIGN.md (dark, the project's tokens).

## What's left to the builder

- Superglass scene layout, node/shape choices, animation timing, camera
  path for the MP4 render.
- Viewer page structure (single file vs. small module set under `viz/`),
  how click panels present bytes.
- Exact trim/anonymization of the capture file.
- How to trigger the shutter during capture: drive Spencer's already-running
  Chrome via CDP on port 9223 (throwaway script in /tmp, not a repo
  deliverable). The Web Bluetooth device chooser is a native dialog, but
  Chrome's CDP `DeviceRequestPrompt` domain (experimental, present in
  current Chrome) lets the script select the camera in the chooser without a
  human click. Fallback if that domain is unavailable on this build: user
  clicks the camera's name once during the ~30 s recording.

## Deliverables

1. `docs/viz/shutter-fire.superglass.json` — editable source.
2. `docs/viz/shutter-fire.mp4` — README loop (small, <10 MB, ~8–15 s loop).
3. `viz.html` (+ assets under `viz/`) — interactive Pages page.
4. README changes: video embed + "interactive 3D" badge, minimal prose.
5. `docs/viz/capture/` — trimmed capture + one-file recording recipe.
