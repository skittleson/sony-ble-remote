<div align="center">

# SONY Alpha Remote

**Use your phone as a remote shutter for your Sony a6400.**
No app to install, no cable, no Sony software — just Chrome.

### [→ Open the remote](https://skittleson.github.io/sony-ble-remote/)

<img src="docs/screenshots/desktop.png" alt="SONY Alpha Remote on desktop" width="720">

</div>

Fire the shutter from across the scene. Hold to focus, start video, zoom —
and your photos come out with GPS coordinates baked in.

**Works with:** Chrome or Edge on Android, Mac, or Windows.
iPhone and Firefox can't work — their browsers have no Bluetooth access on websites.

## Set up once (about a minute)

**1. Switch on Bluetooth remote control in the camera.**
Press MENU → the globe (Network) tab → **Bluetooth Rmt Ctrl** → **On**.

<img src="docs/screenshots/bluetooth-rmt-ctrl-on.jpg" alt="Network menu with Bluetooth Rmt Ctrl set to On" width="600">

Photo: [Alpha Shooters](https://www.alphashooters.com/sony-rmt-p1bt-setup-guide/).
Needs camera firmware 2.00+. Sony's guide: [Bluetooth Rmt Ctrl](https://helpguide.sony.net/ilc/1810/v1/en/contents/TP0002392817.html).

**2. Put the camera in pairing mode.**
MENU → globe (Network) → **Bluetooth Settings** → **Pairing**.

**3. Pair your phone.** In your phone's Bluetooth settings, tap **ILCE-6400**
and accept the prompts on both devices.

**4. Open the remote and shoot.** Tap
[Open the remote](https://skittleson.github.io/sony-ble-remote/) → **Connect**
→ pick **ILCE-6400**. Now fire the shutter, hold to focus, or start recording —
the status lights react live.

## Quick tips

- **Install it like an app:** Chrome menu → *Add to Home screen*. One tap from your camera bag.
- **GPS:** turn on the camera's Location setting once, then reconnect — the camera only reads it when you connect.
- **One app at a time:** close Imaging Edge Mobile or the remote won't connect.

## FAQ

**Camera connects but nothing happens?** Unpair it (Bluetooth settings →
ILCE-6400 → Forget) and redo the steps above. Restarting the browser won't fix a bad pair.

**Camera not in the list?** Check step 1 — Bluetooth Rmt Ctrl must be On —
and that no other phone is connected.

**Photos have no GPS?** Turn on the camera's Location setting, then
disconnect and reconnect.

Still stuck? The page has a built-in **Troubleshooting** section, or
[report a bug](https://github.com/skittleson/sony-ble-remote/issues).

---

<div align="center">

**Under the hood:** one static web page talking Bluetooth LE directly —
no server, no build step. Reverse-engineered from Sony's Imaging Edge Mobile.
Protocol internals, code examples and the
[3D walkthrough](https://skittleson.github.io/sony-ble-remote/viz.html): **[TECHNICAL.md](TECHNICAL.md)**.

Not affiliated with Sony.

</div>
