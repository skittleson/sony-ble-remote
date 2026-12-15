import { SVC_LOCATION, CHAR_DD01, CHAR_DD11, CHAR_DD21, sendLocation, readLocationStatus } from './geo.js';

const SVC_REMOTE = '8000ff00-ff00-ffff-ffff-ffffffffffff';
const CHAR_FF01 = '0000ff01-0000-1000-8000-00805f9b34fb';
const CHAR_FF02 = '0000ff02-0000-1000-8000-00805f9b34fb';

const connectBtn = document.getElementById('connect');
const connectSection = document.getElementById('connect-section');
const connPill = document.getElementById('conn-pill');
const shutterBtn = document.getElementById('shutter');
const logEl = document.getElementById('log');
const latInput = document.getElementById('lat');
const lonInput = document.getElementById('lon');
const locStatus = document.getElementById('loc-status');
const locStateEl = document.getElementById('loc-state');
const focusBtn = document.getElementById('focus-btn');
const recordBtn = document.getElementById('record-btn');
const afOnBtn = document.getElementById('af-on-btn');
const zoomTeleBtn = document.getElementById('zoom-tele');
const zoomWideBtn = document.getElementById('zoom-wide');
const focusInBtn = document.getElementById('focus-in');
const focusOutBtn = document.getElementById('focus-out');
const custom1Btn = document.getElementById('custom-1');
const custom2Btn = document.getElementById('custom-2');
const focusStateEl = document.getElementById('focus-state');
const shutterStateEl = document.getElementById('shutter-state');
const recStateEl = document.getElementById('rec-state');
const disconnectBtn = document.getElementById('disconnect');

let device = null;
let server = null;
let charFF01 = null;
let charFF02 = null;
let charDD01 = null;
let charDD21 = null;
let charDD11 = null;
let locWatchId = null;
let isRecording = false;
let recordPending = null;
let locationDisabled = false;
let connecting = false;
let lastLat = null;
let lastLon = null;
let focusPressed = false;
let afOnPressed = false;
let attachedDevice = null;

function log(msg) {
  const line = `${new Date().toISOString().slice(11, 23)}  ${msg}`;
  logEl.textContent += line + '\n';
  const lines = logEl.textContent.split('\n').filter(Boolean);
  if (lines.length > 50) lines.splice(0, lines.length - 50);
  logEl.textContent = lines.join('\n') + '\n';
  logEl.scrollTop = logEl.scrollHeight;
}

async function writeCmd(bytes) {
  await charFF01.writeValueWithResponse(new Uint8Array(bytes));
  log('Wrote 0x' + bytes.map(b => b.toString(16).padStart(2,'0')).join(' '));
}

