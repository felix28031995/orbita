import { occluded } from './render-budget.js';
// «Вселенная»: Фильмы, Сериалы и Игры — звёздные системы, жанры — планеты, произведения — спутники-постеры.
// Кинематографичный рендер: HDR → bloom → тональная кривая ACES → плёночная обработка (виньетка, зерно, хроматизм).
import * as THREE from '../vendor/three.module.js';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';
import { ShaderPass } from '../vendor/addons/postprocessing/ShaderPass.js';
import { posterCanvas } from './textures.js';
import { posterSource, clamp, lerp, bus, sfx, esc, title, KIND_PL, rarityOf, reduced } from './util.js';

// Цвета звёзд по реальной температуре: жёлто-белая (G), голубая (B), красный гигант (M)
const STAR_COLOR = { book:'#88ddd0', movie: '#ffcf8a', series: '#8fb6ff', game: '#ff6040' };
const SYS_POS = { book:new THREE.Vector3(0,0,18), movie: new THREE.Vector3(-17, 0, 2), series: new THREE.Vector3(17, 1.5, -3), game: new THREE.Vector3(0, -1, -21) };
const RAR_EDGE = [['#ffffff', 0.12], ['#bcd3ff', 0.55], ['#c99bff', 1.1], ['#ffcf6e', 2.2]];

// Палитры правдоподобных планет
const PLANETS = [
  { gas: 1, a: '#b48a62', b: '#ead8ba', c: '#8a4f33', atm: '#d9b98c', k: 0.45 },               // юпитер
  { gas: 1, a: '#2d5fb8', b: '#86b8f2', c: '#1c3a80', atm: '#6fa8ff', k: 1.0 },                // нептун
  { gas: 1, a: '#cdb284', b: '#f0e4c6', c: '#a8875a', atm: '#e8d7a8', k: 0.45, ring: 1 },      // сатурн
  { gas: 1, a: '#5d4a8a', b: '#bba8e2', c: '#3a2c63', atm: '#a48cff', k: 0.8 },                // фиолетовый гигант
  { gas: 1, a: '#5fb3b3', b: '#c4e9e6', c: '#3a7f86', atm: '#8ff0ff', k: 0.9, ring: 1 },       // ледяной гигант
  { a: '#3f6b34', b: '#8a7a52', c: '#d8d0c0', d: '#0b2748', sea: 0.5, cl: 1, ice: 0.13, city: 1, atm: '#5aa0ff', k: 1.25 }, // земля
  { a: '#8a3a1c', b: '#b5603a', c: '#d9a07a', d: '#5a2a18', sea: -1, cl: 0.18, ice: 0.09, atm: '#e08a5a', k: 0.5 },          // марс
  { a: '#8fa8c0', b: '#cfe0ef', c: '#ffffff', d: '#2e4c6e', sea: 0.42, cl: 0.35, ice: 0.4, atm: '#bfe0ff', k: 0.85 },        // ледяная
  { a: '#1c1410', b: '#2e211a', c: '#4a3a30', d: '#1a1210', sea: -1, lava: 1, atm: '#ff7040', k: 0.45 },                     // вулканическая
  { a: '#b8894f', b: '#d8b47a', c: '#f0dcb0', d: '#1f4a5e', sea: 0.38, cl: 0.4, atm: '#ffd0a0', k: 0.65 },                    // пустынная
];

const NOISE = `
#ifndef FBM_O
#define FBM_O 4
#endif
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < FBM_O; i++) { v += a * n3(p); p *= 2.07; a *= 0.5; } return v; }`;

