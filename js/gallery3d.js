import { mobileLite, onDemand } from './render-budget.js';
// 3D-галерея «Орбита»: кольцо постеров, инерция, отражения, осмотр карточки, захват и бросок в портал.
import * as THREE from '../vendor/three.module.js';
import { posterSource } from './util.js';
import { posterCanvas, backCanvas, invalidate } from './textures.js';
import { clamp, lerp, reduced, sfx, bus, rarityOf, RAR_COLOR, perfMark, perfFrame } from './util.js';

const CARD_W = 2, CARD_H = 3;
const ZERO2 = new THREE.Vector2(0, 0);
const RADIUS = 7.2;          // радиус орбиты
const STEP = 0.36;           // угловой шаг между карточками
const FLOOR_Y = -1.95;

const frontVS = `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
// Вершинный шейдер карточки: приливная деформация и спираль у чёрной дыры (спагеттификация)
const cardVS = `
uniform vec3 uHole; uniform float uSuck;
varying vec2 vUv; varying vec3 vN; varying vec3 vView; varying float vHeat;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vHeat = 0.0;
  if (uSuck > 0.0) {
    vec3 rel = wp.xyz - uHole;
    float L = length(rel);
    float k = clamp(uSuck * 1.9 - L * 0.20 * (1.0 - uSuck * 0.6), 0.0, 1.0);
    k = k * k * (3.0 - 2.0 * k);
    float ang = k * k * 8.0 + uSuck * uSuck * 2.5;
    float cs = cos(ang), sn = sin(ang);
    rel.xy = mat2(cs, -sn, sn, cs) * rel.xy;
    // растяжение вдоль направления к дыре и сжатие поперёк
    vec3 dir = normalize(rel + vec3(1e-4));
    float along = dot(rel, dir);
    vec3 across = rel - dir * along;
    rel = dir * along * (1.0 - k * 0.85) + across * (1.0 - k) * (1.0 - k);
    wp.xyz = uHole + rel;
    vHeat = k;
  }
  vN = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const frontFS = `
uniform sampler2D map; uniform float uDim; uniform vec2 uGlare; uniform float uGlareAmt; uniform float uTime; uniform float uReveal; uniform vec3 uTint;
uniform float uRarity; uniform vec2 uHolo; uniform vec3 uRarCol;
varying vec2 vUv; varying vec3 vN; varying vec3 vView; varying float vHeat;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 spectral(float x){ return 0.5 + 0.5 * cos(6.28318 * (x + vec3(0.0, 0.33, 0.67))); }
void main(){
  vec4 c = texture2D(map, vUv);
  // проявление при появлении: сканирующая линия
  // Проявление: мягкое растворение от центра наружу со светящейся кромкой цвета постера
  if (uReveal < 1.0) {
    float nz = h21(floor(vUv * vec2(110.0, 165.0))) * 0.09 + (0.5 + 0.5 * sin(vUv.x * 13.0 + sin(vUv.y * 9.0) * 2.0)) * 0.08 + length((vUv - 0.5) * vec2(1.0, 1.5)) * 0.8;
    float r = uReveal * 1.25;
    float vis = smoothstep(nz - 0.06, nz + 0.02, r);
    float rim = smoothstep(0.1, 0.0, abs(r - nz)) * (1.0 - uReveal);
    c.rgb = mix(uTint * 0.35, c.rgb, vis) + uTint * rim * 1.6;
    c.a *= clamp(vis + rim, 0.0, 1.0);
  }
  float d = distance(vUv, uGlare);
  float glare = smoothstep(0.75, 0.0, d) * uGlareAmt;
  float sweep = smoothstep(0.06, 0.0, abs(vUv.x + vUv.y * 0.6 - fract(uTime * 0.08) * 2.6 + 0.3)) * 0.05 * uGlareAmt;
  c.rgb = c.rgb * uDim + vec3(glare * 0.16 + sweep);
  // Раскалённая материя у горизонта событий
  c.rgb = mix(c.rgb, c.rgb * 0.4 + vec3(1.0, 0.55, 0.25) * 1.6, vHeat * 0.75);
  c.a *= 1.0 - smoothstep(0.85, 1.0, vHeat);
  gl_FragColor = c;
  #include <colorspace_fragment>
}`;
const reflFS = `
uniform sampler2D map; uniform float uDim; varying vec2 vUv;
void main(){
  vec4 c = texture2D(map, vUv);
  float f = smoothstep(0.55, 1.0, vUv.y);
  gl_FragColor = vec4(c.rgb * uDim * 0.55, c.a * f * 0.32);
  #include <colorspace_fragment>
}`;
const bgFS = `
uniform float uTime; uniform vec3 uA; uniform vec3 uB; uniform vec2 uRes; uniform vec2 uMouse; uniform sampler2D uP0; uniform sampler2D uP1; uniform float uMix; uniform float uHas; varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }
void main(){
  vec2 uv = vUv; vec2 p = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  float t = uTime * 0.03;
  #ifdef LITE_ORBIT
    float n = 0.5 + 0.18 * sin(p.x * 5.0 + p.y * 3.0 + t);
  #else
    float n = fbm(p * 1.6 + vec2(t, -t * 0.7) + fbm(p * 2.2 - t) * 0.6);
  #endif
  vec3 col = vec3(0.008, 0.009, 0.012);
  // Световое пятно за орбитой
  float halo = smoothstep(0.95, 0.0, length((p - vec2(uMouse.x * 0.08, 0.06 + uMouse.y * 0.04)) * vec2(0.85, 1.35)));
  col += uA * halo * (0.10 + n * 0.16);
  // Второй цвет снизу
  float low = smoothstep(0.9, 0.0, length((p - vec2(-0.55, -0.6)) * vec2(0.8, 1.2)));
  col += uB * low * 0.05 * (0.6 + n);
  // Лучи проектора сверху
  float beam = pow(max(0.0, 1.0 - abs(p.x * 1.4 + (uv.y - 1.0) * 0.25)), 9.0) * smoothstep(0.0, 1.0, uv.y);
  col += mix(uA, vec3(1.0), 0.5) * beam * 0.035 * (0.7 + 0.3 * sin(uTime * 0.6));
  // Размытый постер активной карточки — фон «дышит» её цветами (плавная смена при прокрутке)
  vec2 drift = vec2(sin(uTime * 0.05), cos(uTime * 0.04)) * 0.04;
  vec2 puv = clamp(vec2(0.5 + p.x * 0.42, 0.52 + p.y * 0.62) + drift - uMouse * 0.02, 0.02, 0.98);
  #ifdef LITE_ORBIT
  vec3 a0 = texture2D(uP0, puv, 5.0).rgb;
  vec3 a1 = texture2D(uP1, puv, 5.0).rgb;
  #else
  vec3 a0 = texture2D(uP0, puv, 5.0).rgb * 0.6 + texture2D(uP0, puv * 0.9 + 0.05, 3.5).rgb * 0.4;
  vec3 a1 = texture2D(uP1, puv, 5.0).rgb * 0.6 + texture2D(uP1, puv * 0.9 + 0.05, 3.5).rgb * 0.4;
  #endif
  vec3 po = mix(a0, a1, uMix);
  float pm = smoothstep(1.05, 0.15, length(p * vec2(0.75, 1.0)));
  col = mix(col, col + po * 0.2, uHas * pm);
  // Зерно
  col += (hash(uv * uRes + fract(uTime)) - 0.5) * 0.018;
  float vig = smoothstep(1.25, 0.35, length(p));
  gl_FragColor = vec4(col * vig, 1.0);
  #include <colorspace_fragment>
}`;
const floorFS = `
uniform vec3 uA; varying vec2 vUv;
void main(){
  vec2 p = vUv - 0.5; float r = length(p * vec2(1.0, 1.6));
  float a = smoothstep(0.5, 0.0, r);
  float far = smoothstep(0.98, 0.55, vUv.y) * smoothstep(0.0, 0.25, vUv.y);
  gl_FragColor = vec4(mix(vec3(0.0), uA * 0.05, a), (0.78 - a * 0.3) * far);
  #include <colorspace_fragment>
}`;

