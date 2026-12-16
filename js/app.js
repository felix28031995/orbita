// ОРБИТА — главный модуль: маршруты, панель фильтров, 3D/сетка/список, сценарии завершения
import { $, $$, esc, KIND_PL, enabledSections, bus, title, origTitle, KIND, statusLabel, num, toast, sfx, isAwaited, releaseCountdown, debounce, reduced, STATUS, rarityOf, RARITY, RAR_COLOR } from './util.js';
import { I, kindIcon } from './icons.js';
import { S, load, connectEvents, filtered, counts, patch } from './state.js';
import { Gallery } from './gallery3d.js';
import { Universe } from './universe.js';
import { initPreview } from './preview.js';
import { Portal } from './portal.js';
import { renderGrid, renderList } from './views.js';
import { openDetail, closeDetail, isOpen } from './detail.js';
import { addDialog, rateDialog, topModal } from './dialogs.js';
import { renderArchive, renderRecs, renderStats, renderSettings, recsNeedsRefresh, tasteTest } from './pages.js';

let universe = null, preview = null;
let gallery = null, portal = null;
let route = 'library';

/* ───────────── Инициализация ───────────── */
async function init() {
  // Иконки в разметке
  $$('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', I[el.dataset.icon] || ''));
  try { gallery = new Gallery($('#stage')); window.__orbita = { gallery, get universe() { return universe; } }; preview = initPreview(gallery, () => route === 'library' && S.view === '3d' && !isOpen() && !document.hidden && !document.body.classList.contains('inspecting')); } catch (e) { console.warn('WebGL недоступен', e); document.body.classList.add('no-webgl'); if (S.view === '3d') S.view = 'grid'; }
  portal = new Portal($('#portal'));
  portal.onAbsorb = item => complete(item.id, { viaPortal: true });
  addEventListener('resize', debounce(() => gallery?.resize(), 120));
  try { await load(); }
  catch { $('#boot p').textContent = 'Сервер медиатеки не отвечает. Запустите «Запустить Орбиту.bat» и обновите страницу.'; return; }
  if (S.settings.quality === 'low') gallery?.setQuality('low');
  connectEvents();
  bindChrome();
  bindKeys();
  onHash();
  addEventListener('hashchange', onHash);
  setTimeout(() => $('#boot').classList.add('gone'), 300);
  if (S.seeding || (!S.items.length && !window.ORBITA_WEB)) showSeeding();
  // Первый запуск (пустая коллекция): тест вкуса
  if (!S.items.length && !S.settings.tasteDone && !localStorage.getItem('orbita.tasteDone')) setTimeout(() => tasteTest(), 1200);
}

/* ───────────── Маршруты ───────────── */
function onHash() {
  const h = location.hash.slice(1);
  if (h.startsWith('item-')) { const id = h.slice(5); if (S.items.find(i => i.id === id)) { if (route === 'library' && !$('#page-library').classList.contains('on')) go('library', false); openDetail(id); } return; }
  if (isOpen()) closeDetail(true);
  go(['library', 'archive', 'recs', 'stats', 'settings'].includes(h) ? h : 'library', false);
}
function go(r, push = true) {
  route = r; window.__route = r === 'library' ? '' : r;
  if (push) history.replaceState(null, '', r === 'library' ? location.pathname : '#' + r);
  $$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.r === r));
  $$('.page').forEach(p => p.classList.toggle('on', p.id === 'page-' + r));
  document.body.dataset.route = r;
  if (r === 'library') renderLibrary(true);
  else {
    gallery?.setMode('ambient'); if (gallery) gallery.paused = false; universe?.setActive(false); document.body.classList.remove('cosmos');
    const root = $('#page-' + r + ' .inner');
    if (r === 'archive') renderArchive(root);
    if (r === 'recs') { recsNeedsRefresh(); renderRecs(root); }
    if (r === 'stats') renderStats(root);
    if (r === 'settings') renderSettings(root);
    $('#page-' + r).scrollTop = 0;
  }
}

