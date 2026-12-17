import {groupLibrarySeries,volumeOf,displaySeriesId,isSeriesDisplayId,seriesCountLabel,seriesReadLabel} from './book-series.js';
import {mediaIndex,groupMedia} from './media-series.js';
import {openMediaSeries} from './media-series-ui.js';
import {animationKind as mediaAnimation} from './media-kind.js';
import {openBookSeries} from './book-series-ui.js';
import {coverFor} from './book-covers.js';
import {renderLocalBooks} from './reader/index.js';
import {active,enabled,visible,booksOnly,choices,labels,privateShelf,sectionSettings} from './sections.js';
import {addDialog as addMedia} from './dialogs.js';
import {searchBooksDialog} from './book-search.js';
function addDialog(query=''){
  if (booksOnly()||S.filter.kind==='book') return searchBooksDialog(query);
  return addMedia(query);
}
function updateSections(){
  const only=booksOnly();
  if(S.filter.kind!=='all'&&!enabled(S.filter.kind)) S.filter.kind='all';
  if(active.size===1) S.filter.kind=choices()[0][0];else S.filter.kind='all';
  document.querySelector('[data-r="library"] span').textContent=only?'Книги':'Коллекция';
  document.querySelector('[data-r="archive"] span').textContent=only?'Прочитано':'Завершённое';
  document.querySelector('[data-r="stats"]').hidden=only;
  document.querySelector('#btn-add span').textContent=only?'Найти книгу':'Добавить';
  document.querySelector('#btn-add').setAttribute('aria-label',only?'Найти книгу':'Добавить');
  if(only)document.title='Орбита — книги';else document.title='Орбита — медиатека';
  if(only) document.body.classList.add('only-books');else document.body.classList.remove('only-books');
  if(!only&&active.size<6)document.body.classList.add('custom-modules');else document.body.classList.remove('custom-modules');
  document.querySelector('#count-total').textContent=S.items.length;
}
function recommendations(root,preferred){
  if(booksOnly())return renderBookRecommendations(root);
  if(!enabled('book')){recsNeedsRefresh();return renderRecs(root);}
  root.innerHTML='<div class="seg rec-switch"><button data-scope="media">Медиатека</button><button data-scope="book">Книги</button></div><div class="rec-content"></div>';
  function select(kind){
    for(const btn of root.querySelectorAll('[data-scope]'))btn.classList.toggle('on',btn.dataset.scope===kind);
    const el=document.createElement('div');root.querySelector('.rec-content').replaceChildren(el);
    if(kind==='book')renderBookRecommendations(el);else{recsNeedsRefresh();renderRecs(el);}
  }
  for(const btn of root.querySelectorAll('[data-scope]'))btn.onclick=()=>select(btn.dataset.scope);
  const picks=S.settings.tasteKinds?.filter(enabled);
  const bookFirst=S.filter.kind==='book'||(S.items.length&&S.items.every(it=>it.kind==='book'))||(picks?.length===1&&picks[0]==='book');
  select(preferred||(bookFirst?'book':'media'));
}
function settings(root){
  if(privateShelf)renderBookSettings(root);else renderSettings(root);
  sectionSettings(root,()=>{updateSections();S.filter.q='';S.filter.status='active';S.filter.genre='';$('#q').value='';});
  mountInstall(root);
}

// ОРБИТА — главный модуль: маршруты, панель фильтров, 3D/сетка/список, сценарии завершения
import { $, $$, esc, bus, title, origTitle, KIND, statusLabel, num, toast, sfx, isAwaited, releaseCountdown, debounce, reduced, clamp, STATUS, rarityOf, RARITY, RAR_COLOR } from './util.js';
import { I, kindIcon } from './icons.js';
import { S, load, connectEvents, filtered, counts, patch } from './state.js';
import { mobileLite, occluded } from './render-budget.js';
import { initPreview } from './preview.js';
import { Portal } from './portal.js';
import { renderGrid, renderList } from './views.js';
import { openDetail, closeDetail, isOpen } from './detail.js';
import {mountInstall} from './web/install.js';
import {rateBook} from './book-rating.js';
import { rateDialog, topModal } from './dialogs.js';
import { addBookDialog, renderBookRecommendations, renderBookSettings, renderResumeReading } from './books.js';

import { renderArchive, renderRecs, renderStats, renderSettings, recsNeedsRefresh, tasteTest } from './pages.js';

