// Утилиты интерфейса
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const KIND = { movie: 'Фильм', series: 'Сериал', game: 'Игра', anime: 'Аниме', book: 'Книга', cartoon: 'Мультфильм' };
export const KIND_PL = { movie: 'Фильмы', series: 'Сериалы', game: 'Игры', anime: 'Аниме', book: 'Книги', cartoon: 'Мульты' };
// Разделы: мульты — это фильмы и сериалы с жанром «Анимация» (не аниме)
export const SECTIONS = ['movie', 'series', 'cartoon', 'anime', 'game', 'book'];
export const isCartoon = it => (it.kind === 'movie' || it.kind === 'series') && (it.meta?.genres || it.genres || []).includes('Анимация') && !(it.meta?.genres || it.genres || []).includes('Аниме');
export const sectionOf = it => isCartoon(it) ? 'cartoon' : it.kind;
export const enabledSections = s => { const k = (s || window.__S?.settings || {}).sections; return Array.isArray(k) && k.length ? k : SECTIONS; };
export const STATUS = { planned: 'В планах', progress: 'В процессе', done: 'Завершено', dropped: 'Заброшено' };
export const STATUS_VERB = { movie: { done: 'Просмотрено', progress: 'Смотрю' }, series: { done: 'Досмотрено', progress: 'Смотрю' }, game: { done: 'Пройдено', progress: 'Играю' }, anime: { done: 'Досмотрено', progress: 'Смотрю' }, book: { done: 'Прочитано', progress: 'Читаю' } };
export const statusLabel = (it) => (STATUS_VERB[it.kind]?.[it.status]) || STATUS[it.status];

export const title = it => it?.meta?.titleRu || it?.meta?.titleOrig || 'Без названия';
export const origTitle = it => (it?.meta?.titleRu && it?.meta?.titleOrig && it.meta.titleOrig !== it.meta.titleRu) ? it.meta.titleOrig : '';
export const imgUrl = im => im?.file ? '/img/' + im.file : (im?.url || null);
// Веб-версия: внешние картинки идут через бесплатный CDN-ресайзер wsrv.nl — он отдаёт CORS (нужно для 3D-текстур)
// и уменьшает картинку под экран (быстрее грузится и меньше памяти на айфоне)
export const webImg = (u, w = 640) => (window.ORBITA_WEB && /^https?:\/\//.test(u || '') && !/\/\/wsrv\.nl\//.test(u)) ? 'https://wsrv.nl/?url=' + encodeURIComponent(u) + '&w=' + w + '&we&output=jpg&q=85' : u;
export const thumb = u => u ? (window.ORBITA_WEB ? webImg(u, 360) : '/api/thumb?u=' + encodeURIComponent(u)) : '';
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many; if (b > 1 && b < 5) return few; if (b === 1) return one; return many;
}
export const num = n => (Math.round(n * 10) / 10).toLocaleString('ru-RU');
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export function fmtDate(iso, withYear = true) {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${withYear ? ' ' + y : ''}`;
}
export function daysUntil(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const t = new Date(y, m - 1, d).getTime();
  const n = new Date(); const t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  return Math.round((t - t0) / 86400e3);
}
export function runtimeLabel(min) {
  if (!min) return '';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} ч ${m ? m + ' мин' : ''}`.trim() : `${m} мин`;
}
export function hoursLabel(h) {
  if (h == null) return '';
  if (h < 1) return Math.round(h * 60) + ' мин';
  return `${num(h)} ${plural(Math.round(h), 'час', 'часа', 'часов')}`;
}
export function isAwaited(it) {
  if (it.status === 'done' || it.status === 'dropped') return false;
  const d = daysUntil(it.meta?.released);
  if (it.meta?.upcoming || (d != null && d > 0)) return true;
  if (it.kind === 'series' && it.meta?.nextEpisode?.date && daysUntil(it.meta.nextEpisode.date) >= 0) return true;
  return false;
}
export function releaseCountdown(it) {
  const ne = it.kind === 'series' && it.meta?.nextEpisode;
  const iso = (it.meta?.upcoming || daysUntil(it.meta?.released) > 0) ? it.meta?.released : ne?.date;
  const d = daysUntil(iso);
  if (d == null || d < 0) return null;
  const what = ne && iso === ne.date ? `S${ne.s}E${ne.e}` : 'Релиз';
  if (d === 0) return `${what} сегодня`;
  return `${what} через ${d} ${plural(d, 'день', 'дня', 'дней')}`;
}