function bufHex(buf) {
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function setConnected(on) {
  shutterBtn.disabled = !on;
  focusBtn.disabled = !on;
  recordBtn.disabled = !on;
  afOnBtn.disabled = !on;
  zoomTeleBtn.disabled = !on;
  zoomWideBtn.disabled = !on;
  focusInBtn.disabled = !on;
  focusOutBtn.disabled = !on;
  custom1Btn.disabled = !on;
  custom2Btn.disabled = !on;
  disconnectBtn.disabled = !on;
  if (!on) {
    focusStateEl.textContent = 'No signal';
    shutterStateEl.textContent = 'No signal';
    recStateEl.textContent = 'No signal';
    focusStateEl.classList.remove('live');
    shutterStateEl.classList.remove('live');
    recStateEl.classList.remove('live');
    recordBtn.classList.remove('live');
    recordBtn.disabled = true;
    clearTimeout(recordPending);
    recordPending = null;
  }
  connectSection.hidden = on;
  connectBtn.hidden = on;
  connPill.hidden = !on;
}

function onFF02(e) {
  const d = new Uint8Array(e.target.value.buffer);
  if (d.length < 3) { log('hex: ' + bufHex(d.buffer)); return; }
  let msg;
  if (d[1] === 0x3F) { focusStateEl.textContent = d[2] === 0x20 ? 'Acquired' : 'Ready'; focusStateEl.classList.toggle('live', d[2] === 0x20); msg = d[2] === 0x20 ? 'Focus acquired' : 'Ready'; }
  else if (d[1] === 0xA0) { shutterStateEl.textContent = d[2] === 0x20 ? 'Fired' : 'Ready'; shutterStateEl.classList.toggle('live', d[2] === 0x20); msg = d[2] === 0x20 ? 'Shutter fired' : 'Ready'; }
  else if (d[1] === 0xD5) { isRecording = d[2] === 0x20; recStateEl.textContent = isRecording ? 'Recording' : 'Stopped'; recStateEl.classList.toggle('live', isRecording); recordBtn.textContent = isRecording ? 'Stop recording' : 'Record'; recordBtn.classList.toggle('live', isRecording); recordBtn.disabled = false; clearTimeout(recordPending); recordPending = null; msg = isRecording ? 'Recording' : 'Stopped'; }
  else { log('hex: ' + bufHex(d.buffer)); return; }
  log(msg);
}

function onDD01(e) {
  const d = new Uint8Array(e.target.value.buffer);
  const key = Array.from(d).join(',');
  if (key === '3,1,2,0') {
    locationDisabled = true;
    if (locWatchId !== null) { navigator.geolocation.clearWatch(locWatchId); locWatchId = null; }
    locStatus.textContent = 'Location transfer is OFF on the camera. Enable it in the camera menu (Network / Setup → a Location / Location Information entry), then reconnect — the camera only reads this setting at connection time.';
    log('Location transfer disabled on camera — GPS push paused');
  } else if (key === '3,1,3,1') {
    locationDisabled = false;
    log('Location transfer available');
  } else {
    log('hex: ' + bufHex(d.buffer));
  }
}

async function connectDevice(dev) {
  if (connecting) return;
  connecting = true;
  try {
    device = dev;
    server = await device.gatt.connect();
    const svc = await server.getPrimaryService(SVC_REMOTE);
    if (!svc) throw new Error('Camera GATT service not found — the phone may have a stale Bluetooth cache or another app is holding the camera. Close other camera apps (Imaging Edge, a previous remote tab) and reconnect.');
    charFF01 = await svc.getCharacteristic(CHAR_FF01);
    charFF02 = await svc.getCharacteristic(CHAR_FF02);
    const locSvc = await server.getPrimaryService(SVC_LOCATION);
    charDD01 = await locSvc.getCharacteristic(CHAR_DD01);
    charDD21 = await locSvc.getCharacteristic(CHAR_DD21);
    charDD11 = await locSvc.getCharacteristic(CHAR_DD11);

    // Attach disconnect listener once per device object
    if (attachedDevice !== dev) {
      attachedDevice = dev;
      dev.addEventListener('gattserverdisconnected', () => {
        log('Disconnected');
        setConnected(false);
        isRecording = false;
        connecting = false;
        locationDisabled = false;
        recordBtn.textContent = 'Record';
        if (locWatchId !== null) { navigator.geolocation.clearWatch(locWatchId); locWatchId = null; }
        server = null; charFF01 = null; charFF02 = null; charDD01 = null; charDD21 = null; charDD11 = null;
        device = null;
      });
    }

    try {
      await charFF02.startNotifications();
    } catch (err) {
      log('Status notifications unavailable: ' + err.message);
    }
    charFF02.removeEventListener('characteristicvaluechanged', onFF02);
    charFF02.addEventListener('characteristicvaluechanged', onFF02);

    try {
      await charDD01.startNotifications();
    } catch (err) {
      log('Location notifications unavailable: ' + err.message);
    }
    charDD01.removeEventListener('characteristicvaluechanged', onDD01);
    charDD01.addEventListener('characteristicvaluechanged', onDD01);

    const locState = await charDD21.readValue();
    locStateEl.textContent = 'Location state: ' + bufHex(locState.buffer);
    setConnected(true);
    try { localStorage.setItem('lastCamera', dev.name || dev.id || ''); } catch (e) {}
    startLocationWatch();
    if (lastLat !== null && lastLon !== null) {
      await pushLocationToCamera();
    } else {
      requestLocation().then((pos) => { if (pos) pushLocationToCamera(); });
    }
  } catch (err) {
    connecting = false;
    try { if (device && device.gatt && device.gatt.connected) device.gatt.disconnect(); } catch (e) {}
    server = null; charFF01 = null; charFF02 = null; charDD01 = null; charDD21 = null; charDD11 = null;
    throw err;
  }
}
async function doConnect() {
  let dev = null;
  try {
    const remembered = await navigator.bluetooth.getDevices();
    if (remembered.length > 0) dev = remembered[0];
  } catch (e) {
    // getDevices is unavailable on some browsers — the requestDevice path below is the normal fallback.
  }
  if (!dev) {
    dev = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: 'ILCE' }],
      optionalServices: [SVC_REMOTE, SVC_LOCATION],
    });
  }
  try {
    await connectDevice(dev);
  } catch (err) {
    log('Connect failed: ' + err.message);
    log('Retrying once in 2s — if this keeps failing, close other apps that are using the camera and try again.');
    await new Promise(r => setTimeout(r, 2000));
    try {
      await connectDevice(dev);
    } catch (err2) {
      log('Connect failed again: ' + err2.message);
      setConnected(false);
    }
  }
}
connectBtn.addEventListener('click', doConnect);
window.addEventListener('unhandledrejection', (e) => log('Uncaught: ' + (e.reason && e.reason.message ? e.reason.message : String(e.reason))));

