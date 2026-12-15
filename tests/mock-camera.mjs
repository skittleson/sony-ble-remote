export const SVC_REMOTE = '8000ff00-ff00-ffff-ffff-ffffffffffff';
export const CHAR_FF01 = '0000ff01-0000-1000-8000-00805f9b34fb';
export const CHAR_FF02 = '0000ff02-0000-1000-8000-00805f9b34fb';
export const SVC_LOCATION = '8000dd00-dd00-ffff-ffff-ffffffffffff';
export const CHAR_DD11 = '0000dd11-0000-1000-8000-00805f9b34fb';
export const CHAR_DD01 = '0000dd01-0000-1000-8000-00805f9b34fb';
export const CHAR_DD21 = '0000dd21-0000-1000-8000-00805f9b34fb';

export class FakeCharacteristic {
  constructor(id) {
    this.id = id;
    this.value = null;
    this.notifying = false;
    this.writeCalls = [];
    this.listeners = {};
    this.failWrite = null;
  }
  startNotifications() { this.notifying = true; return Promise.resolve(); }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] ?? []).filter(f => f !== fn); }
  dispatchChange(bytes) {
    const buf = bytes instanceof ArrayBuffer ? bytes : bytes.buffer;
    for (const fn of this.listeners['characteristicvaluechanged'] ?? []) fn({ target: { value: { buffer: buf } } });
  }
  writeValueWithResponse(bytes) {
    this.writeCalls.push([...bytes]);
    if (this.failWrite) { const e = new Error(this.failWrite); return Promise.reject(e); }
    return Promise.resolve();
  }
  readValue() { return Promise.resolve({ buffer: this.value ?? new Uint8Array(4).buffer }); }
}

export class FakeService {
  constructor(uuid) { this.uuid = uuid; this.characteristics = new Map(); }
  add(char) { this.characteristics.set(char.id, char); return char; }
  getCharacteristic(id) { return this.characteristics.get(id) ?? null; }
}

export class FakeGattServer {
  constructor() { this.services = new Map(); }
  add(svc) { this.services.set(svc.uuid, svc); return svc; }
  getPrimaryService(uuid) { return this.services.get(uuid) ?? null; }
  disconnect() {}
}

export class FakeBleDevice {
  constructor(server) {
    this.name = 'ILCE-6400';
    this.id = 'mock-1';
    this.server = server;
    this.gatt = { connect: () => Promise.resolve(server) };
    this.listeners = {};
  }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  emitDisconnected() { for (const fn of [...(this.listeners['gattserverdisconnected'] ?? [])]) fn({}); }
}

export function makeMockCamera() {
  const ff01 = new FakeCharacteristic(CHAR_FF01);
  const ff02 = new FakeCharacteristic(CHAR_FF02);
  const dd11 = new FakeCharacteristic(CHAR_DD11);
  const dd01 = new FakeCharacteristic(CHAR_DD01);
  const dd21 = new FakeCharacteristic(CHAR_DD21);
  dd21.value = new Uint8Array([0x01, 0x02, 0x03, 0x04]).buffer;
  const remoteSvc = new FakeService(SVC_REMOTE);
  remoteSvc.add(ff01); remoteSvc.add(ff02);
  const locSvc = new FakeService(SVC_LOCATION);
  locSvc.add(dd11); locSvc.add(dd01); locSvc.add(dd21);
  const server = new FakeGattServer();
  server.add(remoteSvc); server.add(locSvc);
  const device = new FakeBleDevice(server);
  return { device, server, ff01, ff02, dd11, dd01, dd21 };
}
