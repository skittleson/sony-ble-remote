import { main } from './e2e.test.mjs';
import sceneTest from './scene.test.mjs';
import vizTest from './viz.test.mjs';

let passed = 0;
let total = 0;
try {
  const e2e = await main();
  passed += e2e.passed;
  total += e2e.total;
  await sceneTest();
  passed++;
  total++;
  await vizTest();
  passed++;
  total++;
  console.log(`PASS ${passed}/${total}`);
  process.exit(0);
} catch (e) {
  console.error('FAIL', e.message);
  process.exit(1);
}
