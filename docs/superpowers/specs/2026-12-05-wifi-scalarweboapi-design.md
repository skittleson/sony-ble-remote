# Wi-Fi ScalarWebAPI integration — design

**Date:** 2026-12-05
**Status:** draft, pending builder check
**Scope:** add a Wi-Fi control plane to the existing static BLE PWA, using the
camera's ScalarWebAPI over HTTP. Wi-Fi augments BLE; it does not replace it.

## Intent and why

The PWA today talks to the a6400 over BLE only. BLE is a control plane: shutter,
focus, record, zoom, live status, GPS. It cannot do images, live view, or the
camera's settings. The camera has a second radio — Wi-Fi Direct — that serves a
full HTTP/JSON control API (ScalarWebAPI, 311 methods) plus a JPEG liveview
stream and image download. Sony's own Imaging Edge Mobile uses that API for
everything BLE can't do.

The goal is to let the same static PWA, once the phone is on the camera's Wi-Fi
network, unlock those heavier features: browse and download photos, live view,
and full camera control over HTTP. The user installs the PWA as they do today,
then connects the phone to the camera's Wi-Fi in phone settings (the same manual
step Imaging Edge requires). The page detects it is on the camera network and
unlocks the Wi-Fi feature set.

This is a static page. No build step, no framework, no companion app, no server.
That constraint is the whole point of the project and stays.

## Verified transport facts

These came from Sony's decompiled Imaging Edge Mobile source on this machine
(`/tmp/opencode/iem-re`), not from documentation:

- **The camera speaks plain HTTP, not HTTPS.** `com/sony/mexi/webapi/Protocol.java`
  defines `HTTP_POST("http", "http", false, …)` and the MExI orb client uses bare
  `java.net.HttpURLConnection` with no TLS, TrustManager, or certificate handling
  anywhere in the stack. The earlier OpenAPI spec's "HTTPS with a self-signed
  certificate" note was wrong and must be corrected.
- **Endpoint:** `http://192.168.122.1:8080/sony/<service>`. Every call is a POST
  with a JSON-RPC body: `{"method":…,"params":[…],"id":N,"version":"1.0"}`.
  `params` is positional. Responses are `{"id":N,"result":[…],"error":[…]}`.
- **Live view is a JPEG flipbook over HTTP, not RTSP.** `startLiveview` returns a
  URL; the client reads successive JPEG frames (SOI/EOI markers) from an HTTP
  stream. The expo-sony-camera project (built against real cameras) confirms this
  and sets `usesCleartextTraffic` because "Sony camera Wi-Fi networks do not
  provide HTTPS."
- **Auth:** `POST /sony/accessControl actEnableMethods` returns a DeveloperKey;
  IEM exchanges it for a session cookie. Many public APIs work without pairing;
  liveview and some events may require it.
- **No BLE credential handover on this body.** The a6400 exposes no `8000CC00`
  service, so the phone must join the camera's Wi-Fi manually. There is no way
  for the page to switch the phone's network programmatically.

## The browser constraint, and the one that remains

Two browser walls stand between a static HTTPS page and an HTTP camera on a
private IP:

1. **Mixed content.** An HTTPS page fetching an `http://` URL is normally blocked.
   Chrome's **Local Network Access** spec (Chrome 138+) exempts this: a request to
   a private IP literal (`192.168.122.1`) or a `.local` host is exempt from mixed
   content once LNA permission is granted, and the page can declare
   `targetAddressSpace: "local"` on the fetch to make the exemption explicit. This
   wall is solvable within the browser's own spec.
2. **CORS.** For the browser to *read* a cross-origin response, the camera must
   send `Access-Control-Allow-Origin`. Stock Sony firmware almost certainly does
   not. A modified-camera project (`hhb/sony-pmca-webcontrol`) does send it, but
   that is not stock firmware. **This is the open risk.** We cannot verify it
   without the camera on hand.

Because CORS is unverified, the design must work for both outcomes:

- **If the camera sends CORS headers:** full read/write. Live view, downloads,
  status, settings — everything.
- **If it does not:** the page can still *send* commands (fire-and-forget POSTs
  are not blocked by CORS), but cannot read responses. Live view, status, and
  downloads degrade. The page must show "camera did not respond (CORS)" rather
  than fail silently.

