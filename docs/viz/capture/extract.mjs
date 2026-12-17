#!/usr/bin/env node
// Parse a btmon capture into viz/scene.json (the scene contract for the
// 3D visualization).
//
// Usage:
//   node docs/viz/capture/extract.mjs /tmp/sg-capture.btt   -> source "live"
//   node docs/viz/capture/extract.mjs --synthetic           -> source "reconstructed"
//
// The parser is intentionally minimal: it scans btmon text lines for ATT
// Handle Value Write packets carrying the RC command characteristic
// (UUID ending 8000FF01) with payloads 0107/0109/0108/0106, and ATT Handle
// Value Notify from FF02 carrying 02A020. Real btmon output formats vary by
// version (btt vs text, hex column layout), so this parser may miss some
// captures — in that case --synthetic is the committed, byte-accurate
// fallback (timings marked reconstructed, never fabricated).

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const LAYERS = [
  { id: 'pwa', name: 'PWA UI' },
  { id: 'chrome', name: 'Chrome Web Bluetooth' },
  { id: 'bluez', name: 'BlueZ + D-Bus' },
  { id: 'ble', name: 'BLE link' },
  { id: 'camera', name: 'a6400 RC service' },
];

const SHUTTER_BYTES = ['0107', '0109', '0108', '0106'];
const SHUTTER_DECODED = ['RC write: half-press', 'RC write: focus', 'RC write: full-press', 'RC write: release'];
const NOTIFY_BYTES = '02A020';
const NOTIFY_DECODED = 'status: shutter fired';

// Each write crosses all four boundaries; the notify comes back up.
// 4 writes x 4 hops down + 4 hops up = 20 hops.
const MAC_RE = /([0-9A-F]{2}:){5}[0-9A-F]{2}/i;

function downHops(bytes, decoded, tMs) {
  // Boundary order top->bottom: pwa->chrome, chrome->bluez, bluez->ble, ble->camera.
  return [['pwa', 'chrome'], ['chrome', 'bluez'], ['bluez', 'ble'], ['ble', 'camera']].map(
    ([from, to], i) => ({
      id: `w-${bytes}-${i + 1}`,
      tMs,
      dir: 'down',
      from,
      to,
      bytes,
      decoded,
      note: `att write ${bytes} across ${from}->${to}`,
    }),
  );
}

function upHops(bytes, decoded, tMs) {
  return [['camera', 'ble'], ['ble', 'bluez'], ['bluez', 'chrome'], ['chrome', 'pwa']].map(
    ([from, to], i) => ({
      id: `n-${bytes}-${i + 1}`,
      tMs,
      dir: 'up',
      from,
      to,
      bytes,
      decoded,
      note: `att notify ${bytes} across ${from}->${to}`,
    }),
  );
}

function syntheticScene() {
  const hops = [];
  SHUTTER_BYTES.forEach((bytes, i) => {
    hops.push(...downHops(bytes, SHUTTER_DECODED[i], i * 300));
  });
  hops.push(...upHops(NOTIFY_BYTES, NOTIFY_DECODED, null));
  return {
    action: 'shutter-fire',
    source: 'reconstructed',
    capturedAt: null,
    layers: LAYERS,
    hops,
    notify: { bytes: NOTIFY_BYTES, decoded: NOTIFY_DECODED },
  };
}

// Collect byte strings from the hex group of a btmon line, e.g.
// "01 07 09 08" -> "01070908". Timestamp is parsed from a leading
// [time] like "0:00:01.234567" or "1.234567" if present.
function parseBtmon(file) {
  const text = readFileSync(file, 'utf8');
  const writes = []; // {tMs, bytes}
  let notify = null; // {tMs, bytes}
  let firstWriteT = null;

  const tsRe = /\[(\d+):(\d+):(\d+)\.(\d+)\]/;
  const hexRe = /(?:^|\s)((?:[0-9A-F]{2}\s)+[0-9A-F]{2})(?:\s|$)/i;

  for (const line of text.split('\n')) {
    const upper = line.toUpperCase();
    if (!upper.includes('HANDLE VALUE')) continue;

    let tMs = null;
    const ts = tsRe.exec(line);
    if (ts) {
      tMs = (Number(ts[1]) * 3600 + Number(ts[2]) * 60 + Number(ts[3])) * 1000 + Number(ts[4].slice(0, 3)) / 1000;
    }

    const hexes = (upper.match(/[0-9A-F]{2}/g) || []);
    // Pull the payload: last hex run after the opcode. For writes the payload
    // starts with 01; for the notify it starts with 02.
    const payload = hexes.join('');

    if (upper.includes('WRITE') && !upper.includes('NOTIFY')) {
      const target = SHUTTER_BYTES.find((b) => payload.includes(b));
      if (target) {
        if (firstWriteT === null) firstWriteT = tMs;
        writes.push({ tMs, bytes: target });
      }
    } else if (upper.includes('NOTIFY') || upper.includes('NOTIFICATION')) {
      if (payload.includes(NOTIFY_BYTES) && notify === null) {
        notify = { tMs, bytes: NOTIFY_BYTES };
      }
    }
  }

  if (writes.length < 4 || !notify) {
    throw new Error(
      `Could not find the full shutter burst (writes ${SHUTTER_BYTES.join('/')}) and notify ${NOTIFY_BYTES} in ${file}. ` +
      `Re-run the capture, or use --synthetic for the reconstructed scene.`,
    );
  }

  const order = SHUTTER_BYTES;
  const matched = order.map((b) => writes.find((w) => w.bytes === b));
  const hops = [];
  matched.forEach((w, i) => {
    const t = w.tMs === null ? null : (firstWriteT === null ? null : Math.round((w.tMs - firstWriteT) * 1000) / 1000);
    hops.push(...downHops(order[i], SHUTTER_DECODED[i], t));
  });
  const nt = notify.tMs === null ? null : (firstWriteT === null ? null : Math.round((notify.tMs - firstWriteT) * 1000) / 1000);
  hops.push(...upHops(NOTIFY_BYTES, NOTIFY_DECODED, nt));

  return {
    action: 'shutter-fire',
    source: 'live',
    capturedAt: new Date().toISOString(),
    layers: LAYERS,
    hops,
    notify: { bytes: NOTIFY_BYTES, decoded: NOTIFY_DECODED },
  };
}

function scrub(json) {
  return JSON.stringify(json, null, 2).replace(MAC_RE, 'xx:xx:xx:xx:xx:xx');
}

const argv = process.argv.slice(2);
let scene;
if (argv[0] === '--synthetic') {
  scene = syntheticScene();
} else if (argv[0] && !argv[0].startsWith('--')) {
  scene = parseBtmon(argv[0]);
} else {
  console.error('usage: node docs/viz/capture/extract.mjs <btmon-log> | --synthetic');
  process.exit(1);
}

const out = new URL('../../../viz/scene.json', import.meta.url);
mkdirSync(new URL('.', out), { recursive: true });
writeFileSync(out, scrub(scene) + '\n');
console.log(`Wrote ${out.pathname} (source: ${scene.source}, ${scene.hops.length} hops)`);