let universe = null, preview = null;
let gallery = null, portal = null;
let route = 'library';
bus.on('taste-saved', scope=>go('recs',true,scope));

/* ───────────── Инициализация ───────────── */
let Universe, pending3D, queued3D = false;
function showGrid() {
  // A transient GPU failure must not overwrite an explicit preference.
  if (!['3d', 'cosmos'].includes(S.view)) return;
  S.view = 'grid';
  if (route === 'library') renderLibrary();
}
function queue3D() {
  if (queued3D || gallery || S.view !== '3d') return;
  queued3D = true;
  // Let filters, search and a usable grid paint before parsing Three.js.
  requestAnimationFrame(() => requestAnimationFrame(async () => {
    if (S.view === '3d' && route === 'library') await ensure3D();
    queued3D = false;
    if (gallery && S.view === '3d' && route === 'library') renderLibrary();
  }));
}
function ensure3D(){
  return pending3D ||= Promise.all([import('./gallery3d.js'), S.view === 'cosmos' && import('./universe.js')]).then(([g,u])=>{
    if (!['3d','cosmos'].includes(S.view) || route !== 'library') { pending3D = null; return; }
    Universe=u?.Universe;
    gallery = new g.Gallery($('#stage'));
    gallery.canvas.addEventListener('webglcontextlost', () => {
      document.body.classList.add('no-webgl');
      showGrid();
    });
    gallery.canvas.addEventListener('webglcontextrestored', () => document.body.classList.remove('no-webgl'));
    window.__orbita = { gallery, get universe() { return universe; } };
    if (S.settings.quality === 'low') gallery.setQuality('low');
    preview = initPreview(gallery, () => route === 'library' && S.view === '3d' && !occluded() && !document.hidden && !document.body.classList.contains('inspecting'));
  }).catch(e=>{
    console.warn('WebGL недоступен',e);
    document.body.classList.add('no-webgl');
    showGrid();
  });
}
async function init() {
  // Иконки в разметке
  $$('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', I[el.dataset.icon] || ''));
  if(mobileLite)document.body.classList.add('lite');
  portal = new Portal($('#portal'));
  portal.onAbsorb = item => complete(item.id, { viaPortal: true });
  addEventListener('resize', debounce(() => { gallery?.resize(); if (gallery) markDot(); }, 120));
  try { await load(); }
  catch { $('#boot p').textContent = 'Сервер медиатеки не отвечает. Запустите «Запустить Орбиту.bat» и обновите страницу.'; return; }
  if (S.settings.quality === 'low') gallery?.setQuality('low');
  connectEvents();
  bindChrome();
  updateSections();
  bindKeys();
  onHash();
  addEventListener('hashchange', onHash);
  $('#boot').classList.add('gone');
  if (S.seeding) showSeeding();
  if(!S.allItems.length&&!S.settings.tasteDone)setTimeout(()=>{
    if(route==='library'&&!topModal()&&!S.allItems.length&&!S.settings.tasteDone)tasteTest();
  },1200);

}

/* ───────────── Маршруты ───────────── */
function onHash() {
  const h = booksOnly()&&location.hash==='#stats'?'':location.hash.slice(1);
  if (h.startsWith('item-')) { const id = h.slice(5); if (S.items.find(i => i.id === id)) { if (route === 'library') go('library', false); openDetail(id); } return; }
  if (isOpen()) closeDetail(true);
  go(['library', 'archive', 'recs', 'stats', 'settings'].includes(h) ? h : 'library', false);
}
function go(r, push = true, scope) {
  route = r; window.__route = r === 'library' ? '' : r;
  if (push) history.replaceState(null, '', location.pathname + (r === 'library' ? '' : '#' + r));
  $$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.r === r));
  $$('.page').forEach(p => p.classList.toggle('on', p.id === 'page-' + r));
  document.body.dataset.route = r;
  if (r === 'library') renderLibrary(true);
  else {
    gallery?.setMode('ambient'); if (gallery) gallery.paused = false; universe?.setActive(false); document.body.classList.remove('cosmos');
    const root = $('#page-' + r + ' .inner');
    if (r === 'archive') renderArchive(root);
    if (r === 'recs') recommendations(root,scope);
    if (r === 'stats') renderStats(root);
    if (r === 'settings') settings(root);
    $('#page-' + r).scrollTop = 0;
  }
}

