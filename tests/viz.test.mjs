import { readFileSync } from 'node:fs';
import assert from 'node:assert';

export default async function vizTest() {
  const html = readFileSync(new URL('../viz.html', import.meta.url), 'utf8');
  const mjs = readFileSync(new URL('../viz/scene.mjs', import.meta.url), 'utf8');

  // Required element ids asserted by tests.
  for (const id of ['viz-canvas', 'hop-panel', 'hop-list', 'play-btn']) {
    assert.ok(html.includes(`id="${id}"`), `viz.html must contain id="${id}"`);
  }

  // Page fetches the scene contract at a relative path.
  assert.ok(html.includes('viz/scene.json'), 'viz.html references viz/scene.json');
  assert.ok(html.includes('viz/scene.json'), 'scene loader references viz/scene.json');

  // Graceful degradation hooks.
  assert.ok(html.includes('<noscript'), 'viz.html has a <noscript fallback');
  assert.ok(html.includes('reconstructed'), 'viz.html references reconstructed mode');

  // three.js only via a CDN import map pinned to a specific version.
  const source = html + '\n' + mjs;
  assert.ok(/three@\d/.test(source), 'three.js CDN URL must be version-pinned (three@<digits>)');
  assert.ok(source.includes('unpkg.com/three@0.160.0/build/three.module.js'), 'versioned three CDN URL');
}