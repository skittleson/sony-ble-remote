import { SVC_LOCATION, CHAR_DD01, CHAR_DD21, sendLocation, readLocationStatus } from './geo.js';

const SVC_REMOTE = '8000ff00-ff00-ffff-ffff-ffffffffffff';
const CHAR_FF01 = '0000ff01-0000-1000-8000-00805f9b34fb';
const CHAR_FF02 = '0000ff02-0000-1000-8000-00805f9b34fb';

const connectBtn = document.getElementById('connect');
const connStatus = document.getElementById('conn-status');
const shutterBtn = document.getElementById('shutter');
const logEl = document.getElementById('log');
const latInput = document.getElementById('lat');
const lonInput = document.getElementById('lon');
const setLocBtn = document.getElementById('set-loc');
const checkLocBtn = document.getElementById('check-loc');
const locStatus = document.getElementById('loc-status');
const locStateEl = document.getElementById('loc-state');
const getLocBtn = document.getElementById('get-loc');

let device = null;
let server = null;
let charFF01 = null;
let charFF02 = null;
let charDD01 = null;
let charDD21 = null;

function log(msg) {
  const line = `${new Date().toISOString()}  ${msg}`;
  logEl.textContent += line + '\n';
  const lines = logEl.textContent.split('\n').filter(Boolean);
  if (lines.length > 50) lines.splice(0, lines.length - 50);
  logEl.textContent = lines.join('\n') + '\n';
}

function bufHex(buf) {
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function setConnected(on) {
  shutterBtn.disabled = !on;
  connStatus.textContent = on ? 'Connected' : 'Disconnected';
}

async function connectDevice(dev) {
  try {
    device = dev;
    server = await device.gatt.connect();
    const svc = await server.getPrimaryService(SVC_REMOTE);
    charFF01 = await svc.getCharacteristic(CHAR_FF01);
    charFF02 = await svc.getCharacteristic(CHAR_FF02);
    const locSvc = await server.getPrimaryService(SVC_LOCATION);
    charDD01 = await locSvc.getCharacteristic(CHAR_DD01);
    charDD21 = await locSvc.getCharacteristic(CHAR_DD21);

    device.addEventListener('gattserverdisconnected', () => {
      log('Disconnected');
      setConnected(false);
    });

    await charFF02.startNotifications();
    charFF02.addEventListener('characteristicvaluechanged', (e) => {
      const d = new Uint8Array(e.target.value.buffer);
      if (d.length < 3) { log('hex: ' + bufHex(d.buffer)); return; }
      let msg;
      if (d[1] === 0x3F) msg = d[2] === 0x20 ? 'Focus acquired' : 'Ready';
      else if (d[1] === 0xA0) msg = d[2] === 0x20 ? 'Shutter fired' : 'Ready';
      else { log('hex: ' + bufHex(d.buffer)); return; }
      log(msg);
    });

    await charDD01.startNotifications();
    charDD01.addEventListener('characteristicvaluechanged', (e) => {
      const d = new Uint8Array(e.target.value.buffer);
      const key = Array.from(d).join(',');
      if (key === '3,1,2,0') log('Location transfer disabled');
      else if (key === '3,1,3,1') log('Location transfer available');
      else log('hex: ' + bufHex(d.buffer));
    });

    const locState = await charDD21.readValue();
    locStateEl.textContent = 'Location state: ' + bufHex(locState.buffer);
    setConnected(true);
  } catch (err) {
    log('Connect error: ' + err.message);
    setConnected(false);
  }
}

async function doConnect() {
  try {
    const remembered = await navigator.bluetooth.getDevices();
    if (remembered.length > 0) {
      log('Reconnecting to remembered device: ' + (remembered[0].name || remembered[0].id));
      await connectDevice(remembered[0]);
      return;
    }
  } catch (e) {
    log('getDevices failed: ' + e.message);
  }
  device = await navigator.bluetooth.requestDevice({
    optionalServices: [SVC_REMOTE, SVC_LOCATION],
  });
  await connectDevice(device);
}
connectBtn.addEventListener('click', doConnect);

shutterBtn.addEventListener('click', async () => {
  shutterBtn.disabled = true;
  const frames = [[0x01,0x07],[0x01,0x09],[0x01,0x08],[0x01,0x06]];
  try {
    for (const f of frames) {
      await charFF01.writeValueWithResponse(new Uint8Array(f));
      log('Wrote 0x' + f.map(b => b.toString(16).padStart(2,'0')).join(' '));
      await new Promise(r => setTimeout(r, 300));
    }
  } catch (err) {
    log('Shutter error: ' + err.message);
  } finally {
    shutterBtn.disabled = false;
  }
});

setLocBtn.addEventListener('click', async () => {
  const lat = parseFloat(latInput.value);
  const lon = parseFloat(lonInput.value);
  if (isNaN(lat) || isNaN(lon)) { locStatus.textContent = 'Enter both lat and lon'; return; }
  try {
    await sendLocation(server, lat, lon);
    const hex = await readLocationStatus(server);
    locStatus.textContent = hex;
    locStateEl.textContent = 'Location state: ' + hex;
  } catch (err) {
    locStatus.textContent = err.message;
  }
});

checkLocBtn.addEventListener('click', async () => {
  try {
    const hex = await readLocationStatus(server);
    locStatus.textContent = hex;
    locStateEl.textContent = 'Location state: ' + hex;
  } catch (err) {
    locStatus.textContent = err.message;
  }
});

function requestLocation() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      latInput.value = pos.coords.latitude.toFixed(6);
      lonInput.value = pos.coords.longitude.toFixed(6);
    },
    (err) => {
      locStatus.textContent = err.message;
    }
  );
}

getLocBtn.addEventListener('click', requestLocation);
requestLocation();