/* ───────────── Коллекция ───────────── */
function renderLibrary(animate = false) {
  if(active.size===1)S.filter.kind=choices()[0][0];
  const list = libraryCards(filtered());
  queue3D();
  const view = (S.view === '3d' || S.view === 'cosmos') && !gallery ? 'grid' : S.view;
  document.body.dataset.view = view;
  $$('.views button').forEach(b => {
    b.classList.toggle('on', b.dataset.v === view);
    b.setAttribute('aria-pressed', b.dataset.v === view);
  });
  renderChips();
  renderLocalBooks();
  const resume=$('#resume-reading');
  renderResumeReading(resume,enabled('book')&&['all','book'].includes(S.filter.kind)?S.items:[],id=>{
    openDetail(id);
    requestAnimationFrame(()=>document.querySelector('.detail .book-reading')?.scrollIntoView({block:'start'}));
  });
  const empty = $('#empty');
  empty.hidden = !!list.length || S.seeding;
  const query = S.filter.q.trim();const inBooks=booksOnly()||S.filter.kind==='book';
  if (!list.length) empty.innerHTML = query
    ? `<h2>В коллекции не нашлось</h2><p>Можно поискать в общем каталоге.</p><button class="btn primary" data-catalog>Найти в каталоге</button> <button class="btn" data-reset>Сбросить фильтры</button>`
    : S.items.length
      ? `<h2>Ничего не нашлось</h2><p>Попробуйте другой фильтр.</p><button class="btn" data-reset>Сбросить фильтры</button>`
      : `<h2>Коллекция пуста</h2><p>Выберите раздел и найдите первое произведение.</p><button class="btn primary" data-add>${I.plus}<span>${inBooks?'Найти книгу':'Добавить'}</span></button>`;
  if(!list.length && !query && !inBooks && ['movie','series','anime','cartoon'].some(k=>enabled(k)) && S.filter.kind!=='game'){
    empty.insertAdjacentHTML('beforeend','<p>Для фильмов, сериалов и анимации на карточке есть кнопка «Где смотреть».</p>');
  }
  empty.querySelector('[data-reset]')?.addEventListener('click', resetFilters);
  empty.querySelector('[data-add]')?.addEventListener('click', () => addDialog());
  empty.querySelector('[data-catalog]')?.addEventListener('click', () => addDialog(query));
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
    if (view === 'grid') { renderGrid($('#grid'), S.view === '3d' ? list.slice(0, mobileLite ? 8 : 20) : list, { animate }); $('#list').innerHTML = ''; }
    else { renderList($('#list'), list, { animate }); $('#grid').innerHTML = ''; }
  }
  const c = counts();
  portal.setCount(S.items.filter(i => i.status === 'done').length);
  $('#count-total').textContent = libraryCount().total;
}

function renderChips() {
  const c = counts();
  const grouped=libraryCount();
  const kinds=choices().map(([k,v])=>[k,v,k==='book'?grouped.books:(grouped.counts[k]??c[k])]); if(kinds.length>1)kinds.unshift(['all','Всё',grouped.total]);else S.filter.kind=kinds[0][0];
  $('#kinds').innerHTML = kinds.map(([k, v, n]) => `<button data-k="${k}" aria-label="${esc(v)}" class="${S.filter.kind === k ? 'on' : ''}">${k !== 'all' ? kindIcon(k) : ''}<span>${v}</span><small>${n}</small></button>`).join('');
  const sts = [['active', 'Активные', c.active], ['planned', 'В планах', c.planned], ['progress', 'В процессе', c.progress], ['awaited', 'Ожидаемые', c.awaited], ['favorite', 'Избранное', c.favorite], ['dropped', 'Заброшенные', c.dropped], ['done', 'Завершённые', c.done], ['all', 'Все статусы', c.all]];
  $('#statuses').innerHTML = sts.filter(([k])=>!booksOnly()||k!=='awaited').map(([k, v, n]) => `<button data-s="${k}" class="chip s-${k} ${S.filter.status === k ? 'on' : ''}" ${!n && k !== S.filter.status && k !== 'active' && k !== 'all' ? 'data-zero' : ''}>${v}<small>${n}</small></button>`).join('')
    + (S.filter.genre ? `<button class="chip genre on" data-clear-genre>${esc(S.filter.genre)} ${I.close}</button>` : '');
}

