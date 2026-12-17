// Страница произведения: интерактивная карточка с данными, трекерами и заметками
import { $, webImg, esc, title, origTitle, imgUrl, KIND, STATUS, STATUS_VERB, num, fmtDate, runtimeLabel, hoursLabel, plural, releaseCountdown, daysUntil, debounce, bus, toast, sfx, today, thumb, clamp } from './util.js';
import { I, kindIcon } from './icons.js';
import { S, API, patch, upsert } from './state.js';
import { gamesHTML,seasonPicker,bindSeasonPicker } from './media-series-ui.js';
import { watchState as episodeState } from './watch-model.js';
import { watchHTML, bindWatch, whereButton } from './watch.js';
import { posterHTML } from './views.js';
import {bindLocalBook} from './reader/index.js';
import { bookReadingHTML, bindBookReading } from './books.js';
import {rateBook} from './book-rating.js';
import {searchBooksDialog} from './book-search.js';
import { rateDialog, lightbox, trailer, confirmModal, openModal } from './dialogs.js';

let current = null; // {id, el}
const CRIT_RU = { plot: 'Сюжет', characters: 'Персонажи', atmosphere: 'Атмосфера', visual: 'Визуал', surprise: 'Неожиданность', gameplay: 'Геймплей', variety: 'Механики', staging: 'Постановка', difficulty: 'Сложность' };

