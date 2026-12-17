// Живой трейлер в карусели: если задержаться на центральной карточке, через пару секунд
// поверх неё без звука начинает играть трейлер (Steam-видео или YouTube). Любое движение — плавно гаснет.
import { mobileLite } from './render-budget.js';
import { bus, reduced, perfMark } from './util.js';

const LOAD = 120;   // начинаем грузить почти сразу (невидимо)
const SHOW = 1000;  // показываем не раньше, чем через ~1 с покоя
// Интересный момент: пропускаем логотипы и заставки
const offsetFor = d => !isFinite(d) || d <= 0 ? 0 : d < 30 ? d * 0.12 : d < 75 ? Math.min(d * 0.2, 14) : Math.min(d * 0.22, 32);
const YT_START = 24;
let warmed = false;
const warm = () => { if (warmed) return; warmed = true;
  for (const h of ['https://www.youtube-nocookie.com', 'https://www.youtube.com', 'https://i.ytimg.com', 'https://video.akamai.steamstatic.com', 'https://cdn.akamai.steamstatic.com']) {
    const l = document.createElement('link'); l.rel = 'preconnect'; l.href = h; l.crossOrigin = ''; document.head.append(l);
  } loadHls().catch(() => {}); };
let hlsP = null;
const loadHls = () => window.Hls ? Promise.resolve() : (hlsP ||= new Promise((r, j) => { const s = document.createElement('script'); s.src = './vendor/hls.min.js'; s.onload = r; s.onerror = j; document.head.append(s); }));

