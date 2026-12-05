# SONY Alpha Remote

Control a Sony **a6400 (ILCE-6400)** from a static web page — no app, no bridge, no
USB tether, no build step. Built entirely on the [Web Bluetooth](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API)
API and served by GitHub Pages as an installable PWA.

**Live:** https://skittleson.github.io/sony-ble-remote/

The whole app is plain HTML, CSS, and ES modules — open `index.html` and it runs.
The camera is reached only through the browser's Bluetooth stack; nothing is
proxied, and no data leaves your device except the GPS coordinates you choose to
share with the camera.

---

## What it does

| | |
|---|---|
| **Shoot** | Fires the camera's confirmed half-press / full-press sequence over the `8000FF00` service. |
| **Focus** | Press-and-hold to drive continuous AF; the live status board tracks ready vs. acquired. |
| **Record** | Toggle video start/stop. The camera's own notify is the only source of truth for state. |
| **AF-ON / zoom / custom keys** | AF-ON, optical zoom tele/wide, focus in/out, and two custom keys. |
| **Live status** | Focus, shutter, and recording state streamed from the camera's `FF02` notifies. |
| **Geotag** | Pushes your browser's lat/lon + UTC time to the camera so photos get embedded coordinates. |
| **Reconnect** | Remembers the last camera and offers a one-tap reconnect on the next visit. |
| **Install** | Installable as a PWA (home-screen / desktop); the app shell is cached offline. |

---

## Quick start

1. **Camera on.** In the camera menu, set **Network → Send to Smartphone →
   Smartphone Connection** to **ON**. (When it's off, the camera ACKs every write
   at the GATT layer but its application layer never replies — writes are silently
   dropped.)
2. **Open the page** in Chrome or Edge over **https** (or `localhost`). Web
   Bluetooth is not available in Firefox or Safari.
3. **Connect.** Tap **Connect** and pick `ILCE-6400` from the browser's device
   picker. Accept the pairing prompt if one appears.
4. **Shoot.** Fire the shutter, hold to focus, toggle record. Watch the status
   board react live.

To run it locally instead of using the live site:

```bash
npx serve .        # or: python3 -m http.server 8123
# then open http://localhost:8123 (localhost is a secure context, so BLE works)
```

---

## Examples

### Connect and fire the shutter

