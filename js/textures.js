// Подготовка постеров: единый формат 2:3 без обрезки и искажений + извлечение цвета
import { posterSource, imgUrl, webImg, title, KIND, statusLabel, esc, perfMark } from './util.js';

import { mobileLite } from './render-budget.js';
const W = 400, H = 600, R = 18; // логическая сетка рисования
const SC = mobileLite ? 1 : 1.6; // 400×600 on touch, 640×960 on desktop.
const maxPosters = mobileLite ? 12 : 24;
const maxImages = mobileLite ? 16 : 40;
const cache = new Map(); // key -> Promise<{canvas,color}>
const imgCache = new Map();
// Never close a live ImageBitmap here: a visible material may still use it.
function remember(map,key,value,limit){
  map.delete(key);map.set(key,value);
  if(map.size>limit)map.delete(map.keys().next().value);
  return value;
}

export function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (imgCache.has(src)) return remember(imgCache,src,imgCache.get(src),maxImages);
  // Веб: сначала уменьшенная копия с CORS (без неё WebGL не примет картинку с чужого сайта), потом оригинал
  const alt = /^(?:data:|\.\/covers\/|https:\/\/(?:covers\.openlibrary\.org|is\d+-ssl\.mzstatic\.com)\/)/.test(src)?src:webImg(src,W * SC);
  if (alt !== src) { const p = loadImage1(alt).then(i => i || loadImage1(src)); return remember(imgCache,src,p,maxImages); }
  const p = loadImage1(src); return remember(imgCache,src,p,maxImages);
}
function loadImage1(src) {
  // decode() — распаковка картинки в фоновом потоке, а не во время отрисовки кадра
  return new Promise(res => {
    const i = new Image();
    const finish = img => { clearTimeout(timeout); i.onload = i.onerror = null; res(img); };
    // Two stalled remote hosts must not occupy the whole mobile upload queue.
    const timeout = setTimeout(() => { finish(null); i.removeAttribute('src'); }, 5000);
    i.decoding = 'async';
    if (/^https?:/.test(src)) i.crossOrigin = 'anonymous';
    i.onload = async () => { try { await i.decode?.(); } catch {} finish(i); };
    i.onerror = () => finish(null);
    i.src = src;
  });
}

let _sm = null;
const smallCanvas = () => { if (!_sm) { _sm = document.createElement('canvas'); _sm.width = 18; _sm.height = 27; } return _sm; };

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// Вписываем изображение в 2:3: размытый фон из самого постера + целое изображение поверх
export function drawPoster(ctx, img, w, h, radius = R) {
  ctx.save();
  rr(ctx, 0, 0, w, h, radius); ctx.clip();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#0d0e12'; ctx.fillRect(0, 0, w, h);
  if (img) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const ir = iw / ih, cr = w / h;
    const near = Math.abs(ir - cr) < 0.008; // почти 2:3 — заполняем без видимой обрезки
    if (!near) {
      const s = Math.max(w / iw, h / ih) * 1.15;
      // Размытый фон без дорогого ctx.filter: уменьшаем до 18×27 и растягиваем со сглаживанием (в ~10 раз быстрее)
      const sm = smallCanvas(); const sx = sm.getContext('2d');
      sx.clearRect(0, 0, sm.width, sm.height);
      sx.drawImage(img, (sm.width - iw * s * sm.width / w) / 2, (sm.height - ih * s * sm.height / h) / 2, iw * s * sm.width / w, ih * s * sm.height / h);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sm, 0, 0, w, h);
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, w, h);
    }
    let dw, dh;
    if (near) { dw = w; dh = h; }
    else if (ir > cr) { dw = w; dh = w / ir; } else { dh = h; dw = h * ir; }
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }
  // Лёгкая виньетка и внутренняя рамка
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,255,255,0.06)'); g.addColorStop(0.18, 'rgba(255,255,255,0)'); g.addColorStop(0.8, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.restore();
  ctx.save(); rr(ctx, 1, 1, w - 2, h - 2, radius); ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
}