/* ───────────── Коллекция ───────────── */
function renderLibrary(animate = false) {
  const list = filtered();
  const view = (S.view === '3d' || S.view === 'cosmos') && !gallery ? 'grid' : S.view;
  document.body.dataset.view = view;
  $$('.views button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  renderChips();
  const empty = $('#empty');
  empty.hidden = !!list.length || S.seeding;
  if (!list.length) empty.innerHTML = S.items.length
    ? `<h2>Ничего не нашлось</h2><p>Попробуйте другой фильтр${S.filter.q ? ' или очистите поиск' : ''}.</p><button class="btn" data-reset>Сбросить фильтры</button>`
    : `<h2>Коллекция пуста</h2><p>Добавьте первый фильм, сериал или игру — остальное Орбита найдёт сама.</p><button class="btn primary" data-add>${I.plus}<span>Добавить</span></button>`;
  empty.querySelector('[data-reset]')?.addEventListener('click', resetFilters);
  empty.querySelector('[data-add]')?.addEventListener('click', () => addDialog());
  const cosmos = view === 'cosmos';
  document.body.classList.toggle('cosmos', cosmos);
  if (cosmos) {
    if (!universe) { try { universe = new Universe($('#cosmos'), $('#u-labels')); } catch (e) { console.warn(e); S.view = 'grid'; return renderLibrary(animate); } }
    gallery.setMode('ambient'); gallery.paused = true;
    universe.setActive(true); universe.setItems(list); renderCrumbs(universe.focus);
    $('#grid').innerHTML = ''; $('#list').innerHTML = '';
    renderDots([]);
  } else { universe?.setActive(false); if (gallery) gallery.paused = false; }
  if (cosmos) { /* вселенная уже отрисована */ }
  else if (view === '3d') {
    gallery.setMode('gallery');
    gallery.setItems(list);
    $('#grid').innerHTML = ''; $('#list').innerHTML = '';
    renderHud(gallery.activeItem);
    renderDots(list);
  } else {
    gallery?.setMode('ambient');
    if (view === 'grid') { renderGrid($('#grid'), list, { animate }); $('#list').innerHTML = ''; }
    else { renderList($('#list'), list, { animate }); $('#grid').innerHTML = ''; }
  }
  const c = counts();
  portal.setCount(S.items.filter(i => i.status === 'done').length);
  $('#count-total').textContent = c.total;
}

function renderChips() {
  const c = counts();
  const kinds = [['all', 'Всё', c.total], ...enabledSections(S.settings).map(k => [k, KIND_PL[k], c[k]])];
  $('#kinds').innerHTML = kinds.map(([k, v, n]) => `<button data-k="${k}" class="${S.filter.kind === k ? 'on' : ''}">${k !== 'all' ? kindIcon(k) : ''}<span>${v}</span><small>${n}</small></button>`).join('');
  const sts = [['active', 'Активные', c.active], ['planned', 'В планах', c.planned], ['progress', 'В процессе', c.progress], ['awaited', 'Ожидаемые', c.awaited], ['favorite', 'Избранное', c.favorite], ['dropped', 'Заброшенные', c.dropped], ['done', 'Завершённые', c.done], ['all', 'Все статусы', c.all]];
  $('#statuses').innerHTML = sts.map(([k, v, n]) => `<button data-s="${k}" class="chip s-${k} ${S.filter.status === k ? 'on' : ''}" ${!n && k !== S.filter.status && k !== 'active' && k !== 'all' ? 'data-zero' : ''}>${v}<small>${n}</small></button>`).join('')
    + (S.filter.genre ? `<button class="chip genre on" data-clear-genre>${esc(S.filter.genre)} ${I.close}</button>` : '');
}

function renderHud(it) {
  const hud = $('#hud');
  if (!it || S.view !== '3d' || route !== 'library') { hud.classList.remove('on'); return; }
  const m = it.meta || {};
  const R = m.ratings || {};
  const cd = releaseCountdown(it);
  const rating = it.user?.rating?.overall != null ? `<span class="hr mine">${num(it.user.rating.overall)}<small>моя</small></span>` : (R.kp || R.imdb) ? `<span class="hr">${num(R.kp || R.imdb)}<small>${R.kp ? 'КП' : 'IMDb'}</small></span>` : (R.anilist || R.ol) ? `<span class="hr">${num(R.anilist || R.ol)}<small>${R.anilist ? 'AniList' : 'читатели'}</small></span>` : R.metacritic ? `<span class="hr">${R.metacritic}<small>Metacritic</small></span>` : R.steam ? `<span class="hr">${R.steam.pct}%<small>Steam</small></span>` : '';
  const key = it.id + it.updatedAt + it.metaUpdatedAt;
  if (hud.dataset.key === key) return;
  const changed = hud.dataset.id !== it.id;
  hud.dataset.key = key; hud.dataset.id = it.id;
  hud.innerHTML = `
    <div class="hud-in ${changed ? 'swap' : ''}">
      <span class="eyebrow">${kindIcon(it.kind)} ${KIND[it.kind]}${m.year ? ' · ' + m.year : ''} · <em class="st st-${it.status}">${esc(statusLabel(it))}</em>${it.favorite ? ` · <em class="fv">${I.starFill} избранное</em>` : ''}</span>
      <h2>${esc(title(it))}</h2>
      ${origTitle(it) ? `<p class="orig">${esc(origTitle(it))}</p>` : ''}
      <p class="meta">${rating}${esc((m.genres || []).slice(0, 3).join(' · '))}${cd ? ` <span class="cdn">${esc(cd)}</span>` : ''}</p>
      <div class="hud-a"><button class="btn primary" data-open>${I.eye}<span>Открыть</span></button>${m.trailers?.length ? `<button class="btn" data-trailer>${I.play}<span>Трейлер</span></button>` : ''}<button class="btn icon ${it.favorite ? 'on' : ''}" data-fav aria-label="Избранное">${it.favorite ? I.starFill : I.star}</button></div>
    </div>`;
  hud.classList.add('on');
  hud.querySelector('[data-open]').onclick = () => openFromGallery(it);
  hud.querySelector('[data-fav]').onclick = () => patch(it.id, { favorite: !it.favorite });
  hud.querySelector('[data-trailer]')?.addEventListener('click', () => import('./dialogs.js').then(d => d.trailer(it.meta.trailers[0], it)));
}

function renderDots(list) {
  const el = $('#dots');
  if (S.view !== '3d' || list.length < 2) { el.innerHTML = ''; return; }
  el.innerHTML = list.map((it, i) => `<button data-i="${i}" class="k-${it.kind}" title="${esc(title(it))}" aria-label="${esc(title(it))}"></button>`).join('');
  markDot();
}
function markDot() { const i = gallery?.activeIndex ?? 0; $$('#dots button').forEach((b, j) => b.classList.toggle('on', j === i)); $('#pos').textContent = S.view === '3d' && gallery?.order.length ? `${i + 1} / ${gallery.order.length}` : ''; }

function openFromGallery(it) { preview?.stop(); openDetail(it.id, { fromRect: gallery?.cardRect(it.id) }); }

/* ───────────── Завершение ───────────── */
async function complete(id, { viaPortal = false } = {}) {
  const it = S.items.find(x => x.id === id);
  if (!it || it.status === 'done') return;
  if (!viaPortal) { portal.absorb(); sfx('whoosh'); }
  await patch(id, { status: 'done' });
  toast(`«${title(it)}» отправлен${it.kind === 'game' ? 'а' : ''} в завершённые`, { action: 'Отменить', onAction: () => patch(id, { status: 'progress' }) });
  const fresh = S.items.find(x => x.id === id);
  setTimeout(() => rateDialog(fresh, { justCompleted: true }), viaPortal ? 250 : 500);
}

/* ───────────── Рулетка ───────────── */
async function roulette() {
  const pool = filtered({ ...S.filter, status: 'planned' }).filter(i => !isAwaited(i));
  if (!pool.length) { toast('В планах нет вышедших произведений для выбора'); return; }
  if (route !== 'library') go('library');
  if (S.view !== '3d') setView('3d');
  // Показываем все запланированные
  S.filter.status = 'planned'; renderLibrary();
  const list = filtered();
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const idx = list.findIndex(i => i.id === pick.id);
  document.body.classList.add('spinning');
  await gallery.spinTo(idx);
  document.body.classList.remove('spinning');
  sfx('ding');
  toast(`Сегодня: «${title(pick)}»`, { action: 'Открыть', onAction: () => openDetail(pick.id), ms: 6000 });
  setTimeout(() => gallery.enterInspect(), 200);
}

/* ───────────── Интерфейс ───────────── */
function renderCrumbs(f) {
  const el = $('#u-crumbs'); if (!el) return;
  const KP = { movie: 'Фильмы', series: 'Сериалы', game: 'Игры' };
  const parts = [`<button data-c="root" class="${!f.kind ? 'on' : ''}">Вселенная</button>`];
  if (f.kind) parts.push(`<button data-c="kind" class="${!f.genre ? 'on' : ''}">${KP[f.kind]}</button>`);
  if (f.genre) parts.push(`<button class="on">${esc(f.genre)}</button>`);
  el.innerHTML = parts.join('<i>›</i>') + `<span class="u-hint">${f.genre ? 'Клик по постеру — открыть' : f.kind ? 'Клик по планете-жанру — приблизиться' : 'Клик по звезде — перелёт к системе'} · тяните — вращать · колесо — масштаб</span>`;
  el.querySelector('[data-c=root]').onclick = () => universe.flyTo(null, null);
  el.querySelector('[data-c=kind]')?.addEventListener('click', () => universe.flyTo(f.kind, null));
}
function setView(v) { S.view = v; localStorage.setItem('orbita.view', v); gallery?.exitInspect(); renderLibrary(true); }
function resetFilters() { S.filter = { kind: 'all', status: 'active', q: '', sort: S.filter.sort, genre: '' }; $('#q').value = ''; renderLibrary(true); }

function bindChrome() {
  $('#kinds').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; S.filter.kind = b.dataset.k; sfx('tick'); renderLibrary(true); });
  $('#statuses').addEventListener('click', e => {
    if (e.target.closest('[data-clear-genre]')) { S.filter.genre = ''; renderLibrary(true); return; }
    const b = e.target.closest('[data-s]'); if (!b) return; S.filter.status = b.dataset.s; sfx('tick'); renderLibrary(true);
  });
  $('#q').addEventListener('input', debounce(e => { S.filter.q = e.target.value; renderLibrary(); }, 140));
  $('#sort').addEventListener('change', e => { S.filter.sort = e.target.value; renderLibrary(true); });
  $$('.views button').forEach(b => b.onclick = () => setView(b.dataset.v));
  $('#btn-add').onclick = () => addDialog();
  $('#btn-dice').onclick = roulette;
  $('#dots').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) gallery.goTo(+b.dataset.i); });
  $$('.nav a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); if (isOpen()) closeDetail(true); go(a.dataset.r); }));
  $('#logo').onclick = e => { e.preventDefault(); if (isOpen()) closeDetail(true); go('library'); };

  bus.on('items', () => {
    if (route === 'library') renderLibrary();
    else if (route === 'archive') renderArchive($('#page-archive .inner'));
    else if (route === 'stats') renderStats($('#page-stats .inner'));
    portal.setCount(S.items.filter(i => i.status === 'done').length);
  });
  bus.on('gallery:active', it => { renderHud(it); markDot(); });
  bus.on('gallery:open', it => openFromGallery(it));
  bus.on('gallery:inspect', it => { document.body.classList.toggle('inspecting', !!it); });
  bus.on('open', id => {
    const card = document.querySelector(`[data-id="${id}"] .poster`);
    openDetail(id, { fromRect: card?.getBoundingClientRect() });
  });
  bus.on('complete', id => complete(id));
  bus.on('focus', id => { if (route !== 'library') go('library'); const it = S.items.find(i => i.id === id); if (it && !filtered().includes(it)) { resetFilters(); } setTimeout(() => gallery?.focusId(id), 60); });
  bus.on('added', it => { if (route !== 'library') go('library'); if (!filtered().some(i => i.id === it.id)) resetFilters(); setTimeout(() => gallery?.focusId(it.id), 80); });
  bus.on('filter:genre', g => { S.filter.genre = g; S.filter.status = 'all'; go('library'); });
  bus.on('portal:click', () => { if (isOpen()) closeDetail(true); go('archive'); });
  bus.on('accent', rgb => document.documentElement.style.setProperty('--acc', `rgb(${rgb.join(',')})`));
  bus.on('quality', q => gallery?.setQuality(q));
  bus.on('online', on => $('#offline').hidden = on);
  bus.on('seed', d => { if (d.state === 'start' || d.state === 'progress') showSeeding(d); if (d.state === 'done') { S.seeding = false; $('#seeding').classList.remove('on'); renderLibrary(true); } });
  bus.on('universe:focus', f => renderCrumbs(f));
  bus.on('detail:closed', () => { if (route === 'library' && S.view === '3d') renderHud(gallery.activeItem); });
}

