# Recording the shutter-fire capture

The visualization in `viz/scene.json` is built from one real shutter-fire round
trip. These three scripts reproduce it on Linux with the a6400 in BLE range.

## One-shot recipe

```bash
# 0. Camera ON, in range. Serve the app:
python3 -m http.server 8080

# 1. Start recording Bluetooth traffic (needs sudo; Ctrl-C stops it):
./record.sh                # writes /tmp/sg-capture.btt

# 2. In another terminal, drive the PWA over CDP (Chrome on :9223):
node drive.mjs             # auto-selects ILCE-6400, or prints MANUAL to pick it

# 3. Stop record.sh (Ctrl-C), then build the scene:
node extract.mjs /tmp/sg-capture.btt
```

`extract.mjs` writes `viz/scene.json` with `source: "live"` and real `tMs`
timings, scrubbing any MAC/IRK. Regenerate the diagram from it with
`node ../build-diagram.mjs`.

## Files

- `drive.mjs` — Chrome DevTools Protocol driver (port 9223). Opens the PWA,
  uses the `DeviceRequestPrompt` domain to auto-select the camera; if that
  domain is unavailable it prints `MANUAL: pick camera in Chrome chooser` and
  you tap the camera name once. Clicks `#connect` then `#shutter`, dumps the
  `#log` lines as JSON.
- `record.sh` — `sudo btmon -w /tmp/sg-capture.btt` wrapper.
- `extract.mjs` — parses btmon ATT writes/notifies into `scene.json`. With
  `--synthetic` (no file) it emits the reconstructed fallback that is committed:
  the verified byte burst `0107 / 0109 / 0108 / 0106` down and `02 A0 20` back,
  fixed 300 ms spacing, `source: "reconstructed"`.

## Note on the committed scene

The committed `viz/scene.json` is the **reconstructed** fallback — byte-accurate
(the burst and notify are copied from `app.js`) but with synthetic timings, so
`viz.html` shows a "reconstructed timings" badge. Run the recipe above against a
real camera to upgrade it to `source: "live"` with genuine per-hop timings.
