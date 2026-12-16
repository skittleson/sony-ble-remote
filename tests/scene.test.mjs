import { readFileSync } from 'node:fs';
import assert from 'node:assert';

export default async function sceneTest() {
  const raw = readFileSync(new URL('../viz/scene.json', import.meta.url), 'utf8');
  const scene = JSON.parse(raw);

  assert.strictEqual(scene.action, 'shutter-fire', 'action');

  // Canonical layer order, top first.
  assert.deepStrictEqual(
    scene.layers.map((l) => l.id),
    ['pwa', 'chrome', 'bluez', 'ble', 'camera'],
    'layers order',
  );

  // Write hops only: dir === "down" and 4-byte payloads, in burst order.
  // Each write crosses 4 layer boundaries, so the same bytes appear on 4
  // consecutive hops — dedupe to the wire-level burst order.
  const writeBytes = scene.hops
    .filter((h) => h.dir === 'down' && h.bytes.length === 4)
    .map((h) => h.bytes)
    .filter((b, i, arr) => i === 0 || b !== arr[i - 1]);
  assert.deepStrictEqual(writeBytes, ['0107', '0109', '0108', '0106'], 'write byte order');

  assert.strictEqual(scene.notify.bytes, '02A020', 'notify bytes');
  assert.ok(
    !/([0-9A-F]{2}:){5}[0-9A-F]{2}/i.test(raw),
    'raw scene.json must not contain a MAC address',
  );
  assert.ok(['live', 'reconstructed'].includes(scene.source), 'source is live or reconstructed');
}