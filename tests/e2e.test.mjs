import { makeDom } from './fake-dom.mjs';
import { FakeGeolocation } from './fake-geolocation.mjs';
import { makeMockCamera } from './mock-camera.mjs';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function assertEq(actual, expected, msg) {
  if (actual !== expected) throw new Error(`${msg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function assertDeepEq(a, b, msg) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) throw new Error(`${msg}: expected ${sb}, got ${sa}`);
}

function setup(testIndex) {
  const dom = makeDom();
  const geo = new FakeGeolocation();
  const cam = makeMockCamera();
  Object.defineProperty(globalThis, 'document', { value: dom, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'window', { value: { addEventListener: () => {} }, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: {
    bluetooth: {
      getDevices: () => Promise.resolve([cam.device]),
      requestDevice: () => Promise.resolve(cam.device),
    },
    geolocation: geo,
  } });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: { _s: {}, getItem(k){ return this._s[k] ?? null; }, setItem(k,v){ this._s[k]=String(v); }, removeItem(k){ delete this._s[k]; } } });
  return { dom, geo, cam };
}

async function freshApp(testIndex) {
  await import('../app.js?t=' + testIndex + '_' + Math.random());
}

async function connect(cam, dom, geo) {
  dom.elements.get('connect').click();
  await sleep(50);
}

export async function main() {
  const tests = [
    ['T1 shutter sequence', async () => {
      const { dom, cam } = setup(1);
      await freshApp(1);
      await connect(cam, dom, null);
      await sleep(20);
      dom.elements.get('shutter').click();
      await sleep(1500);
      assertDeepEq(cam.ff01.writeCalls, [[1,7],[1,9],[1,8],[1,6]], 'shutter frames');
    }],
    ['T2 FF02 decode A0', async () => {
      const { dom, cam } = setup(2);
      await freshApp(2);
      await connect(cam, dom, null);
      cam.ff02.dispatchChange(new Uint8Array([0,0xa0,0x20]));
      await sleep(10);
      assertEq(dom.elements.get('shutter-state').textContent, 'Fired', 'shutter-state');
      if (!dom.elements.get('log').textContent.includes('Shutter fired')) throw new Error('log missing Shutter fired');
    }],
    ['T3 FF02 decode 3F', async () => {
      const { dom, cam } = setup(3);
      await freshApp(3);
      await connect(cam, dom, null);
      cam.ff02.dispatchChange(new Uint8Array([0,0x3f,0x20]));
      await sleep(10);
      assertEq(dom.elements.get('focus-state').textContent, 'Acquired', 'focus-state');
    }],
    ['T4 FF02 decode D5', async () => {
      const { dom, cam } = setup(4);
      await freshApp(4);
      await connect(cam, dom, null);
      cam.ff02.dispatchChange(new Uint8Array([0,0xd5,0x20]));
      await sleep(10);
      assertEq(dom.elements.get('rec-state').textContent, 'Recording', 'rec-state');
    }],
    ['T5 record toggle', async () => {
      const { dom, cam } = setup(5);
      await freshApp(5);
      await connect(cam, dom, null);
      dom.elements.get('record-btn').click();
      await sleep(20);
      assertDeepEq(cam.ff01.writeCalls.at(-1), [1,15], 'record start');
      if (!dom.elements.get('record-btn').disabled) throw new Error('button should be disabled while pending');
      cam.ff02.dispatchChange(new Uint8Array([0,0xd5,0x20]));
      await sleep(10);
      assertEq(dom.elements.get('record-btn').textContent, 'Stop recording', 'button label after start');
      if (dom.elements.get('record-btn').disabled) throw new Error('button should re-enable on D5');
      dom.elements.get('record-btn').click();
      await sleep(20);
      assertDeepEq(cam.ff01.writeCalls.at(-1), [1,15], 'record stop (toggle again)');
      cam.ff02.dispatchChange(new Uint8Array([0,0xd5,0x00]));
      await sleep(10);
      assertEq(dom.elements.get('record-btn').textContent, 'Record', 'button label after stop');
      if (dom.elements.get('record-btn').disabled) throw new Error('button should re-enable on D5 stop');
    }],
    ['T6 connect via getDevices', async () => {
      const { dom, geo, cam } = setup(6);
      await freshApp(6);
      await connect(cam, dom, geo);
      await sleep(50);
      assertEq(dom.elements.get('conn-pill').textContent, 'Connected', 'conn-pill text');
      assertEq(dom.elements.get('conn-pill').hidden, false, 'pill visible');
      assertEq(dom.elements.get('connect').hidden, true, 'connect button hidden');
      assertEq(dom.elements.get('connect-section').hidden, true, 'connect section hidden');
      if (dom.elements.get('shutter').disabled) throw new Error('shutter disabled');
      assertEq(cam.dd11.writeCalls.length >= 1, true, 'dd11 push');
    }],
    ['T7 location watch re-push', async () => {
      const { dom, geo, cam } = setup(7);
      await freshApp(7);
      await connect(cam, dom, geo);
      await sleep(50);
      const before = cam.dd11.writeCalls.length;
      geo.emitPosition(34.0522, -118.2437);
      await sleep(20);
      assertEq(dom.elements.get('lat').textContent, '34.052200', 'lat');
      assertEq(dom.elements.get('lon').textContent, '-118.243700', 'lon');
      assertEq(cam.dd11.writeCalls.length > before, true, 'dd11 write count increased');
      const p = cam.dd11.writeCalls.at(-1);
      const dv = new DataView(new Uint8Array(p).buffer);
      assertEq(dv.getInt32(11, true), Math.round(34.0522 * 1e7), 'lat bytes');
      assertEq(dv.getInt32(15, true), Math.round(-118.2437 * 1e7), 'lon bytes');
    }],
    ['T9 location disabled pauses push', async () => {
      const { dom, geo, cam } = setup(9);
      await freshApp(9);
      await connect(cam, dom, geo);
      await sleep(10);
      cam.dd01.dispatchChange(new Uint8Array([0x03, 0x01, 0x02, 0x00]));
      await sleep(10);
      if (!dom.elements.get('log').textContent.includes('Location transfer disabled on camera')) throw new Error('log missing disabled message');
      if (!dom.elements.get('loc-status').textContent.includes('Location transfer is OFF')) throw new Error('loc-status guidance missing');
      if (cam.dd11.writeCalls.length > 1) throw new Error('dd11 write should be skipped when location is disabled');
    }],
    ['T8 disconnect clears watch', async () => {
      const { dom, geo, cam } = setup(8);
      await freshApp(8);
      await connect(cam, dom, geo);
      await sleep(50);
      const watchId = [...geo.watchers.keys()][0];
      cam.device.emitDisconnected();
      assertEq(geo.cleared.includes(watchId), true, 'watch cleared');
      assertEq(dom.elements.get('connect-section').hidden, false, 'connect section back');
      assertEq(dom.elements.get('connect').hidden, false, 'connect button back');
      assertEq(dom.elements.get('conn-pill').hidden, true, 'pill hidden');
    }],
    ['T10 missing GATT service retries then fails cleanly', async () => {
      const { dom, geo } = setup(10);
      await freshApp(10);
      const emptyServer = { getPrimaryService: () => null };
      const badDev = { name: 'BadCam', id: 'bad-1', gatt: { connect: () => Promise.resolve(emptyServer) }, addEventListener: () => {} };
      Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: {
        bluetooth: { getDevices: () => Promise.resolve([badDev]), requestDevice: () => Promise.resolve(badDev) },
        geolocation: geo,
      } });
      dom.elements.get('connect').click();
      await sleep(50);
      if (!dom.elements.get('log').textContent.includes('Connect failed')) throw new Error('log missing Connect failed');
      if (!dom.elements.get('log').textContent.includes('Retrying once')) throw new Error('log missing retry message');
    }],
    ['T11 disconnect button enabled after connect', async () => {
      const { dom, geo, cam } = setup(11);
      await freshApp(11);
      await connect(cam, dom, geo);
      await sleep(50);
      if (dom.elements.get('disconnect').disabled) throw new Error('disconnect should be enabled after connect');
      dom.elements.get('disconnect').click();
      await sleep(20);
      // server.disconnect() is a no-op on the mock, so state is unchanged; we only assert no throw.
      if (dom.elements.get('disconnect').disabled) throw new Error('disconnect should still exist');
    }],
    ['T12 saves camera name on connect', async () => {
      const { dom, geo, cam } = setup(12);
      await freshApp(12);
      await connect(cam, dom, geo);
      await sleep(50);
      const saved = globalThis.localStorage.getItem('lastCamera');
      if (saved !== 'ILCE-6400') throw new Error('lastCamera not saved, got: ' + saved);
    }],
  ];

  let passed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log('PASS', name);
      passed++;
    } catch (err) {
      console.log('FAIL', name, '-', err.message);
      throw err;
    }
  }
  return { passed, total: tests.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then(r => { console.log(`PASS ${r.passed}/${r.total}`); }).catch(e => { console.error('FAIL', e.message); process.exit(1); });
}
