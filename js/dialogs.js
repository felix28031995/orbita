import {choices,enabled,visible} from './sections.js';
import {searchBooksDialog} from './book-search.js';
// Модальные окна: добавление, оценка, подтверждение, просмотр кадров и трейлеров
import { $, esc, h, bus, KIND, title, origTitle, imgUrl, thumb, today, num, clamp, sfx, toast, debounce, STATUS, reduced, fmtDate } from './util.js';
import { I, kindIcon } from './icons.js';
import { S, API, upsert, patch } from './state.js';
import { posterHTML } from './views.js';

const stack = [];
export function openModal(inner, { cls = '', onClose, label = 'Окно' } = {}) {
  const el = h(`<div class="modal ${cls}" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="m-back"></div><div class="m-box">${inner}<button class="m-x" aria-label="Закрыть">${I.close}</button></div></div>`);
  $('#modals').append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  const prevFocus = document.activeElement;
  let closed = false;
  const close = (v) => {
    if (closed) return; closed = true;
    el.classList.remove('in'); el.classList.add('out');
    setTimeout(() => el.remove(), 380);
    stack.splice(stack.indexOf(api), 1);
    onClose?.(v); prevFocus?.focus?.();
  };
  const api = { el, close };
  stack.push(api);
  el.querySelector('.m-back').addEventListener('click', () => close());
  el.querySelector('.m-x').addEventListener('click', () => close());
  setTimeout(() => el.querySelector('[autofocus]')?.focus(), 60);
  return api;
}
export const topModal = () => stack[stack.length - 1];
document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) { e.stopPropagation(); topModal().close(); } }, true);

export function confirmModal(text, { ok = 'Да', cancel = 'Отмена', danger = false } = {}) {
  return new Promise(res => {
    const m = openModal(`<div class="confirm"><p>${esc(text)}</p><div class="btns"><button class="btn ghost" data-v="0">${esc(cancel)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-v="1" autofocus>${esc(ok)}</button></div></div>`, { cls: 'small', onClose: v => res(!!v) });
    m.el.querySelectorAll('[data-v]').forEach(b => b.onclick = () => m.close(b.dataset.v === '1'));
  });
}