// Подсчёт прогресса
export function progressOf(it) {
  if (it.status === 'done') return 1;
  if (it.kind === 'series') { const total = it.meta?.episodeList?.length || it.meta?.episodes || 0; return total ? Math.min(1, (it.user?.watched?.length || 0) / total) : 0; }
  if (it.kind === 'game') return (it.user?.progress || 0) / 100;
  return it.status === 'progress' ? 0.5 : 0;
}

// Время, потраченное на произведение (часы)
export function hoursSpent(it) {
  const m = it.meta || {}, u = it.user || {};
  if (it.kind === 'movie') return it.status === 'done' ? (m.runtime || 110) / 60 : 0;
  if (it.kind === 'series') {
    const rt = m.runtime || 45;
    const watched = it.status === 'done' && !(u.watched?.length) ? (m.episodeList?.length || m.episodes || 0) : (u.watched?.length || 0);
    return watched * rt / 60;
  }
  if (u.hours) return +u.hours;
  if (it.status === 'done') return m.hltb?.main || m.hltb?.avg || 0;
  if (it.status === 'progress') return ((m.hltb?.main || 0) * (u.progress || 0) / 100);
  return 0;
}

export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

export function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

// Простая шина событий
export const bus = (() => { const m = new Map(); return { on(e, f) { (m.get(e) || m.set(e, new Set()).get(e)).add(f); return () => m.get(e).delete(f); }, emit(e, d) { (m.get(e) || []).forEach(f => f(d)); } }; })();

// Тосты
export function toast(text, { action, onAction, kind = '' , ms = 4200 } = {}) {
  const root = $('#toasts');
  const el = h(`<div class="toast ${kind}"><span>${esc(text)}</span>${action ? `<button>${esc(action)}</button>` : ''}</div>`);
  if (action) el.querySelector('button').onclick = () => { onAction?.(); el.remove(); };
  root.append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 400); }, ms);
}

