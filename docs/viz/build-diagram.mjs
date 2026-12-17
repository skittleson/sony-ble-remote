#!/usr/bin/env node
/**
 * Build Superglass diagram from viz/scene.json
 */
import { execSync } from 'child_process';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');
const scenePath = resolve(repoRoot, 'viz/scene.json');
const diagramPath = resolve(repoRoot, 'docs/viz/shutter-fire.superglass.json');
const svgPath = resolve(repoRoot, 'docs/viz/shutter-fire.svg');

// Superglass command with registry
const SG = 'npx -y --registry=https://registry.npmjs.org/ @inceptionstack/superglass';

function run(cmd, opts = {}) {
  console.log(`> ${cmd}`);
  try {
    return execSync(cmd, { cwd: repoRoot, encoding: 'utf8', ...opts });
  } catch (e) {
    console.error(`Error: ${e.message}`);
    if (e.stdout) console.error(e.stdout);
    if (e.stderr) console.error(e.stderr);
    throw e;
  }
}

// Read scene.json
const scene = JSON.parse(readFileSync(scenePath, 'utf8'));
console.log(`Scene: ${scene.action} (${scene.source})`);
console.log(`Layers: ${scene.layers.length}, Hops: ${scene.hops.length}`);

// Step 1: Create diagram file
console.log('\n=== Creating diagram file ===');
run(`${SG} new shutter-fire --file docs/viz/shutter-fire.superglass.json --force`);

// Step 2: Build layers (camera at bottom, pwa at top)
console.log('\n=== Adding layers ===');
const layerOrder = [...scene.layers].reverse(); // camera first (bottom), then up to pwa (top)

for (let i = 0; i < layerOrder.length; i++) {
  const layer = layerOrder[i];
  if (i === 0) {
    // First layer goes at bottom
    run(`${SG} add-layer docs/viz/shutter-fire.superglass.json "${layer.name}" --bottom`);
  } else {
    // Subsequent layers go above the previous one
    const prevLayer = layerOrder[i - 1];
    run(`${SG} add-layer docs/viz/shutter-fire.superglass.json "${layer.name}" --above "${prevLayer.name}"`);
  }
}

// Step 2b: Remove the default empty "Layer 1" that `new` creates
console.log('\n=== Removing default layer ===');
run(`echo '[{"op":"removeLayer","layer":"Layer 1"}]' | ${SG} apply docs/viz/shutter-fire.superglass.json -`);

// Step 3: Add one shape per layer
console.log('\n=== Adding shapes ===');
for (const layer of scene.layers) {
  run(`${SG} add-shape docs/viz/shutter-fire.superglass.json --kind box --label "${layer.name}" --layer "${layer.name}"`);
}

// Build map from layer id to shape label
const layerMap = new Map();
for (const layer of scene.layers) {
  layerMap.set(layer.id, layer.name);
}

// Step 4: Add connectors for write path (downward, red #f53e39)
console.log('\n=== Adding write connectors ===');
const writeHops = scene.hops.filter(h => h.dir === 'down');
// Group by destination layer to avoid duplicates
const writeTargets = new Map();
for (const hop of writeHops) {
  const key = `${hop.from}->${hop.to}`;
  if (!writeTargets.has(key)) {
    writeTargets.set(key, hop);
  }
}

for (const hop of writeTargets.values()) {
  const fromLabel = layerMap.get(hop.from);
  const toLabel = layerMap.get(hop.to);
  const label = "01 07 / 09 / 08 / 06 (4 writes)";
  run(`${SG} connect docs/viz/shutter-fire.superglass.json "${fromLabel}" "${toLabel}" --label "${label}" --color "#f53e39"`);
}

// Step 5: Add connectors for notify path (upward, muted gray)
console.log('\n=== Adding notify connectors ===');
const notifyHops = scene.hops.filter(h => h.dir === 'up');
const notifyTargets = new Map();
for (const hop of notifyHops) {
  const key = `${hop.from}->${hop.to}`;
  if (!notifyTargets.has(key)) {
    notifyTargets.set(key, hop);
  }
}

for (const hop of notifyTargets.values()) {
  const fromLabel = layerMap.get(hop.from);
  const toLabel = layerMap.get(hop.to);
  const label = `${hop.bytes} ${hop.decoded}`;
  run(`${SG} connect docs/viz/shutter-fire.superglass.json "${fromLabel}" "${toLabel}" --label "${label}" --color slate --dashed`);
}

// Step 6: Set dark background from tokens.css (#08090b)
console.log('\n=== Setting dark background ===');
run(`echo '[{"op":"setSettings","background":"#08090b"}]' | ${SG} apply docs/viz/shutter-fire.superglass.json -`);

// Step 7: Layout
console.log('\n=== Running layout ===');
run(`${SG} layout docs/viz/shutter-fire.superglass.json`);

// Step 7: Check
console.log('\n=== Running check ===');
const checkOutput = run(`${SG} check docs/viz/shutter-fire.superglass.json --json`);
try {
  const checkResult = JSON.parse(checkOutput);
  if (checkResult.findings && checkResult.findings.length > 0) {
    console.log(`Found ${checkResult.findings.length} issues, attempting to fix...`);
    // Try re-layout
    run(`${SG} layout docs/viz/shutter-fire.superglass.json --force`);
    run(`${SG} check docs/viz/shutter-fire.superglass.json`);
  }
} catch (e) {
  console.log('Could not parse check output as JSON, continuing...');
}

// Step 8: Export SVG
console.log('\n=== Exporting SVG ===');
run(`${SG} export docs/viz/shutter-fire.superglass.json --format svg --out docs/viz/shutter-fire.svg`);

console.log('\n=== Done ===');
console.log(`Diagram: ${diagramPath}`);
console.log(`SVG: ${svgPath}`);