The connect flow is the standard Web Bluetooth pattern — request a device, get its
GATT server, find the service and characteristics, then write commands and listen
for notifies ([MDN: `requestDevice`](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice),
[`BluetoothRemoteGATTServer.connect`](https://developer.mozilla.org/en-US/docs/Web/API/BluetoothRemoteGATTServer/connect)):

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

// Live status: 3-byte frames, data[1] is the state, data[2] the value.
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

Record is a **firmware toggle** on this body — one command, `01 0f`, starts
recording if stopped and stops it if recording. The camera replies with a
`02 D5` notify (`20` = started, `00` = stopped), which is the only reliable state
signal:

```js
await ff01.writeValueWithResponse(new Uint8Array([0x01, 0x0f]));
// wait for the FF02 02 D5 xx notify to learn the new state — do not assume.
```

### Geotag a photo

Coordinates are written to the `8000DD00` location service as a 91-byte
little-endian payload (lat/lon × 10⁷ as int32, plus a UTC timestamp):

```js
const SVC_LOCATION = '8000dd00-dd00-ffff-ffff-ffffffffffff';
const CHAR_DD11    = '0000dd11-0000-1000-8000-00805f9b34fb';

const svc = await server.getPrimaryService(SVC_LOCATION);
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

> Geotagging only works if the camera's **Location** setting is enabled (see
> [Troubleshooting](#troubleshooting)). The camera only reads that setting at
> connection time, so enable it **before** you connect.

### Install the PWA

The page registers a service worker and ships a web app manifest, so it's
installable. The install button in the footer uses the standard
[`beforeinstallprompt`](https://web.dev/learn/pwa/installation-prompt/) pattern —
the button stays hidden until the browser says the app is installable:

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

On **iOS/Safari** the `beforeinstallprompt` event never fires, so the button stays
hidden — install via **Share → Add to Home Screen** instead.

---

## Troubleshooting

The in-app **FAQ / Troubleshooting** section covers the common cases. The short
version:

### "No Services matching UUID 8000ff00…" on connect

The phone's Bluetooth **bond to the camera is stale or unauthenticated**. The
camera requires an authenticated, encrypted LE link; if the bond is bad, GATT
service discovery returns an empty table and the connect fails. **Fix:** unpair
the camera (Settings → Connections → Bluetooth → ILCE-6400 → Unpair/Forget), then
reconnect from the page and accept the pairing prompt. Restarting the browser or
the Bluetooth stack alone will **not** fix it — the bond must be re-paired.

### Camera won't connect, or keeps dropping

Only **one** app can use the camera's control service at a time. Close Imaging
Edge Mobile and any other camera app, then reconnect. If it still drops,
power-cycle the camera and re-pair.

### "getDevices failed … is not a function"

**Benign.** Some browser builds lack `navigator.bluetooth.getDevices()`; the page
falls back to the device picker automatically. You can ignore this log line.

### Location / GPS not tagging photos

Location transfer is a **camera-side menu setting** with no programmatic BLE
enable on this a6400 (the `DD30`/`DD31` characteristics newer bodies use are
absent). Enable the **Location / Location Information** entry in the camera menu
(Network or Setup), **then reconnect** — the camera only reads it at connection
time. The page detects the disabled state (`DD01` reports `03 01 02 00`, or the
write is rejected with GATT error `0x90`/`0x91`) and pauses GPS pushes with an
on-screen instruction instead of retrying.

### Record button does nothing

Record is a toggle: each click sends `01 0f` (start if stopped, stop if
recording). The button briefly disables while the camera confirms. If the state
ever desyncs, one more click re-toggles it.

---

## How it was reverse-engineered

The protocol was recovered from Sony's **Imaging Edge Mobile** APK (decompiled)
and cross-verified against a live a6400 over GATT:

- **Advertisement** — manufacturer id `301` (Sony), protocol version `0x6400`,
  model code `E1`; a capability byte carries the location/wifi/pairing
  support + enabled bits. The camera literally announces
  `LocationFunctionEnabled=NO` in its own adv when the menu setting is off.
- **`8000FF00`** — remote control: `FF01` writes commands, `FF02` carries 3-byte
  status notifies (`02 3F` focus, `02 A0` shutter, `02 D5` recording).
- **`8000DD00`** — location: `DD11` writes the 91-byte payload, `DD01` notifies
  status (`03 01 02 00` = transfer disabled), `DD21` reads state.
- **`8000EE00`** — pairing: `EE01` write is a no-op on this firmware; OS-level
  bonding is what matters.
- This camera exposes **no** `8000CC00` service, so there is no BLE image
  transfer and no Wi-Fi credential handover — images stay on the Wi-Fi
  (ScalarWebAPI) path.

A full [OpenAPI 3.0.3 reference](docs/sony-camera-api-openapi.yaml) for the
camera's Wi-Fi **ScalarWebAPI** (311 methods, request/response examples, error
codes) is in `docs/` — viewable in the browser via the **API reference** footer
link (Swagger UI).

---

## Requirements

- **Chrome or Edge** on desktop or Android (Web Bluetooth is not in Firefox or
  Safari). On Linux, use native Google Chrome — the Flatpak Chromium is missing
  Web Bluetooth entirely.
- The page must be loaded over **https** or **localhost** (a secure context is a
  browser requirement for Web Bluetooth).
- Camera menu **Network → Send to Smartphone → Smartphone Connection: ON**.
- For geotagging, the camera's **Location** setting enabled (then reconnect).

---

## Files

| File | Purpose |
|---|---|
| `index.html` | The whole UI — inline CSS, no external resources. |
| `app.js` | Connect, shutter/record/focus control, status decode, geotag, PWA install. |
| `geo.js` | The 91-byte `DD11` location payload builder and helpers. |
| `manifest.webmanifest` + `sw.js` | PWA installability and the offline app shell. |
| `icons/` | App icons (192 / 512 + maskable). |
| `docs.html` | Swagger UI viewer for the OpenAPI spec. |
| `docs/sony-camera-api-openapi.yaml` | OpenAPI 3.0.3 reference for the Wi-Fi ScalarWebAPI. |
| `tests/` | Zero-dependency e2e suite — mocks the camera so the control surface is testable without hardware (`node tests/run-tests.mjs`). |

---

## References

- [MDN: Web Bluetooth API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API)
- [MDN: `Bluetooth.requestDevice()`](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice)
- [MDN: `BluetoothRemoteGATTServer.connect()`](https://developer.mozilla.org/en-US/docs/Web/API/BluetoothRemoteGATTServer/connect)
- [Chrome: Communicating with Bluetooth devices over JavaScript](https://developer.chrome.com/docs/capabilities/bluetooth)
- [web.dev: PWA installation prompt](https://web.dev/learn/pwa/installation-prompt/)