/* ───────────── Добавление ───────────── */
export function addDialog(prefill = '') {
  const kinds=[['auto','Экран и игры'],...choices()];
  const m = openModal(`
    <div class="add">
      <h2>Добавить в коллекцию</h2>
      <p class="sub">Введите название — постер, описание, рейтинги, трейлеры и всё остальное подтянется само.</p>
      <div class="add-input">${I.search}<input id="add-q" class="bare" type="search" placeholder="Например: Дюна, Severance, Elden Ring" autocomplete="off" autofocus value="${esc(prefill)}"><span class="spin"></span></div>
      <div class="seg" id="add-kind">${kinds.map(([k, v], i) => `<button data-k="${k}" class="${i === 0 ? 'on' : ''}">${v}</button>`).join('')}</div>
      <div class="add-status"><span>Статус:</span>${Object.entries(STATUS).map(([k, v]) => `<label><input type="radio" name="add-st" value="${k}" ${k === 'planned' ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div>
      <div class="results" id="add-res" role="listbox"><div class="hint">Начните вводить название. Можно по-русски или в оригинале.</div></div>
      <div class="add-foot"><button class="link" id="add-manual">Не нашли? Добавить вручную</button><span class="kbd">↑ ↓ выбор · Enter добавить · Esc закрыть</span></div>
      <div class="scan" id="add-scan" hidden></div>
    </div>`, { cls: 'wide', label: 'Добавление' });
  const el = m.el;
  const q = el.querySelector('#add-q'), res = el.querySelector('#add-res');
  let kind = 'auto', results = [], sel = 0, reqId = 0;
  const owned = c => S.items.find(i => (c.source === 'imdb' && (i.ids?.imdb === c.id)) || (c.source === 'steam' && i.ids?.steam === c.id) || (c.imdb && i.ids?.imdb === c.imdb));
  const render = () => {
    if (!results.length) { res.innerHTML = `<div class="hint">${q.value.trim().length > 1 ? 'Ничего не найдено. Попробуйте оригинальное название или выберите тип.' : 'Начните вводить название. Можно по-русски или в оригинале.'}</div>`; return; }
    res.innerHTML = results.map((c, i) => {
      const own = owned(c);
      return `<button class="res ${i === sel ? 'sel' : ''} ${own ? 'own' : ''}" data-i="${i}" role="option">
        <span class="rimg">${c.thumb ? `<img src="${thumb(c.thumb)}" alt="" loading="lazy" onerror="this.remove()">` : ''}${kindIcon(c.kind)}</span>
        <span class="rtx"><b>${esc(c.titleRu && c.titleRu !== c.title ? c.titleRu : c.title)}</b>
          <small>${esc([c.titleRu && c.titleRu !== c.title ? c.title : '', KIND[c.kind], c.yearRange || c.year].filter(Boolean).join(' · '))}</small>
          <small class="sx">${esc(c.sub || '')}</small></span>
        <span class="rsrc">${own ? 'Уже в коллекции' : c.source === 'steam' ? 'Steam' : 'IMDb'}</span>
      </button>`;
    }).join('');
    res.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  };
  const run = debounce(async () => {
    const text = q.value.trim();
    if (text.length < 2) { results = []; render(); return; }
    const id = ++reqId;
    el.classList.add('loading');
    try {
      const r = await API.search(text, kind);
      if (id !== reqId) return;
      results = r.results.filter(c=>visible({kind:c.kind,meta:c})); sel = 0; render();
    } catch (e) { res.innerHTML = `<div class="hint err">Поиск недоступен: ${esc(e.message)}. Проверьте подключение к интернету.</div>`; }
    finally { if (id === reqId) el.classList.remove('loading'); }
  }, 380);
  const queue=()=>{reqId++;results=[];res.replaceChildren();el.classList.remove('loading');run()};q.addEventListener('input', queue);
  el.querySelector('#add-kind').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    kind = b.dataset.k;if(kind==='book'){m.close();searchBooksDialog(q.value.trim());return;} el.querySelectorAll('#add-kind button').forEach(x => x.classList.toggle('on', x === b)); queue();
  });
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { sel = Math.min(results.length - 1, sel + 1); render(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); render(); e.preventDefault(); }
    if (e.key === 'Enter' && results[sel]) choose(results[sel]);
  });
  res.addEventListener('click', e => { const b = e.target.closest('.res'); if (b) choose(results[+b.dataset.i]); });
  el.querySelector('#add-manual').onclick = () => { m.close(); manualDialog(q.value.trim()); };

  async function choose(c) {
    const own = owned(c);
    if (own) { m.close(); bus.emit('focus', own.id); toast('Это уже есть в коллекции'); return; }
    const status = el.querySelector('input[name=add-st]:checked').value;
    const scan = el.querySelector('#add-scan');
    scan.hidden = false;
    const steps = c.kind === 'game' ? ['Steam', 'Wikidata', 'Википедия', 'HowLongToBeat', 'Обложка', 'Кадры и трейлеры'] : ['IMDb', 'Cinemeta', 'Wikidata', 'Википедия', c.kind === 'series' ? 'TVMaze · серии' : 'Рейтинги', 'Постер и трейлеры'];
    scan.innerHTML = `<div class="scan-in">
      <div class="scan-poster">${c.thumb ? `<img src="${thumb(c.thumb)}" alt="">` : ''}<i></i></div>
      <div><h3>${esc(c.titleRu || c.title)}</h3><p>Собираю данные из источников</p>
      <ol>${steps.map((s, i) => `<li style="--d:${i * 0.45}s">${esc(s)}</li>`).join('')}</ol></div></div>`;
    sfx('open');
    try {
      const r = await API.add({ source: c.source, id: c.id, kind: c.kind, status, hint: { title: c.title, titleRu: c.titleRu, poster: c.poster, imdb: c.imdb, wikidata: c.wikidata, animation:c.animation } });
      upsert(r.item);
      scan.classList.add('ok');
      sfx('ding');
      await new Promise(r => setTimeout(r, 650));
      m.close();
      if (r.duplicate) toast('Это уже есть в коллекции');
      else toast(`«${title(r.item)}» добавлен${r.item.kind === 'series' ? '' : r.item.kind === 'game' ? 'а' : ''} в коллекцию`);
      bus.emit('added', r.item);
    } catch (e) {
      scan.hidden = true;
      toast('Не удалось получить данные: ' + e.message, { kind: 'err' });
    }
  }
  if (prefill) run();
  return m;
}

export function manualDialog(prefill = '') {
  const m = openModal(`<form class="manual">
    <h2>Добавить вручную</h2>
    <p class="sub">Для редких произведений, которых нет в базах. Обложку загрузите из файла — настоящую, с сайта издателя или стриминга.</p>
    <div class="fgrid">
      <label>Название<input name="titleRu" value="${esc(prefill)}" required autofocus></label>
      <label>Оригинальное название<input name="title"></label>
      <label>Год<input name="year" type="number" min="1890" max="2100" inputmode="numeric"></label>
      <label>Тип<select name="kind"><option value="movie">Фильм</option><option value="series">Сериал</option><option value="game">Игра</option></select></label><label>Анимация<select name="animation"><option value="">Нет</option><option value="anime">Аниме</option><option value="cartoon">Мультфильм</option></select></label>
      <label class="wide">Описание<textarea name="desc" rows="3"></textarea></label>
      <label class="wide file">Обложка<input name="poster" type="file" accept="image/jpeg,image/png,image/webp"></label>
    </div>
    <div class="btns"><button type="button" class="btn ghost" data-c>Отмена</button><button class="btn primary">Добавить</button></div>
  </form>`, { label: 'Ручное добавление' });
  const f = m.el.querySelector('form');
  f.querySelector('[data-c]').onclick = () => m.close();
  f.onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(f);
    const file = fd.get('poster');
    let poster = null;
    if (file && file.size) poster = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file); });
    try {
      const r = await API.addManual({ titleRu: fd.get('titleRu'), title: fd.get('title'), year: fd.get('year'), kind: fd.get('kind'), animation:fd.get('animation'), desc: fd.get('desc'), poster });
      upsert(r.item); m.close(); bus.emit('added', r.item); toast('Добавлено');
    } catch (er) { toast(er.message, { kind: 'err' }); }
  };
}

/* ───────────── Оценка ───────────── */
const CRIT = {
  common: [['plot', 'Сюжет'], ['characters', 'Персонажи'], ['atmosphere', 'Атмосфера'], ['visual', 'Визуальная часть'], ['surprise', 'Неожиданность событий']],
  game: [['gameplay', 'Геймплей'], ['variety', 'Разнообразие механик'], ['staging', 'Постановка'], ['difficulty', 'Сложность']],
};
const WORD = v => v == null ? 'Без оценки' : v < 2 ? 'Провал' : v < 4 ? 'Слабо' : v < 5.5 ? 'Так себе' : v < 7 ? 'Неплохо' : v < 8 ? 'Хорошо' : v < 9 ? 'Отлично' : v < 9.8 ? 'Восторг' : 'Шедевр';
const hue = v => v == null ? 220 : Math.round(v < 5 ? 0 + v * 6 : 30 + (v - 5) * 18);

export function rateDialog(item, { justCompleted = false } = {}) {
  return new Promise(resolve => {
    const u = item.user || {};
    let overall = u.rating?.overall ?? null;
    const crit = { ...(u.rating?.criteria || {}) };
    const list = [...CRIT.common, ...(item.kind === 'game' ? CRIT.game : [])];
    const doneDate = (u.completedAt || new Date().toISOString()).slice(0, 10);
    const m = openModal(`
      <div class="rate">
        <div class="rate-head">
          <div class="rate-poster">${posterHTML(item)}</div>
          <div>
            <span class="eyebrow">${justCompleted ? (item.kind === 'game' ? 'Пройдено' : 'Просмотрено') : 'Моя оценка'}</span>
            <h2>${esc(title(item))}</h2>
            <p class="sub">${esc(origTitle(item))}</p>
          </div>
        </div>
        <div class="rate-main">
          <div class="dial" tabindex="0" role="slider" aria-label="Общая оценка" aria-valuemin="0" aria-valuemax="10">
            <svg viewBox="0 0 200 200"><circle class="track" cx="100" cy="100" r="84"/><circle class="val" cx="100" cy="100" r="84"/><g class="ticks"></g><circle class="knob" r="9"/></svg>
            <div class="dial-c"><b>—</b><span>Без оценки</span></div>
          </div>
          <div class="dial-btns"><button data-d="-0.5" aria-label="Меньше">−</button><button data-d="0.5" aria-label="Больше">+</button></div>
        </div>
        <details class="crit" ${Object.keys(crit).length ? 'open' : ''}>
          <summary>Подробная оценка <small>необязательно</small></summary>
          <div class="crit-list">${list.map(([k, v]) => `<div class="cr" data-k="${k}"><span>${v}</span><input type="range" min="0" max="10" step="1" value="${crit[k] ?? 5}" class="${crit[k] == null ? 'unset' : ''}" aria-label="${v}"><b>${crit[k] ?? '—'}</b><button class="clr" title="Сбросить" aria-label="Сбросить">${I.close}</button></div>`).join('')}</div>
        </details>
        <div class="rate-extra">
          <label>Дата завершения<input type="date" name="date" value="${doneDate}" max="${today()}"></label>
          ${item.kind === 'game' ? `<label>Наиграно часов<input type="number" name="hours" min="0" step="0.5" value="${u.hours ?? (item.meta?.hltb?.main || '')}" inputmode="decimal"></label>` : ''}
          <label class="wide">Комментарий<textarea name="comment" rows="3" placeholder="Что запомнилось? Кому посоветуете?">${esc(u.comment || '')}</textarea></label>
        </div>
        <div class="btns"><button class="btn ghost" data-later>${justCompleted ? 'Оценю позже' : 'Отмена'}</button><button class="btn primary" data-save>Сохранить оценку</button></div>
      </div>`, { cls: 'rate-modal', label: 'Оценка', onClose: v => resolve(v || null) });
    const el = m.el;
    const svg = el.querySelector('svg'), val = el.querySelector('.val'), knob = el.querySelector('.knob'), center = el.querySelector('.dial-c');
    const C = 2 * Math.PI * 84;
    // Деления
    const ticks = el.querySelector('.ticks');
    for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2 * 0.8 + Math.PI * 0.7; const r1 = 96, r2 = i % 5 ? 100 : 104; ticks.insertAdjacentHTML('beforeend', `<line x1="${100 + Math.cos(a) * r1}" y1="${100 + Math.sin(a) * r1}" x2="${100 + Math.cos(a) * r2}" y2="${100 + Math.sin(a) * r2}"/>`); }
    const draw = (animate) => {
      const v = overall ?? 0;
      const frac = v / 10 * 0.8;
      val.style.strokeDasharray = `${C * frac} ${C}`;
      const a = frac * Math.PI * 2 + Math.PI * 0.7;
      knob.setAttribute('cx', 100 + Math.cos(a) * 84); knob.setAttribute('cy', 100 + Math.sin(a) * 84);
      el.querySelector('.dial').style.setProperty('--h', hue(overall));
      center.querySelector('b').textContent = overall == null ? '—' : num(overall);
      center.querySelector('span').textContent = WORD(overall);
      el.querySelector('.dial').setAttribute('aria-valuenow', overall ?? 0);
      el.querySelector('.dial').classList.toggle('none', overall == null);
      if (animate) center.querySelector('b').animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
    };
    const setV = (v, anim = true) => { const nv = clamp(Math.round(v * 2) / 2, 0, 10); if (nv !== overall) { overall = nv; sfx('tick'); draw(anim); } };
    draw();
    // Управление циферблатом
    const dial = el.querySelector('.dial');
    const fromPointer = e => {
      const r = svg.getBoundingClientRect();
      const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
      let a = Math.atan2(y, x) - Math.PI * 0.7; while (a < 0) a += Math.PI * 2;
      let frac = a / (Math.PI * 2) / 0.8;
      if (frac > 1.1) frac = 0; frac = Math.min(1, frac);
      setV(frac * 10, false);
    };
    let dragging = false;
    dial.addEventListener('pointerdown', e => { dragging = true; dial.setPointerCapture(e.pointerId); fromPointer(e); });
    dial.addEventListener('pointermove', e => dragging && fromPointer(e));
    dial.addEventListener('pointerup', () => { dragging = false; });
    dial.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { setV((overall ?? 0) + 0.5); e.preventDefault(); } if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { setV((overall ?? 0) - 0.5); e.preventDefault(); } if (/^\d$/.test(e.key)) setV(+e.key === 0 ? 10 : +e.key); });
    dial.addEventListener('wheel', e => { e.preventDefault(); setV((overall ?? 0) + (e.deltaY < 0 ? 0.5 : -0.5)); }, { passive: false });
    el.querySelectorAll('.dial-btns button').forEach(b => b.onclick = () => setV((overall ?? 0) + +b.dataset.d));
    // Критерии
    el.querySelectorAll('.cr').forEach(row => {
      const inp = row.querySelector('input'), out = row.querySelector('b'), k = row.dataset.k;
      inp.addEventListener('input', () => { inp.classList.remove('unset'); crit[k] = +inp.value; out.textContent = inp.value; inp.style.setProperty('--f', inp.value * 10 + '%'); });
      inp.style.setProperty('--f', (crit[k] ?? 5) * 10 + '%');
      row.querySelector('.clr').onclick = () => { delete crit[k]; inp.classList.add('unset'); out.textContent = '—'; };
    });
    el.querySelector('[data-later]').onclick = () => m.close(null);
    el.querySelector('[data-save]').onclick = async () => {
      const date = el.querySelector('input[name=date]').value;
      const body = { user: { comment: el.querySelector('textarea[name=comment]').value, completedAt: date ? new Date(date + 'T12:00:00').toISOString() : null } };
      if (overall != null) body.user.rating = { overall, criteria: crit, at: new Date().toISOString() };
      const hrs = el.querySelector('input[name=hours]');
      if (hrs && hrs.value !== '') body.user.hours = +hrs.value;
      if (item.status !== 'done' && justCompleted) body.status = 'done';
      try {
        await patch(item.id, body);
        burst(el.querySelector('.dial'), hue(overall));
        sfx('ding');
        setTimeout(() => m.close(overall), reduced() ? 0 : 520);
      } catch {}
    };
  });
}

// Вспышка частиц
export function burst(anchor, hueVal = 20) {
  if (reduced()) return;
  const r = anchor.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let i = 0; i < 28; i++) {
    const d = document.createElement('i'); d.className = 'spark';
    d.style.left = cx + 'px'; d.style.top = cy + 'px';
    d.style.background = `hsl(${hueVal + (Math.random() * 40 - 20)}, 95%, ${55 + Math.random() * 20}%)`;
    document.body.append(d);
    const a = Math.random() * Math.PI * 2, dist = 80 + Math.random() * 140;
    d.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * dist}px), calc(-50% + ${Math.sin(a) * dist}px)) scale(0)`, opacity: 0 }], { duration: 700 + Math.random() * 500, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => d.remove();
  }
}

