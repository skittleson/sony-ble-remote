<div align="center">

# SONY Alpha Remote

**Use your phone as a remote shutter for your Sony a6400.** No app to install,
no cable, no Sony software — just Chrome.

### [→ Open the remote](https://skittleson.github.io/sony-ble-remote/)

<img src="docs/screenshots/desktop.png" alt="SONY Alpha Remote on desktop" width="720">

</div>

Point your phone at the camera and fire the shutter from across the scene.
Start a video, hold to focus, check zoom, and your photos come out with GPS
coordinates baked in — all from one web page.

**You need:** a Sony a6400, and Chrome or Edge on an Android phone, Mac, or
Windows PC. iPhone and Firefox can't work — those browsers have no Bluetooth
access on websites.

## Set up once (about a minute)

1. **Switch on Bluetooth remote control in the camera.**
   Press MENU → the globe (Network) tab → **Bluetooth Rmt Ctrl** → **On**.

   ![Network menu with Bluetooth Rmt Ctrl set to On](docs/screenshots/bluetooth-rmt-ctrl-on.jpg)

   Photo: [Alpha Shooters](https://www.alphashooters.com/sony-rmt-p1bt-setup-guide/). Requires camera
   firmware 2.00 or later. Sony's own guide: [Bluetooth Rmt Ctrl](https://helpguide.sony.net/ilc/1810/v1/en/contents/TP0002392817.html).

2. **Put the camera in pairing mode.**
   MENU → globe (Network) → **Bluetooth Settings** → **Pairing**.

3. **Pair your phone.** In your phone's Bluetooth settings, tap **ILCE-6400**
   and accept the prompts on both devices.

4. **Open the remote and shoot.**
   Tap [Open the remote](https://skittleson.github.io/sony-ble-remote/), tap
   **Connect**, pick **ILCE-6400**, and accept the pairing prompt. Now fire the
   shutter, hold to focus, or start recording — the status lights on the page
   react live.

**Tip:** after it's working once, add it to your home screen (Chrome menu →
*Add to Home screen*) so it opens like an app, one tap from your camera bag.

## What you can do

<img src="docs/screenshots/mobile.png" alt="SONY Alpha Remote on mobile" width="300">

- **Fire the shutter** — the same half-press, full-press sequence as a hardware remote.
- **Hold to focus** — press and hold for continuous autofocus; the page shows when focus is acquired.
- **Record video** — start and stop recording from your phone.
- **Zoom and AF-ON** — optical zoom, focus in/out, and back-button focus.
- **Live status** — focus, shutter, and recording state stream from the camera.
- **GPS tagging** — your phone's location is sent to the camera so photos carry coordinates. (One-time: turn on the camera's Location setting in the menu, then reconnect. If it's off, the page tells you instead of failing quietly.)
- **One-tap reconnect** — the page remembers your camera.

## Having trouble?

**"No Services matching UUID…" or the camera connects but nothing happens.**
The pairing went bad. On your phone: Bluetooth settings → ILCE-6400 → Forget,
then redo the setup steps above. Restarting Chrome or Bluetooth alone won't
fix it — the pair must be redone.

**Connects, then drops.** Only one app can talk to the camera at a time. Close
Imaging Edge Mobile (or any other camera app) and reconnect.

**Can't find the camera in the list.** Check step 1 — Bluetooth Rmt Ctrl must
be On — and that no other phone is already connected to the camera.

**Photos have no GPS.** Turn on the Location setting in the camera's menu
(Network or Setup tab), then disconnect and reconnect — the camera only reads
that setting when you connect.

**Record button does nothing?** Each press toggles recording on or off. The
button pauses briefly while the camera confirms.

Still stuck? [Report a bug](https://github.com/skittleson/sony-ble-remote/issues) —
or open the page's built-in Troubleshooting section for the same fixes in more detail.

## For developers

Protocol internals, JavaScript examples you can copy, the reverse-engineering
notes, and how to run or test the code: **[TECHNICAL.md](TECHNICAL.md)**.
There's also an interactive [3D walkthrough](https://skittleson.github.io/sony-ble-remote/viz.html)
of one shutter press, an [API reference](https://skittleson.github.io/sony-ble-remote/docs.html),
and the [troubleshooting details](TECHNICAL.md#troubleshooting-developer-notes).

<div align="center">

Reverse-engineered from Sony's Imaging Edge Mobile. Not affiliated with Sony.

</div>
