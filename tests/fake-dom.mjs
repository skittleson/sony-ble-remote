export class FakeElement {
  constructor(id) {
    this.id = id;
    this.textContent = id === 'conn-pill' ? 'Connected' : '';
    this.value = '';
    this.disabled = false;
    this.listeners = {};
    const set = new Set();
    this.classList = {
      _set: set,
      add: (n) => set.add(n),
      remove: (n) => set.delete(n),
      toggle: (n, force) => {
        const want = force === undefined ? !set.has(n) : force;
        if (want) set.add(n); else set.delete(n);
        return want;
      },
      contains: (n) => set.has(n),
    };
  }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  removeEventListener(type, fn) {
    if (this.listeners[type]) this.listeners[type] = this.listeners[type].filter(f => f !== fn);
  }
  dispatchEvent({ type }) {
    for (const fn of (this.listeners[type] ?? []).slice()) fn({ target: this, type });
  }
  click() { this.dispatchEvent({ type: 'click' }); }
  focus() {}
  blur() {}
}

export class FakeDocument {
  constructor() { this.elements = new Map(); }
  getElementById(id) { return this.elements.get(id) ?? null; }
}

const IDS = ['connect','conn-pill','connect-section','shutter','log','lat','lon','loc-status','loc-state','focus-btn','record-btn','af-on-btn','zoom-tele','zoom-wide','focus-in','focus-out','custom-1','custom-2','focus-state','shutter-state','rec-state','disconnect'];

export function makeDom() {
  const doc = new FakeDocument();
  for (const id of IDS) doc.elements.set(id, new FakeElement(id));
  return doc;
}