function drawPlaceholder(ctx, it, w, h) {
  ctx.save(); rr(ctx, 0, 0, w, h, R); ctx.clip();
  const hue = [...(it.meta?.titleOrig || 'x')].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, `hsl(${hue},45%,22%)`); g.addColorStop(1, `hsl(${(hue + 60) % 360},40%,8%)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = '700 44px Unbounded, sans-serif'; ctx.textBaseline = 'top';
  wrap(ctx, title(it), 36, h * 0.55, w - 72, 52, 4);
  ctx.font = '500 22px Onest, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText(`${KIND[it.kind]}${it.meta?.year ? ' · ' + it.meta.year : ''}`, 36, h * 0.55 - 40);
  ctx.restore();
}

function wrap(ctx, text, x, y, maxW, lh, maxLines = 3) {
  const words = String(text).split(/\s+/); let line = '', n = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + ' ' + words[i] : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      if (++n >= maxLines) { ctx.fillText(line + '…', x, y); return y + lh; }
      ctx.fillText(line, x, y); line = words[i]; y += lh;
    } else line = test;
  }
  ctx.fillText(line, x, y); return y + lh;
}

// Доминирующий «живой» цвет постера
function extractColor(img) {
  if (!img) return [255, 90, 54];
  const c = document.createElement('canvas'); c.width = 24; c.height = 36;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 24, 36);
  const d = x.getImageData(0, 0, 24, 36).data;
  const buckets = new Map(); let best = null, bestScore = -1;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, s = max ? (max - min) / max : 0;
    if (l < 35 || l > 235) continue;
    const key = (r >> 5) + ',' + (g >> 5) + ',' + (b >> 5);
    const e = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0, s: 0 };
    e.n++; e.r += r; e.g += g; e.b += b; e.s += s; buckets.set(key, e);
  }
  for (const e of buckets.values()) { const sc = e.n * (0.25 + e.s / e.n) ** 2; if (sc > bestScore) { bestScore = sc; best = e; } }
  if (!best) return [200, 200, 210];
  let [r, g, b] = [best.r / best.n, best.g / best.n, best.b / best.n];
  // Подтягиваем яркость, чтобы цвет работал как подсветка
  const m = Math.max(r, g, b); const k = m < 170 ? 170 / m : 1;
  return [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k)].map(Math.round);
}

// Рейтинг для плашки на карточке: моя оценка, иначе КП/IMDb, Metacritic, Steam
function ratingLabel(it) {
  const r = it.user?.rating?.overall; if (r != null) return { v: String(r).replace('.', ','), k: 'моя', mine: true };
  const R = it.meta?.ratings || {};
  if (R.kp || R.imdb) return { v: String(R.kp || R.imdb).replace('.', ','), k: R.kp ? 'КП' : 'IMDb' };
  if (R.metacritic) return { v: String(R.metacritic), k: 'Metacritic' };
  if (R.steam?.pct) return { v: R.steam.pct + '%', k: 'Steam' };
  return null;
}
function drawRating(ctx, it) {
  const r = ratingLabel(it); if (!r) return;
  ctx.save();
  ctx.font = '700 40px Unbounded, sans-serif'; const vw = ctx.measureText(r.v).width;
  ctx.font = '600 20px Onest, sans-serif'; const kw = ctx.measureText(r.k).width;
  const w = vw + kw + 54, h = 64, x = 22, y = 22;
  rr(ctx, x, y, w, h, 32); ctx.fillStyle = r.mine ? 'rgba(255,90,54,0.92)' : 'rgba(8,9,12,0.78)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textBaseline = 'middle'; ctx.fillStyle = r.mine ? '#0b0b0d' : '#f6f2ea';
  ctx.font = '700 40px Unbounded, sans-serif'; ctx.fillText(r.v, x + 20, y + h / 2 + 2);
  ctx.font = '600 20px Onest, sans-serif'; ctx.fillStyle = r.mine ? 'rgba(11,11,13,0.75)' : 'rgba(246,242,234,0.6)'; ctx.fillText(r.k, x + 20 + vw + 12, y + h / 2 + 3);
  ctx.restore();
}

export function posterCanvas(it) {
  const rl = ratingLabel(it);
  const key = it.id + ':' + posterSource(it) + ':' + (rl ? rl.v + rl.k : '');
  if (cache.has(key)) return remember(cache,key,cache.get(key),maxPosters);
  const p = (async () => {
    const src = await loadImage(imgUrl(it.images?.poster));
    // Распаковка и уменьшение постера — в фоновом потоке браузера, а не в кадре
    let img = src;
    if (src && window.createImageBitmap) { try { const k = Math.min(1, Math.max(W * SC / src.naturalWidth, H * SC / src.naturalHeight)); img = await createImageBitmap(src, { resizeWidth: Math.max(1, Math.round(src.naturalWidth * k)), resizeHeight: Math.max(1, Math.round(src.naturalHeight * k)), resizeQuality: 'high' }); } catch { img = src; } }
    const c = document.createElement('canvas'); c.width = W * SC; c.height = H * SC;
    const ctx = c.getContext('2d'); ctx.scale(SC, SC);
    const t0 = performance.now();
    if (img) drawPoster(ctx, img, W, H); else drawPlaceholder(ctx, it, W, H);
    perfMark('poster-draw', performance.now() - t0);
    await document.fonts?.ready; drawRating(ctx, it);
    const color = extractColor(img);
    if (img && img !== src) img.close?.();
    // Готовая картинка для видеокарты (ImageBitmap грузится в текстуру быстро, без чтения холста обратно)
    let bitmap = null; try { bitmap = await createImageBitmap(c, { imageOrientation: 'flipY' }); } catch {}
    return { canvas: c, bitmap, color, hasImage: !!src };
  })();
  remember(cache,key,p,maxPosters);
  return p;
}

// Оборотная сторона карточки (для режима осмотра)
export async function backCanvas(it, color) {
  await document.fonts?.ready;
  const c = document.createElement('canvas'); c.width = W * SC; c.height = H * SC;
  const ctx = c.getContext('2d'); ctx.scale(SC, SC);
  ctx.save(); rr(ctx, 0, 0, W, H, R); ctx.clip();
  const [r, g, b] = color || [255, 90, 54];
  const grd = ctx.createLinearGradient(0, 0, W, H);
  grd.addColorStop(0, `rgb(${r * 0.28},${g * 0.28},${b * 0.28})`); grd.addColorStop(1, '#08090c');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);
  // Сетка-узор
  ctx.strokeStyle = `rgba(${r},${g},${b},0.10)`; ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.font = '600 22px Onest, sans-serif'; ctx.textBaseline = 'top';
  ctx.fillText(`${KIND[it.kind].toUpperCase()}${it.meta?.year ? '  ·  ' + it.meta.year : ''}`, 40, 44);
  ctx.fillStyle = '#f3f1ec'; ctx.font = '700 40px Unbounded, sans-serif';
  let y = wrap(ctx, title(it), 40, 86, W - 80, 48, 4);
  if (it.meta?.titleOrig && it.meta.titleOrig !== it.meta.titleRu) { ctx.font = '400 22px Onest, sans-serif'; ctx.fillStyle = 'rgba(243,241,236,0.6)'; y = wrap(ctx, it.meta.titleOrig, 40, y + 4, W - 80, 28, 2); }
  ctx.font = '500 21px Onest, sans-serif'; ctx.fillStyle = 'rgba(243,241,236,0.8)';
  y = wrap(ctx, (it.meta?.genres || []).slice(0, 4).join(' · '), 40, y + 18, W - 80, 28, 2);
  ctx.font = '400 20px Onest, sans-serif'; ctx.fillStyle = 'rgba(243,241,236,0.66)';
  if (it.meta?.descRu || it.meta?.descEn) y = wrap(ctx, it.meta.descRu || it.meta.descEn, 40, y + 18, W - 80, 28, 7);
  // Рейтинги внизу
  const rs = [];
  const R_ = it.meta?.ratings || {};
  if (R_.imdb) rs.push(['IMDb', R_.imdb]); if (R_.kp) rs.push(['КП', R_.kp]); if (R_.metacritic) rs.push(['Metacritic', R_.metacritic]); if (R_.steam?.pct) rs.push(['Steam', R_.steam.pct + '%']);
  if (it.user?.rating?.overall != null) rs.unshift(['Моя', it.user.rating.overall]);
  let x = 40;
  for (const [k, v] of rs.slice(0, 4)) {
    ctx.font = '500 16px Onest, sans-serif'; ctx.fillStyle = 'rgba(243,241,236,0.5)'; ctx.fillText(k, x, H - 104);
    ctx.font = '700 34px Unbounded, sans-serif'; ctx.fillStyle = k === 'Моя' ? `rgb(${r},${g},${b})` : '#f3f1ec'; ctx.fillText(String(v), x, H - 80);
    x += Math.max(ctx.measureText(String(v)).width + 34, 100);
  }
  ctx.font = '500 18px Onest, sans-serif'; ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fillText(statusLabel(it), W - 40 - ctx.measureText(statusLabel(it)).width, 44 + 0);
  ctx.restore();
  ctx.save(); rr(ctx, 1, 1, W - 2, H - 2, R); ctx.strokeStyle = `rgba(${r},${g},${b},0.45)`; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  return c;
}

export function invalidate(it) { for (const k of [...cache.keys()]) if (k.startsWith(it.id + ':')) cache.delete(k); }
