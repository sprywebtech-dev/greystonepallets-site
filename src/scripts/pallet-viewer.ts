// @ts-nocheck
// <pallet-viewer src="/spins/gs-37x32/"> with a poster <picture> inside. No dependencies.
// Nothing is downloaded until the visitor points at, touches, focuses or uses the viewer.
const KEEP_DECODED = 5; // decoded rows held in memory (about 27 MB each); the rest stay compressed
const ZOOMS = [1, 1.5, 2, 3];
const PLAY_MS = 130;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONS = {
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7',
  play: 'M8 5v14l11-7z', pause: 'M9 5v14M15 5v14', in: 'M12 5v14M5 12h14', out: 'M5 12h14',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', exit: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
};
const BUTTONS = [
  ['left', 'Rotate left'], ['right', 'Rotate right'], ['up', 'Tilt up'], ['down', 'Tilt down'],
  ['play', 'Play rotation'], ['out', 'Zoom out'], ['in', 'Zoom in'], ['full', 'Full screen'],
];

class PalletViewer extends HTMLElement {
  connectedCallback() {
    if (this.stage) return;
    this.src = this.getAttribute('src');
    this.format = 'avif';
    this.col = this.row = this.zoom = this.panX = this.panY = 0; // zoom is an index into ZOOMS
    this.blobs = new Map();
    this.sheets = new Map(); // sheet index -> decoded bitmap, least recently used first
    this.pending = new Map();

    this.stage = document.createElement('div');
    this.stage.className = 'pv-stage';
    this.stage.tabIndex = 0;
    this.stage.setAttribute('role', 'group');
    this.stage.setAttribute('aria-label', `${this.getAttribute('label') || 'Pallet'}: 360 degree viewer. Use the arrow keys to rotate and tilt.`);
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.hint = document.createElement('p');
    this.hint.className = 'pv-hint';
    this.hint.textContent = 'Drag to rotate';
    this.status = document.createElement('p');
    this.status.className = 'pv-status';
    this.status.setAttribute('role', 'status');
    this.stage.append(...this.childNodes, this.canvas, this.hint, this.status);

    const bar = document.createElement('div');
    bar.className = 'pv-bar';
    this.buttons = {};
    for (const [name, label] of BUTTONS) {
      const b = document.createElement('button');
      b.type = 'button';
      this.buttons[name] = b;
      this.setButton(name, name, label);
      b.addEventListener('click', () => this.press(name));
      bar.append(b);
    }
    this.append(this.stage, bar);
    this.updateZoom();

    const warm = () => this.start().catch(() => {});
    this.addEventListener('pointerenter', warm, { once: true });
    this.addEventListener('focusin', warm, { once: true });
    this.stage.addEventListener('pointerdown', (e) => this.down(e));
    this.stage.addEventListener('pointermove', (e) => this.move(e));
    for (const t of ['pointerup', 'pointercancel']) this.stage.addEventListener(t, (e) => this.up(e));
    this.stage.addEventListener('dblclick', () => this.setZoom((z) => (z ? 0 : 2)));
    this.stage.addEventListener('dragstart', (e) => e.preventDefault());
    this.addEventListener('keydown', (e) => this.key(e));
    document.addEventListener('fullscreenchange', () => this.updateFull());
    new ResizeObserver(() => this.draw()).observe(this.stage);
  }

  setButton(name, iconName, label) {
    const b = this.buttons[name];
    b.innerHTML = icon(ICONS[iconName]);
    b.setAttribute('aria-label', label);
    b.title = label;
    b.classList.toggle('pv-solid', iconName === 'play');
  }

  // ---- Loading ----
  start() {
    this.starting ??= this.begin().catch((err) => {
      this.starting = null; // the next interaction tries again
      this.status.textContent = 'The 360° view could not load. Try again.';
      throw err;
    });
    return this.starting;
  }

  async begin() {
    this.status.textContent = 'Loading 360° view…';
    const res = await fetch(`${this.src}spin.json`);
    if (!res.ok) throw new Error(`spin.json: ${res.status}`);
    this.spin = await res.json();
    [this.row, this.col] = this.spin.start; // the same angle as the poster
    await this.loadSheet(this.spin.map[Math.round(this.row)][0]);
    this.status.textContent = '';
    this.classList.add('pv-ready');
    this.draw();
  }