bus.on('open:watch',id=>{
  openDetail(id);
  if(current?.id===id)current.el.querySelector('[data-where]')?.click();
});
export function isOpen() { return !!current; }
export function openDetail(id, { fromRect } = {}) {
  const it = S.items.find(x => x.id === id);
  if (!it) return;
  if (current) closeDetail(true);
  const el = document.createElement('div');
  el.className = 'detail';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', title(it));
  $('#detail-root').append(el);
  current = { id, el, tab: null };
  render(true);
  document.body.classList.add('detail-open');
  requestAnimationFrame(() => el.classList.add('in'));
  // Перелёт постера из карточки
  if (fromRect) {
    const target = el.querySelector('.d-poster .poster');
    const tr = target.getBoundingClientRect();
    const ghost = target.cloneNode(true); ghost.className += ' fly'; document.body.append(ghost);
    Object.assign(ghost.style, { position: 'fixed', left: tr.left + 'px', top: tr.top + 'px', width: tr.width + 'px', height: tr.height + 'px', zIndex: 80 });
    target.style.opacity = 0;
    ghost.animate([{ transform: `translate(${fromRect.left - tr.left}px, ${fromRect.top - tr.top}px) scale(${fromRect.width / tr.width}, ${fromRect.height / tr.height})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => { ghost.remove(); target.style.opacity = ''; };
  }
  history.replaceState(null, '', location.pathname + '#item-' + id);
  sfx('open');
}
export function closeDetail(instant = false) {
  if (!current) return;
  const { el } = current; current = null;
  document.body.classList.remove('detail-open');
  if (instant) el.remove(); else { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 420); }
  if (location.hash.startsWith('#item-')) history.replaceState(null, '', location.pathname + (window.__route ? '#' + window.__route : ''));
  bus.emit('detail:closed');
}
bus.on('items', ({ changed } = {}) => { if (current && (!changed || changed === current.id)) { if (!S.items.find(x => x.id === current.id)) closeDetail(); else render(false); } });

function ratingRing(label, value, max, display) {
  if (value == null) return '';
  const f = clamp(value / max, 0, 1);
  return `<div class="ring" style="--f:${f}"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19"/><circle class="v" cx="22" cy="22" r="19" pathLength="100" style="stroke-dasharray:${f * 100} 100"/></svg><b>${esc(display ?? num(value))}</b><span>${esc(label)}</span></div>`;
}

function render(first) {
  const it = S.items.find(x => x.id === current.id);
  const el = current.el;
  const m = it.meta || {}, u = it.user || {}, R = m.ratings || {};
  const scrollTop = el.querySelector('.d-scroll')?.scrollTop || 0;
  const openSections = [...el.querySelectorAll('details[open]')].map(d => d.dataset.k);
  const ae = document.activeElement;
  if (!first && ae && el.contains(ae) && ae.matches('textarea, input')) { // не мешаем вводу
    if (!current.pending) { current.pending = true; ae.addEventListener('blur', () => setTimeout(() => { if (current) { current.pending = false; render(false); } }, 150), { once: true }); }
    return;
  }
  const bg=imgUrl(it.images?.backdrop)||imgUrl(it.images?.poster);const backdrop = it.kind==='book'?bg:webImg(bg,1280);
  const shots = (it.images?.screens || []).map(imgUrl).filter(Boolean);
  const shotsRemote = !shots.length ? (it.images?.screenUrls || []).map(thumb) : [];
  const allShots = shots.length ? shots : shotsRemote;
  const cd = releaseCountdown(it);
  const verb = STATUS_VERB[it.kind] || {};
  const facts = [];
  if (it.kind === 'book' && m.author) facts.push(['Автор',m.author]);
  if (m.released) facts.push(['Дата выхода', fmtDate(m.released) + (daysUntil(m.released) > 0 ? ' (ожидается)' : '')]);
  if (it.kind === 'movie' && m.runtime) facts.push(['Длительность', runtimeLabel(m.runtime)]);
  if (it.kind === 'series') {
    if (m.seasons) facts.push(['Сезоны', `${m.seasons} ${plural(m.seasons, 'сезон', 'сезона', 'сезонов')} · ${m.episodes || '?'} ${plural(m.episodes || 0, 'серия', 'серии', 'серий')}`]);
    if (m.runtime) facts.push(['Длительность серии', runtimeLabel(m.runtime)]);
    if (m.seriesStatus) facts.push(['Статус', m.seriesStatus]);
    if (m.nextEpisode?.date) facts.push(['Следующая серия', `S${m.nextEpisode.s}E${m.nextEpisode.e} · ${fmtDate(m.nextEpisode.date)}`]);
    if (m.network) facts.push(['Канал', m.network]);
  }
  if (it.kind === 'game') {
    if (m.platforms?.length) facts.push(['Платформы', m.platforms.join(', ')]);
    if (m.ruLocalization) facts.push(['Русский язык', m.ruLocalization.label]);
    if (m.hltb?.main || m.hltb?.avg) facts.push(['Время прохождения', [m.hltb.main && `сюжет ${hoursLabel(m.hltb.main)}`, m.hltb.extra && `с побочным ${hoursLabel(m.hltb.extra)}`, m.hltb.complete && `на 100% ${hoursLabel(m.hltb.complete)}`, m.hltb.avg && !m.hltb.main && `в среднем ${hoursLabel(m.hltb.avg)}`].filter(Boolean).join(' · ')]);
    if (m.developers?.length) facts.push(['Разработчик', m.developers.join(', ')]);
    if (m.publishers?.length && m.publishers.join() !== m.developers?.join()) facts.push(['Издатель', m.publishers.join(', ')]);
    if (m.priceLabel) facts.push(['Цена в Steam', m.priceLabel]);
  }
  if (m.directors?.length) facts.push([it.kind === 'series' ? 'Создатели' : 'Режиссёр', m.directors.join(', ')]);
  if (m.cast?.length) facts.push(['В ролях', m.cast.slice(0, 5).join(', ')]);
  if (m.country) facts.push(['Страна', m.country]);
  const links = Object.entries({ kp: 'Кинопоиск', imdb: 'IMDb', steam: 'Steam', hltb: 'HowLongToBeat', wiki: 'Википедия', tmdb: 'TMDB', website: 'Сайт' }).filter(([k]) => m.links?.[k]).map(([k, v]) => `<a href="${esc(m.links[k])}" target="_blank" rel="noopener">${esc(v)} ${I.ext}</a>`).join('');

  el.innerHTML = `
  <div class="d-bg" ${backdrop ? `style="--bd:url('${backdrop}')"` : ''}></div>
  <div class="d-scroll">
    <button class="d-close" aria-label="Закрыть">${I.back}<span>Назад</span></button>
    ${whereButton(it,'btn primary ow-top')}
    <section class="d-hero">
      <div class="d-poster">${posterHTML(it)}<div class="d-refl"></div></div>
      <div class="d-head">
        <span class="eyebrow">${kindIcon(it.kind)} ${esc(KIND[it.kind])}${m.year ? ' · ' + m.year : ''}${it.kind === 'movie' && m.runtime ? ' · ' + runtimeLabel(m.runtime) : ''}${it.kind === 'series' && m.seasons ? ` · ${m.seasons} ${plural(m.seasons, 'сезон', 'сезона', 'сезонов')}` : ''}</span>
        <h1>${esc(title(it))}</h1>
        ${it.kind === 'book' && m.author ? '<p class="orig">'+esc(m.author)+'</p>' : ''}
        ${origTitle(it) ? `<p class="orig">${esc(origTitle(it))}</p>` : ''}
        ${cd ? `<p class="cd">${I.clock} ${esc(cd)}</p>` : ''}
        <div class="chips">${(m.genres || []).map(g => `<button class="chip" data-genre="${esc(g)}">${esc(g)}</button>`).join('')}</div>
        <div class="rings">
          ${u.rating?.overall != null ? ratingRing('Моя', u.rating.overall, 10) : ''}
          ${ratingRing('Кинопоиск', R.kp, 10)}${ratingRing('IMDb', R.imdb, 10)}${ratingRing('TMDB', R.tmdb, 10)}
          ${ratingRing('Metacritic', R.metacritic, 100, R.metacritic)}${R.steam ? ratingRing('Steam', R.steam.pct, 100, R.steam.pct + '%') : ''}${ratingRing('TVMaze', R.tvmaze, 10)}
        </div>
        <div class="d-actions">
          <div class="seg status-seg" role="group" aria-label="Статус">${Object.entries(STATUS).map(([k, v]) => `<button data-st="${k}" class="${it.status === k ? 'on' : ''}">${esc(verb[k] || v)}</button>`).join('')}</div>
          <button class="btn icon ${it.favorite ? 'on' : ''}" data-act="fav" title="Избранное">${it.favorite ? I.starFill : I.star}<span>${it.favorite ? 'В избранном' : 'В избранное'}</span></button>
          ${m.trailers?.length ? `<button class="btn primary" data-act="trailer">${I.play}<span>Трейлер</span></button>` : ''}
          <button class="btn" data-act="rate">${I.star}<span>${u.rating?.overall != null ? 'Изменить оценку' : 'Оценить'}</span></button>
          ${it.kind==='book'?'<button type="button" class="btn" data-act="find-cover">'+(it.images?.poster?'Заменить обложку':'Найти обложку')+'</button>':''}
          <div class="more"><button class="btn icon" data-act="more" aria-label="Ещё">⋯</button>
            <div class="menu" hidden>
              <button data-act="refresh">${I.refresh} Обновить данные</button>
              <label>${I.upload} Сменить обложку<input type="file" accept="image/*" hidden data-act="poster"></label>
              <button data-act="delete" class="danger">${I.trash} Удалить из коллекции</button>
            </div>
          </div>
        </div>
      </div>
    </section>
    <div class="d-body">
      <div class="d-main">
        ${watchHTML(it)}${gamesHTML(it)}
        ${(m.descRu || m.descEn) ? `<section class="d-sec"><h2>О ${it.kind === 'game' ? 'игре' : it.kind === 'series' ? 'сериале' : 'фильме'}</h2>
          <p class="desc">${esc(m.descRu || m.descEn)}</p>
          ${!m.descRu && m.descEn ? `<p class="muted small">Русского описания пока нет в открытых источниках. Добавьте ключ TMDB или Кинопоиска в настройках — и оно подтянется само.</p>` : ''}
          ${m.aboutRu ? `<p class="desc sec">${esc(m.aboutRu)}</p>` : ''}
          ${m.descRu && m.descEn ? `<details class="orig-desc" data-k="en"><summary>Описание в оригинале</summary><p class="desc">${esc(m.descEn)}</p></details>` : ''}</section>` : ''}
        ${it.kind === 'series' ? episodesHTML(it) : ''}
        ${it.kind === 'game' ? gameProgressHTML(it) : ''}
        ${it.kind === 'book' ? bookReadingHTML(it) : ''}
        ${m.trailers?.length ? `<section class="d-sec"><h2>Трейлеры</h2><div class="trailers">${m.trailers.map((t, i) => `<button class="tr" data-tr="${i}"><span class="tr-img" style="background-image:url('${t.type === 'youtube' ? thumb(`https://i.ytimg.com/vi/${t.id}/hqdefault.jpg`) : t.thumb ? thumb(t.thumb) : ''}')"></span><span class="tr-play">${I.play}</span><span class="tr-t">${esc(t.title || 'Трейлер')}</span></button>`).join('')}</div></section>` : ''}
        ${allShots.length ? `<section class="d-sec"><h2>Кадры</h2><div class="shots" tabindex="0">${allShots.map((s, i) => `<button class="shot" data-shot="${i}"><img src="${s}" alt="Кадр ${i + 1}" loading="lazy"></button>`).join('')}</div></section>` : ''}
        <section class="d-sec"><h2>Мои заметки</h2><textarea name="notes" class="notes" rows="4" placeholder="Мысли, теории, с кем смотреть, где остановился…">${esc(u.notes || '')}</textarea><small class="saved">Сохраняется автоматически</small></section>
        ${historyHTML(it)}
      </div>
      <aside class="d-side">
        ${u.rating?.overall != null || u.comment ? myRatingHTML(it) : ''}
        <section class="d-sec facts"><h2>Факты</h2><dl>${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        ${links ? `<div class="links">${links}</div>` : ''}
        <small class="upd">Данные обновлены ${fmtDate(it.metaUpdatedAt)}</small></section>
      </aside>
    </div>
  </div>`;
  const sc = el.querySelector('.d-scroll');
  if (!first) { sc.scrollTop = scrollTop; openSections.forEach(k => el.querySelector(`details[data-k="${k}"]`)?.setAttribute('open', '')); }
  bind(it, allShots);
}

function episodesHTML(it) {
  const eps = it.meta.episodeList || [];
  if (!eps.length) return `<section class="d-sec"><h2>Серии</h2><p class="muted">Список серий пока недоступен. Он появится, как только источники опубликуют расписание.</p></section>`;
  const watched = new Set(it.user.watched || []);
  const seasons = [...new Set(eps.map(e => e.s))];
  const mark=episodeState(it);
  const cur = current.tab ?? (mark.marked ? mark.s : null) ?? (seasons.find(s => eps.some(e => e.s === s && !watched.has(`${e.s}x${e.e}`))) ?? seasons[0]);
  current.tab = cur;
  const total = eps.length, w = eps.filter(e => watched.has(`${e.s}x${e.e}`)).length;
  const next = (mark.marked&&eps.find(e=>e.s===mark.s&&e.e===mark.e)) || eps.find(e => !watched.has(`${e.s}x${e.e}`));
  const td = today();
  return `<section class="d-sec eps"><div class="sec-h"><h2>Серии</h2><span class="ep-count"><b>${w}</b> из ${total}</span></div>
    <div class="ep-bar"><i style="width:${total ? w / total * 100 : 0}%"></i></div>
    ${next ? `<div class="ep-next"><div><small>${mark.marked?"Продолжить":"Следующая"}</small><b>S${next.s}E${next.e}${next.t ? ' · ' + esc(next.t) : ''}</b>${next.d ? `<small>${next.d > td ? 'Выйдет ' : ''}${fmtDate(next.d)}</small>` : ''}</div>${!next.d || next.d <= td ? `<button class="btn primary" data-ep-next="${next.s}x${next.e}">${I.check}<span>Посмотрел</span></button>` : ''}</div>` : `<div class="ep-next done"><b>Всё просмотрено</b></div>`}
    <div class="seasons" role="tablist">${seasons.map(s => { const se = eps.filter(e => e.s === s); const sw = se.filter(e => watched.has(`${e.s}x${e.e}`)).length; return `<button role="tab" data-season="${s}" class="${s === cur ? 'on' : ''} ${sw === se.length ? 'full' : ''}">Сезон ${s}<small>${sw}/${se.length}</small></button>`; }).join('')}</div>
    ${seasonPicker(it,cur)}
    <div class="ep-grid">${eps.filter(e => e.s === cur).map(e => { const k = `${e.s}x${e.e}`; const future = e.d && e.d > td; return `<button class="ep ${watched.has(k) ? 'w' : ''} ${future ? 'future' : ''}" data-ep="${k}" title="${esc(`S${e.s}E${e.e}${e.t ? ' · ' + e.t : ''}${e.d ? ' · ' + fmtDate(e.d) : ''}`)}"><b>${e.e}</b><span>${esc(e.t || '')}</span>${e.d ? `<small>${fmtDate(e.d, false)}</small>` : ''}</button>`; }).join('')}</div>
    <div class="ep-tools"><button class="link" data-season-all="${cur}">Отметить весь сезон</button><button class="link" data-season-none="${cur}">Снять отметки сезона</button><small>Shift + клик — отметить все серии до выбранной</small></div>
  </section>`;
}

function gameProgressHTML(it) {
  const u = it.user, m = it.meta;
  const p = u.progress || 0;
  const H = m.hltb || {};
  const maxH = Math.max(H.complete || 0, H.extra || 0, H.main || 0, u.hours || 0, 1) * 1.08;
  const marks = [['Сюжет', H.main], ['С побочным', H.extra], ['100%', H.complete]].filter(x => x[1]);
  return `<section class="d-sec gp"><div class="sec-h"><h2>Прохождение</h2><span class="ep-count"><b>${p}%</b></span></div>
    <div class="gp-slider"><input type="range" min="0" max="100" step="1" value="${p}" name="progress" aria-label="Прогресс прохождения" style="--f:${p}%">
      <div class="gp-marks"><span>Начало</span><span>Середина</span><span>Финал</span></div></div>
    <div class="gp-row"><label>Наиграно часов<input type="number" min="0" step="0.5" name="hours" value="${u.hours ?? ''}" placeholder="0" inputmode="decimal"></label>
    ${marks.length ? `<div class="hltb"><div class="hltb-bar">${marks.map(([k, v]) => `<span class="mk" style="left:${v / maxH * 100}%"><i></i><small>${k}<br>${num(v)} ч</small></span>`).join('')}<span class="me" style="width:${Math.min(100, (u.hours || 0) / maxH * 100)}%"></span></div><small class="muted">Средняя продолжительность по данным HowLongToBeat</small></div>` : (m.links?.hltb ? `<div class="hltb none"><small class="muted">Средняя длительность не загрузилась автоматически: HowLongToBeat закрыт проверкой от ботов. <a href="${esc(m.links.hltb)}" target="_blank" rel="noopener">Посмотреть на HowLongToBeat ${I.ext}</a> · ключ RAWG в настройках добавит среднее время</small></div>` : '')}</div>
    <div class="checkpoints"><h3>Где я остановился</h3>
      <form class="cp-add"><input name="cp" placeholder="Например: глава 3, перед боссом в соборе" autocomplete="off"><button class="btn">Добавить</button></form>
      <ul>${(u.checkpoints || []).slice().reverse().map((c, i) => `<li><span>${esc(c.text)}</span><small>${fmtDate(c.at)}</small><button data-cp-del="${(u.checkpoints.length - 1 - i)}" aria-label="Удалить">${I.close}</button></li>`).join('')}</ul>
    </div></section>`;
}

function myRatingHTML(it) {
  const r = it.user.rating || {};
  const cr = Object.entries(r.criteria || {});
  return `<section class="d-sec my"><h2>Моя оценка</h2>
    ${r.overall != null ? `<div class="my-big"><b>${num(r.overall)}</b><span>/ 10</span></div>` : ''}
    ${cr.length ? `<div class="my-crit">${cr.map(([k, v]) => `<div><span>${esc(CRIT_RU[k] || k)}</span><i><u style="width:${v * 10}%"></u></i><b>${v}</b></div>`).join('')}</div>` : ''}
    ${it.user.comment ? `<blockquote>${esc(it.user.comment)}</blockquote>` : ''}
    ${it.user.completedAt ? `<small class="muted">Завершено ${fmtDate(it.user.completedAt)}</small>` : ''}
    <button class="link" data-act="rate">Изменить оценку</button></section>`;
}

function historyHTML(it) {
  const H = (it.user.history || []).slice().reverse().slice(0, 30);
  if (!H.length) return '';
  const T = e => e.type === 'added' ? `Добавлено в «${STATUS[e.status] || 'В планах'}»` : e.type === 'status' ? `Статус: ${STATUS[e.from] || e.from} → ${STATUS[e.to] || e.to}` : e.type === 'rated' ? `Оценка ${num(e.value)}${e.prev != null ? ` (была ${num(e.prev)})` : ''}` : e.type === 'restored' ? 'Возвращено из архива' : e.type;
  return `<details class="d-sec hist" data-k="hist"><summary><h2>История</h2></summary><ol>${H.map(e => `<li><span>${esc(T(e))}</span><small>${fmtDate(e.at)}</small></li>`).join('')}</ol></details>`;
}

function bind(it, shots) {
  const el = current.el;
  const q = s => el.querySelector(s);
  q('.d-close').onclick = () => closeDetail();
  if (it.kind === 'book') { bindBookReading(el,it); bindLocalBook(el,it); }
  // Параллакс постера
  const poster = q('.d-poster');
  const hero = q('.d-hero');
  hero.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = poster.getBoundingClientRect();
    const x = clamp((e.clientX - r.left) / r.width, -0.5, 1.5), y = clamp((e.clientY - r.top) / r.height, -0.5, 1.5);
    poster.style.setProperty('--rx', ((0.5 - y) * 14).toFixed(2) + 'deg'); poster.style.setProperty('--ry', ((x - 0.5) * 18).toFixed(2) + 'deg');
    poster.style.setProperty('--gx', x * 100 + '%'); poster.style.setProperty('--gy', y * 100 + '%');
  });
  hero.addEventListener('pointerleave', () => { poster.style.setProperty('--rx', '0deg'); poster.style.setProperty('--ry', '0deg'); });
  q('.d-scroll').addEventListener('scroll', e => { el.style.setProperty('--sc', Math.min(1, e.target.scrollTop / 500)); }, { passive: true });

  el.querySelectorAll('[data-st]').forEach(b => b.onclick = () => {
    const st = b.dataset.st;
    if (st === it.status) return;
    if (st === 'done') bus.emit('complete', it.id);
    else { patch(it.id, { status: st }); sfx('tick'); if (it.status === 'done') toast('Возвращено из архива'); }
  });
  el.querySelectorAll('[data-act=fav]').forEach(b => b.onclick = () => { patch(it.id, { favorite: !it.favorite }); sfx('tick'); });
  el.querySelectorAll('[data-act=rate]').forEach(b => b.onclick = () => it.kind==='book'?rateBook(it):rateDialog(it));
  q('[data-act=find-cover]')?.addEventListener('click',()=>searchBooksDialog(title(it),{coverForId:it.id}));
  el.querySelectorAll('[data-act=trailer]').forEach(b => b.onclick = () => trailer(it.meta.trailers[0], it));
  el.querySelectorAll('[data-tr]').forEach(b => b.onclick = () => trailer(it.meta.trailers[+b.dataset.tr], it));
  el.querySelectorAll('[data-shot]').forEach(b => b.onclick = () => lightbox(shots, +b.dataset.shot));
  el.querySelectorAll('[data-genre]').forEach(b => b.onclick = () => { closeDetail(); bus.emit('filter:genre', b.dataset.genre); });
  const more = q('.more');
  q('[data-act=more]').onclick = e => { e.stopPropagation(); const mn = more.querySelector('.menu'); mn.hidden = !mn.hidden; };
  el.addEventListener('click', e => { if (!e.target.closest('.more')) more.querySelector('.menu').hidden = true; });
  if(it.kind === 'book')q('[data-act=refresh]').hidden=true;
  q('[data-act=refresh]').onclick = async () => { more.querySelector('.menu').hidden = true; toast('Обновляю данные…'); try { const r = await API.refresh(it.id); upsert(r.item); toast('Данные обновлены'); } catch (e) { toast('Не удалось: ' + e.message, { kind: 'err' }); } };
  q('[data-act=poster]').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
    try { const r = await API.patch(it.id, { posterUpload: url }); upsert(r.item); toast('Обложка заменена'); } catch (er) { toast(er.message, { kind: 'err' }); }
  };
  q('[data-act=delete]').onclick = async () => {
    if (!(await confirmModal(`Удалить «${title(it)}» из коллекции? Оценки и заметки тоже исчезнут.`, { ok: 'Удалить', danger: true }))) return;
    closeDetail();
    await API.remove(it.id);
    toast('Удалено', { action: 'Вернуть', onAction: async () => { const r = await API.undelete(it.id); upsert(r.item); } });
  };
  // Заметки
  const notes = q('textarea[name=notes]');
  const saveNotes = debounce(() => { patch(it.id, { user: { notes: notes.value } }).then(() => { const s = q('.saved'); if (s) { s.textContent = 'Сохранено'; s.classList.add('ok'); } }); }, 600);
  notes.addEventListener('input', () => { q('.saved').textContent = 'Сохраняю…'; q('.saved').classList.remove('ok'); saveNotes(); });
  // Серии
  bindWatch(el,it);
  if(it.kind==='series')bindSeasonPicker(el);
  if (it.kind === 'series') bindEpisodes(it);
  if (it.kind === 'game') bindGame(it);
}

function bindEpisodes(it) {
  const el = current.el;
  const eps = it.meta.episodeList || [];
  const save = (set, msg) => {
    const watched = [...set];
    patch(it.id, { user: { watched }, ...(it.status === 'planned' && watched.length ? { status: 'progress' } : {}) });
    const aired = eps.filter(e => !e.d || e.d <= today());
    if (aired.length && aired.every(e => set.has(`${e.s}x${e.e}`)) && it.status !== 'done') {
      toast(it.meta.seriesStatus === 'Выходит' ? 'Все вышедшие серии просмотрены' : 'Сериал досмотрен!', { action: 'Завершить', onAction: () => bus.emit('complete', it.id), ms: 7000 });
    } else if (msg) toast(msg);
  };
  el.querySelectorAll('[data-season]').forEach(b => b.onclick = () => { current.tab = +b.dataset.season; render(false); });
  let lastClicked = null;
  el.querySelectorAll('[data-ep]').forEach(b => b.onclick = (e) => {
    const set = new Set(it.user.watched || []);
    const k = b.dataset.ep;
    if (e.shiftKey) {
      const idx = eps.findIndex(x => `${x.s}x${x.e}` === k);
      eps.slice(0, idx + 1).forEach(x => set.add(`${x.s}x${x.e}`));
    } else if (set.has(k)) set.delete(k); else set.add(k);
    lastClicked = k; void lastClicked;
    b.classList.toggle('w', set.has(k));
    sfx('tick');
    save(set);
  });
  el.querySelectorAll('[data-ep-next]').forEach(b => b.onclick = () => { const set = new Set(it.user.watched || []); set.add(b.dataset.epNext); save(set); sfx('ding'); });
  el.querySelectorAll('[data-season-all]').forEach(b => b.onclick = () => { const s = +b.dataset.seasonAll; const set = new Set(it.user.watched || []); eps.filter(e => e.s === s && (!e.d || e.d <= today())).forEach(e => set.add(`${e.s}x${e.e}`)); save(set, `Сезон ${s} отмечен`); });
  el.querySelectorAll('[data-season-none]').forEach(b => b.onclick = () => { const s = +b.dataset.seasonNone; const set = new Set(it.user.watched || []); eps.filter(e => e.s === s).forEach(e => set.delete(`${e.s}x${e.e}`)); save(set); });
}

function bindGame(it) {
  const el = current.el;
  const r = el.querySelector('input[name=progress]');
  const lab = el.querySelector('.gp .ep-count b');
  const saveP = debounce(v => {
    const body = { user: { progress: v } };
    if (it.status === 'planned' && v > 0) body.status = 'progress';
    patch(it.id, body);
    if (v === 100 && it.status !== 'done') toast('100% — игра пройдена?', { action: 'Завершить', onAction: () => bus.emit('complete', it.id), ms: 7000 });
  }, 500);
  r.addEventListener('input', () => { r.style.setProperty('--f', r.value + '%'); lab.textContent = r.value + '%'; saveP(+r.value); });
  const hrs = el.querySelector('input[name=hours]');
  hrs.addEventListener('change', () => patch(it.id, { user: { hours: hrs.value === '' ? null : +hrs.value } }));
  el.querySelector('.cp-add').onsubmit = e => {
    e.preventDefault();
    const v = e.target.cp.value.trim(); if (!v) return;
    patch(it.id, { user: { checkpoints: [...(it.user.checkpoints || []), { text: v, at: new Date().toISOString(), progress: it.user.progress || 0 }] } });
  };
  el.querySelectorAll('[data-cp-del]').forEach(b => b.onclick = () => { const cps = [...(it.user.checkpoints || [])]; cps.splice(+b.dataset.cpDel, 1); patch(it.id, { user: { checkpoints: cps } }); });
}

export { openModal };