export class Gallery {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobileLite, alpha: false, powerPreference: mobileLite ? 'default' : 'high-performance' });
    if (this.renderer.getContext().isContextLost() || this.renderer.capabilities.maxTextureSize < 2048) {
      this.renderer.dispose();
      throw new Error('Недостаточно ресурсов WebGL');
    }
    this.renderer.setClearColor(0x050608, 1);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x050608, 10, 26);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
    this.camera.position.set(0, 0.4, 9.2);
    this.elapsed = 0;
    this.cards = new Map();   // id -> card
    this.order = [];          // массив id в текущем порядке
    this.pos = 0; this.vel = 0; this.target = null;
    this.mode = 'gallery';    // gallery | ambient
    this.visibleAmt = 1;      // плавное скрытие карточек
    this.mouse = new THREE.Vector2(0, 0); this.mouseS = new THREE.Vector2(0, 0);
    this.ray = new THREE.Raycaster();
    this.hover = null; this.inspect = null; this.grab = null; this.drag = null;
    this.accent = new THREE.Color('#ff5a36'); this.accentT = this.accent.clone();
    this.accent2 = new THREE.Color('#3ec6ff');
    this.quality = 'high';
    this.gyro = new THREE.Vector2(); this.gyroT = new THREE.Vector2();
    this.holeWorld = null; this.burst = null; this.shock = null;
    addEventListener('deviceorientation', e => { if (e.gamma == null) return; this.gyroT.set(clamp(e.gamma / 35, -1, 1) * 0.6, clamp((e.beta - 45) / 35, -1, 1) * 0.5); this.gyroOn = true; });
    this.reflectMat = new THREE.Matrix4().makeScale(1, -1, 1).premultiply(new THREE.Matrix4().makeTranslation(0, 2 * FLOOR_Y, 0));
    // Flat cards, reflections and ray tests only need a quad. Subdivide only
    // the front being deformed on its way into the archive portal.
    this.geo = new THREE.PlaneGeometry(CARD_W, CARD_H);
    this.warp = new THREE.PlaneGeometry(CARD_W, CARD_H, mobileLite ? 12 : 24, mobileLite ? 18 : 36);
    this.edgeGeo = new THREE.BoxGeometry(CARD_W * 0.975, CARD_H * 0.985, 0.03);
    this.ring = new THREE.Group(); this.scene.add(this.ring);
    this.ring.rotation.x = 0.06;
    this._buildEnv();
    this.wake = onDemand(this._loop.bind(this), () => this.mode === 'gallery' && !this.paused);
    this._bind();
    this.resize();
  }

  _buildEnv() {
    // Фон
    const bgMat = new THREE.ShaderMaterial({ vertexShader: frontVS, fragmentShader: bgFS, defines: mobileLite ? { LITE_ORBIT: 1 } : {}, depthWrite: false, uniforms: { uTime: { value: 0 }, uA: { value: this.accent }, uB: { value: this.accent2 }, uRes: { value: new THREE.Vector2(1, 1) }, uMouse: { value: this.mouseS }, uP0: { value: null }, uP1: { value: null }, uMix: { value: 1 }, uHas: { value: 0 } } });
    this.bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
    this.bg.frustumCulled = false; this.bg.renderOrder = -10;
    bgMat.vertexShader = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`;
    this.scene.add(this.bg);
    // Пол
    const floorMat = new THREE.ShaderMaterial({ vertexShader: frontVS, fragmentShader: floorFS, transparent: true, depthWrite: false, uniforms: { uA: { value: this.accent } } });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), floorMat);
    this.floor.rotation.x = -Math.PI / 2; this.floor.position.set(0, FLOOR_Y - 0.002, -4); this.floor.renderOrder = 2;
    this.scene.add(this.floor);
    // Орбитальная линия на полу
    const pts = []; for (let i = 0; i <= 256; i++) { const a = i / 256 * Math.PI * 2; pts.push(new THREE.Vector3(Math.sin(a) * RADIUS, 0, Math.cos(a) * RADIUS - RADIUS)); }
    const lg = new THREE.BufferGeometry().setFromPoints(pts);
    this.orbitLine = new THREE.Line(lg, new THREE.LineDashedMaterial({ color: this.accent, dashSize: 0.18, gapSize: 0.22, transparent: true, opacity: 0.5 }));
    this.orbitLine.computeLineDistances(); this.orbitLine.position.y = FLOOR_Y + 0.01; this.orbitLine.renderOrder = 3;
    this.scene.add(this.orbitLine);
    this._buildParticles();
  }

  /* ───────── Симуляция частиц ─────────
     Звёздная пыль живёт в поле течений: обтекает курсор вихрем, сдувается при быстрой прокрутке,
     а во время захвата карточки закручивается в аккреционный диск чёрной дыры и падает в неё. */
  _buildParticles() {
    const N = mobileLite ? 360 : 2400;
    this.pN = N;
    const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), seed = new Float32Array(N), heat = new Float32Array(N), size = new Float32Array(N);
    for (let i = 0; i < N; i++) { this._spawn(pos, i, true); seed[i] = Math.random(); size[i] = 0.5 + Math.pow(Math.random(), 3) * 2.2; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aHeat', new THREE.BufferAttribute(heat, 1));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    this.pVel = vel;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uA: { value: this.accent }, uPix: { value: 1 }, uAlpha: { value: 1 } },
      vertexShader: `attribute float aSeed; attribute float aHeat; attribute float aSize; uniform float uTime; uniform float uPix;
        varying float vSeed; varying float vHeat; varying float vTw;
        void main(){ vSeed = aSeed; vHeat = aHeat;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vTw = 0.55 + 0.45 * sin(uTime * (1.5 + aSeed * 3.0) + aSeed * 60.0);
          gl_PointSize = clamp(aSize * (1.0 + aHeat * 1.6) * uPix * 30.0 / -mv.z, 1.0, 40.0);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uA; uniform float uAlpha; varying float vSeed; varying float vHeat; varying float vTw;
        void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q); if (r > 0.5) discard;
          float core = smoothstep(0.5, 0.0, r); core *= core;
          vec3 col = mix(vec3(0.85, 0.9, 1.0), uA * 1.4 + 0.15, smoothstep(0.3, 1.0, vSeed));
          col = mix(col, vec3(1.0, 0.62, 0.3) * 1.8, vHeat);
          gl_FragColor = vec4(col, core * (0.35 + 0.65 * vTw) * (0.75 + vHeat) * uAlpha);
          #include <colorspace_fragment>
        }`,
    });
    this.dust = new THREE.Points(g, mat);
    this.dust.frustumCulled = false; this.dust.renderOrder = 5;
    this.scene.add(this.dust);
    this._prevPos = 0;
  }
  _spawn(P, i, anywhere) {
    P[i * 3] = (Math.random() - 0.5) * 24;
    P[i * 3 + 1] = anywhere ? Math.random() * 9 - 3 : -3 + Math.random() * 0.5;
    P[i * 3 + 2] = -Math.random() * 18 + 4;
  }
  _simParticles(t, dt) {
    const g = this.dust.geometry, P = g.attributes.position.array, H = g.attributes.aHeat.array, V = this.pVel, N = Math.min(this.pN, g.drawRange.count);
    const step = Math.min(dt, 0.033) * 60;
    // Курсор в мире (плоскость z = 0.5)
    const M = this.pointerPx && this.mode === 'gallery' ? this._screenToWorld(this.pointerPx.x, this.pointerPx.y, 0.5) : null;
    const mv = this._mPrev && M ? M.clone().sub(this._mPrev).length() : 0; this._mPrev = M;
    this._mEnergy = lerp(this._mEnergy || 0, Math.min(1, mv * 6), 0.15);
    // Ветер от прокрутки
    const wind = clamp((this.pos - this._prevPos) * -9, -1.5, 1.5); this._prevPos = this.pos;
    // Чёрная дыра: во время захвата, поглощения и ударной волны
    const now = performance.now();
    let Hp = null, Hs = 0;
    if (this.grab && this.holeWorld) { Hp = this.holeWorld; Hs = 0.25 + this.grab.p * 0.6 + this.grab.magnet * 1.6; }
    if (this.burst) { const k = (now - this.burst.t0) / this.burst.dur; if (k > 1) this.burst = null; else { Hp = this.burst.hole; Hs = 2.2 + k * 2.5; } }
    let Sp = null, Sr = 0;
    if (this.shock) { const k = (now - this.shock.t0) / 900; if (k > 1) this.shock = null; else { Sp = this.shock.hole; Sr = k * 9; } }
    const tt = t * 0.25;
    for (let i = 0; i < N; i++) {
      const ix = i * 3;
      let x = P[ix], y = P[ix + 1], z = P[ix + 2];
      // Поле течений (псевдо-curl noise)
      let fx = Math.sin(y * 0.55 + tt + z * 0.31) * 0.0016 + Math.cos(z * 0.4 - tt * 0.7) * 0.0008;
      let fy = 0.0009 + Math.cos(x * 0.42 - tt * 0.6) * 0.0009;
      let fz = Math.sin(x * 0.33 + y * 0.29 + tt * 0.5) * 0.0009;
      fx += wind * 0.004 * (0.5 + (i % 7) / 7);
      // Вихрь вокруг курсора
      if (M) {
        const dx = x - M.x, dy = y - M.y, dz = z - M.z;
        const d2 = dx * dx + dy * dy + dz * dz * 0.25 + 0.35;
        if (d2 < 9) {
          const f = (0.006 + this._mEnergy * 0.03) / d2;
          fx += (dx * 0.6 - dy * 1.4) * f; fy += (dy * 0.6 + dx * 1.4) * f; fz += dz * 0.3 * f;
        }
      }
      let heat = H[i] * 0.94;
      // Аккреционный диск и падение в дыру
      if (Hp) {
        const dx = Hp.x - x, dy = Hp.y - y, dz = Hp.z - z;
        const d2 = dx * dx + dy * dy + dz * dz + 0.25, d = Math.sqrt(d2);
        const f = Hs * 0.0035 / d2 * Math.min(1, 8 / d);
        fx += (dx + dy * 1.8) * f; fy += (dy - dx * 1.8) * f; fz += dz * f * 1.4;
        heat = Math.max(heat, Math.min(1, Hs * 0.35 / d2));
        if (d < 0.22) { this._spawn(P, i, true); V[ix] = V[ix + 1] = V[ix + 2] = 0; H[i] = 0; continue; }
      }
      // Ударная волна после поглощения
      if (Sp) {
        const dx = x - Sp.x, dy = y - Sp.y, dz = z - Sp.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.001;
        const band = Math.exp(-Math.pow((d - Sr) * 1.4, 2));
        if (band > 0.02) { const f = band * 0.05 / d; fx += dx * f; fy += dy * f; fz += dz * f; heat = Math.max(heat, band * 0.9); }
      }
      let vx = (V[ix] + fx * step) * 0.955, vy = (V[ix + 1] + fy * step) * 0.955, vz = (V[ix + 2] + fz * step) * 0.955;
      const sp = vx * vx + vy * vy + vz * vz;
      if (sp > 0.09) { const k = 0.3 / Math.sqrt(sp); vx *= k; vy *= k; vz *= k; }
      x += vx * step; y += vy * step; z += vz * step;
      if (y > 6.5 || y < -3.5 || x > 13 || x < -13 || z > 5 || z < -15) { this._spawn(P, i, y > 6.5 ? false : true); vx = vy = vz = 0; heat = 0; x = P[ix]; y = P[ix + 1]; z = P[ix + 2]; }
      P[ix] = x; P[ix + 1] = y; P[ix + 2] = z; V[ix] = vx; V[ix + 1] = vy; V[ix + 2] = vz; H[i] = heat;
    }
    g.attributes.position.needsUpdate = true; g.attributes.aHeat.needsUpdate = true;
    const m = this.dust.material.uniforms;
    m.uTime.value = t; m.uPix.value = this.renderer.getPixelRatio() * (this.canvas.clientHeight || innerHeight) / 800;
    m.uAlpha.value = 0.55 + 0.45 * this.visibleAmt;
  }

  /* ───────── Данные ───────── */
  setItems(items, { keepActive = true } = {}) {
    const prevActive = this.activeId;
    const ids = items.map(i => i.id);
    this.rows = items;
    this.order = ids;
    let idx = keepActive && prevActive ? ids.indexOf(prevActive) : -1;
    if (idx < 0) idx = clamp(Math.round(this.pos), 0, Math.max(0, ids.length - 1));
    if (!keepActive) idx = 0;
    if (Math.abs(idx - this.pos) > 0.01) { this.pos = idx + (this.pos - Math.round(this.pos)); }
    this.target = idx; this._settled = false;
    this._syncWindow(true);
    this._emitActive(true);
    this.wake(reduced() ? 0 : 500);
  }

  // One extra card on each side avoids churn when immediately swiping back.
  _syncWindow(force = false) {
    const center = this.activeIndex;
    if (!this.rows || (!force && this.windowCenter === center)) return;
    this.windowCenter = center;
    const radius = mobileLite ? 4 : 11;
    const first = Math.max(0, center - radius), stop = Math.min(this.rows.length, center + radius + 1);
    const keep = new Set(this.order.slice(first, stop));
    for (const c of this.cards.values()) {
      if (!keep.has(c.id) && !c.consuming && this.grab?.c !== c && this.inspect?.c !== c) {
        this._removeCard(c, mobileLite || reduced() || !force || !c.group.visible);
      }
    }
    for (let i=first;i<stop;i++) {
      const it=this.rows[i];
      const c=this.cards.get(it.id)||this._createCard(it);
      c.index=i;
      if(c.item===it)continue;
      c.mat.uniforms.uRarity.value=rarityOf(it);
      c.mat.uniforms.uRarCol.value.set(RAR_COLOR[rarityOf(it)]);
      const changed=this._posterKey(c.item)!==this._posterKey(it);
      c.item=it;c.backLoaded=false;
      if(changed){invalidate(it);c.loaded=false;}
    }
  }

  _createCard(it) {
    const group = new THREE.Group();
    const mat = new THREE.ShaderMaterial({ vertexShader: cardVS, fragmentShader: frontFS, transparent: true, uniforms: { map: { value: null }, uDim: { value: 1 }, uGlare: { value: new THREE.Vector2(0.5, 0.5) }, uGlareAmt: { value: 0 }, uTime: { value: 0 }, uReveal: { value: 0 }, uTint: { value: new THREE.Color(1, 0.4, 0.2) }, uRarity: { value: rarityOf(it) }, uRarCol: { value: new THREE.Color(RAR_COLOR[rarityOf(it)]) }, uHolo: { value: new THREE.Vector2() }, uHole: { value: new THREE.Vector3() }, uSuck: { value: 0 } } });
    const front = new THREE.Mesh(this.geo, mat); front.position.z = 0.016; front.renderOrder = 10;
    const backMat = new THREE.MeshBasicMaterial({ color: 0x15161b, transparent: true });
    const back = new THREE.Mesh(this.geo, backMat); back.rotation.y = Math.PI; back.position.z = -0.016; back.renderOrder = 10;
    const edge = new THREE.Mesh(this.edgeGeo, new THREE.MeshBasicMaterial({ color: 0x24252c }));
    group.add(edge, front, back);
    const reflMat = new THREE.ShaderMaterial({ vertexShader: frontVS, fragmentShader: reflFS, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: null }, uDim: { value: 1 } } });
    const refl = new THREE.Mesh(this.geo, reflMat); refl.matrixAutoUpdate = false; refl.renderOrder = 1;
    this.scene.add(refl);
    this.ring.add(group);
    front.userData.cardId = it.id; back.userData.cardId = it.id;
    const c = { id: it.id, item: it, group, front, back, refl, mat, reflMat, backMat, loaded: false, backLoaded: false, reveal: 0, tilt: new THREE.Vector2(), tiltT: new THREE.Vector2(), lift: 0, color: [255, 90, 54], spin: 0, born: performance.now(), dying: false };
    group.visible = false;
    this.cards.set(it.id, c);
    return c;
  }
  _removeCard(c, immediate=false) {
    this._want?.delete(c);
    c.dying = true; this.cards.delete(c.id);
    const t0 = performance.now();
    const fade = () => {
      const k = immediate?1:Math.min(1, (performance.now() - t0) / 380);
      c.group.scale.setScalar(Math.max(0.001, 1 - k)); c.mat.uniforms.uDim.value = 1 - k;
      if (k < 1) requestAnimationFrame(fade);
      else { this.ring.remove(c.group); this.scene.remove(c.refl); c.group.children[0]?.material?.dispose(); this._releasePoster(c.mat.uniforms.map.value); c.backMat.map?.dispose(); c.mat.dispose(); c.reflMat.dispose(); c.backMat.dispose(); }
    };
    fade();
  }
  // The outgoing card can still supply the cross-fade background after it leaves the window.
  _releasePoster(tex) {
    if (!tex) return;
    const u=this.bg.material.uniforms;
    if (u.uP0.value===tex||u.uP1.value===tex) (this.retired ||= new Set()).add(tex);
    else tex.dispose();
  }
  _posterKey(it) { return JSON.stringify([posterSource(it), it.user?.rating?.overall,it.meta?.ratings]); }
  async _ensureTexture(c) {
    if (c.loaded || c.loading) return;
    c.loading = true;
    const key = this._posterKey(c.item);
    try {
    const { canvas, bitmap, color } = await posterCanvas(c.item);
    // Загрузка в видеокарту — не чаще одной за кадр
    await new Promise(r => { (this._upQ ||= []).push(r); this.wake(); });
    if (this.cards.get(c.id) !== c || this._posterKey(c.item) !== key) return;
    const tu = performance.now();
    let tex;
    if (bitmap) { tex = new THREE.Texture(bitmap); tex.flipY = false; tex.needsUpdate = true; }
    else tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(mobileLite ? 2 : 8, this.renderer.capabilities.getMaxAnisotropy?.() || 8); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    try { this.renderer.initTexture(tex); } catch {}
    perfMark('tex-upload', performance.now() - tu);
    const old = c.mat.uniforms.map.value;
    c.mat.uniforms.map.value = tex; c.reflMat.uniforms.map.value = tex;
    if (old) this._releasePoster(old);
    c.color = color; c.mat.uniforms.uTint.value.setRGB(color[0] / 255, color[1] / 255, color[2] / 255, THREE.SRGBColorSpace);
    c.loaded = true;
    if (c.id === this.activeId) { this._setAccent(color); this._setBackdrop(c); }
    } catch (e) { c.loaded = true; console.warn('Обложка не загрузилась', e); }
    finally { c.loading = false; this.wake(); }
  }
  async _ensureBack(c) {
    if (c.backLoaded || c.backLoading) return;
    c.backLoading = true;
    const cv = await backCanvas(c.item, c.color);
    if(this.cards.get(c.id)!==c)return;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    c.backMat.map?.dispose(); c.backMat.map = tex; c.backMat.color.set(0xffffff); c.backMat.needsUpdate = true;
    c.backLoaded = true; c.backLoading = false; this.wake();
  }

  /* ───────── Навигация ───────── */
  get activeIndex() { return clamp(Math.round(this.pos), 0, Math.max(0, this.order.length - 1)); }
  get activeId() { return this.order[this.activeIndex]; }
  // Экранный прямоугольник карточки (для перелёта постера в страницу и окна трейлера)
  cardRect(id) {
    const c = this.cards.get(id); if (!c) return null;
    const r = this.canvas.getBoundingClientRect(), v = this._rv || (this._rv = new THREE.Vector3());
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    c.front.updateWorldMatrix(true, false);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      v.set(sx * CARD_W / 2, sy * CARD_H / 2, 0).applyMatrix4(c.front.matrixWorld).project(this.camera);
      const px = (v.x * 0.5 + 0.5) * r.width + r.left, py = (-v.y * 0.5 + 0.5) * r.height + r.top;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    return { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
  }
  get activeItem() { return this.cards.get(this.activeId)?.item; }
  goTo(i, { instant = false } = {}) {
    i = clamp(i, 0, Math.max(0, this.order.length - 1)); this.vel = 0;
    if (i !== this.target) this._settled = false;
    this.target = i;
    if (instant || reduced()) { this.pos = i; this._sv = 0; this._settled = true; }
    this.wake();
  }
  step(d) { const base = this.target ?? this.activeIndex; this.goTo(base + d); }
  focusId(id) { const i = this.order.indexOf(id); if (i >= 0) this.goTo(i); }

  // Рулетка: долгая прокрутка с замедлением до выбранной карточки
  spinTo(index) {
    return new Promise(res => {
      if (!this.order.length) return res();
      this._cancelSpin();
      this.exitInspect();
      if (reduced()) { this.goTo(index); return res(); }
      this.wake();
      this.spin = { t0: performance.now(), dur: 3400, from: this.pos, dest: index, res };
      this.target = null; this.vel = 0;
    });
  }

  _emitActive(force) {
    const id = this.activeId;
    if (id !== this._lastActive || force) {
      this._lastActive = id;
      const c = this.cards.get(id);
      if (c?.loaded) { this._setAccent(c.color); this._setBackdrop(c); }
      const ta = performance.now(); bus.emit('gallery:active', c?.item || null); perfMark('active', performance.now() - ta);
    }
  }
  _setBackdrop(c) {
    const U = this.bg.material.uniforms, tex = c.mat.uniforms.map.value;
    if (!tex || U.uP1.value === tex) return;
    if (!U.uP1.value) { U.uP0.value = U.uP1.value = tex; U.uMix.value = 1; }
    else { U.uP0.value = U.uMix.value > 0.5 ? U.uP1.value : U.uP0.value; U.uP1.value = tex; U.uMix.value = 0; }
  }
  _setAccent(rgb) {
    this.accentT.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
    bus.emit('accent', rgb);
  }

  setMode(m) {
    // Возврат в карусель: карты заново «влетают» волной от центра
    if (!reduced() && m === 'gallery' && this.mode !== 'gallery') { const now = performance.now(); for (const c of this.cards.values()) if (c.appear != null) { const i = this.order.indexOf(c.id); c.appear = now + Math.min(8, Math.abs(i - this.pos)) * 55; } }
    this.mode = m;
    this.canvas.style.visibility = m === 'gallery' ? '' : 'hidden';
    if (m === 'gallery') this.wake();
    else { this._cancelSpin(); this.exitInspect(); }
  }
  _cancelSpin() { this.spin?.res(false); this.spin = null; }
  setQuality(q) { this.quality = q; this.resize(); this.dust.geometry.setDrawRange(0, q === 'low' ? Math.min(700, this.pN) : this.pN); }

  /* ───────── Осмотр карточки ───────── */
  enterInspect() {
    const c = this.cards.get(this.activeId);
    if (!c) return;
    this.inspect = { c, rx: 0, ry: 0, vrx: 0, vry: 0, z: 3.0, flip: 0 };
    this._ensureBack(c); this.wake(reduced() ? 0 : 650);
    bus.emit('gallery:inspect', c.item);
    sfx('open');
  }
  exitInspect() { if (this.inspect) { this.wake(reduced() ? 0 : 650); this.inspect = null; bus.emit('gallery:inspect', null); } }
  flip() { if (this.inspect) { this.wake(reduced() ? 0 : 650); this.inspect.vry = 0; this.inspect.ry = Math.round(this.inspect.ry / Math.PI) * Math.PI + Math.PI; } }

  /* ───────── Ввод ───────── */
  _bind() {
    const el = this.canvas;
    const toNdc = (e) => { const r = el.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
    let lastClick = 0;
    el.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse' && !reduced()) {
        this.mouse.copy(toNdc(e)); this.pointerPx = { x: e.clientX, y: e.clientY };
      }
      this.wake(reduced() ? 0 : 500);
      if (this.drag) this._dragMove(e);
    });
    el.addEventListener('pointerleave', () => { this.mouse.set(0, 0); this.pointerPx = this.hover = null; this.wake(reduced() ? 0 : 600); });
    el.addEventListener('pointerdown', e => {
      if (this.mode !== 'gallery' || e.button > 0) return;
      el.setPointerCapture(e.pointerId);
      const hit = this._pick(toNdc(e));
      this.drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), pos0: this.pos, hit, moved: false, vx: 0, lastX: e.clientX, lastT: performance.now(), kind: null, pointerId: e.pointerId };
      this.vel = 0; this._cancelSpin(); this.wake(); this._dTick = Math.round(this.pos);
    });
    const end = (e) => {
      if (!this.drag) return;
      this.wake(reduced() ? 0 : 650);
      const d = this.drag; this.drag = null;
      try { el.releasePointerCapture(d.pointerId); } catch {}
      if (d.kind === 'grab') return this._grabEnd(e);
      if (d.kind === 'rotate') return;
      if (d.kind === 'scroll') { const v = clamp(-d.vx * 60 / this._pxPerItem(), -16, 16); const proj = this.pos + Math.sign(v) * v * v / (2 * 20); const land = Math.abs(v) < 0.6 ? Math.round(this.pos) : v > 0 ? Math.ceil(proj - 0.15) : Math.floor(proj + 0.15); this.goTo(land); if (!reduced()) { this._sv = v; this._settled = false; } return; }
      // Клик
      const now = performance.now();
      if (this.inspect) {
        if (!d.hit || d.hit !== this.inspect.c.id) { this.exitInspect(); return; }
        if (now - lastClick < 320) { bus.emit('gallery:open', this.inspect.c.item); lastClick = 0; return; }
        lastClick = now; this.flip(); return;
      }
      if (d.hit) {
        const i = this.order.indexOf(d.hit);
        if (now - lastClick < 320 && i === this.activeIndex) { bus.emit('gallery:open', this.cards.get(d.hit).item); lastClick = 0; return; }
        lastClick = now;
        if (i === this.activeIndex) this.enterInspect(); else { this.goTo(i); sfx('tick'); }
      }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', e => {
      if (this.mode !== 'gallery') return;
      e.preventDefault();
      this.wake(reduced() ? 0 : 480);
      if (this.inspect) { this.inspect.z = clamp(this.inspect.z - e.deltaY * 0.004, 2.2, 5.2); return; }
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      this._cancelSpin();
      // Колесо — щелчками: одно деление = одна карта; трекпад копит сдвиг до порога
      const px = e.deltaMode === 1 ? d * 33 : e.deltaMode === 2 ? d * 400 : d;
      const now = performance.now();
      if (now - (this._wT || 0) > 220) this._wAcc = 0;
      this._wT = now;
      this._wAcc = (this._wAcc || 0) + px;
      const TH = Math.abs(px) >= 50 ? 1 : 70;
      if (Math.abs(this._wAcc) >= TH && now - (this._wStep || 0) > 45) { const n = Math.sign(this._wAcc); this._wAcc = 0; this._streak = (now - (this._wStep || 0) < 180 && n === this._wDir) ? (this._streak || 0) + 1 : 0; this._wDir = n; this._wStep = now; this.step(n * (1 + Math.min(2, Math.floor(this._streak / 3)))); } // быстрая серия щелчков — разгон
    }, { passive: false });
  }
  _pxPerItem() { return Math.max(140, Math.min(320, innerWidth * 0.2)); }

  _dragMove(e) {
    const d = this.drag;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    const now = performance.now();
    d.vx = lerp(d.vx, (e.clientX - d.lastX) / Math.max(1, now - d.lastT) * 16, 0.5); d.lastX = e.clientX; d.lastT = now;
    if (!d.kind) {
      if (Math.hypot(dx, dy) < 8) return;
      if (this.inspect) d.kind = d.hit === this.inspect.c.id ? 'rotate' : 'scroll';
      else if (d.hit && Math.abs(dy) > Math.abs(dx) * 1.15) { d.kind = 'grab'; this._grabStart(d.hit, e); }
      else d.kind = 'scroll';
      if (d.kind === 'scroll' && this.inspect) this.exitInspect();
    }
    if (d.kind === 'scroll') { this.target = null; this._sv = 0; this.pos = d.pos0 - dx / this._pxPerItem(); this._rubber(); if (Math.round(this.pos) !== this._dTick) { this._dTick = Math.round(this.pos); sfx('tick'); } }
    else if (d.kind === 'rotate') {
      const ins = this.inspect; ins.ry += (e.movementX || 0) * 0.011; ins.rx += (e.movementY || 0) * 0.008;
      ins.vry = (e.movementX || 0) * 0.011; ins.vrx = (e.movementY || 0) * 0.008;
    } else if (d.kind === 'grab') this._grabMove(e);
  }
  _rubber() { const max = this.order.length - 1; if (this.pos < 0) this.pos = this.pos * 0.35; if (this.pos > max) this.pos = max + (this.pos - max) * 0.35; }

  _pick(ndc) {
    this.ray.setFromCamera(ndc, this.camera);
    const meshes = [];
    for (const c of this.cards.values()) if (c.group.visible) meshes.push(c.front, c.back);
    const hit = this.ray.intersectObjects(meshes, false)[0];
    if (hit) { this._lastHitUv = hit.uv; return hit.object.userData.cardId; }
    return null;
  }

  /* ───────── Захват и бросок ───────── */
  _grabStart(id, e) {
    const c = this.cards.get(id);
    if (!c || c.item.bookSeries || c.item.mediaSeries) return;
    this.exitInspect();
    this.grab = { c, world: new THREE.Vector3(), vx: 0, vy: 0, last: { x: e.clientX, y: e.clientY }, magnet: 0, p: 0 };
    c.group.getWorldPosition(this.grab.world);
    bus.emit('drag:start', { item: c.item, x: e.clientX, y: e.clientY, source: '3d' });
    sfx('open');
  }
  _screenToWorld(x, y, z = 2.2) {
    const r = this.canvas.getBoundingClientRect();
    const v = new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1, 0.5).unproject(this.camera);
    const dir = v.sub(this.camera.position).normalize();
    const t = (z - this.camera.position.z) / dir.z;
    return this.camera.position.clone().add(dir.multiplyScalar(t));
  }
  _grabMove(e) {
    const g = this.grab; if (!g) return;
    g.vx = lerp(g.vx, e.clientX - g.last.x, 0.4); g.vy = lerp(g.vy, e.clientY - g.last.y, 0.4); g.last = { x: e.clientX, y: e.clientY };
    const info = {};
    bus.emit('drag:move', { x: e.clientX, y: e.clientY, out: info });
    g.p = info.p || 0; g.magnet = info.magnet || 0; g.portal = info.center;
    if (g.portal) this.holeWorld = this._screenToWorld(g.portal.x, g.portal.y, 2.2);
    let tx = e.clientX, ty = e.clientY;
    if (g.portal && g.magnet > 0) { tx = lerp(tx, g.portal.x, g.magnet * 0.6); ty = lerp(ty, g.portal.y, g.magnet * 0.6); }
    g.targetWorld = this._screenToWorld(tx, ty, 2.2);
  }
  _grabEnd(e) {
    const g = this.grab; if (!g) return;
    const res = {};
    bus.emit('drag:end', { item: g.c.item, x: e?.clientX, y: e?.clientY, out: res });
    if (res.accepted && res.center) {
      // Затягивание в портал по спирали
      const c = g.c; const start = performance.now();
      const hole = this._screenToWorld(res.center.x, res.center.y, 2.2);
      this.holeWorld = hole.clone();
      this.grab = null;
      if (reduced()) { res.done?.(); return; }
      c.front.geometry = this.warp; c.consuming = true; sfx('whoosh');
      c.group.children[0].visible = c.group.children[2].visible = false; c.refl.visible = false;
      c.mat.uniforms.uHole.value.copy(hole);
      this.burst = { hole: hole.clone(), t0: start, dur: 1300 };
      const s0 = c.mat.uniforms.uSuck.value;
      const anim = () => {
        const k = Math.min(1, (performance.now() - start) / 1250);
        // Приливные силы: сначала тянется ближний край, потом всё закручивается в спираль
        c.mat.uniforms.uSuck.value = s0 + (1 - s0) * Math.pow(k, 1.35);
        c.mat.uniforms.uDim.value = 1 - k * 0.3;
        if (k < 1) requestAnimationFrame(anim);
        else { c.front.geometry = this.geo; c.consuming = false; c.mat.uniforms.uSuck.value = 0; c.group.visible = false; this.shock = { hole: hole.clone(), t0: performance.now() }; res.done?.(); }
      };
      anim();
    } else { this.grab = null; sfx('tick'); }
  }

  /* ───────── Кадр ───────── */
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    const limit = mobileLite ? Math.min(1.25, Math.sqrt(900000 / (w * h))) : 1.75;
    const dpr = Math.min(devicePixelRatio || 1, this.quality === 'low' ? 1 : Infinity, limit) * (this.dprScale || 1);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // На узких экранах отодвигаем камеру
    this.baseZ = w / h < 0.8 ? 14.5 : w / h < 1.2 ? 10.5 : 9.2;
    this.camera.updateProjectionMatrix();
    this.bg.material.uniforms.uRes.value.set(w, h);
    this.camera.position.z = this.baseZ;
    this.wake();
  }

  _layout(c, i, t, dt) {
    const n = this.order.length;
    const d = i - this.pos;
    const ad = Math.abs(d);
    const g = c.group;
    const show = this.visibleAmt;
    if (c.consuming) return;
    const vis = ad < (mobileLite ? 3.5 : 9.5) && show > 0.02;
    g.visible = vis;
    c.refl.visible = vis && this.quality !== 'low';
    if (!vis) { this._want?.delete(c); return; }
    if (!c.loaded && !c.loading) (this._want ||= new Set()).add(c);
    // Появление
    const still = this.still;
    if (c.loaded) {
      c.appear ??= performance.now();
      c.reveal = still ? 1 : Math.min(1, c.reveal + dt * (mobileLite ? 3.5 : 1.9));
      if (!still && (c.reveal < 1 || performance.now() < c.appear + this.enterMs)) this.animating = true;
    }
    c.group.children[0].visible = c.group.children[2].visible = c.reveal > 0.98;
    c.mat.uniforms.uReveal.value = c.loaded ? c.reveal : 0;

    const a = d * STEP;
    const focus = Math.max(0, 1 - ad);           // 1 у активной
    const ease = focus * focus * (3 - 2 * focus);
    let x = Math.sin(a) * RADIUS * 0.92;
    let z = Math.cos(a) * RADIUS - RADIUS + ease * 1.25;
    let y = Math.sin(t * 0.7 + i * 1.7) * 0.05 * (1 - ease) + ease * 0.06;
    let ry = -a * 0.62;
    let rx = 0, rz = 0;
    let s = 1 + ease * 0.1;
    if (!still && this._kickT && ad < 0.5) { const age = (performance.now() - this._kickT) / 1000; if (age < 0.42) { const u = age / 0.42, kk = Math.sin(Math.PI * u) * (1 - u) * 1.5; z += kk * 0.07; s += kk * 0.014; c.mat.uniforms.uGlareAmt.value += kk * 0.25; } }

    // Наклон к курсору
    const hovered = !still && this.hover === c.id && !this.drag;
    c.tilt.lerp(hovered ? c.tiltT : ZERO2, 0.12);
    rx += c.tilt.y; ry += c.tilt.x;
    c.lift = lerp(c.lift, hovered ? 1 : 0, 0.12);
    z += c.lift * 0.25; s += c.lift * 0.02;
    c.mat.uniforms.uGlareAmt.value = lerp(c.mat.uniforms.uGlareAmt.value, hovered ? 1 : ease * 0.35, 0.1);
    c.mat.uniforms.uTime.value = t;

    // Осмотр
    const ins = this.inspect && this.inspect.c === c;
    if (ins) {
      const I = this.inspect;
      if (!this.drag && !still) { I.ry += I.vry; I.rx += I.vrx; I.vry *= 0.92; I.vrx *= 0.92; I.rx = lerp(I.rx, 0, 0.04); }
      const ip = this.ring.worldToLocal(new THREE.Vector3(this.camera.position.x * 0.4, 0.05, I.z));
      x = ip.x; y = ip.y; z = ip.z; rx = I.rx; ry = I.ry; s = 1;
    }
    // Захват
    if (this.grab && this.grab.c === c && this.grab.targetWorld) {
      const p = this.ring.worldToLocal(this.grab.targetWorld.clone());
      x = p.x; y = p.y; z = p.z; s = 0.62 - this.grab.magnet * 0.25;
      rz = clamp(-this.grab.vx * 0.02, -0.5, 0.5) + this.grab.magnet * Math.sin(t * 9) * 0.06;
      rx = clamp(this.grab.vy * 0.02, -0.5, 0.5); ry = 0;
    }
    // Влёт: карта приходит из глубины с лёгким переворотом и «оседает» на место с мягкой пружиной
    if (!ins && !(this.grab && this.grab.c === c)) {
      const ka = still ? 1 : c.appear ? clamp((performance.now() - c.appear) / this.enterMs, 0, 1) : 0;
      const e = ka >= 1 ? 1 : 1 + 2.2 * Math.pow(ka - 1, 3) + 1.2 * Math.pow(ka - 1, 2); // easeOutBack
      const q = 1 - e;
      y -= q * 0.8; z -= q * 2.4; rx += q * 0.55; ry += q * (d < 0 ? -0.35 : 0.35); s *= 0.8 + 0.2 * e;
    }
    // Спец-режимы (осмотр, захват) догоняют плавно; обычная раскладка следует точно — сглаживание уже в пружине карусели
    const special = ins || (this.grab && this.grab.c === c) || c._wasSpecial;
    const k = special && !still ? Math.min(1, dt * 12) : 1;
    c._wasSpecial = (ins || (this.grab && this.grab.c === c)) ? 30 : Math.max(0, (c._wasSpecial || 0) - 1);
    g.position.x = lerp(g.position.x, x, k); g.position.y = lerp(g.position.y, y, k); g.position.z = lerp(g.position.z, z, k);
    g.rotation.x = lerp(g.rotation.x, rx, k); g.rotation.y = lerp(g.rotation.y, ry, k); g.rotation.z = lerp(g.rotation.z, rz, k);
    const sc = lerp(g.scale.x, s * (0.2 + 0.8 * show), still ? 1 : special ? k : Math.min(1, dt * 10)); g.scale.set(sc, sc, sc);
    const dim = (ins ? 1 : this.inspect ? 0.25 : clamp(1.05 - ad * 0.13, 0.25, 1)) * show;
    c.mat.uniforms.uDim.value = still ? dim : lerp(c.mat.uniforms.uDim.value, dim, 0.1);
    c.reflMat.uniforms.uDim.value = c.mat.uniforms.uDim.value * (ins ? 0.4 : 1);
    // Голограмма реагирует на наклон карточки, мышь и гироскоп телефона
    c.mat.uniforms.uHolo.value.set(g.rotation.y * 1.2 + this.mouseS.x * 0.6 + this.gyro.x, g.rotation.x * 1.2 - this.mouseS.y * 0.5 + this.gyro.y);
    // Притяжение к дыре во время захвата
    const grabbed = this.grab && this.grab.c === c;
    const pull = grabbed && this.holeWorld ? this.grab.magnet * 0.18 + this.grab.p * 0.05 : 0;
    c.mat.uniforms.uSuck.value = lerp(c.mat.uniforms.uSuck.value, pull, 0.2);
    c.front.geometry = c.mat.uniforms.uSuck.value > 0.001 ? this.warp : this.geo;
    if (this.holeWorld) c.mat.uniforms.uHole.value.copy(this.holeWorld);
    c.group.children[0].visible = c.group.children[2].visible = c.reveal > 0.98 && c.mat.uniforms.uSuck.value < 0.02;
    void n;
  }

  // Адаптивное разрешение: если кадры стабильно дольше ~20 мс, снижаем плотность пикселей (и поднимаем обратно)
  _perf(now) {
    const d = now - (this._pf || now); this._pf = now;
    if (!d || d > 300) return;
    const P = this._pstat ||= { n: 0, sum: 0, t0: now };
    P.n++; P.sum += d;
    if (now - P.t0 < 1500 || P.n < 30) return;
    const avg = P.sum / P.n; this._pstat = { n: 0, sum: 0, t0: now };
    const cur = this.dprScale || 1;
    const next = avg > 24 ? Math.max(mobileLite ? 0.8 : devicePixelRatio > 1.3 ? 0.85 : 1, cur - 0.075) : avg < 13 && cur < 1 ? Math.min(1, cur + 0.1) : cur;
    if (next !== cur) { this.dprScale = next; this.resize(); }
    this.fps = Math.round(1000 / avg);
  }

  _loop(now, realDt, fresh) {
    if (fresh) this._pf = this._pfN = 0;
    this._perf(now);
    if (!fresh && realDt > 0.07 && realDt < 3) perfFrame(realDt * 1000, this._seg);
    this._realDt = realDt;
    const dt = Math.min(0.06, realDt);
    this.still = reduced();
    this.enterMs = mobileLite ? 460 : 900;
    this.animating = false;
    if (!this.still) this.elapsed += dt;
    const t = this.elapsed;
    // Физика прокрутки
    if (this.spin) {
      const S = this.spin; const k = Math.min(1, (performance.now() - S.t0) / S.dur);
      const e = 1 - Math.pow(1 - k, 4);
      // Колебание по коллекции: проходим вперёд и назад, затем к цели
      const wave = Math.sin(e * Math.PI * 2.5) * (1 - e) * Math.min(this.order.length - 1, 6);
      this.pos = clamp(lerp(S.from, S.dest, e) + wave, -0.3, this.order.length - 0.7);
      if (Math.round(this.pos) !== this._spinTick) { this._spinTick = Math.round(this.pos); sfx('tick'); }
      if (k >= 1) { this.pos = S.dest; this.target = S.dest; this._sv = 0; this._settled = true; this._kickT = performance.now(); const r = S.res; this.spin = null; r(); }
    } else if (!this.drag || this.drag.kind !== 'scroll') {
      if (this.target != null && !this._settled) {
        // Барабан: разгон с ограниченным ускорением, инерционный накат и плавное торможение ровно в гнездо карты.
        // Считается по реальному времени (подшаги), поэтому скорость не зависит от частоты кадров.
        const A = 38, D = 20, VMAX = 16;
        let rem = Math.min(0.25, this._realDt || dt);
        while (rem > 1e-4) {
          const h = Math.min(1 / 120, rem); rem -= h;
          const dist = this.target - this.pos, sg = Math.sign(dist);
          const vdes = sg * Math.min(VMAX, Math.sqrt(2 * D * Math.abs(dist)));
          let v = this._sv || 0; const dv = vdes - v;
          const lim = (Math.sign(v) === sg && Math.abs(vdes) < Math.abs(v)) ? D * 1.6 : A;
          v += clamp(dv, -lim * h, lim * h);
          const np = this.pos + v * h;
          if (Math.sign(this.target - np) !== sg || (Math.abs(dist) < 0.0008 && Math.abs(v) < 0.08)) { this.pos = this.target; v = 0; this._settled = true; break; }
          this.pos = np; this._sv = v;
        }
        const r = Math.round(this.pos); if (r !== this._tickN) { this._tickN = r; if (!this._settled) sfx('tick'); }
        if (this._settled) { this._sv = 0; this._kickT = performance.now(); sfx('seat'); }
      } else if (!this.drag && (this.target == null || Math.abs(this.pos - this.target) > 0.0005)) {
        const max = Math.max(0, this.order.length - 1);
        this.goTo(clamp(this.target ?? Math.round(this.pos), 0, max)); this._settled = false;
      }
    }
    this._syncWindow();
    this._emitActive();
    // Наведение
    if (!this.still && !this.drag && this.pointerPx) {
      const id = this._pick(this.mouse);
      if (id !== this.hover) { this.hover = id; this.canvas.style.cursor = id ? (this.inspect ? 'grab' : 'pointer') : ''; }
      if (id && this._lastHitUv && id !== this.previewId) { const c = this.cards.get(id); c.tiltT.set((this._lastHitUv.x - 0.5) * 0.55, -(this._lastHitUv.y - 0.5) * 0.4); c.mat.uniforms.uGlare.value.copy(this._lastHitUv); }
    }
    // Камера с параллаксом
    this.mouseS.lerp(this.gyroOn && !this.pointerPx ? new THREE.Vector2(this.gyro.x * 1.3, -this.gyro.y * 1.3) : this.mouse, 0.06);
    const cam = this.camera;
    cam.position.x = lerp(cam.position.x, this.mouseS.x * 0.7, 0.08);
    cam.position.y = lerp(cam.position.y, 0.45 + this.mouseS.y * 0.35, 0.08);
    cam.position.z = lerp(cam.position.z, this.baseZ - (this.mode === 'gallery' ? 0 : 1.2), 0.05);
    cam.lookAt(0, 0.05, -1.2);
    // Акцентный цвет
    this.accent.lerp(this.accentT, this.still ? 1 : Math.min(1, dt * 5));
    this.orbitLine.material.color.copy(this.accent);
    this.orbitLine.material.opacity = 0.45 * this.visibleAmt;
    this.orbitLine.rotation.y = -this.pos * STEP;
    this.bg.material.uniforms.uTime.value = t;
    const U = this.bg.material.uniforms;
    U.uMix.value = this.still ? 1 : Math.min(1, U.uMix.value + dt * (mobileLite ? 2.4 : 1.2));
    U.uHas.value = lerp(U.uHas.value, U.uP1.value ? 1 : 0, this.still ? 1 : dt * 4);
    if (U.uMix.value === 1) U.uP0.value = U.uP1.value;
    // Частицы и гироскоп
    const tA = performance.now();
    this.gyro.lerp(this.gyroT, 0.08);
    if (!this.still) this._simParticles(t, dt);
    const tB = performance.now();
    if (this._upQ?.length) this._upQ.shift()();
    // Текстуры по одной за кадр, ближние к центру — первыми (без лавины рисования и загрузки в GPU в одном кадре)
    const parallel = mobileLite ? 2 : 3;
    if (this._want?.size && (this._texBusy || 0) < parallel) {
      let best = null, bd = 1e9;
      for (const c of this._want) { if (c.loaded || c.dying) { this._want.delete(c); continue; } const i = c.index; const dd = i < 0 ? 1e6 : Math.abs(i - this.pos); if (dd < bd) { bd = dd; best = c; } }
      if (best) { this._want.delete(best); this._texBusy = (this._texBusy || 0) + 1; Promise.resolve(this._ensureTexture(best)).catch(() => {}).finally(() => { this._texBusy--; }); }
    }
    // Раскладка
    for (const c of this.cards.values()) this._layout(c, c.index, t, dt);
    if(this.retired?.size){
      const u=this.bg.material.uniforms;
      for(const tex of this.retired)if(tex!==u.uP0.value&&tex!==u.uP1.value){tex.dispose();this.retired.delete(tex);}
    }
    this.ring.updateMatrixWorld(true);
    for (const c of this.cards.values()) if (c.refl.visible) { c.refl.matrix.multiplyMatrices(this.reflectMat, c.front.matrixWorld); c.refl.matrixWorldNeedsUpdate = true; }
    const tC = performance.now();
    this.renderer.render(this.scene, cam);
    const tD = performance.now();
    this._seg = { sim: +(tB - tA).toFixed(1), lay: +(tC - tB).toFixed(1), gl: +(tD - tC).toFixed(1) };
    // Never poll pending network requests: completed images wake their own upload.
    return this.spin || (this.target != null && !this._settled) || this.animating ||
      this._upQ?.length || (this._want?.size && (this._texBusy || 0) < parallel) ||
      (!this.still && (this.burst || this.shock || U.uMix.value < 1 || now - this._kickT < 420));
  }
}
