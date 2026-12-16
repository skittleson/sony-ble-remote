#!/usr/bin/env node
// CDP driver: open the PWA in Chrome, connect to the camera, fire the shutter,
// and print the collected #log lines as JSON lines with timestamps.
//
// How to run:
//   1. Serve the repo over HTTP — the PWA must be reachable at localhost:8080:
//        python3 -m http.server 8080
//   2. Start Chrome with remote debugging on port 9223:
//        google-chrome --remote-debugging-port=9223
//   3. Run:  node docs/viz/capture/drive.mjs
//
// No npm dependencies: uses global fetch + the built-in WebSocket (Node 22+).

const CDP_HOST = 'http://127.0.0.1:9223';
const APP_URL = 'http://localhost:8080';
const CAMERA_NAME = 'ILCE-6400';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function openTab(url) {
  const res = await fetch(`${CDP_HOST}/json/new?${url}`, { method: 'PUT' });
  if (!res.ok) throw new Error(`CDP /json/new failed: HTTP ${res.status}`);
  return res.json();
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    ws.addEventListener('open', () => resolve(ws));
    ws.addEventListener('error', (e) => reject(new Error('CDP WebSocket error: ' + (e.message || 'unknown'))));
  });
}

function makeClient(ws) {
  let nextId = 1;
  const pending = new Map();
  const listeners = new Map(); // method -> [fn]
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id !== undefined && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method) {
      for (const fn of listeners.get(msg.method) || []) fn(msg.params);
    }
  });
  return {
    send(method, params = {}) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, []);
      listeners.get(method).push(fn);
    },
    async evaluate(expression) {
      const r = await this.send('Runtime.evaluate', { expression, returnByValue: true });
      return r.result?.value;
    },
    close() { ws.close(); },
  };
}

async function main() {
  const t0 = Date.now();
  const tab = await openTab(APP_URL);
  const ws = await connect(tab.webSocketDebuggerUrl);
  const cdp = makeClient(ws);

  await cdp.send('Page.enable');
  await new Promise((resolve) => {
    cdp.on('Page.loadEventFired', resolve);
    // If load already fired, don't hang forever.
    setTimeout(resolve, 5000);
  });

  // Device chooser: try the experimental DeviceRequestPrompt domain so the
  // camera can be selected without a human click.
  try {
    await cdp.send('DeviceRequestPrompt.enable');
    cdp.on('DeviceRequestPrompt.promptAdded', async (params) => {
      try {
        const device = params.device ?? {};
        const name = device.name ?? params.name ?? '';
        if (!String(name).includes(CAMERA_NAME)) return;
        await cdp.send('DeviceRequestPrompt.selectPrompt', {
          promptID: params.promptID,
          deviceId: device.deviceId ?? params.deviceId,
        });
      } catch (e) {
        console.log('MANUAL: pick camera in Chrome chooser');
      }
    });
  } catch {
    console.log('MANUAL: pick camera in Chrome chooser');
  }

  // Click connect.
  await cdp.evaluate(`document.getElementById('connect').click()`);

  // Poll for the connected state.
  const deadline = Date.now() + 20000;
  let connected = false;
  while (Date.now() < deadline) {
    const text = await cdp.evaluate(`document.getElementById('conn-pill')?.textContent ?? ''`);
    if (String(text).includes('Connected')) { connected = true; break; }
    await sleep(200);
  }
  if (!connected) {
    console.error('Never saw conn-pill "Connected" — is the camera on and in range?');
    cdp.close();
    process.exit(1);
  }

  // Fire the shutter, wait for the round trip + notify to land in #log.
  await cdp.evaluate(`document.getElementById('shutter').click()`);
  await sleep(2000);

  const logText = await cdp.evaluate(`document.getElementById('log')?.innerText ?? ''`);
  for (const line of String(logText).split('\n').map((s) => s.trim()).filter(Boolean)) {
    console.log(JSON.stringify({ tMs: Date.now() - t0, line }));
  }

  cdp.close();
}

main().catch((e) => {
  console.error('drive.mjs failed:', e.message);
  process.exit(1);
});