function showSeeding(d = {}) {
  S.seeding = true;
  const el = $('#seeding');
  el.classList.add('on');
  el.querySelector('b').textContent = d.total ? `${d.done || 0} из ${d.total}` : '';
}

function bindKeys() {
  addEventListener('keydown', e => {
    if (topModal()) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') { if (e.key === 'Escape') document.activeElement.blur(); return; }
    if (isOpen()) { if (e.key === 'Escape') closeDetail(); return; }
    const k = e.key.toLowerCase();
    if (k === 'n' || k === 'т') { e.preventDefault(); addDialog(); return; }
    if (k === '/' || k === '.') { e.preventDefault(); if (route !== 'library') go('library'); $('#q').focus(); return; }
    if (route !== 'library') return;
    if (k === '1') setView('3d'); if (k === '2') setView('grid'); if (k === '3') setView('list');
    if (S.view === 'cosmos' && universe) { if (e.key === 'Escape' || e.key === 'Backspace') universe.back(); return; }
    if (k === 'r' || k === 'к') roulette();
    if (S.view !== '3d' || !gallery) return;
    const it = gallery.activeItem;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { gallery.step(1); e.preventDefault(); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { gallery.step(-1); e.preventDefault(); }
    if (e.key === 'Home') gallery.goTo(0);
    if (e.key === 'End') gallery.goTo(gallery.order.length - 1);
    if (e.key === 'Enter' && it) openDetail(it.id);
    if (e.key === ' ' && it) { e.preventDefault(); gallery.inspect ? gallery.flip() : gallery.enterInspect(); }
    if (e.key === 'Escape') gallery.exitInspect();
    if ((k === 'f' || k === 'а') && it) patch(it.id, { favorite: !it.favorite });
    if ((k === 'd' || k === 'в') && it && it.status !== 'done') complete(it.id);
  });
}

init();
export { STATUS };