/* ───────────── Кадры ───────────── */
export function lightbox(images, start = 0) {
  let i = start;
  const m = openModal(`<div class="lb"><img alt=""><button class="lb-p" aria-label="Назад">${I.back}</button><button class="lb-n" aria-label="Вперёд">${I.next}</button><span class="lb-c"></span></div>`, { cls: 'lightbox', label: 'Кадры' });
  const img = m.el.querySelector('img');
  const show = (d = 0) => { i = (i + images.length) % images.length; img.classList.remove('in'); img.onload = () => img.classList.add('in'); img.src = images[i]; m.el.querySelector('.lb-c').textContent = `${i + 1} / ${images.length}`; img.style.setProperty('--dx', d * 40 + 'px'); };
  m.el.querySelector('.lb-p').onclick = () => { i--; show(-1); };
  m.el.querySelector('.lb-n').onclick = () => { i++; show(1); };
  const key = e => { if (!document.body.contains(m.el)) return removeEventListener('keydown', key); if (e.key === 'ArrowLeft') { i--; show(-1); } if (e.key === 'ArrowRight') { i++; show(1); } };
  addEventListener('keydown', key);
  let sx = null; img.addEventListener('pointerdown', e => sx = e.clientX); img.addEventListener('pointerup', e => { if (sx != null && Math.abs(e.clientX - sx) > 40) { i += e.clientX < sx ? 1 : -1; show(e.clientX < sx ? 1 : -1); } sx = null; });
  show();
}

