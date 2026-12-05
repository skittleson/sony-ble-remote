import { main } from './e2e.test.mjs';
try {
  const { passed, total } = await main();
  console.log(`PASS ${passed}/${total}`);
  process.exit(0);
} catch (e) {
  console.error('FAIL', e.message);
  process.exit(1);
}
