export class FakeGeolocation {
  constructor(fixed = { latitude: 37.70913, longitude: -121.40408 }) {
    this.watchId = 0;
    this.watchers = new Map();
    this.cleared = [];
    this.fixed = fixed;
    this.lastSuccess = null;
  }
  getCurrentPosition(success, error) {
    const pos = { coords: { latitude: this.fixed.latitude, longitude: this.fixed.longitude } };
    // call synchronously for determinism
    success(pos);
    this.lastSuccess = success;
  }
  watchPosition(success, error, opts) {
    const id = ++this.watchId;
    this.watchers.set(id, { success, error, opts });
    return id;
  }
  clearWatch(id) { this.cleared.push(id); this.watchers.delete(id); }
  emitPosition(lat, lon) {
    for (const w of [...this.watchers.values()]) w.success({ coords: { latitude: lat, longitude: lon } });
  }
}