// Звуки (WebAudio-синтез, без файлов). Громкость и набор — в Настройках (window.__vol 0..1, window.__pack)
let actx = null, master = null, noiseBuf = null;
const ctx = () => {
  actx = actx || new AudioContext();
  if (!master) { master = actx.createGain(); const comp = actx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 4; master.connect(comp); comp.connect(actx.destination); }
  master.gain.value = Math.pow(window.__vol ?? 0.7, 1.6) * 1.6;
  if (actx.state === 'suspended') actx.resume();
  return actx;
};
// Звук можно включить только после клика/клавиши (колесо мыши браузер жестом не считает) — «будим» заранее
const unlockAudio = () => { if (window.__sound) try { ctx(); } catch {} };
for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) addEventListener(ev, unlockAudio, true); // iOS разрешает звук только по касанию
const R = (a, b) => a + Math.random() * (b - a);
// Шумовой импульс через фильтр
function noise(at, freq, q, gain, dur, type = 'bandpass') {
  if (!noiseBuf) { noiseBuf = actx.createBuffer(1, Math.round(actx.sampleRate * 0.08), actx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.5); }
  const t = actx.currentTime + at, n = actx.createBufferSource(); n.buffer = noiseBuf; n.playbackRate.value = R(0.92, 1.08);
  const f = actx.createBiquadFilter(); f.type = type; f.frequency.value = freq * R(0.96, 1.04); f.Q.value = q;
  const g = actx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f); f.connect(g); g.connect(master); n.start(t); n.stop(t + dur + 0.02);
}
// Тональный импульс (металлический звон, «тело» удара)
function tone(at, f0, f1, gain, dur, type = 'triangle') {
  const t = actx.currentTime + at, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
// Наборы звуков прокрутки: tick — каждая карта, seat — карта встала на место
export const SOUND_PACKS = { revolver: 'Револьвер', soft: 'Мягкий', classic: 'Классика' };
const PACKS = {
  revolver: {
    // Храповик барабана: сухой стальной щелчок + короткий звон металла
    tick: () => { noise(0, 4200, 1.6, 0.8, 0.025, 'bandpass'); tone(0, R(3100, 3400), 2600, 0.05, 0.04, 'square'); noise(0.012, 2200, 2.5, 0.35, 0.02); },
    // Барабан зафиксирован: двойной «клац» затвора и тяжёлое тело
    seat: () => { noise(0, 2600, 1.2, 1.0, 0.04); tone(0, 1850, 1200, 0.1, 0.06, 'square'); noise(0.032, 1500, 1.4, 0.9, 0.07); tone(0.032, 210, 120, 0.5, 0.14, 'sine'); tone(0.032, 2900, 2500, 0.04, 0.18, 'sine'); },
  },
  soft: {
    tick: () => { noise(0, 2600, 1.1, 0.9, 0.035); tone(0, 2100, 1500, 0.07, 0.03); },
    seat: () => { noise(0, 1400, 0.9, 1.0, 0.07); tone(0, 620, 380, 0.22, 0.14); },
  },
  classic: {
    tick: () => tone(0, 1500, 1100, 0.09, 0.03, 'sine'),
    seat: () => tone(0, 520, 340, 0.2, 0.1, 'sine'),
  },
};
export function sfx(type, { force = false } = {}) {
  if (!window.__sound && !force) return;
  try {
    ctx();
    const P = PACKS[window.__pack] || PACKS.classic;
    if (P[type]) return P[type]();
    const S = { open: [300, 600, .08, .25], whoosh: [600, 60, .12, .9], ding: [880, 1320, .08, .5], drop: [200, 40, .15, .6] }[type] || [440, 440, .05, .1];
    tone(0, S[0], S[1], S[2] * 1.5, S[3], type === 'whoosh' || type === 'drop' ? 'sawtooth' : 'sine');
  } catch {}
}

// Редкость карточки — 10 уровней по ОБЩЕМУ рейтингу произведения (КП, IMDb, TMDB, Metacritic, Steam), не по моей оценке
export const RARITY = ['Без рейтинга', 'Хлам', 'Обычная', 'Необычная', 'Добротная', 'Редкая', 'Особая', 'Эпическая', 'Легендарная', 'Мифическая', 'Божественная'];
// Цвет рамки каждого уровня
export const RAR_COLOR = ['#6b6f78', '#5d5a55', '#9aa1ad', '#58d68d', '#4aa8ff', '#3ec6ff', '#9d7bff', '#e05cff', '#ffc94a', '#ff5a3c', '#ffffff'];
export function generalScore(it) {
  const R = it.meta?.ratings || {};
  const vals = [R.kp, R.imdb, R.tmdb, R.tvmaze, R.metacritic ? R.metacritic / 10 : null, R.steam?.pct ? R.steam.pct / 10 : null].map(v => v == null ? null : +v).filter(v => v != null && !isNaN(v) && v > 0);
  if (!vals.length) return null;
  const top = vals.slice(0, 3);
  return top.reduce((a, b) => a + b, 0) / top.length;
}
export function tierOfScore(s) { return s == null || isNaN(s) ? 0 : Math.max(1, Math.min(10, Math.floor(+s + 0.0001))); }
export function scoreOf(it) {
  const mine = it.user?.rating?.overall;
  if (mine != null) return +mine;
  const R = it.meta?.ratings || {};
  const vals = [R.kp, R.imdb, R.tmdb, R.tvmaze, R.metacritic ? R.metacritic / 10 : null, R.steam?.pct ? R.steam.pct / 10 : null].filter(v => v != null && !isNaN(v));
  return vals.length ? Math.max(...vals.slice(0, 2)) : null;
}
// Рамки редкости отключены по просьбе Макса: на карточках просто рейтинг
export function rarityOf() { return 0; }

// Замер подвисаний в реальной работе: метки событий + долгие кадры → сервер (/api/debug/perf)
const PM = []; const PR = [];
export function perfMark(n, ms) { PM.push({ n, t: Math.round(performance.now()), ms: ms != null ? +ms.toFixed(1) : undefined }); if (PM.length > 80) PM.shift(); }
export function perfFrame(dt, seg) {
  const now = performance.now();
  PR.push({ at: new Date().toISOString().slice(11, 19), dt: Math.round(dt), seg, marks: PM.filter(m => m.t > now - dt - 40).map(m => m.n + (m.ms != null ? ':' + m.ms : '')) });
  if (PR.length > 60) PR.shift();
}
if (typeof window !== 'undefined') {
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.duration > 80) perfMark('longtask', e.duration); }).observe({ type: 'longtask' }); } catch {}
  setInterval(() => { if (!PR.length) return; const batch = PR.splice(0); fetch('/api/debug/perf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ua: navigator.userAgent.slice(-30), vw: innerWidth, dpr: devicePixelRatio, frames: batch }) }).catch(() => {}); }, 5000);
}