shutterBtn.addEventListener('click', async () => {
  shutterBtn.disabled = true;
  const frames = [[0x01,0x07],[0x01,0x09],[0x01,0x08],[0x01,0x06]];
  try {
    for (const f of frames) {
      await writeCmd(f);
      await new Promise(r => setTimeout(r, 300));
    }
  } catch (err) {
    log('Shutter error: ' + err.message);
    try { await writeCmd([0x01,0x06]); } catch (e) {}
  } finally {
    shutterBtn.disabled = false;
  }
});

focusBtn.addEventListener('pointerdown', async () => {
  focusPressed = true;
  try { await writeCmd([0x01,0x07]); } catch (err) { log('Focus error: ' + err.message); }
});
const focusRelease = async () => {
  if (!focusPressed) return;
  focusPressed = false;
  try {
    await writeCmd([0x01,0x08]);
    await new Promise(r => setTimeout(r, 100));
    await writeCmd([0x01,0x06]);
  } catch (err) { log('Focus error: ' + err.message); }
};
focusBtn.addEventListener('pointerup', focusRelease);
focusBtn.addEventListener('pointerleave', focusRelease);
focusBtn.addEventListener('pointercancel', focusRelease);

recordBtn.addEventListener('click', async () => {
  if (recordBtn.disabled) return;
  recordBtn.disabled = true;
  try {
    await writeCmd([0x01,0x0f]);
  } catch (err) {
    log('Record error: ' + err.message);
    recordBtn.disabled = false;
    return;
  }
  clearTimeout(recordPending);
  recordPending = setTimeout(() => {
    recStateEl.textContent = 'Unknown';
    recStateEl.classList.remove('live');
    recordBtn.disabled = false; recordPending = null;
  }, 5000);
});

afOnBtn.addEventListener('pointerdown', async () => {
  afOnPressed = true;
  try { await writeCmd([0x01,0x15]); } catch (err) { log('AF-ON error: ' + err.message); }
});
const afOnRelease = async () => {
  if (!afOnPressed) return;
  afOnPressed = false;
  try { await writeCmd([0x01,0x14]); } catch (err) { log('AF-ON error: ' + err.message); }
};
afOnBtn.addEventListener('pointerup', afOnRelease);
afOnBtn.addEventListener('pointerleave', afOnRelease);
afOnBtn.addEventListener('pointercancel', afOnRelease);

zoomTeleBtn.addEventListener('click', async () => {
  try { await writeCmd([0x02,0x44,0x00]); } catch (err) { log('Zoom error: ' + err.message); }
});
zoomWideBtn.addEventListener('click', async () => {
  try { await writeCmd([0x02,0x46,0x00]); } catch (err) { log('Zoom error: ' + err.message); }
});
focusInBtn.addEventListener('click', async () => {
  try { await writeCmd([0x02,0x6b,0x00]); } catch (err) { log('Focus error: ' + err.message); }
});
focusOutBtn.addEventListener('click', async () => {
  try { await writeCmd([0x02,0x6d,0x00]); } catch (err) { log('Focus error: ' + err.message); }
});
custom1Btn.addEventListener('click', async () => {
  try { await writeCmd([0x01,0x21]); } catch (err) { log('Custom error: ' + err.message); }
});
custom2Btn.addEventListener('click', async () => {
  try { await writeCmd([0x01,0x23]); } catch (err) { log('Custom error: ' + err.message); }
});
disconnectBtn.addEventListener('click', () => {
  if (server && server.connected) { server.disconnect(); }
});

