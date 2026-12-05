# Sony a6400 BLE Remote

Control a Sony a6400 (ILCE-6400) camera from a static web page — no app, no bridge,
no USB tether. Built on the **Web Bluetooth** API; served by GitHub Pages.
Installable as a PWA (add to home screen) — the app shell is cached offline,
the camera itself is only reachable through Web Bluetooth.

## What it does

- **Shoot** — fires the confirmed half-press/full-press sequence over the camera's
  `8000FF00` service (`FF01` writes `01 07 → 01 09 → 01 08 → 01 06`).
- **Camera control** — focus hold (press-and-hold), record start/stop, AF-ON, zoom
  tele/wide, focus in/out, and two custom-key buttons, all over `FF01`; the camera's
  `FF02` replies drive a live status board (focus / shutter / recording).
- **Location** — lat/lon shown as plain text in **Settings**, filled from the
  browser's own location and written as a 91-byte location+time payload to `DD11`
  (lat/lon × 10⁷ int32 LE, UTC date/time) so photos get embedded coordinates.

## Requirements

- Chrome or Edge on desktop (Web Bluetooth is not in Firefox or Safari).
  On Linux, use the **native Google Chrome** (`/opt/google/chrome/chrome`) —
  the Flatpak Chromium is missing Web Bluetooth entirely (`navigator.bluetooth`
  is `undefined`) and the page will fail with "getDevices failed".
- The camera's menu **Network → Send to Smartphone → Smartphone Connection**
  must be **ON**. When it is Off, the camera ACKs every write at the GATT layer
  but its application layer never responds — writes are silently dropped.
- The page must be loaded over **https** or **localhost** (browser security
  requirement for Web Bluetooth).

## Usage

1. Open this site in Chrome (or serve the folder locally: `npx serve .`).
2. Turn the camera on.
3. Click **Connect** and pick the camera in the browser's device picker.
4. **Camera control**: **Fire shutter** takes a photo; **Focus (hold)** presses to
   focus and releases when you let go; **Record** starts/stops video; **AF-ON**
   focuses while held. Expand **More controls** for zoom tele/wide, focus in/out,
   and the two custom keys. The **Camera status** board shows the camera's live
   focus/shutter/recording state; the status log shows every reply.
   Note: **Record** is a toggle — each click sends `01 0f`, which starts
   recording if stopped and stops it if recording. `01 0e` is a no-op on
   this firmware. The button disables on click and re-enables when the
   camera's `02 D5` notify arrives (the only source of truth for state).
5. **Location**: the page fills lat/lon from the browser's GPS/Wi-Fi position
   (it asks for permission once) and pushes it to the camera automatically on
   connect, then keeps it updated while connected. The values are shown in the
   collapsed **Info** section. Location transfer is a **camera-side menu toggle**
   — there is no programmatic BLE enable on this a6400 (the `DD30`/`DD31`
   characteristics newer bodies use are absent). If the camera rejects the write
   with GATT error `0x90`/`0x91`, or `DD01` reports `03 01 02 00`, the setting is
   off: enable the Location / Location Information entry in the camera menu
   (**then reconnect** — the camera only reads it at connection time). The page
   detects this and pauses GPS pushes with an on-screen instruction instead of
   retrying.

## How it was reverse-engineered

The protocol was recovered from Sony's Imaging Edge Mobile APK (decompiled) and
cross-verified against the live a6400:

- BLE advertisement: manufacturer id `301` (Sony), protocol version `0x6400`,
  model code `E1`; capability byte carries location/wifi/pairing support+enabled bits.
- `8000FF00` — remote control: `FF01` write commands, `FF02` 3-byte status notifies.
- `8000DD00` — location: `DD11` write payload, `DD01` notify (`03 01 02 00` =
  transfer disabled), `DD21` read state.
- `8000EE00` — pairing: `EE01` write `06 08 01 00 00 00 00` (a no-op on this
  firmware; OS-level bonding is what matters).
- This camera exposes **no** `8000CC00` service, so there is no BLE image
  transfer and no Wi-Fi credential handover — images stay on the Wi-Fi
  (ScalarWebAPI) path.

## Files

- `index.html` — the whole UI (inline CSS, no external resources).
- `app.js` — connect, shutter, status decode.
- `geo.js` — the DD11 location payload builder and helpers.
- `manifest.webmanifest` + `sw.js` — PWA installability and offline app shell.
- `icons/` — app icons (192/512 + maskable).
