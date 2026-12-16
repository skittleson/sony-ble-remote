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