const VS = `varying vec3 vN; varying vec3 vP; varying vec3 vW; varying vec2 vUv; varying vec3 vWN; varying vec3 vV;
void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vWN = normalize(mat3(modelMatrix) * normal); vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vec4 mv = viewMatrix * w; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;

// Звезда: грануляция, факелы, потемнение к краю — в HDR (bloom даёт естественное свечение)
const STAR_FS = `uniform vec3 uC; uniform float uT; varying vec3 vN; varying vec3 vP; varying vec3 vV; ${NOISE}
void main(){ vec3 p = normalize(vP);
  float mu = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
  float limb = pow(mu, 0.5);
  float gran = fbm3(p * 22.0 + vec3(uT * 0.06, 0.0, -uT * 0.05));
  float big = fbm3(p * 4.0 + vec3(0.0, uT * 0.02, uT * 0.03));
  float fac = smoothstep(0.62, 0.8, fbm3(p * 5.0 + 11.0 + uT * 0.01));
  vec3 hot = mix(uC, vec3(1.0), 0.6);
  vec3 c = hot * (1.15 + gran * 0.9 + big * 0.45 + fac * 0.7);
  c *= 0.32 + 0.68 * limb;
  c = mix(c, uC * 1.6, (1.0 - limb) * 0.55);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
// Корона: волокна плазмы, мягкий ореол и анаморфный блик
const CORONA_FS = `uniform vec3 uC; uniform float uT; uniform float uR; varying vec2 vUv; ${NOISE}
void main(){ vec2 q = (vUv - 0.5) * 2.0; float d = length(q); float a = atan(q.y, q.x);
  float rr = max(d / uR, 1.0) - 1.0;
  vec3 ang = vec3(cos(a), sin(a), 0.0);
  float fil = pow(fbm3(ang * 6.0 + vec3(0.0, 0.0, uT * 0.03 - rr * 0.35)), 2.2);
  float fil2 = pow(fbm3(ang * 17.0 + vec3(3.0, 1.0, uT * 0.05 - rr * 0.9)), 3.0);
  float cor = exp(-rr * 14.0) * 0.9 + exp(-rr * 2.8) * (0.04 + fil * 1.2 + fil2 * 0.9) * 0.45;
  cor *= smoothstep(1.0, 0.55, d);
  vec3 col = mix(uC, vec3(1.0), 0.25) * cor;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;
const STREAK_FS = `uniform vec3 uC; uniform float uI; varying vec2 vUv;
void main(){ vec2 q = (vUv - 0.5) * 2.0;
  float s = exp(-abs(q.y) * 7.0) * pow(1.0 - min(abs(q.x), 1.0), 3.0);
  float core = exp(-abs(q.y) * 22.0) * pow(1.0 - min(abs(q.x), 1.0), 6.0);
  vec3 c = mix(uC, vec3(0.55, 0.72, 1.0), 0.6) * (s * 0.1 + core * 0.45) * uI;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
// Планета: газовые пояса с турбулентностью или рельеф с океанами, льдом, облаками, огнями городов и лавой
const PLANET_FS = `uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform vec3 uD; uniform vec3 uAtm; uniform vec3 uSun; uniform vec3 uStar;
uniform float uT; uniform float uGas; uniform float uSea; uniform float uCl; uniform float uIce; uniform float uCity; uniform float uLava; uniform float uAtmK; uniform float uSeed; uniform float uHi;
varying vec3 vP; varying vec3 vW; varying vec3 vWN; ${NOISE}
void main(){
  vec3 p = normalize(vP);
  vec3 L = normalize(uStar - vW); vec3 N = normalize(vWN); vec3 V = normalize(cameraPosition - vW);
  float ndl = dot(N, L);
  vec3 alb; float spec = 0.0; vec3 emis = vec3(0.0);
  if (uGas > 0.5) {
    float w = fbm3(p * 3.0 + uSeed);
    float w2 = fbm3(p * vec3(2.0, 10.0, 2.0) + w * 2.5 + vec3(uT * 0.008, 0.0, 0.0));
    float lat = p.y + (w2 - 0.5) * 0.16 + (w - 0.5) * 0.06;
    float b = sin(lat * (13.0 + uSeed)) * 0.5 + 0.5;
    float b2 = sin(lat * 41.0 + w * 4.0) * 0.5 + 0.5;
    alb = mix(uA, uB, smoothstep(0.2, 0.8, b));
    alb = mix(alb, uC, b2 * 0.4 * smoothstep(0.3, 0.8, w2));
    vec3 sc = normalize(vec3(0.6, -0.3, 0.7));
    float storm = smoothstep(0.2, 0.0, distance(p * vec3(1.0, 1.6, 1.0), sc * vec3(1.0, 1.6, 1.0)) + (fbm3(p * 14.0) - 0.5) * 0.08);
    alb = mix(alb, uC * 1.15, storm * 0.75);
    alb *= 0.7 + 0.3 * (1.0 - pow(abs(p.y), 4.0));
  } else {
    float h = fbm3(p * 2.1 + uSeed) * 0.72 + fbm3(p * 7.5 + uSeed) * 0.28;
    float det = fbm3(p * 24.0 + uSeed);
    float land = uSea < 0.0 ? 1.0 : smoothstep(uSea - 0.005, uSea + 0.015, h);
    float hs = uSea < 0.0 ? 0.35 : uSea;
    vec3 low = mix(uA, uB, smoothstep(hs, hs + 0.22, h + det * 0.12));
    vec3 high = mix(low, uC, smoothstep(hs + 0.16, hs + 0.32, h + det * 0.06));
    vec3 sea = uD * (0.55 + 0.45 * smoothstep(uSea - 0.18, uSea, h));
    alb = mix(sea, high * (0.82 + det * 0.36), land);
    float ice = uIce > 0.0 ? smoothstep(1.0 - uIce - 0.04, 1.0 - uIce + 0.04, abs(p.y) + (det - 0.5) * 0.12) : 0.0;
    alb = mix(alb, vec3(0.9, 0.94, 1.0), ice);
    vec3 H = normalize(L + V);
    spec = pow(max(dot(N, H), 0.0), 70.0) * (1.0 - land) * (1.0 - ice) * 1.4;
    float crack = 1.0 - smoothstep(0.0, 0.012, abs(fbm3(p * 4.0 + uSeed) - 0.5));
    float pool = smoothstep(0.66, 0.74, fbm3(p * 3.0 + uSeed * 2.0));
    emis += vec3(1.0, 0.3, 0.05) * (crack * 1.1 + pool * 0.5) * uLava * (0.4 + 0.6 * det) * (0.35 + 0.65 * smoothstep(0.2, -0.3, ndl));
    float city = smoothstep(0.6, 0.78, fbm3(p * 34.0 + uSeed)) * land * (1.0 - ice) * smoothstep(0.5, 0.6, fbm3(p * 5.0 + 3.0));
    emis += vec3(1.0, 0.68, 0.36) * city * uCity * 2.2 * smoothstep(0.08, -0.25, ndl);
  }
  float cl = uCl * smoothstep(0.5, 0.78, fbm3(p * vec3(3.0, 6.0, 3.0) + fbm3(p * 6.0 + uSeed) * 0.9 + vec3(uT * 0.012, 0.0, uT * 0.004)));
  alb = mix(alb, vec3(0.96), cl * 0.9); spec *= 1.0 - cl; emis *= 1.0 - cl * 0.8;
  float dif = clamp((ndl + 0.06) / 1.06, 0.0, 1.0);
  vec3 c = alb * dif * uSun * 1.7 + spec * uSun * 1.6 + emis;
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  float lit = smoothstep(-0.25, 0.55, ndl);
  c += uAtm * fres * lit * 1.5 * uAtmK;
  c += vec3(1.0, 0.42, 0.16) * fres * exp(-pow(ndl * 4.5, 2.0)) * 0.6 * uAtmK;
  c += uAtm * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 1.5) * 0.06 * lit;
  c += uHi * fres * vec3(0.7, 0.85, 1.0) * 0.9;
  c += alb * 0.004;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
// Атмосферная оболочка снаружи диска планеты (рассеяние на освещённой стороне)
const ATMO_FS = `uniform vec3 uAtm; uniform vec3 uStar; uniform float uK; uniform float uEdge; varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec3 vWN;
void main(){ float a = -dot(normalize(vN), normalize(vV));
  float t = clamp(a / uEdge, 0.0, 1.0);
  float g = pow(t, 2.2) * smoothstep(0.0, 0.25, t);
  float lit = smoothstep(-0.35, 0.6, dot(normalize(vWN), normalize(uStar - vW)));
  gl_FragColor = vec4(uAtm * g * lit * 1.6 * uK, 1.0);
  #include <colorspace_fragment>
}`;
const RING_FS = `uniform vec3 uA; uniform vec3 uSun; uniform float uIn; uniform float uOut; uniform float uSeed; varying vec3 vP; ${NOISE}
void main(){ float r = length(vP.xy); float t = (r - uIn) / (uOut - uIn);
  float n = n3(vec3(t * 60.0, uSeed, 0.0)) * 0.6 + n3(vec3(t * 180.0, uSeed, 1.0)) * 0.4;
  float gap = smoothstep(0.0, 0.015, abs(t - 0.63)) * smoothstep(0.0, 0.008, abs(t - 0.86));
  float a = (0.25 + 0.75 * n) * gap * smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.9, t);
  vec3 c = uA * (0.55 + 0.6 * n) * uSun * 1.3;
  gl_FragColor = vec4(c, a * 0.85);
  #include <colorspace_fragment>
}`;
// Орбита: еле видная линия и светящийся «след» за планетой
const ORBIT_FS = `uniform vec3 uC; uniform float uAng; uniform float uO; varying vec3 vP;
void main(){ float a = atan(vP.y, vP.x); float d = mod(uAng - a, 6.2831853);
  float trail = exp(-d * 1.4);
  gl_FragColor = vec4(uC, (0.045 + trail * 0.5) * uO);
  #include <colorspace_fragment>
}`;
// Постер-спутник: скруглённые углы, тонкая кромка по редкости и бегущий блик
const CARD_FS = `uniform sampler2D map; uniform float uHas; uniform vec3 uEdge; uniform float uEdgeK; uniform float uT; uniform float uPh; varying vec2 vUv;
float sdR(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main(){ vec2 p = (vUv - 0.5) * vec2(0.84, 1.26); float d = sdR(p, vec2(0.42, 0.63), 0.045);
  float aa = fwidth(d) * 1.2; float a = 1.0 - smoothstep(-aa, aa, d); if (a < 0.01) discard;
  vec3 c = uHas > 0.5 ? texture2D(map, vUv).rgb * 1.15 : vec3(0.05, 0.055, 0.07);
  float edge = 1.0 - smoothstep(0.0, 0.01, abs(d + 0.008));
  c = mix(c, uEdge * (0.6 + uEdgeK), edge * clamp(uEdgeK, 0.0, 1.0));
  float sw = smoothstep(0.07, 0.0, abs(vUv.x * 0.8 + vUv.y * 0.5 - fract(uT * 0.08 + uPh) * 3.0 + 0.6));
  c += uEdge * sw * 0.35 * step(1.0, uEdgeK);
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;
const NEBULA_FS = `#define FBM_O 5
uniform float uT; uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; varying vec3 vP; ${NOISE}
// Млечный Путь: светящаяся полоса со звёздной «крупой», тёмными пылевыми прожилками и тёплым балджем
void main(){
  vec3 d = normalize(vP);
  vec3 gN = normalize(vec3(0.32, 1.0, 0.28));
  vec3 gx = normalize(cross(gN, vec3(0.0, 0.0, 1.0))); vec3 gy = cross(gN, gx);
  float lat = dot(d, gN);
  float lon = atan(dot(d, gy), dot(d, gx));
  float coreW = exp(-lon * lon * 0.9);
  float warp = (fbm3(vec3(lon * 2.0, 0.0, 3.0)) - 0.5) * 0.06;
  float width = 0.085 + 0.07 * coreW + warp;
  float L = lat + warp * 0.6;
  float band = exp(-pow(L / width, 2.0));
  float halo = exp(-pow(L / (width * 3.2), 2.0));
  float grain = fbm3(d * 70.0);
  float clumps = fbm3(d * 14.0 + 7.0);
  float sparkle = pow(fbm3(d * 160.0), 6.0) * 9.0;
  float lane = exp(-pow((L - 0.012 * sin(lon * 4.0)) / (width * 0.42), 2.0));
  float dust = smoothstep(0.42, 0.72, fbm3(vec3(lon * 4.0, L * 30.0, 1.7) + fbm3(d * 9.0) * 0.9));
  float dustCut = 1.0 - dust * lane * 0.92;
  vec3 warm = vec3(1.0, 0.78, 0.55), cool = vec3(0.6, 0.72, 1.0);
  vec3 tint = mix(cool, warm, coreW * 0.85 + clumps * 0.25);
  vec3 col = vec3(0.0015, 0.002, 0.006);
  col += tint * band * (0.12 + 0.38 * clumps + 0.24 * grain) * dustCut;
  col += tint * halo * 0.05 * (0.6 + grain);
  col += tint * band * sparkle * 0.6 * dustCut;
  col += warm * pow(coreW, 4.0) * exp(-pow(L / 0.16, 2.0)) * 0.7 * (0.7 + 0.3 * grain) * (1.0 - dust * lane * 0.6);
  col += vec3(1.0, 0.3, 0.45) * smoothstep(0.7, 0.92, fbm3(d * 11.0 + 3.0)) * band * 0.4 * dustCut;
  col += vec3(0.35, 0.55, 1.0) * smoothstep(0.72, 0.95, fbm3(d * 8.0 - 5.0)) * halo * 0.18;
  col += uA * pow(fbm3(d * 2.2 + uT * 0.004), 3.0) * 0.22 * (1.0 - band);
  col += uB * pow(fbm3(d * 3.1 - 9.0), 4.0) * 0.2;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;
// Финальный кадр: хроматическая аберрация к краям, виньетка, сплит-тонирование, плёночное зерно
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uT; uniform vec2 uRes; varying vec2 vUv;
    void main(){ vec2 d = vUv - 0.5; float r2 = dot(d, d); vec2 off = d * r2 * 0.018;
      vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      vec2 dv = d * vec2(uRes.x / uRes.y, 1.0) * 0.82;
      c *= mix(0.42, 1.0, smoothstep(0.95, 0.25, length(dv)));
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c += vec3(-0.006, 0.004, 0.016) * (1.0 - smoothstep(0.0, 0.35, l));
      c += vec3(0.02, 0.008, -0.012) * smoothstep(0.45, 1.0, l);
      float g = fract(sin(dot(floor(vUv * uRes) + fract(uT * 7.13) * 91.7, vec2(12.9898, 78.233))) * 43758.5453);
      c += (g - 0.5) * 0.028 * (1.0 - l * 0.6);
      gl_FragColor = vec4(c, 1.0); }`,
};

function hashStr(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
function glowSprite(color, size, opacity = 1) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, color); g.addColorStop(0.4, color.replace('rgb', 'rgba').replace(')', ',.18)')); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity }));
  s.scale.setScalar(size); return s;
}
const rgb = hex => { const c = new THREE.Color(hex); c.convertLinearToSRGB(); return `rgb(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)})`; };
const quadVS = `varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const addMat = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: quadVS, fragmentShader: fs, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra });

export class Universe {
  constructor(canvas, labelsEl) {
    this.canvas = canvas; this.labelsEl = labelsEl;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    const small = Math.min(innerWidth, innerHeight) < 700;
    this.maxPR = Math.min(devicePixelRatio || 1, small ? 1.25 : 1.5); this.renderer.setPixelRatio(this.maxPR); this._ft = 16; this._prT = 0;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.78;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.05, 1200);
    this.clock = new THREE.Clock();
    this.active = false;
    this.cam = { target: new THREE.Vector3(0, 0, -6), dist: 84, theta: 0.35, phi: 1.08 };
    this.camT = { target: this.cam.target.clone(), dist: 84, theta: 0.35, phi: 1.08 };
    this.vel = { theta: 0, phi: 0 };
    this.focus = { kind: null, genre: null };
    this.systems = new Map(); this.planets = []; this.moons = []; this.labels = [];
    this.ray = new THREE.Raycaster(); this.mouse = new THREE.Vector2(9, 9);
    this.root = new THREE.Group(); this.scene.add(this.root);
    // Постобработка
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.35, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GRADE); this.composer.addPass(this.grade);
    this._buildSky();
    this._bind();
    this.resize();
    addEventListener('resize', () => this.resize());
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _buildSky() {
    const neb = new THREE.Mesh(new THREE.SphereGeometry(500, 64, 40), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: VS, fragmentShader: NEBULA_FS,
      uniforms: { uT: { value: 0 }, uA: { value: new THREE.Color('#3b1d5e') }, uB: { value: new THREE.Color('#0e4a6b') }, uC: { value: new THREE.Color('#ff6a3c') } } }));
    // Небо дорогое (много шума на пиксель) — запекаем его один раз в кубическую карту
    const skyScene = new THREE.Scene(); skyScene.add(neb);
    this.skyRT = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: false });
    const cubeCam = new THREE.CubeCamera(1, 1000, this.skyRT); cubeCam.position.set(0, 0, -6);
    this.renderer.toneMapping = THREE.NoToneMapping; cubeCam.update(this.renderer, skyScene); this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    neb.geometry.dispose(); neb.material.dispose();
    this.scene.background = this.skyRT.texture;
    // Звёзды неба (сгущаются к полосе Млечного Пути) и звёзды нашего диска со спиральными рукавами
    const gN = new THREE.Vector3(0.32, 1, 0.28).normalize();
    const N = 18000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
    const c = new THREE.Color(), v = new THREE.Vector3();
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    for (let i = 0; i < N; i++) {
      let x, y, z; const f = i / N;
      if (f < 0.5) {
        v.randomDirection();
        if (Math.random() < 0.7) { v.addScaledVector(gN, -v.dot(gN) * (1 - Math.abs(gauss()) * 0.25)).normalize(); }
        v.multiplyScalar(260 + Math.random() * 200); x = v.x; y = v.y; z = v.z;
        const t = Math.random(); c.setHSL(t < 0.15 ? 0.07 : t < 0.3 ? 0.12 : 0.6, 0.25 + Math.random() * 0.35, 0.72 + Math.random() * 0.28);
        size[i] = Math.random() < 0.015 ? 3.5 + Math.random() * 4 : 0.5 + Math.random() * 1.3;
      } else {
        const arm = Math.random() < 0.85 ? (i % 2) : 0.5 + (i % 2);
        const r = 4 + Math.pow(Math.random(), 0.85) * 82;
        const th = arm * Math.PI + Math.log(r / 4) * 2.1 + gauss() * (0.22 + 6 / r);
        x = Math.cos(th) * r; z = Math.sin(th) * r - 6; y = gauss() * (0.6 + r * 0.025) - 3.6;
        const coreK = Math.max(0, 1 - r / 26);
        const hii = Math.random() < 0.04 && r > 14;
        if (hii) c.setRGB(1, 0.35, 0.5); else c.setHSL(lerp(0.6, 0.09, coreK) + (Math.random() - 0.5) * 0.05, 0.4 + coreK * 0.3, 0.66 + Math.random() * 0.3);
        size[i] = hii ? 2 + Math.random() * 2 : Math.random() < 0.012 ? 3 + Math.random() * 3 : 0.5 + Math.random() * 1.2;
      }
      pos.set([x, y, z], i * 3); col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    this.stars = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      uniforms: { uT: { value: 0 }, uPix: { value: 1 } },
      vertexShader: `attribute float aSize; uniform float uT; uniform float uPix; varying vec3 vC; varying float vTw; varying float vS;
        void main(){ vC = color; vS = aSize; vec4 mv = modelViewMatrix * vec4(position, 1.0); vTw = 0.7 + 0.3 * sin(uT * 1.7 + position.x * 13.0 + position.z * 7.0);
          gl_PointSize = clamp(aSize * uPix * 80.0 / -mv.z, 1.0, 10.0) * (0.85 + vTw * 0.3); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vTw; varying float vS; void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q); if (r > 0.5) discard;
        float core = exp(-r * r * 60.0) + exp(-r * 9.0) * 0.25;
        float big = step(3.0, vS);
        gl_FragColor = vec4(vC * (1.0 + big * 3.5), core * vTw);
        #include <colorspace_fragment>
      }` }));
    // Газовый диск галактики: светящиеся рукава, тёмные пылевые полосы и ядро
    const disk = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uFade: { value: 1 } },
      vertexShader: `varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uT; uniform float uFade; varying vec2 vQ; ${NOISE}
        void main(){ float r = length(vQ); float th = atan(vQ.y, vQ.x);
          float spiral = cos(2.0 * (th - log(max(r, 0.5) / 4.0) * 2.1) + uT * 0.01);
          float arms = pow(0.5 + 0.5 * spiral, 5.0);
          float n = fbm3(vec3(vQ * 0.09, uT * 0.003)); float n2 = fbm3(vec3(vQ * 0.35, 4.0));
          float fall = smoothstep(98.0, 8.0, r);
          float dust = smoothstep(0.48, 0.72, n2) * smoothstep(0.15, 0.6, arms);
          vec3 armCol = mix(vec3(0.42, 0.58, 1.0), vec3(1.0, 0.45, 0.62), smoothstep(0.62, 0.85, n2));
          vec3 c = armCol * arms * (0.2 + n * 0.9) * fall * 0.16 * (1.0 - dust * 0.95);
          c += vec3(1.0, 0.74, 0.46) * exp(-r * r / 18.0) * 0.4 + vec3(1.0, 0.82, 0.58) * exp(-r * r / 300.0) * 0.025;
          gl_FragColor = vec4(c * uFade, 1.0);
          #include <colorspace_fragment>
        }` }));
    disk.rotation.x = -Math.PI / 2; disk.position.set(0, -3.6, -6); this.disk = disk; this.scene.add(disk);
    this.stars.frustumCulled = false; this.scene.add(this.stars);
  }

  /* ───────── Построение из коллекции ───────── */
  setItems(items) {
    const sig = items.map(i => i.id + ':' + (i.meta?.genres || [])[0] + ':' + i.status + ':' + posterSource(i) + ':' + (i.user?.rating?.overall ?? '')).join('|');
    if (sig === this._sig) return;
    this._sig = sig;
    for (const o of [...this.root.children]) { this.root.remove(o); o.traverse?.(m => { m.geometry?.dispose?.(); if (m.material) { m.material.map?.dispose?.(); m.material.uniforms?.map?.value?.dispose?.(); m.material.dispose?.(); } }); }
    this.systems.clear(); this.planets = []; this.moons = []; this.labelsEl.innerHTML = ''; this.labels = []; this.tip = null; this.hover = null;
    const byKind = { book:[], movie: [], series: [], game: [] };
    for (const it of items) byKind[it.kind]?.push(it);
    for (const kind of ['movie','series','game','book']) {
      const list = byKind[kind];
      const center = SYS_POS[kind];
      const sysG = new THREE.Group(); sysG.position.copy(center); this.root.add(sysG);
      const color = new THREE.Color(STAR_COLOR[kind]);
      const starR = 1.3 + Math.sqrt(list.length) * 0.3;
      const star = new THREE.Mesh(new THREE.SphereGeometry(starR, 64, 40), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: STAR_FS, uniforms: { uC: { value: color }, uT: { value: 0 } } }));
      star.userData = { type: 'star', kind };
      sysG.add(star);
      const cs = starR * 9;
      const corona = new THREE.Mesh(new THREE.PlaneGeometry(cs, cs), addMat(CORONA_FS, { uC: { value: color }, uT: { value: 0 }, uR: { value: starR / (cs / 2) } }));
      sysG.add(corona);
      const streak = new THREE.Mesh(new THREE.PlaneGeometry(starR * 34, starR * 1.6), addMat(STREAK_FS, { uC: { value: color }, uI: { value: 1 } }, { depthTest: false }));
      streak.renderOrder = 5; sysG.add(streak);
      const halo = glowSprite(rgb(STAR_COLOR[kind]), starR * 6, 0.04); sysG.add(halo);
      const sys = { kind, group: sysG, star, center, starR, planets: [], corona, streak, color };
      this.systems.set(kind, sys);
      this._label(sysG, `<b>${KIND_PL[kind]}</b><small>${list.length}</small>`, 'sys k-' + kind, { y: starR + 1.6 }, { type: 'star', kind });
      // Жанры → планеты
      const genres = new Map();
      for (const it of list) { const gname = (it.meta?.genres || [])[0] || 'Без жанра'; (genres.get(gname) || genres.set(gname, []).get(gname)).push(it); }
      [...genres.entries()].sort((a, b) => b[1].length - a[1].length).forEach(([gname, works], gi) => {
        const h = hashStr(gname + kind);
        const pal = PLANETS[h % PLANETS.length];
        const pr = 0.55 + Math.sqrt(works.length) * 0.32;
        const orbitR = starR + 3.4 + gi * 2.8 + pr;
        const orbit = new THREE.Mesh(new THREE.RingGeometry(orbitR - 0.012, orbitR + 0.012, 256), new THREE.ShaderMaterial({ vertexShader: quadVS, fragmentShader: ORBIT_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
          uniforms: { uC: { value: color.clone().lerp(new THREE.Color(1, 1, 1), 0.4) }, uAng: { value: 0 }, uO: { value: 1 } } }));
        orbit.rotation.x = -Math.PI / 2; sysG.add(orbit);
        const pivot = new THREE.Group(); sysG.add(pivot);
        const seed = (h >> 8) % 97 / 9.7;
        const U = {
          uA: { value: new THREE.Color(pal.a) }, uB: { value: new THREE.Color(pal.b) }, uC: { value: new THREE.Color(pal.c) }, uD: { value: new THREE.Color(pal.d || pal.a) },
          uAtm: { value: new THREE.Color(pal.atm) }, uSun: { value: color.clone().lerp(new THREE.Color(1, 1, 1), 0.55) }, uStar: { value: center.clone() },
          uT: { value: 0 }, uGas: { value: pal.gas ? 1 : 0 }, uSea: { value: pal.sea ?? -1 }, uCl: { value: pal.cl || 0 }, uIce: { value: pal.ice || 0 }, uCity: { value: pal.city || 0 }, uLava: { value: pal.lava || 0 },
          uAtmK: { value: pal.k }, uSeed: { value: seed }, uHi: { value: 0 },
        };
        const planet = new THREE.Mesh(new THREE.SphereGeometry(pr, 72, 48), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: PLANET_FS, uniforms: U }));
        planet.position.x = orbitR; planet.rotation.z = ((h >> 4) % 40 - 20) / 100; planet.userData = { type: 'planet', kind, genre: gname };
        pivot.add(planet);
        const shellK = pal.gas ? 1.05 : 1.09;
        const atmo = new THREE.Mesh(new THREE.SphereGeometry(pr * shellK, 64, 40), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: ATMO_FS, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          uniforms: { uAtm: { value: U.uAtm.value }, uStar: U.uStar, uK: { value: pal.k }, uEdge: { value: Math.sqrt(1 - 1 / (shellK * shellK)) } } }));
        planet.add(atmo);
        pivot.rotation.y = gi * 2.4 + (kind.length * 0.7);
        if (pal.ring || (works.length >= 4 && (h >> 12) % 3 === 0)) {
          const rin = pr * 1.4, rout = pr * 2.35;
          const ring = new THREE.Mesh(new THREE.RingGeometry(rin, rout, 192, 1), new THREE.ShaderMaterial({ vertexShader: quadVS, fragmentShader: RING_FS, transparent: true, side: THREE.DoubleSide, depthWrite: false,
            uniforms: { uA: { value: new THREE.Color(pal.b) }, uSun: U.uSun, uIn: { value: rin }, uOut: { value: rout }, uSeed: { value: seed } } }));
          ring.rotation.x = -Math.PI / 2 + 0.42; ring.rotation.y = 0.18; planet.add(ring);
        }
        const P = { kind, genre: gname, mesh: planet, pivot, orbit, orbitR, pr, speed: 0.05 / Math.sqrt(orbitR), works, moons: [] };
        sys.planets.push(P); this.planets.push(P);
        this._label(planet, `${esc(gname)}<small>${works.length}</small>`, 'planet', { y: pr + 0.45 }, { type: 'planet', kind, genre: gname });
        // Произведения → спутники-постеры
        works.forEach((it, wi) => {
          const mg = new THREE.Group(); planet.add(mg);
          const rar = rarityOf(it);
          const [ec, ek] = RAR_EDGE[rar >= 8 ? 3 : rar >= 7 ? 2 : rar >= 6 ? 1 : 0];
          const mat = new THREE.ShaderMaterial({ vertexShader: quadVS, fragmentShader: CARD_FS, transparent: true, side: THREE.DoubleSide,
            uniforms: { map: { value: null }, uHas: { value: 0 }, uEdge: { value: new THREE.Color(ec) }, uEdgeK: { value: ek }, uT: { value: 0 }, uPh: { value: Math.random() } } });
          const card = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.26), mat);
          card.userData = { type: 'moon', id: it.id, item: it };
          const mr = pr + 1.3 + (wi % 3) * 0.75;
          const M = { it, group: mg, card, mat, r: mr, a: (wi / works.length) * Math.PI * 2, speed: 0.35 / Math.sqrt(mr) * (wi % 2 ? 1 : -1) * 0.8, tilt: (wi % 3 - 1) * 0.35 };
          mg.add(card); P.moons.push(M); this.moons.push(M);
          posterCanvas(it).then(({ canvas }) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; mat.uniforms.map.value = t; mat.uniforms.uHas.value = 1; }).catch(() => {});
        });
      });
      if (!list.length) this._label(sysG, `<small class="emp">пока пусто</small>`, 'note', { y: -starR - 1 });
    }
    this._applyFocus(true);
  }

  _label(obj, html, cls, off = {}, data = null) {
    const el = document.createElement('div'); el.className = 'u-label ' + cls; el.innerHTML = `<span>${html}</span>`;
    if (data) { el.dataset.type = data.type; el.dataset.kind = data.kind; if (data.genre) el.dataset.genre = data.genre; }
    this.labelsEl.appendChild(el);
    this.labels.push({ el, obj, off: new THREE.Vector3(0, off.y || 0, 0), data });
  }

  /* ───────── Навигация ───────── */
  flyTo(kind = null, genre = null) {
    this.focus = { kind, genre };
    this._applyFocus();
    bus.emit('universe:focus', this.focus);
    sfx('whoosh');
  }
  back() {
    if (this.focus.genre) this.flyTo(this.focus.kind, null);
    else if (this.focus.kind) this.flyTo(null, null);
  }
  _applyFocus(instant = false) {
    const { kind, genre } = this.focus;
    if (!kind) { this.camT.target.set(0, 0, -6); this.camT.dist = 84; this.camT.phi = 1.08; }
    else if (!genre) { const s = this.systems.get(kind); this.camT.target.copy(s.center); const maxR = Math.max(6, ...s.planets.map(p => p.orbitR + p.pr + 2)); this.camT.dist = maxR * 2.75; this.camT.phi = 1.0; }
    else this._followPlanet = this.planets.find(p => p.kind === kind && p.genre === genre);
    if (!genre) this._followPlanet = null;
    if (this._followPlanet) { this.camT.dist = this._followPlanet.pr * 5.2 + 7; this.camT.phi = 1.3; }
    if (instant) { this.cam.target.copy(this.camT.target); this.cam.dist = this.camT.dist; this.cam.phi = this.camT.phi; }
  }

  setActive(on) {
    this.active = on;
    this.canvas.classList.toggle('on', on); this.labelsEl.classList.toggle('on', on);
    if (on) { this.clock.getDelta(); this._last = 0; this.resize(); }
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h);
    this.grade.uniforms.uRes.value.set(w * this.renderer.getPixelRatio(), h * this.renderer.getPixelRatio());
    this.stars.material.uniforms.uPix.value = this.renderer.getPixelRatio() * h / 900;
  }

  _bind() {
    const el = this.canvas; let drag = null; let lastTap = 0;
    const setM = e => { const r = el.getBoundingClientRect(); this.mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); };
    el.addEventListener('pointerdown', e => { setM(e); drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false }; try { el.setPointerCapture(e.pointerId); } catch {} this.vel.theta = this.vel.phi = 0; });
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect(); this.mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); this.mousePx = { x: e.clientX, y: e.clientY };
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) drag.moved = true;
      this.vel.theta = -dx * 0.005; this.vel.phi = -dy * 0.004;
      this.camT.theta += this.vel.theta; this.camT.phi = clamp(this.camT.phi + this.vel.phi, 0.25, 1.55);
    });
    const up = e => {
      if (!drag) return; const d = drag; drag = null;
      if (d.moved) return;
      setM(e); this.ray.setFromCamera(this.mouse, this.camera);
      const hit = this._pick();
      const now = performance.now();
      if (!hit) { if (now - lastTap < 320) this.back(); lastTap = now; return; }
      const u = hit.userData;
      if (u.type === 'star') this.flyTo(u.kind);
      else if (u.type === 'planet') this.flyTo(u.kind, u.genre);
      else if (u.type === 'moon') { sfx('open'); bus.emit('open', u.id); }
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { drag = null; });
    el.addEventListener('pointerleave', () => { this.mouse.set(9, 9); this._setHover(null); });
    el.addEventListener('wheel', e => { e.preventDefault(); this.camT.dist = clamp(this.camT.dist * (1 + e.deltaY * 0.0012), 2.5, 190); }, { passive: false });
    // Пинч на телефоне
    const touches = new Map(); let pinch = 0;
    el.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }, { passive: true });
    el.addEventListener('touchmove', e => { if (e.touches.length === 2 && pinch) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); this.camT.dist = clamp(this.camT.dist * pinch / d, 2.5, 190); pinch = d; drag = null; } }, { passive: true });
    void touches;
    this.labelsEl.addEventListener('click', e => {
      const l = e.target.closest('.u-label'); if (!l || !l.dataset.type) return;
      if (l.dataset.type === 'star') this.flyTo(l.dataset.kind); else this.flyTo(l.dataset.kind, l.dataset.genre);
    });
  }
  _pick() {
    this.ray.setFromCamera(this.mouse, this.camera);
    const objs = [...this.systems.values()].map(s => s.star).concat(this.planets.map(p => p.mesh), this.moons.map(m => m.card));
    const h = this.ray.intersectObjects(objs, false)[0];
    return h ? h.object : null;
  }
  _setHover(obj) {
    if (obj === this.hover) return;
    if (this.hover?.userData.type === 'planet') this.hover.material.uniforms.uHi.value = 0;
    this.hover = obj;
    this.canvas.style.cursor = obj ? 'pointer' : 'grab';
    if (obj?.userData.type === 'planet') obj.material.uniforms.uHi.value = 1;
    const tip = this.tip || (this.tip = Object.assign(document.createElement('div'), { className: 'u-tip' }));
    if (!tip.parentNode) this.labelsEl.appendChild(tip);
    if (obj?.userData.type === 'moon') { tip.innerHTML = `<b>${esc(title(obj.userData.item))}</b><small>${esc(obj.userData.item.meta?.year || '')}</small>`; tip.classList.add('on'); }
    else tip.classList.remove('on');
  }

  _loop() {
    requestAnimationFrame(this._loop);
    if (!this.active || document.hidden || occluded()) return;
    const dt = Math.min(0.05, this.clock.getDelta()), t = this.clock.elapsedTime;
    const still = reduced();
    const q = this._q || (this._q = new THREE.Quaternion());
    // Орбиты
    for (const P of this.planets) {
      if (!still) P.pivot.rotation.y += P.speed * dt;
      P.orbit.material.uniforms.uAng.value = P.pivot.rotation.y;
      P.orbit.material.uniforms.uO.value = lerp(P.orbit.material.uniforms.uO.value, this.focus.genre ? (this.focus.genre === P.genre && this.focus.kind === P.kind ? 0.6 : 0.25) : 1, 0.05);
      P.mesh.rotation.y += dt * 0.06;
      P.mesh.material.uniforms.uT.value = t;
      for (const M of P.moons) {
        if (!still) M.a += M.speed * dt;
        M.group.position.set(Math.cos(M.a) * M.r, Math.sin(M.a * 0.7) * 0.25 + Math.sin(M.a) * M.tilt * M.r * 0.4, Math.sin(M.a) * M.r);
        M.group.parent.getWorldQuaternion(q);
        M.card.quaternion.copy(q.invert().multiply(this.camera.quaternion));
        const hov = this.hover === M.card; M.card.scale.setScalar(lerp(M.card.scale.x, hov ? 1.45 : 1, 0.15));
        M.mat.uniforms.uT.value = t;
      }
    }
    for (const s of this.systems.values()) {
      s.star.material.uniforms.uT.value = t; s.star.rotation.y += dt * 0.03;
      s.corona.material.uniforms.uT.value = t;
      s.corona.quaternion.copy(this.camera.quaternion); s.streak.quaternion.copy(this.camera.quaternion);
      // анаморфный блик сильнее, когда звезда в кадре и ближе к центру
      const sp = this._v || (this._v = new THREE.Vector3()); sp.copy(s.center).project(this.camera);
      const onScr = sp.z < 1 ? Math.max(0, 1 - Math.hypot(sp.x, sp.y) * 0.6) : 0;
      s.streak.material.uniforms.uI.value = lerp(s.streak.material.uniforms.uI.value, onScr * (this.focus.genre ? 0.35 : 1), 0.1);
    }
    this.stars.material.uniforms.uT.value = t; this.disk.material.uniforms.uT.value = t; this.disk.material.uniforms.uFade.value = lerp(this.disk.material.uniforms.uFade.value, this.focus.genre ? 0.2 : this.focus.kind ? 0.45 : 1, 0.03); this.disk.rotation.z += dt * 0.003;
    // Камера
    if (this._followPlanet) this._followPlanet.mesh.getWorldPosition(this.camT.target);
    if (!still) this.camT.theta += dt * (this.focus.kind ? 0.025 : 0.012);
    const c = this.cam, T = this.camT, k = 1 - Math.pow(0.004, dt);
    c.target.lerp(T.target, k); c.dist = lerp(c.dist, T.dist, k); c.theta = lerp(c.theta, T.theta, k * 1.5); c.phi = lerp(c.phi, T.phi, k);
    // лёгкое «ручное» дыхание камеры
    const br = still ? 0 : 1;
    this.camera.position.set(c.target.x + c.dist * Math.sin(c.phi) * Math.sin(c.theta) + Math.sin(t * 0.31) * 0.12 * br, c.target.y + c.dist * Math.cos(c.phi) + Math.sin(t * 0.23) * 0.08 * br, c.target.z + c.dist * Math.sin(c.phi) * Math.cos(c.theta));
    this.camera.lookAt(c.target);
    // Наведение
    if (this.mousePx) { this._setHover(this._pick()); if (this.tip?.classList.contains('on')) this.tip.style.transform = `translate(${this.mousePx.x + 16}px, ${this.mousePx.y + 16}px)`; }
    // Подписи
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, v = new THREE.Vector3(), wp = new THREE.Vector3();
    for (const L of this.labels) {
      L.obj.getWorldPosition(wp); v.copy(wp).add(L.off).project(this.camera);
      const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      const dist = this.camera.position.distanceTo(wp);
      const isPlanet = L.el.classList.contains('planet');
      const isFocus = isPlanet && this.focus.genre === L.data?.genre && this.focus.kind === L.data?.kind;
      const show = vis && (!isPlanet || (this.focus.kind && dist < 75 && (!this.focus.genre || isFocus)));
      L.el.style.opacity = show ? 1 : 0;
      L.el.style.pointerEvents = show ? 'auto' : 'none';
      L.el.style.transform = `translate(-50%, -100%) translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`;
    }
    this.grade.uniforms.uT.value = t;
    this.bloom.strength = lerp(this.bloom.strength, this.focus.genre ? 0.22 : this.focus.kind ? 0.3 : 0.45, 0.05);
    this.composer.render(dt);
    // Адаптивное разрешение: если кадр дольше ~20 мс — снижаем, если запас — повышаем
    const now = performance.now(); const fd = now - (this._last || now); this._last = now; if (fd > 0 && fd < 80) this._ft = lerp(this._ft, fd, 0.05);
    if (now - this._prT > 1500) {
      const pr = this.renderer.getPixelRatio(); let np = pr;
      if (this._ft > 21 && pr > 0.6) np = Math.max(0.6, pr - 0.15); else if (this._ft < 14 && pr < this.maxPR) np = Math.min(this.maxPR, pr + 0.1);
      if (np !== pr) { this.renderer.setPixelRatio(np); this.resize(); this._prT = now; }
    }
  }
}
