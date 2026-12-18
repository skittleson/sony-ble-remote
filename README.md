<div align="center">

# SONY Alpha Remote

Control a Sony a6400 from a static web page. No app, no bridge, no USB tether.

[![Live demo](https://img.shields.io/badge/demo-skittleson.github.io-08090b?style=for-the-badge&logo=googlechrome&logoColor=white)](https://skittleson.github.io/sony-ble-remote/)
![Web Bluetooth](https://img.shields.io/badge/Web%20Bluetooth-API-08090b?style=for-the-badge&logo=bluetooth&logoColor=4fc3f7)
![PWA](https://img.shields.io/badge/installable-PWA-08090b?style=for-the-badge&logo=googlechrome&logoColor=white)
![No build](https://img.shields.io/badge/build-none-c20000?style=for-the-badge)
![License](https://img.shields.io/badge/license-MIT-08090b?style=for-the-badge)

[Try it live](https://skittleson.github.io/sony-ble-remote/) · [Report a bug](https://github.com/skittleson/sony-ble-remote/issues) · [API reference](https://skittleson.github.io/sony-ble-remote/docs.html)

<img src="docs/screenshots/desktop.png" alt="SONY Alpha Remote on desktop" width="720">

</div>

A reverse-engineered Web Bluetooth remote for the Sony a6400 (ILCE-6400). Fire
the shutter, drive focus and record, watch live camera state, and geotag photos,
all from a plain HTML page served by GitHub Pages. There is no framework, no
build step, and no dependencies; the whole app is readable ES modules.

## Contents

- [What it does](#what-it-does)
- [How a single shutter press reaches the camera](#how-a-single-shutter-press-reaches-the-camera)
- [Quick start](#quick-start)
- [Examples](#examples)
- [Troubleshooting](#troubleshooting)
- [How it was reverse-engineered](#how-it-was-reverse-engineered)
- [Requirements](#requirements)
- [Files](#files)
- [References](#references)

## What it does

<table>
<tr>
<td width="50%">

Shoot. Fires the camera's confirmed half-press and full-press sequence.

Focus. Press and hold for continuous AF; the status board tracks ready vs. acquired.

Record. Toggles video start and stop. The camera's own notify is the only source of truth.

</td>
<td width="50%">

AF-ON, zoom, custom keys. AF-ON, optical zoom, focus in and out, and two custom keys.

Live status. Focus, shutter, and recording state streamed from `FF02` notifies.

Geotag. Pushes your browser's lat/lon and UTC time so photos get embedded coordinates.

</td>
</tr>
<tr>
<td>

Reconnect. Remembers the last camera; one tap reconnects on the next visit.

</td>
<td>

Install. Installable PWA; the app shell is cached offline.

</td>
</tr>
</table>

<img src="docs/screenshots/mobile.png" alt="SONY Alpha Remote on mobile" width="300">

## How a single shutter press reaches the camera

One tap on "Fire shutter" sends four writes down through four software layers
and a status notify back up — no bridge, no USB, no app. The bytes are the real
Sony protocol; hop timings in the walkthrough are reconstructed from the app's
300 ms spacing.

**[Open the interactive 3D walkthrough →](https://skittleson.github.io/sony-ble-remote/viz.html)**
(orbit the layers, click any hop to see its bytes)

<img src="docs/viz/shutter-fire.gif" alt="One shutter press traveling from PWA UI down through Chrome Web Bluetooth, BlueZ and the BLE link to the a6400 RC service, with a status notify returning">

**[Spin the 3D model →](docs/viz/shutter-fire.glb)** (GitHub's built-in viewer — drag to orbit, scroll to zoom)

## Quick start

1. Turn the camera on. In the camera menu, turn Bluetooth Remote Control ON,
   and pair the phone with the camera. When remote control is off or the bond
   is missing, the camera ACKs every write at the GATT layer but never replies,
   so writes are silently dropped.

   ![Network menu with Bluetooth Rmt Ctrl set to On](docs/screenshots/bluetooth-rmt-ctrl-on.jpg)

   Photo: [Alpha Shooters](https://www.alphashooters.com/sony-rmt-p1bt-setup-guide/). On the a6400
   (firmware 2.00+) the item is under Network → Bluetooth Rmt Ctrl; see Sony's
   [Bluetooth Rmt Ctrl Help Guide](https://helpguide.sony.net/ilc/1810/v1/en/contents/TP0002392817.html).
2. Open the page in Chrome or Edge over https (or `localhost`).
3. Connect. Tap Connect, pick `ILCE-6400`, and accept the pairing prompt.
4. Shoot. Fire the shutter, hold to focus, toggle record, and watch the status
   board react live.

To run it locally instead of the live site:

```bash
npx serve .        # or: python3 -m http.server 8123
# open http://localhost:8123 — localhost is a secure context, so BLE works
```

## Examples

### Connect and fire the shutter

The standard Web Bluetooth pattern: request a device, get its GATT server, find
the service, write commands and listen for notifies
([MDN: `requestDevice`](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice),
[`connect`](https://developer.mozilla.org/en-US/docs/Web/API/BluetoothRemoteGATTServer/connect)):

```js
const SVC_REMOTE = '8000ff00-ff00-ffff-ffff-ffffffffffff';
const CHAR_FF01  = '0000ff01-0000-1000-8000-00805f9b34fb'; // write commands
const CHAR_FF02  = '0000ff02-0000-1000-8000-00805f9b34fb'; // status notifies

const device = await navigator.bluetooth.requestDevice({
  filters: [{ namePrefix: 'ILCE' }],
  optionalServices: [SVC_REMOTE],
});
const server = await device.gatt.connect();
const svc    = await server.getPrimaryService(SVC_REMOTE);
const ff01   = await svc.getCharacteristic(CHAR_FF01);
const ff02   = await svc.getCharacteristic(CHAR_FF02);

// Live status: 3-byte frames — data[1] is the state, data[2] the value.
await ff02.startNotifications();
ff02.addEventListener('characteristicvaluechanged', (e) => {
  const d = new Uint8Array(e.target.value.buffer);
  if (d[1] === 0xa0 && d[2] === 0x20) console.log('shutter fired');
  if (d[1] === 0xd5) console.log(d[2] === 0x20 ? 'recording' : 'stopped');
});

// Fire the shutter: half-press -> full-press -> release-to-middle -> let-go.
for (const frame of [[0x01,0x07],[0x01,0x09],[0x01,0x08],[0x01,0x06]]) {
  await ff01.writeValueWithResponse(new Uint8Array(frame));
  await new Promise(r => setTimeout(r, 300));
}
```

### Toggle recording

Record is a firmware toggle: one command, `01 0f`, starts recording if stopped
and stops it if recording. The camera replies with a `02 D5` notify (`20` =
started, `00` = stopped), which is the only reliable state signal:

```js
await ff01.writeValueWithResponse(new Uint8Array([0x01, 0x0f]));
// wait for the FF02 "02 D5 xx" notify to learn the new state — do not assume.
```

### Geotag a photo

Coordinates go to the `8000DD00` location service as a 91-byte little-endian
payload (lat/lon × 10⁷ as int32, plus a UTC timestamp):

```js
const SVC_LOCATION = '8000dd00-dd00-ffff-ffff-ffffffffffff';
const CHAR_DD11    = '0000dd11-0000-1000-8000-00805f9b34fb';

const svc  = await server.getPrimaryService(SVC_LOCATION);
const dd11 = await svc.getCharacteristic(CHAR_DD11);

const payload = new Uint8Array(91);
const view = new DataView(payload.buffer);
view.setInt32(11, Math.round(lat * 1e7), true);   // latitude  × 1e7, int32 LE
view.setInt32(15, Math.round(lon * 1e7), true);   // longitude × 1e7, int32 LE
view.setUint16(19, new Date().getUTCFullYear(), true);
payload[21] = new Date().getUTCMonth() + 1;       // month (UTC)
payload[22] = new Date().getUTCDate();            // day
payload[23] = new Date().getUTCHours();           // hour
payload[24] = new Date().getUTCMinutes();         // minute
payload[25] = new Date().getUTCSeconds();         // second

await dd11.writeValueWithResponse(payload);
```

> Geotagging only works if the camera's Location setting is enabled. See
> [Troubleshooting](#troubleshooting). The camera reads it only at connection
> time, so enable it before you connect.

### Install the PWA

The page registers a service worker and ships a web app manifest, so it is
installable. The footer install button uses the standard
[`beforeinstallprompt`](https://web.dev/learn/pwa/installation-prompt/) pattern,
hidden until the browser says the app is installable:

```js
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();          // hold the browser's prompt
  deferredPrompt = e;
  installBtn.hidden = false;   // reveal our own install button
});
installBtn.addEventListener('click', async () => {
  deferredPrompt.prompt();     // hand control back to the browser
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBtn.hidden = true;
});
```

On iOS and Safari the event never fires, so the button stays hidden. Install
via Share → Add to Home Screen instead.

## Troubleshooting

The in-app FAQ / Troubleshooting section covers these. The short version:

### "No Services matching UUID 8000ff00…" on connect

The phone's Bluetooth bond to the camera is stale or unauthenticated. The camera
requires an authenticated, encrypted LE link; with a bad bond, GATT service
discovery returns an empty table and the connect fails. To fix it, unpair the
camera (Settings → Connections → Bluetooth → ILCE-6400 → Unpair/Forget), then
reconnect and accept the pairing prompt. Restarting the browser or Bluetooth
alone will not fix it; the bond must be re-paired.

### Camera won't connect, or keeps dropping

Only one app can use the camera's control service at a time. Close Imaging Edge
Mobile and any other camera app, then reconnect. If it still drops, power-cycle
the camera and re-pair.

### "getDevices failed … is not a function"

This is benign. Some browser builds lack `navigator.bluetooth.getDevices()`; the
page falls back to the device picker automatically. Ignore this log line.

### Location / GPS not tagging photos

Location transfer is a camera-side menu setting with no programmatic BLE enable
on this a6400; the `DD30`/`DD31` characteristics newer bodies use are absent.
Enable the Location / Location Information entry in the camera menu (Network or
Setup), then reconnect, because the camera only reads it at connection time. The
page detects the disabled state (`DD01` reports `03 01 02 00`, or the write is
rejected with GATT error `0x90`/`0x91`) and pauses GPS pushes with an on-screen
instruction instead of retrying.

### Record button does nothing

Record is a toggle: each click sends `01 0f` (start if stopped, stop if
recording). The button briefly disables while the camera confirms. If the state
ever desyncs, one more click re-toggles it.

## How it was reverse-engineered

The protocol was recovered from Sony's Imaging Edge Mobile APK (decompiled) and
cross-verified against a live a6400 over GATT:

| Service | Role |
|---|---|
| `8000FF00` | Remote control. `FF01` writes commands, `FF02` carries 3-byte status notifies (`02 3F` focus, `02 A0` shutter, `02 D5` recording). |
| `8000DD00` | Location. `DD11` writes the 91-byte payload, `DD01` notifies status (`03 01 02 00` = disabled), `DD21` reads state. |
| `8000EE00` | Pairing. `EE01` write is a no-op on this firmware; OS-level bonding is what matters. |

- Advertisement: manufacturer id `301` (Sony), protocol version `0x6400`, model
  code `E1`; a capability byte carries the location/wifi/pairing support and
  enabled bits. The camera announces `LocationFunctionEnabled=NO` in its own adv
  when the menu setting is off.
- This camera exposes no `8000CC00` service, so there is no BLE image transfer
  and no Wi-Fi credential handover; images stay on the Wi-Fi (ScalarWebAPI) path.

A full [OpenAPI 3.0.3 reference](docs/sony-camera-api-openapi.yaml) for the
camera's Wi-Fi ScalarWebAPI (311 methods, request/response examples, error codes)
lives in `docs/`, viewable in the browser via the API reference footer link
(Swagger UI).

## Requirements

- Chrome or Edge on desktop or Android. Web Bluetooth is not in Firefox or
  Safari. On Linux, use native Google Chrome; the Flatpak Chromium is missing
  Web Bluetooth entirely.
- The page must be loaded over https or `localhost`. A secure context is a
  browser requirement for Web Bluetooth.
- Camera menu Bluetooth Remote Control: ON, with the phone paired to the camera.
- For geotagging, the camera's Location setting enabled (then reconnect).

## Files

| File | Purpose |
|---|---|
| `index.html` | The whole UI: inline CSS, no external resources. |
| `app.js` | Connect, shutter/record/focus control, status decode, geotag, PWA install. |
| `geo.js` | The 91-byte `DD11` location payload builder and helpers. |
| `manifest.webmanifest` + `sw.js` | PWA installability and the offline app shell. |
| `icons/` | App icons (192 / 512 + maskable). |
| `docs.html` | Swagger UI viewer for the OpenAPI spec. |
| `docs/sony-camera-api-openapi.yaml` | OpenAPI 3.0.3 reference for the Wi-Fi ScalarWebAPI. |
| `tests/` | Zero-dependency e2e suite. Mocks the camera so the control surface is testable without hardware (`node tests/run-tests.mjs`). |
| `viz.html` + `viz/` | Interactive 3D walkthrough of one shutter press (three.js from CDN; `viz/scene.json` holds the captured hops). |
| `docs/viz/` | Superglass source (`shutter-fire.superglass.json`), exported hero SVG, and the capture pipeline under `docs/viz/capture/`. |

## References

- [MDN: Web Bluetooth API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API)
- [MDN: `Bluetooth.requestDevice()`](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice)
- [MDN: `BluetoothRemoteGATTServer.connect()`](https://developer.mozilla.org/en-US/docs/Web/API/BluetoothRemoteGATTServer/connect)
- [Chrome: Communicating with Bluetooth devices over JavaScript](https://developer.chrome.com/docs/capabilities/bluetooth)
- [web.dev: PWA installation prompt](https://web.dev/learn/pwa/installation-prompt/)

<div align="center">

Reverse-engineered from Sony's Imaging Edge Mobile. Not affiliated with Sony.

</div>