export function initPreview(gallery, canRun) {
  const el = document.createElement('div'); el.id = 'tpreview'; el.setAttribute('aria-hidden', 'true');
  document.body.append(el);
  let timer = null, cur = null, hls = null, since = 0, armAt = 0;
  const off = () => (localStorage.getItem('orbita.preview') || (mobileLite?'off':'on')) === 'off';

  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame); frame = 0;
    clearTimeout(timer); timer = null;
    if (!cur) return;
    cur = null; gallery.previewId = null; el.classList.remove('on'); try { el.querySelector('video')?.pause(); } catch {}
    const h = hls; hls = null;
    setTimeout(() => { if (!cur) { h?.destroy(); el.innerHTML = ''; } else h?.destroy(); }, 700);
  };
  const arm = it => {
    stop();
    if (!it?.meta?.trailers?.length || off() || reduced()) return;
    warm(); armAt = performance.now(); timer = setTimeout(() => start(it), LOAD);
  };
  async function start(it) {
    timer = null;
    if (!canRun())return;
    if (!still()) { armAt = 0; timer = setTimeout(() => start(it), 100); return; }
    if (!armAt) armAt = performance.now() - 60; // отсчёт секунды — с момента остановки
    const tr = it.meta.trailers.find(t => t.type === 'hls' || t.type === 'mp4') || it.meta.trailers.find(t => t.type === 'youtube');
    if (!tr) return;
    perfMark('trailer-start'); cur = it.id; frame = requestAnimationFrame(tick); gallery.previewId = it.id; since = performance.now(); gallery.cards?.get(it.id)?.tiltT?.set(0, 0);
    el.innerHTML = '<div class="tp-media"></div><span class="tp-badge"><i></i>Трейлер · без звука</span>';
    const box = el.firstChild; const id = it.id;
    // Досмотрел превью ~8 с — это сигнал интереса для подбора
    setTimeout(() => { if (cur === id) fetch('/api/trailer-seen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => {}); }, 9000);
    const ready = () => { if (cur !== id) return; const w = SHOW - (performance.now() - armAt); w > 0 ? setTimeout(() => cur === id && el.classList.add('on'), w) : el.classList.add('on'); };
    if (tr.type === 'youtube') {
      const f = document.createElement('iframe');
      f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(tr.id)}?autoplay=1&mute=1&controls=0&start=${YT_START}&loop=1&playlist=${encodeURIComponent(tr.id)}&modestbranding=1&playsinline=1&rel=0&disablekb=1&iv_load_policy=3`;
      f.allow = 'autoplay; encrypted-media'; f.tabIndex = -1; f.title = 'Трейлер';
      f.onload = () => setTimeout(ready, 700);
      box.append(f); box.classList.add('yt');
    } else {
      const v = document.createElement('video'); v.muted = true; v.autoplay = true; v.playsInline = true; v.preload = 'auto';
      let off = 0;
      v.addEventListener('playing', () => { perfMark('video-playing'); ready(); }, { once: true });
      // Зацикливаем с интересного момента, а не с логотипов
      v.addEventListener('ended', () => { v.currentTime = off; v.play().catch(() => {}); });
      box.append(v);
      if (tr.type === 'hls' && !v.canPlayType('application/vnd.apple.mpegurl')) {
        try {
          await loadHls(); if (cur !== id) return;
          hls = new window.Hls({ autoStartLoad: false, maxBufferLength: 8, maxMaxBufferLength: 16, capLevelToPlayerSize: true, abrEwmaDefaultEstimate: 4e6, startFragPrefetch: true });
          const h = hls;
          // Сначала узнаём длительность из плейлиста, потом сразу грузим сегменты с нужного места
          h.on(window.Hls.Events.MANIFEST_PARSED, (_, d) => { const L = d.levels || h.levels || []; let cap = -1; L.forEach((l, i) => { if ((l.height || 0) <= 720 && (cap < 0 || (l.height || 0) > (L[cap].height || 0))) cap = i; }); if (cap >= 0) { h.autoLevelCapping = cap; h.startLevel = cap; } h.startLoad(-1); }); // окно маленькое — 1080p только грузит видеокарту
          h.on(window.Hls.Events.LEVEL_LOADED, (_, d) => { if (h.__jumped) return; h.__jumped = true; off = offsetFor(d.details?.totalduration); if (off) { h.stopLoad(); h.startLoad(off); v.currentTime = off; } });
          h.on(window.Hls.Events.ERROR, (_, d) => { if (d.fatal) stop(); });
          h.loadSource(tr.url); h.attachMedia(v);
        } catch { stop(); return; }
      } else {
        v.preload = 'metadata';
        v.addEventListener('loadedmetadata', () => { off = offsetFor(v.duration); if (off) v.currentTime = off; v.play().catch(() => {}); }, { once: true });
        v.src = tr.url;
      }
      v.play().catch(() => {});
    }
  }
  // Любое касание прокрутки гасит трейлер сразу, не дожидаясь следующего кадра
  const kill = () => { if (cur) stop(); };
  addEventListener('wheel', kill, { capture: true, passive: true });
  gallery.canvas.addEventListener('pointerdown', kill, true);
  addEventListener('keydown', e => { if (/^Arrow/.test(e.key)) kill(); }, true);
  const still = () => !gallery.drag && !gallery.grab && !gallery.inspect && !gallery.spin && gallery.mode === 'gallery'
    && Math.abs(gallery.pos - Math.round(gallery.pos)) < 0.02 && Math.abs(gallery.vel || 0) < 0.01;

  // Слежение: держим окно точно над карточкой, гасим при движении
  const tick = () => {
    frame = 0;
    if (!cur) return;
    if (!canRun() || !still() || gallery.activeId !== cur) { const it = gallery.activeItem; stop(); if (it && canRun()) arm(it); return; }
    frame = requestAnimationFrame(tick);
    const r = gallery.cardRect(cur); if (!r) return;
    el.style.transform = `translate(${r.left}px, ${r.top}px)`; el.style.width = r.width + 'px'; el.style.height = r.height + 'px';
    el.style.setProperty('--tp-r', Math.round(r.width * 0.035) + 'px');
    void since;
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  bus.on('gallery:active', arm);
  bus.on('detail:closed', () => { if (!cur) arm(gallery.activeItem); });
  addEventListener('blur', stop);
  return { stop, arm };
}