The design does not assume CORS works. It probes for it and degrades.

## Goals

- A static PWA that, when the phone is on the camera's Wi-Fi network, unlocks
  Wi-Fi features alongside the existing BLE controls.
- Typed JSON-RPC client generated from the existing OpenAPI spec (311 methods),
  so the call surface is discoverable and typed, not hand-rolled per method.
- Live view as a JPEG flipbook rendered in the page.
- Photo browse and download from the camera's storage.
- Camera settings and shutter over HTTP as an alternative to (or supplement of)
  the BLE control plane.
- Graceful degradation: every Wi-Fi feature reports its state (available /
  blocked-by-CORS / camera-offline) instead of failing silently.
- Keep the no-build, no-framework, no-dependency character of the project.

## Non-goals

- Replacing BLE. BLE stays the pairing and low-latency control path. Wi-Fi is the
  heavy path. Both can be active.
- Programmatic network joining. The phone joins the camera's Wi-Fi in settings;
  the page detects and adapts. No attempt to automate the OS network switch.
- RTSP or a native media pipeline. Live view is a JPEG flipbook over HTTP.
- A companion app, local server, or proxy. Static page only.
- Supporting cameras other than the a6400 in this pass. The API is a6400-shaped;
  capability discovery (`getAvailableApiList`) guards against assuming methods
  exist.
- Treating the camera as a file server. It is not; downloads go through
  ScalarWebAPI content methods, not a static file host.

## Constraints

- Static, no build step, no framework, no dependencies. Plain ES modules, served
  by GitHub Pages over HTTPS.
- Must run in Chrome/Edge on Android (where Web Bluetooth and LNA exist). Safari
  and Firefox lack both Web Bluetooth and LNA; Wi-Fi features are Android-Chrome
  only for now, same as the BLE path.
- The camera is plain HTTP on a private IP. Every fetch must declare
  `targetAddressSpace: "local"` and handle the LNA permission prompt.
- The camera serves a fixed ScalarWebAPI endpoint, not arbitrary files. The page
  cannot be served from the camera itself.
- Only one app can hold the camera's control service at a time. Imaging Edge and
  the PWA cannot both be connected.
- The OpenAPI spec currently mislabels the transport as HTTPS. It must be
  corrected to HTTP as part of this work, or the generated client will be wrong.

## The parts of how the user decided

- **Transport:** pure static page, no companion app. The user rejected the
  local-server and cert-install options.
- **Protocol:** HTTP (matching what the camera actually serves). The user
  confirmed HTTP is preferred; it is also the only thing the camera speaks.
- **Wi-Fi augments BLE.** Both planes coexist. BLE for pairing and fast control,
  Wi-Fi for images, live view, and settings.
- **Manual network join.** The user joins the camera's Wi-Fi in phone settings;
  the page detects the camera network and unlocks features.
- **Graceful degradation.** The page shows what works and what is blocked, rather
  than hard-failing on CORS.
- **Design for both CORS outcomes.** No live test yet; the design must hold
  whether the camera sends CORS headers or not.

## Architecture

### Connection states

The page tracks two independent connection states:

- **BLE** (existing): paired, connected, disconnected. Drives the current control
  surface.
- **Wi-Fi** (new): `offline` | `detecting` | `connected` | `blocked`. Drives the
  Wi-Fi feature set.

A new status row shows the Wi-Fi state. When Wi-Fi is `connected`, the Wi-Fi
feature sections unlock. When `blocked`, they show a "camera did not respond
(CORS)" message. When `offline`, they are hidden or greyed.

### Network detection

The page cannot know the phone's current SSID. It detects the camera network by
probing:

1. On load (and on a user "Check Wi-Fi" tap), fetch
   `http://192.168.122.1:8080/sony/system getMethodList` (or a lighter probe)
   with `targetAddressSpace: "local"` and a short timeout.
2. If a response arrives, the phone is on the camera network → Wi-Fi `connected`.
3. If the fetch throws a CORS error specifically, the phone is on the network but
   the camera blocks reads → Wi-Fi `blocked`.
4. If the fetch times out or refuses, the phone is not on the camera network →
   Wi-Fi `offline`.

The probe is cheap and runs once per page load plus on demand. The user is told
to join the camera's `DIRECT-…:ILCE-6400` network in phone settings if the probe
reports offline.