import { watchCaption, watchState } from './watch-model.js';
function renderHud(it) {
  const hud = $('#hud');
  if (!it || S.view !== '3d' || route !== 'library') { hud.classList.remove('on'); return; }
  if(it.mediaSeries){
    const s=it.mediaSeries,key=it.id+'|'+s.caption+'|'+it.updatedAt;
    if(hud.dataset.key!==key){
      hud.dataset.key=key;hud.dataset.id=it.id;
      hud.innerHTML='<div class="hud-in"><span class="eyebrow">'+esc(s.label)+'</span><h2>'+esc(s.name)+'</h2><p class="meta">'+esc(s.caption)+'</p><div class="hud-a"><button class="btn primary" data-open>Открыть серию</button></div></div>';
      hud.querySelector('[data-open]').onclick=()=>openFromGallery(it);
    }
    hud.classList.add('on');return;
  }
  if(it.bookSeries){
    const s=it.bookSeries;
    const key=it.id+'|'+s.done+'|'+(s.next?.book?.key||'');
    if(hud.dataset.key!==key){
      hud.dataset.key=key;hud.dataset.id=it.id;
      hud.innerHTML=`<div class="hud-in"><span class="eyebrow">Серия · ${esc(seriesCountLabel(s))}</span><h2>${esc(s.title)}</h2><p class="meta">${esc(seriesReadLabel(s))}</p><div class="hud-a"><button class="btn primary" data-open>Открыть серию</button></div></div>`;
      hud.querySelector('[data-open]').onclick=()=>openFromGallery(it);
    }
    hud.classList.add('on');return;
  }
  const m = it.meta || {};
  const R = m.ratings || {};
  const cd = releaseCountdown(it);
  const rating = it.user?.rating?.overall != null ? `<span class="hr mine">${num(it.user.rating.overall)}<small>моя</small></span>` : (R.kp || R.imdb) ? `<span class="hr">${num(R.kp || R.imdb)}<small>${R.kp ? 'КП' : 'IMDb'}</small></span>` : R.metacritic ? `<span class="hr">${R.metacritic}<small>Metacritic</small></span>` : R.steam ? `<span class="hr">${R.steam.pct}%<small>Steam</small></span>` : '';
  const key = it.id + it.updatedAt + it.metaUpdatedAt;
  if (hud.dataset.key === key) { hud.classList.add("on"); return; }
  const changed = hud.dataset.id !== it.id;
  hud.dataset.key = key; hud.dataset.id = it.id;
  hud.innerHTML = `
    <div class="hud-in ${changed ? 'swap' : ''}">
      <span class="eyebrow">${kindIcon(it.kind)} ${KIND[it.kind]}${m.year ? ' · ' + m.year : ''} · <em class="st st-${it.status}">${esc(statusLabel(it))}</em>${it.favorite ? ` · <em class="fv">${I.starFill} избранное</em>` : ''}</span>
      <h2>${esc(title(it))}</h2>
      ${origTitle(it) ? `<p class="orig">${esc(origTitle(it))}</p>` : ''}
      <p class="meta">${rating}${esc((m.genres || []).slice(0, 3).join(' · '))}${cd ? ` <span class="cdn">${esc(cd)}</span>` : ''}</p>
      ${watchCaption(it) ? '<span class="ow-stamp">'+esc(watchCaption(it))+(watchState(it).ratio?'<progress aria-label="Просмотрено" max="1" value="'+watchState(it).ratio+'"></progress>':'')+'</span>' : ''}
      <div class="hud-a"><button class="btn primary" data-open>${I.eye}<span>Открыть</span></button>${m.trailers?.length ? `<button class="btn" data-trailer>${I.play}<span>Трейлер</span></button>` : ''}${it.kind==='book'?'<button type="button" class="btn" data-rate>Оценить</button>':''}<button class="btn icon ${it.favorite ? 'on' : ''}" data-fav aria-label="Избранное">${it.favorite ? I.starFill : I.star}</button></div>
    </div>`;
  hud.classList.add('on');
  hud.querySelector('[data-open]').onclick = () => openFromGallery(it);
  hud.querySelector('[data-rate]')?.addEventListener('click',()=>rateBook(it));
  hud.querySelector('[data-fav]').onclick = () => patch(it.id, { favorite: !it.favorite });
  hud.querySelector('[data-trailer]')?.addEventListener('click', () => import('./dialogs.js').then(d => d.trailer(it.meta.trailers[0], it)));
}

