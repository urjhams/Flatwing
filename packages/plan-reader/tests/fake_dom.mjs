// Just enough of a browser to drive the plan step in Node: elements, listeners and canvases that hold pixels. Nothing is drawn.
const noop = () => {};

function context(canvas) {
  const g = {
    drawImage(src, dx, dy, dw, dh) {
      // only a picture drawn over the whole canvas is kept, the rest (the magnifier) is not looked at
      if (!src.pix || dx !== 0 || dy !== 0 || Math.round(dw) !== canvas.width || Math.round(dh) !== canvas.height) return;
      const { data, width: w, height: h } = src.pix, W = canvas.width, H = canvas.height, out = new Uint8ClampedArray(W * H * 4);
      if (w === W && h === H) out.set(data);
      else for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const o = (Math.floor((y * h) / H) * w + Math.floor((x * w) / W)) * 4;
        out.set(data.subarray(o, o + 4), (y * W + x) * 4);
      }
      canvas.pix = { data: out, width: W, height: H };
    },
    getImageData: () => ({ data: canvas.pix.data.slice(), width: canvas.pix.width, height: canvas.pix.height }),
    measureText: (t) => ({ width: 8 * t.length }),
  };
  return new Proxy(g, { get: (o, k) => (k in o ? o[k] : noop), set: () => true });
}

class Element {
  constructor(tag) {
    Object.assign(this, { tagName: tag, kids: [], attrs: {}, listeners: {}, style: {}, dataset: {}, parentElement: null, className: "", hidden: false, disabled: false, tabIndex: 0, type: "", width: 0, height: 0, text: "" });
    const names = () => this.className.split(" ").filter(Boolean);
    const toggle = (name, on = !names().includes(name)) => { this.className = [...names().filter((n) => n !== name), ...(on ? [name] : [])].join(" "); };
    this.classList = { add: (n) => toggle(n, true), remove: (n) => toggle(n, false), toggle, contains: (n) => names().includes(n) };
  }
  get textContent() { return this.text + this.kids.map((k) => (typeof k === "string" ? k : k.textContent)).join(""); }
  set textContent(v) { this.kids = []; this.text = String(v); }
  set innerHTML(v) { this.kids = []; this.text = ""; }
  append(...kids) { for (const k of kids) { if (typeof k !== "string") { k.remove(); k.parentElement = this; } this.kids.push(k); } }
  replaceChildren(...kids) { for (const k of this.kids) if (typeof k !== "string") k.parentElement = null; this.kids = []; this.text = ""; this.append(...kids); }
  remove() { const p = this.parentElement; if (p) p.kids = p.kids.filter((k) => k !== this); this.parentElement = null; }
  setAttribute(k, v) { if (k === "class") this.className = v; else this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(type, f) { (this.listeners[type] ??= []).push(f); }
  /** Calls the listeners and waits for them. */
  async fire(type, event = {}) { for (const f of this.listeners[type] ?? []) await f({ preventDefault: noop, target: this, ...event }); }
  all() { return [this, ...this.kids.flatMap((k) => (typeof k === "string" ? [] : k.all()))]; }
  querySelector(q) {
    const match = q.startsWith(".") ? (e) => e.classList.contains(q.slice(1)) : q.startsWith("[") ? (e) => { const [k, v] = q.slice(1, -1).split("="); return (e.attrs[k] ?? e[k]) === v.replaceAll('"', ""); } : (e) => e.tagName === q;
    return this.all().slice(1).find(match) ?? null;
  }
  focus() {}
  scrollIntoView() {}
  setPointerCapture() {}
  getContext() { return (this.g ??= context(this)); }
  getBoundingClientRect() { return { left: 0, top: 0, right: 390, bottom: 800, width: 390, height: 800 }; }
  get clientWidth() { return 390; }
}

/** Puts the browser's names on globalThis. `bitmap` is the picture that every file opens as. Gives a container to mount into. */
export function fakeBrowser(bitmap) {
  const body = new Element("body");
  Object.assign(globalThis, {
    document: { createElement: (t) => new Element(t), createElementNS: (ns, t) => Object.assign(new Element(t), { namespaceURI: ns }), documentElement: { clientWidth: 390 }, body },
    createImageBitmap: async () => ({ width: bitmap.width, height: bitmap.height, pix: bitmap, close() {} }),
    matchMedia: () => ({ matches: false }),
    getComputedStyle: () => ({ paddingLeft: "0", maxHeight: "600", overflow: "visible" }),
    ResizeObserver: class { observe() {} disconnect() {} },
    devicePixelRatio: 1,
    innerHeight: 800,
    addEventListener: noop,
    removeEventListener: noop,
  });
  return body;
}