  // After the first real use, fetch the other rows one at a time, nearest tilt first.
  async loadRest() {
    if (this.loadingRest || navigator.connection?.saveData) return;
    this.loadingRest = true;
    try {
      for (;;) {
        const now = Math.round(this.row);
        const next = this.spin.map
          .map(([sheet], r) => ({ sheet, d: Math.abs(r - now) }))
          .filter((x) => !this.blobs.has(x.sheet))
          .sort((a, b) => a.d - b.d)[0];
        if (!next) break;
        await this.fetchSheet(next.sheet);
        this.draw();
      }
    } catch { /* the row is fetched again when it is needed */ }
    this.loadingRest = false;
  }

  async fetchSheet(i) {
    if (this.blobs.has(i)) return this.blobs.get(i);
    const key = `f${i}`;
    if (!this.pending.has(key)) {
      const job = (async () => {
        const res = await fetch(`${this.src}row-${i}.${this.format}`);
        if (!res.ok) throw new Error(`row ${i}: ${res.status}`);
        const blob = await res.blob();
        this.blobs.set(i, blob);
        return blob;
      })().finally(() => this.pending.delete(key));
      this.pending.set(key, job);
    }
    return this.pending.get(key);
  }

  loadSheet(i) {
    if (this.sheets.has(i)) return Promise.resolve();
    if (!this.pending.has(i)) {
      const job = (async () => {
        const blob = await this.fetchSheet(i);
        let bitmap;
        try {
          bitmap = await createImageBitmap(blob);
        } catch (err) {
          if (blob.type.includes('webp')) throw err;
          this.format = 'webp'; // browser without AVIF
          this.blobs.delete(i);
          bitmap = await createImageBitmap(await this.fetchSheet(i));
        }
        this.sheets.set(i, bitmap);
        for (const [old, bmp] of this.sheets) {
          if (this.sheets.size <= KEEP_DECODED) break;
          if (old === i || old === this.shown) continue;
          bmp.close();
          this.sheets.delete(old);
        }
      })().finally(() => this.pending.delete(i));
      this.pending.set(i, job);
    }
    return this.pending.get(i);
  }

  // ---- Drawing ----
  draw() {
    if (!this.spin || this.queued) return;
    this.queued = requestAnimationFrame(() => {
      this.queued = 0;
      this.paint();
    });
  }

  paint() {
    const { width, height, cols, sheetCols, map } = this.spin;
    const want = Math.round(this.row);
    if (!this.sheets.has(map[want][0])) this.loadSheet(map[want][0]).then(() => this.draw(), () => {});
    // Until the wanted row is ready, show the closest tilt that is.
    const row = map.map((_, r) => r).filter((r) => this.sheets.has(map[r][0])).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
    if (row === undefined) return;
    const [sheet, offset] = map[row];
    const bitmap = this.sheets.get(sheet);
    this.sheets.delete(sheet); // move to most recently used
    this.sheets.set(sheet, bitmap);
    this.shown = sheet;
    const c = (((Math.round(this.col) + offset) % cols) + cols) % cols;

    const w = this.stage.clientWidth, h = this.stage.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (this.canvas.width !== cw || this.canvas.height !== ch) Object.assign(this.canvas, { width: cw, height: ch });
    const scale = Math.min(w / width, h / height) * ZOOMS[this.zoom];
    const dw = width * scale, dh = height * scale;
    this.panX = clamp(this.panX, -Math.max(0, (dw - w) / 2), Math.max(0, (dw - w) / 2));
    this.panY = clamp(this.panY, -Math.max(0, (dh - h) / 2), Math.max(0, (dh - h) / 2));
    const g = this.canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high';
    g.drawImage(bitmap, (c % sheetCols) * width, Math.floor(c / sheetCols) * height, width, height,
      (w - dw) / 2 + this.panX, (h - dh) / 2 + this.panY, dw, dh);
    this.dataset.view = `${want + 1}-${(((Math.round(this.col)) % cols) + cols) % cols + 1}`;
  }

  turn(dCol, dRow) {
    this.col += dCol;
    this.row = clamp(this.row + dRow, 0, this.spin.map.length - 1);
    this.draw();
  }