// Keep the current position visible on long shelves without allocating a button
// for every item or repeatedly scanning the full library on each swipe.
let dotList = [];
function renderDots(list) {
  dotList = list;
  $('#dots').replaceChildren();
  markDot();
}
function markDot() {
  const i = gallery?.activeIndex ?? 0, n = dotList.length, el = $('#dots');
  $('#pos').textContent = S.view === '3d' && n ? (i + 1) + ' / ' + n : '';
  if (S.view !== '3d' || n < 2) return;
  const count = Math.max(3, Math.floor((innerWidth * 0.5 - 20) / 14));
  const first = clamp(i - Math.floor(count / 2), 0, Math.max(0, n - count));
  if (el.firstElementChild?.dataset.i !== String(first) || el.childElementCount !== Math.min(n,count)) {
    el.innerHTML = dotList.slice(first,first+count).map((it,j) => '<button data-i="' + (first+j) + '" class="k-' + it.kind + '" title="' + esc(title(it)) + '" aria-label="' + esc(title(it)) + '"></button>').join('');
  }
  el.querySelector('.on')?.classList.remove('on');
  el.children[i-first]?.classList.add('on');
}

function libraryCards(list){
  const pool=S.items;
  return groupMedia(groupLibrarySeries(list,pool,coverFor),mediaIndex(pool));
}
function libraryCount(){
  const pool=S.items,media=groupMedia(pool,mediaIndex(pool));
  const bookIds=new Set();let others=0;
  const counts={movie:0,game:0,cartoon:0,anime:0};
  for(const it of media){if(it.kind!=='book'){
    others++;if(it.kind in counts)counts[it.kind]++;
    const ani=mediaAnimation(it);if(ani)counts[ani]++;
    continue;}const volume=volumeOf(it);bookIds.add(volume?displaySeriesId(volume.seriesId):it.id);}
  return {books:bookIds.size,total:bookIds.size+others,counts};
}
function libraryId(it){const card=mediaIndex(S.items).byItem.get(it?.id);if(card)return card.id;const volume=volumeOf(it);return volume?displaySeriesId(volume.seriesId):it?.id;}
function openEntry(id,opts){if(id?.startsWith('msg_')&&mediaIndex(S.items).byGroup.has(id))return openMediaSeries(id);if(isSeriesDisplayId(id)){openBookSeries(id.slice(4),addBookDialog);return;}openDetail(id,opts);}
function openFromGallery(it) { preview?.stop(); openEntry(it.id, { fromRect: gallery?.cardRect(it.id) }); }

/* ───────────── Завершение ───────────── */
async function complete(id, { viaPortal = false } = {}) {
  const it = S.items.find(x => x.id === id);
  if (!it || it.status === 'done') return;
  if (!viaPortal) { portal?.absorb(); sfx('whoosh'); }
  await patch(id, { status: 'done' });
  toast(`«${title(it)}» отправлен${it.kind === 'game' ? 'а' : ''} в завершённые`, { action: 'Отменить', onAction: () => patch(id, { status: 'progress' }) });
  const fresh = S.items.find(x => x.id === id);
  setTimeout(() => fresh.kind==='book'?rateBook(fresh):rateDialog(fresh, { justCompleted: true }), viaPortal ? 250 : 500);
}

/* ───────────── Рулетка ───────────── */
async function roulette() {
  const pool = libraryCards(filtered({ ...S.filter, status: 'planned' }).filter(i => !isAwaited(i)));
  if (!pool.length) { toast('В планах нет вышедших произведений для выбора'); return; }
  if (route !== 'library') go('library');
  if (S.view !== '3d' || !gallery) await setView('3d');
  // Показываем все запланированные
  S.filter.status = 'planned'; renderLibrary();
  const list = libraryCards(filtered());
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const idx = list.findIndex(i => i.id === pick.id);
  document.body.classList.add('spinning');
  if (!gallery || S.view !== '3d') { document.body.classList.remove("spinning"); openEntry(pick.id); return; }
  const finished = await gallery.spinTo(idx);
  document.body.classList.remove('spinning');
  if (finished === false) return;
  sfx('ding');
  toast(`Сегодня: «${title(pick)}»`, { action: 'Открыть', onAction: () => openEntry(pick.id), ms: 6000 });
  setTimeout(() => { if (route === 'library' && S.view === '3d' && !occluded()) gallery.enterInspect(); }, 200);
}

