import { mobileLite, onDemand } from './render-budget.js';
// «Горизонт событий» — анимированная корзина завершённых произведений + перетаскивание карточек из DOM-видов.
import { bus, clamp, lerp, sfx, reduced, $ } from './util.js';

const VS = `attribute vec2 p; varying vec2 v; void main(){ v = p; gl_Position = vec4(p, 0.0, 1.0); }`;
const FS = `precision highp float;
varying vec2 v; uniform float uT; uniform float uP; uniform float uShock; uniform vec3 uA; uniform float uArm;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*n(p); p*=2.1; a*=.5; } return s; }
void main(){
  vec2 p = v; float r = length(p); float a = atan(p.y, p.x);
  float rh = 0.20 + 0.05 * uP + 0.02 * uArm;
  float speed = 0.6 + uP * 3.5 + uArm * 0.6;
  // аккреционный диск, сжатый по вертикали (наклон)
  vec2 q = vec2(p.x, p.y * (1.9 - uP * 0.5));
  float rq = length(q); float aq = atan(q.y, q.x);
  float sw = aq + 2.2 / (rq + 0.15) - uT * speed;
  float bands = fbm(vec2(rq * 7.0, sw * 1.6)) ;
  float disk = smoothstep(rh * 0.95, rh + 0.06, rq) * smoothstep(0.98, 0.32, rq);
  vec3 hot = mix(uA, vec3(1.0, 0.95, 0.85), smoothstep(rh + 0.22, rh, rq));
  vec3 col = hot * disk * (0.35 + 1.25 * bands) * (0.7 + uP * 0.9 + uArm * 0.2);
  // гравитационное линзирование: кольцо над горизонтом
  float lens = exp(-pow((r - rh - 0.035) * 38.0, 2.0)) * (0.8 + 0.6 * uP);
  col += mix(uA, vec3(1.0), 0.6) * lens;
  // внешний ореол
  col += uA * exp(-r * 4.0) * (0.15 + 0.6 * uP);
  // ударная волна
  float sh = exp(-pow((r - uShock * 0.95) * 18.0, 2.0)) * (1.0 - uShock) * step(0.001, uShock);
  col += vec3(1.0) * sh * 1.5;
  // горизонт
  float hole = smoothstep(rh, rh - 0.02, r);
  col *= 1.0 - hole;
  float alpha = clamp(max(max(col.r, col.g), col.b) * 1.4, 0.0, 1.0);
  alpha = max(alpha, hole);
  alpha *= smoothstep(1.0, 0.82, r);
  gl_FragColor = vec4(col, alpha);
}`;

