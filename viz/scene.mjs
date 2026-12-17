// Loader + scene-building logic for viz.html. No dependencies, no build step.

export const SCENE_URL = './viz/scene.json';
export const RECONSTRUCTED_SPACING_MS = 300;

// Fetch the scene contract. Throws on a non-OK response or bad JSON.
export async function loadScene(url = SCENE_URL) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`scene fetch failed: ${res.status} ${url}`);
  return res.json();
}

export default loadScene;

// Pure scene-building logic, testable headlessly: effective timeline for the
// hops in order. Uses hop.tMs when present; for null (reconstructed) timings,
// space hops at a fixed 300 ms gap after the last known timestamp.
export function buildTimeline(hops) {
  let last = 0;
  return hops.map((hop) => {
    let tMs = hop.tMs;
    if (tMs === null || tMs === undefined) {
      last += RECONSTRUCTED_SPACING_MS;
      tMs = last;
    } else {
      last = tMs;
    }
    return { ...hop, effectiveMs: tMs };
  });
}

// Layer id -> stack index (pwa top, camera bottom). Returns a Map for the
// renderer; index 0 is the topmost layer.
export function layerIndex(scene) {
  const map = new Map();
  scene.layers.forEach((layer, i) => map.set(layer.id, i));
  return map;
}

// Superglass GLB node-name -> layer id map (partial, case-insensitive match).
export const LAYER_NODE_NAMES = {
  pwa: 'PWA UI',
  chrome: 'Chrome Web Bluetooth',
  bluez: 'BlueZ + D-Bus',
  ble: 'BLE link',
  camera: 'a6400 RC service',
};

// Resolve a GLB node/mesh name to a layer id via LAYER_NODE_NAMES. Matching
// is partial (contains), case-insensitive. Longer names win so connector nodes
// (e.g. "PWA UI to Chrome Web Bluetooth") resolve to their target layer, not a
// contained source layer. Returns null when nothing matches.
export function matchLayerId(name, map = LAYER_NODE_NAMES) {
  const needle = String(name || '').toLowerCase();
  let best = null;
  for (const [id, layerName] of Object.entries(map)) {
    if (needle.includes(layerName.toLowerCase())) {
      if (!best || layerName.length > map[best].length) best = id;
    }
  }
  return best;
}