/* ───────────── Интерфейс ───────────── */
function renderCrumbs(f) {
  const el = $('#u-crumbs'); if (!el) return;
  const KP = { movie: 'Фильмы', series: 'Сериалы', game: 'Игры', book: 'Книги' };
  const parts = [`<button data-c="root" class="${!f.kind ? 'on' : ''}">Вселенная</button>`];
  if (f.kind) parts.push(`<button data-c="kind" class="${!f.genre ? 'on' : ''}">${KP[f.kind]}</button>`);
  if (f.genre) parts.push(`<button class="on">${esc(f.genre)}</button>`);
  el.innerHTML = parts.join('<i>›</i>') + `<span class="u-hint">${f.genre ? 'Клик по постеру — открыть' : f.kind ? 'Клик по планете-жанру — приблизиться' : 'Клик по звезде — перелёт к системе'} · тяните — вращать · колесо — масштаб</span>`;
  el.querySelector('[data-c=root]').onclick = () => universe.flyTo(null, null);
  el.querySelector('[data-c=kind]')?.addEventListener('click', () => universe.flyTo(f.kind, null));
}
async function setView(v) {
  if (v === '3d' && document.body.classList.contains('no-webgl')) return;
  S.view = v;
  if ((v === '3d' || v === 'cosmos') && !gallery) {
    await ensure3D();
    if (S.view !== v || !gallery) return;
  }
  localStorage.setItem('orbita.view', v);
  gallery?.exitInspect();
  if(route==='library')renderLibrary(true);
}
function resetFilters() { S.filter = { kind: 'all', status: 'active', q: '', sort: S.filter.sort, genre: '' }; $('#q').value = ''; renderLibrary(true); }

function bindChrome() {
  $('#kinds').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; S.filter.kind = b.dataset.k; sfx('tick'); renderLibrary(true); });
  $('#statuses').addEventListener('click', e => {
    if (e.target.closest('[data-clear-genre]')) { S.filter.genre = ''; renderLibrary(true); return; }
    const b = e.target.closest('[data-s]'); if (!b) return; S.filter.status = b.dataset.s; sfx('tick'); renderLibrary(true);
  });
  $('#q').addEventListener('input', debounce(e => { S.filter.q = e.target.value; renderLibrary(); }, 140));
  $('#q').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing || e.target.value.trim().length < 2) return;
    e.preventDefault();
    addDialog(e.target.value.trim());
  });
  $('#sort').addEventListener('change', e => { S.filter.sort = e.target.value; renderLibrary(true); });
  $$('.views button').forEach(b => { b.setAttribute('aria-label', b.title); b.onclick = () => setView(b.dataset.v); });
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
    openEntry(id, { fromRect: card?.getBoundingClientRect() });
  });
  bus.on('complete', id => complete(id));
  bus.on('focus', id => { if (route !== 'library') go('library'); const it = S.items.find(i => i.id === id); if (it && !filtered().includes(it)) { resetFilters(); } setTimeout(() => gallery?.focusId(libraryId(it)||id), 60); });
  bus.on('added', it => { if (route !== 'library') go('library'); if (!filtered().some(i => i.id === it.id)) resetFilters(); setTimeout(() => gallery?.focusId(libraryId(it)), 80); });
  bus.on('filter:genre', g => { S.filter.genre = g; S.filter.status = 'all'; go('library'); });
  bus.on('portal:click', () => { if (isOpen()) closeDetail(true); go('archive'); });
  bus.on('accent', rgb => document.documentElement.style.setProperty('--acc', `rgb(${rgb.join(',')})`));
  bus.on('quality', q => gallery?.setQuality(q));
  bus.on('online', on => $('#offline').hidden = on);
  bus.on('seed', d => { if (d.state === 'start' || d.state === 'progress') showSeeding(d); if (d.state === 'done') { S.seeding = false; $('#seeding').classList.remove('on'); renderLibrary(true); } });
  bus.on('universe:focus', f => renderCrumbs(f));
  bus.on('detail:closed', () => { if (route === 'library' && S.view === '3d' && gallery) renderHud(gallery.activeItem); });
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
    if (e.key === 'Enter' && it) openEntry(it.id);
    if (e.key === ' ' && it) { e.preventDefault(); gallery.inspect ? gallery.flip() : gallery.enterInspect(); }
    if (e.key === 'Escape') gallery.exitInspect();
    if ((k === 'f' || k === 'а') && it && !it.bookSeries && !it.mediaSeries) patch(it.id, { favorite: !it.favorite });
    if ((k === 'd' || k === 'в') && it && it.status !== 'done') complete(it.id);
  });
}

init();
export { STATUS };