### JSON-RPC client

A thin typed client wraps the ScalarWebAPI dialect:

```js
// wifi.js — the Wi-Fi control plane
const BASE = 'http://192.168.122.1:8080/sony';

async function call(service, method, params = []) {
  const res = await fetch(`${BASE}/${service}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ method, params, id: nextId(), version: '1.0' }),
    targetAddressSpace: 'local',   // LNA: exempt from mixed content
    mode: 'cors',
  });
  const json = await res.json();
  if (json.error) throw new CameraError(json.error);
  return json.result;
}
```

The client is generated from (or validated against) the OpenAPI spec's
`x-sony-methods` catalogue, so the 311 methods are discoverable and typed. The
spec is the source of truth; the client is a thin layer over it.

### Live view

`startLiveview` returns a URL. The page reads successive JPEG frames from the HTTP
stream (SOI `FF D8` … EOI `FF D9` markers) and paints them onto a `<canvas>` or
swaps an `<img>` src. This is a flipbook, not video; frame rate depends on the
camera and network. `stopLiveview` ends it.

Because live view reads a response stream, it is the first feature to hit the
CORS wall. If blocked, the page shows "live view blocked (CORS)" and offers the
BLE shutter as the fallback.

### Photo browse and download

`getStorageInformation` and the avContent/contentSync methods list what is on the
card. Download fetches the image bytes and offers them via a blob URL or the
Web Share API. Again read-dependent, so CORS-gated.

### Settings and shutter over HTTP

The camera service exposes ~180 property methods (ISO, aperture, shutter speed,
white balance, drive mode, etc.) and `actTakePicture` / `actHalfPressShutter`.
These are POSTs; some are fire-and-forget (send works even if CORS blocks the
read), but reading current values needs CORS. The page shows which settings are
readable vs. write-only under the current CORS state.

### Auth / session

For methods that need pairing, the page runs the IEM flow:
`actEnableMethods` → DeveloperKey → session cookie. Cookies are same-origin per
fetch; the page must send them back. If the camera rejects unpaired calls, the
page reports "pairing required" rather than failing silently.

## What's left to the builder

- **Correct the OpenAPI spec.** It says HTTPS + self-signed cert + RTSP. All
  three are wrong. Fix the transport section to HTTP, and the liveview section to
  JPEG flipbook. This is a prerequisite; a generated client off the wrong spec is
  wrong.
- **Generate or hand-write the typed client.** Decide whether to generate from the
  spec at build time (but there is no build step) or hand-write a thin client
  against the spec's `x-sony-methods`. Likely the latter: a small `wifi.js` that
  reads the spec's method list and exposes typed calls.
- **LNA permission handling.** Detect whether LNA is available, trigger the
  permission prompt on first fetch, and handle denial gracefully.
- **CORS detection.** Distinguish "CORS blocked the response" from "camera is
  offline" from "camera rejected the command." Each needs a distinct UI state.
- **Flipbook renderer.** The JPEG frame parser and canvas/img painter. Decide
  frame rate target and how to handle dropped frames.
- **Download flow.** Blob URL vs. Web Share API vs. save-to-files. Decide which
  and why.
- **UI for the Wi-Fi plane.** Where the Wi-Fi status row and feature sections
  live in the existing layout, following DESIGN.md (dark, Chivo Mono, red-means-
  live, square corners, hairline rules). The Wi-Fi state is a new "live" signal;
  red when connected and answering, grey when offline or blocked.
- **Tests.** The existing test suite mocks the camera. Add a Wi-Fi mock that
  serves ScalarWebAPI responses, including a CORS-blocked variant, so the
  degradation paths are testable without hardware.

## Open questions for the builder check

- Does the LNA permission prompt appear automatically on first fetch to a private
  IP, or does the page need to do anything special to trigger it?
- Can a service worker proxy the camera requests to work around CORS, given the
  LNA mixed-content exemption? (Probably not reliable, but worth a check.)
- Is there a lighter probe than `getMethodList` for network detection, or is
  `getMethodList` cheap enough?
- Does the a6400's `actTakePicture` return the JPEG inline or as a URL to fetch
  separately? (The expo project downloads a returned JPEG URL.)
- What is the exact CORS error shape when the camera blocks a read, so the page
  can distinguish it from other failures?