  // Runs an action once the first row is in, then starts fetching the others.
  use(action) {
    this.classList.add('pv-used');
    this.start().then(() => { action(); this.loadRest(); }, () => {});
  }

  // ---- Input ----
  down(e) {
    if (e.button || this.drag) return;
    this.stop();
    cancelAnimationFrame(this.glide);
    this.stage.setPointerCapture(e.pointerId);
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, v: 0, t: e.timeStamp };
    this.stage.classList.add('pv-dragging');
    this.start().catch(() => {});
  }

  move(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!dx && !dy) return;
    if (!this.classList.contains('pv-ready')) {
      d.early = [dx, dy]; // still loading: the whole distance is applied once the first row is in
      return;
    }
    d.early = null;
    const dt = Math.max(1, e.timeStamp - d.t);
    Object.assign(d, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    this.use(() => {});
    if (this.zoom) {
      this.panX += dx;
      this.panY += dy;
      return this.draw();
    }
    d.v = dx / this.pixelsPerStep() / dt;
    this.dragBy(dx, dy);
  }

  pixelsPerStep() {
    return clamp(this.stage.clientWidth / this.spin.cols, 14, 30);
  }

  dragBy(dx, dy) {
    this.turn(dx / this.pixelsPerStep(), dy / 26);
  }

  up(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    this.stage.classList.remove('pv-dragging');
    if (d.early) return this.use(() => this.dragBy(...d.early));
    const still = e.timeStamp - d.t > 60 || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.zoom || still || !d.v) return;
    let v = clamp(d.v, -0.04, 0.04), last = performance.now();
    const step = (now) => {
      const dt = now - last;
      last = now;
      this.turn(v * dt, 0);
      v *= Math.exp(-dt / 180);
      if (Math.abs(v) > 0.002) this.glide = requestAnimationFrame(step);
    };
    this.glide = requestAnimationFrame(step);
  }

  key(e) {
    if (e.key === 'Escape' && this.classList.contains('pv-overlay')) return this.toggleFull();
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const name = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'in', '=': 'in', '-': 'out' }[e.key];
    if (!name) return;
    e.preventDefault();
    this.press(name);
  }

  press(name) {
    if (name === 'full') return this.toggleFull();
    if (name === 'play') return this.timer ? this.stop() : this.play();
    if (name === 'in' || name === 'out') return this.setZoom((z) => z + (name === 'in' ? 1 : -1));
    this.stop();
    const [c, r] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[name];
    this.use(() => this.turn(c, r));
  }

  play() {
    this.use(() => {
      this.stop();
      this.timer = setInterval(() => this.turn(1, 0), PLAY_MS);
      this.setButton('play', 'pause', 'Pause rotation');
    });
  }

  stop() {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = 0;
    this.setButton('play', 'play', 'Play rotation');
  }

  setZoom(next) {
    this.use(() => {
      this.zoom = clamp(next(this.zoom), 0, ZOOMS.length - 1);
      if (!this.zoom) this.panX = this.panY = 0;
      this.updateZoom();
      this.draw();
    });
  }

  updateZoom() {
    this.buttons.out.disabled = this.zoom === 0;
    this.buttons.in.disabled = this.zoom === ZOOMS.length - 1;
    this.classList.toggle('pv-zoomed', this.zoom > 0);
  }

  toggleFull() {
    if (document.fullscreenElement === this) return document.exitFullscreen();
    if (!this.classList.contains('pv-overlay') && this.requestFullscreen) return this.requestFullscreen().catch(() => this.overlay());
    this.overlay(); // iPhones have no fullscreen for page elements
  }

  overlay() {
    const on = this.classList.toggle('pv-overlay');
    document.documentElement.style.overflow = on ? 'hidden' : '';
    this.updateFull();
  }

  updateFull() {
    const on = document.fullscreenElement === this || this.classList.contains('pv-overlay');
    this.classList.toggle('pv-full', on);
    this.setButton('full', on ? 'exit' : 'full', on ? 'Exit full screen' : 'Full screen');
    this.draw();
  }
}
if (!customElements.get('pallet-viewer')) customElements.define('pallet-viewer', PalletViewer);