export class Portal {
  constructor(root) {
    this.root = root;
    this.canvas = root.querySelector('canvas');
    this.gl = mobileLite ? null : this.canvas.getContext('webgl', { premultipliedAlpha: false, alpha: true, antialias: true });
    this.p = 0; this.pT = 0; this.arm = 0; this.armT = 0; this.shock = 0; this.accent = [1, 0.35, 0.21];
    this.active = false; this.onAbsorb = null;
    this.t0 = performance.now();
    if (this.gl) this._initGL();
    this.wake = this.gl ? onDemand(() => this._loop()) : () => {};
    bus.on('accent', rgb => { this.accentT = rgb.map(x => x / 255); this.wake(900); });
    bus.on('drag:start', () => { this.armT = 1; this.wake(750); this.root.classList.add('armed'); document.body.classList.add('dragging'); });
    bus.on('drag:move', ({ x, y, out }) => {
      const c = this.center();
      const d = Math.hypot(x - c.x, y - c.y);
      this.wake(550); this.pT = clamp(1 - (d - 60) / 520, 0, 1);
      const magnet = d < 200 ? 1 - d / 200 : 0;
      const inside = d < 130;
      this.root.classList.toggle('hot', inside);
      this.root.style.setProperty('--p', this.pT.toFixed(3));
      if (out) { out.p = this.pT; out.magnet = magnet; out.center = c; out.inside = inside; }
      if (inside && !this._wasInside) sfx('tick');
      this._wasInside = inside;
    });
    bus.on('drag:end', ({ item, x, y, out }) => {
      const c = this.center();
      const inside = x != null && Math.hypot(x - c.x, y - c.y) < 130;
      this.wake(750); this.armT = 0; this.pT = 0; this._wasInside = false;
      this.root.classList.remove('armed', 'hot'); document.body.classList.remove('dragging');
      this.root.style.setProperty('--p', 0);
      if (inside && item && item.status !== 'done') {
        out.accepted = true; out.center = c;
        out.done = () => { this.absorb(); this.onAbsorb?.(item); };
      }
    });
    root.addEventListener('click', () => bus.emit('portal:click'));
  }
  center() { const r = this.root.querySelector('.ph').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  absorb() { this.wake(900); this.shock = 0.001; this.p = 1; sfx('drop'); this.root.classList.add('flash'); setTimeout(() => this.root.classList.remove('flash'), 700); }
  setCount(n) { const b = this.root.querySelector('b'); if (b && b.textContent !== String(n)) { b.textContent = n; b.animate?.([{ transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: 500, easing: 'cubic-bezier(.2,.8,.2,1.4)' }); } }

  _initGL() {
    const gl = this.gl;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(['uT', 'uP', 'uShock', 'uA', 'uArm'].map(k => [k, gl.getUniformLocation(pr, k)]));
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const dpr = Math.min(2, devicePixelRatio || 1); this.canvas.width = this.canvas.height = Math.round(260 * dpr);
  }
  _loop() {
    const gl = this.gl;
    this.p = lerp(this.p, this.pT, 0.12); this.arm = lerp(this.arm, this.armT, 0.08);
    if (this.accentT) this.accent = this.accent.map((v, i) => lerp(v, this.accentT[i], 0.05));
    if (this.shock > 0) { this.shock += 0.022; if (this.shock >= 1) this.shock = 0; }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(this.u.uT, (performance.now() - this.t0) / 1000 * (reduced() ? 0.2 : 1));
    gl.uniform1f(this.u.uP, this.p); gl.uniform1f(this.u.uShock, this.shock); gl.uniform1f(this.u.uArm, this.arm);
    gl.uniform3f(this.u.uA, ...this.accent);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.shock > 0;
  }
}

// Перетаскивание DOM-карточек (сетка, список) в портал
export function enableDomDrag(el, getItem, { handle } = {}) {
  const target = handle || el;
  let st = null;
  target.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('button, a, input, select, textarea')) return;
    const item = getItem();
    if (!item || item.status === 'done') return;
    st = { x0: e.clientX, y0: e.clientY, id: e.pointerId, started: false, t0: performance.now(), touch: e.pointerType !== 'mouse', item };
    if (st.touch) st.hold = setTimeout(() => { if (st && !st.started) start(e); }, 280);
    addEventListener('pointermove', move, { passive: false });
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  });
  const start = (e) => {
    st.started = true;
    target.setPointerCapture?.(st.id);
    const img = el.querySelector('img.poster-img, canvas.poster-img');
    const r = (el.querySelector('.poster') || el).getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.style.width = r.width + 'px'; ghost.style.height = r.height + 'px';
    if (img) { const c = img.cloneNode(true); ghost.append(c); }
    document.body.append(ghost);
    st.ghost = ghost; st.ox = st.x0 - r.left; st.oy = st.y0 - r.top; st.w = r.width; st.h = r.height; st.vx = 0; st.vy = 0; st.lx = e.clientX; st.ly = e.clientY;
    el.classList.add('drag-source');
    bus.emit('drag:start', { item: st.item, x: e.clientX, y: e.clientY, source: 'dom' });
    navigator.vibrate?.(12);
    move(e);
  };
  const move = (e) => {
    if (!st) return;
    if (!st.started) {
      if (st.touch) { if (Math.hypot(e.clientX - st.x0, e.clientY - st.y0) > 10) { clearTimeout(st.hold); st = null; } return; }
      if (Math.hypot(e.clientX - st.x0, e.clientY - st.y0) > 8) start(e); else return;
    }
    e.preventDefault();
    st.vx = lerp(st.vx, e.clientX - st.lx, 0.35); st.vy = lerp(st.vy, e.clientY - st.ly, 0.35); st.lx = e.clientX; st.ly = e.clientY;
    const out = {};
    bus.emit('drag:move', { x: e.clientX, y: e.clientY, out });
    let x = e.clientX, y = e.clientY;
    if (out.magnet > 0) { x = lerp(x, out.center.x, out.magnet * 0.55); y = lerp(y, out.center.y, out.magnet * 0.55); }
    const s = 0.72 - (out.magnet || 0) * 0.3;
    st.ghost.style.transform = `translate3d(${x - st.w / 2}px, ${y - st.h / 2}px, 0) perspective(700px) rotateY(${clamp(st.vx * 1.6, -35, 35)}deg) rotateX(${clamp(-st.vy * 1.6, -35, 35)}deg) rotateZ(${clamp(st.vx * 0.5, -12, 12) + (out.magnet || 0) * 8 * Math.sin(performance.now() / 60)}deg) scale(${s})`;
    st.ghost.style.filter = `drop-shadow(0 30px 40px rgba(0,0,0,.6)) brightness(${1 + (out.magnet || 0) * 0.4})`;
  };
  const end = (e) => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    if (!st) return;
    clearTimeout(st.hold);
    const s = st; st = null;
    if (!s.started) return;
    el.classList.remove('drag-source');
    el._justDragged = true; setTimeout(() => { el._justDragged = false; }, 60);
    const out = {};
    bus.emit('drag:end', { item: s.item, x: e.clientX, y: e.clientY, out });
    const g = s.ghost;
    if (out.accepted) {
      const c = out.center;
      const from = g.style.transform;
      const anim = g.animate([
        { transform: from, opacity: 1 },
        { transform: `translate3d(${c.x - s.w / 2 + 30}px, ${c.y - s.h / 2 - 20}px, 0) rotateZ(220deg) scale(0.35, 0.5)`, opacity: 1, offset: 0.55 },
        { transform: `translate3d(${c.x - s.w / 2}px, ${c.y - s.h / 2}px, 0) rotateZ(560deg) scale(0.02, 0.06)`, opacity: 0 },
      ], { duration: reduced() ? 200 : 900, easing: 'cubic-bezier(.55,0,.75,.35)', fill: 'forwards' });
      sfx('whoosh');
      anim.onfinish = () => { g.remove(); out.done?.(); };
    } else {
      const r = el.getBoundingClientRect();
      const anim = g.animate([{ transform: g.style.transform }, { transform: `translate3d(${r.left}px, ${r.top}px, 0) scale(1)` }], { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
      anim.onfinish = () => g.remove();
    }
  };
  // Подавляем клик после перетаскивания
  target.addEventListener('click', e => { if (el.classList.contains('drag-source') || el._justDragged) { e.stopPropagation(); e.preventDefault(); } }, true);
}

export const portalEl = () => $('#portal');