/* ───────────── Трейлер ───────────── */
let hlsLoaded = null;
function loadHls() { if (window.Hls) return Promise.resolve(); if (!hlsLoaded) hlsLoaded = new Promise((r, j) => { const s = document.createElement('script'); s.src = './vendor/hls.min.js'; s.onload = r; s.onerror = j; document.head.append(s); }); return hlsLoaded; }

export async function trailer(t, item) {
  if (item?.id) fetch('/api/trailer-seen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id }) }).catch(() => {});
  if (t.type === 'youtube') {
    openModal(`<div class="player"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(t.id)}?autoplay=1&rel=0&hl=ru" title="${esc(t.title || 'Трейлер')}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
      <p class="player-cap">${esc(t.title || '')} · <a href="https://www.youtube.com/watch?v=${encodeURIComponent(t.id)}" target="_blank" rel="noopener">Открыть на YouTube</a></p>`, { cls: 'video', label: 'Трейлер' });
    return;
  }
  const m = openModal(`<div class="player"><video controls autoplay playsinline poster="${t.thumb ? thumb(t.thumb) : ''}"></video></div><p class="player-cap">${esc(t.title || '')}${item?.meta?.links?.steam ? ` · <a href="${esc(item.meta.links.steam)}" target="_blank" rel="noopener">Страница в Steam</a>` : ''}</p>`, { cls: 'video', label: 'Трейлер' });
  const v = m.el.querySelector('video');
  if (t.type === 'hls') {
    if (v.canPlayType('application/vnd.apple.mpegurl')) v.src = t.url;
    else {
      try {
        await loadHls();
        const hls = new window.Hls({ maxBufferLength: 30 });
        hls.loadSource(t.url); hls.attachMedia(v);
        hls.on(window.Hls.Events.ERROR, (_, d) => { if (d.fatal) { m.el.querySelector('.player').insertAdjacentHTML('beforeend', `<div class="perr">Видео не загрузилось. <a href="${esc(item?.meta?.links?.steam || '#')}" target="_blank" rel="noopener">Смотреть в Steam</a></div>`); } });
        const obs = new MutationObserver(() => { if (!document.body.contains(m.el)) { hls.destroy(); obs.disconnect(); } }); obs.observe(document.body, { childList: true, subtree: true });
      } catch { v.src = t.url; }
    }
  } else v.src = t.url;
}

export { fmtDate };