async function pushLocationToCamera() {
  if (locationDisabled) return;
  if (lastLat === null || lastLon === null) return;
  if (!charDD11 || !charDD21) return;
  try {
    await sendLocation(charDD11, lastLat, lastLon);
    const hex = await readLocationStatus(charDD21);
    locStatus.textContent = hex;
    locStateEl.textContent = 'Location state: ' + hex;
    log('Location pushed: ' + lastLat + ', ' + lastLon);
  } catch (err) {
    if (/0x9[01]|0x90|0x91/i.test(String(err.message))) {
      locationDisabled = true;
      if (locWatchId !== null) { navigator.geolocation.clearWatch(locWatchId); locWatchId = null; }
      locStatus.textContent = 'Location transfer is OFF on the camera. Enable it in the camera menu (Network / Setup → a Location / Location Information entry), then reconnect — the camera only reads this setting at connection time.';
      log('Location push rejected: camera location setting is off — GPS push paused');
    } else {
      log('Location push error: ' + err.message);
    }
  }
}

function startLocationWatch() {
  if (!navigator.geolocation || locWatchId !== null) return;
  locWatchId = navigator.geolocation.watchPosition((pos) => {
    const lat = pos.coords.latitude.toFixed(6);
    const lon = pos.coords.longitude.toFixed(6);
    lastLat = pos.coords.latitude;
    lastLon = pos.coords.longitude;
    if (lat !== latInput.textContent || lon !== lonInput.textContent) {
      latInput.textContent = lat;
      lonInput.textContent = lon;
      if (device) pushLocationToCamera();
    }
  }, (err) => {
    locStatus.textContent = err.message;
  }, { enableHighAccuracy: true, maximumAge: 30000 });
}

function requestLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        lastLat = pos.coords.latitude;
        lastLon = pos.coords.longitude;
        latInput.textContent = pos.coords.latitude.toFixed(6);
        lonInput.textContent = pos.coords.longitude.toFixed(6);
        resolve({ lat: latInput.textContent, lon: lonInput.textContent });
      },
      (err) => {
        locStatus.textContent = err.message;
        resolve(null);
      }
    );
  });
}


let autoReconnectDone = false;
async function autoReconnect() {
  if (autoReconnectDone) return;
  autoReconnectDone = true;
  try {
    if (!navigator.bluetooth || typeof navigator.bluetooth.getDevices !== 'function') return;
    // Only auto-reconnect if we have a saved camera name (set by previous successful connect)
    let saved = '';
    try { saved = localStorage.getItem('lastCamera') || ''; } catch (e) {}
    if (!saved) return;
    const remembered = await navigator.bluetooth.getDevices();
    if (remembered.length === 0) return;
    // Skip if already connected (e.g. by a previous connectDevice call)
    if (device && server) return;
    // Prefer a camera by name; fall back to the first remembered device.
    const cam = remembered.find(d => (d.name || '').includes('ILCE')) || remembered[0];
    log('Auto-reconnecting to ' + (cam.name || cam.id) + '…');
    await connectDevice(cam);
  } catch (err) {
    log('Auto-reconnect skipped: ' + err.message);
  }
}

function setupReconnectButton() {
  let saved = '';
  try { saved = localStorage.getItem('lastCamera') || ''; } catch (e) {}
  if (!saved) return;
  const section = document.getElementById('connect-section');
  if (!section) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'reconnect';
  btn.textContent = 'Reconnect to ' + saved;
  btn.addEventListener('click', async () => {
    try {
      btn.disabled = true;
      const dev = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: 'ILCE' }],
        optionalServices: [SVC_REMOTE, SVC_LOCATION],
      });
      await connectDevice(dev);
    } catch (err) {
      log('Reconnect failed: ' + err.message);
      btn.disabled = false;
    }
  });
  section.insertBefore(btn, section.firstChild.nextSibling);
}

autoReconnect();
setupReconnectButton();

let deferredInstallPrompt = null;
const installBtn = document.getElementById('install-btn');
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (installBtn) installBtn.hidden = false;
});
if (installBtn) {
  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    installBtn.disabled = true;
    deferredInstallPrompt.prompt();
    try { await deferredInstallPrompt.userChoice; } catch (err) {}
    deferredInstallPrompt = null;
    installBtn.hidden = true;
    installBtn.disabled = false;
  });
}
window.addEventListener('appinstalled', () => {
  if (installBtn) installBtn.hidden = true;
  deferredInstallPrompt = null;
});

requestLocation();
