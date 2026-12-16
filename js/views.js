// Сетка и список: DOM-карточки с 3D-наклоном, бликом, перетаскиванием в портал
import { thumb, esc, title, origTitle, imgUrl, KIND, statusLabel, progressOf, releaseCountdown, num, bus, runtimeLabel, STATUS, isAwaited, rarityOf, RARITY, RAR_COLOR } from './util.js';
import { I, kindIcon } from './icons.js';
import { enableDomDrag } from './portal.js';
import { S, patch } from './state.js';

export function posterHTML(it, cls = '') {
  const src = thumb(imgUrl(it.images?.poster));
  return `<div class="poster ${cls}" ${src ? `style="--bg:url('${src}')"` : ''}>
    ${src ? `<img class="poster-img" src="${src}" alt="" loading="lazy" decoding="async" draggable="false">` : `<div class="poster-ph"><span>${esc(title(it))}</span></div>`}
    <i class="glare"></i>
  </div>`;
}

function ratingBadge(it) {
  const r = it.user?.rating?.overall;
  if (r != null) return `<span class="rb mine" title="Моя оценка">${num(r)}</span>`;
  const R = it.meta?.ratings || {};
  const v = R.kp || R.imdb;
  if (v) return `<span class="rb" title="${R.kp ? 'Кинопоиск' : 'IMDb'}">${num(v)}</span>`;
  if (R.anilist || R.ol) return `<span class="rb" title="${R.anilist ? 'AniList' : 'Читатели'}">${num(R.anilist || R.ol)}</span>`;
  if (R.metacritic) return `<span class="rb" title="Metacritic">${R.metacritic}</span>`;
  if (R.steam?.pct) return `<span class="rb" title="Отзывы Steam">${R.steam.pct}%</span>`;
  return '';
}

export function cardHTML(it, i = 0) {
  const pr = progressOf(it);
  const cd = releaseCountdown(it);
  const rar = rarityOf(it);
  return `<article class="card k-${it.kind} s-${it.status} rar-${rar}" data-id="${it.id}" style="--i:${i};--rc:${RAR_COLOR[rar]}" tabindex="0" aria-label="${esc(title(it))}">
    <div class="tilt">
      ${posterHTML(it)}
      
      <div class="badges">
        <span class="kb" title="${KIND[it.kind]}">${kindIcon(it.kind)}</span>
        ${ratingBadge(it)}
      </div>
      <button class="fav ${it.favorite ? 'on' : ''}" title="${it.favorite ? 'Убрать из избранного' : 'В избранное'}" aria-label="Избранное">${it.favorite ? I.starFill : I.star}</button>
      ${cd ? `<span class="countdown">${esc(cd)}</span>` : ''}
      ${pr > 0 && it.status !== 'done' ? `<span class="pbar"><i style="width:${Math.round(pr * 100)}%"></i></span>` : ''}
    </div>
    <div class="cap">
      <h3>${esc(title(it))}</h3>
      <p>${esc([it.meta?.year, (it.meta?.genres || []).slice(0, 2).join(', ')].filter(Boolean).join(' · '))}</p>
      <span class="st st-${it.status}">${esc(statusLabel(it))}</span>
    </div>
  </article>`;
}

export function rowHTML(it, i = 0) {
  const pr = progressOf(it);
  const m = it.meta || {};
  const R = m.ratings || {};
  const extra = it.kind === 'series' ? (m.seasons ? `${m.seasons} сез. · ${m.episodes || '?'} сер.` : '') : it.kind === 'game' ? (m.hltb?.main ? `~${num(m.hltb.main)} ч` : '') : runtimeLabel(m.runtime);
  const rr = [R.kp && `КП ${num(R.kp)}`, R.imdb && `IMDb ${num(R.imdb)}`, R.metacritic && `MC ${R.metacritic}`, R.steam?.pct && `Steam ${R.steam.pct}%`].filter(Boolean).slice(0, 2).join(' · ');
  return `<div class="row k-${it.kind}" data-id="${it.id}" style="--i:${i}" tabindex="0">
    <div class="rp">${posterHTML(it, 'sm')}</div>
    <div class="rt"><h3>${esc(title(it))}</h3><p>${esc(origTitle(it))}${origTitle(it) ? ' · ' : ''}${esc(KIND[it.kind])}${m.year ? ' · ' + m.year : ''}${extra ? ' · ' + esc(extra) : ''}</p>
      <p class="g">${esc((m.genres || []).slice(0, 4).join(', '))}</p></div>
    <div class="rr">${esc(rr)}</div>
    <div class="rprog">${it.status !== 'done' && pr > 0 ? `<span class="pbar"><i style="width:${Math.round(pr * 100)}%"></i></span><small>${Math.round(pr * 100)}%</small>` : (releaseCountdown(it) ? `<small class="cdn">${esc(releaseCountdown(it))}</small>` : '')}</div>
    <label class="rs"><span class="sr">Статус</span><select data-act="status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === it.status ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <div class="rmine">${it.user?.rating?.overall != null ? `<b>${num(it.user.rating.overall)}</b>` : '<span>—</span>'}</div>
    <button class="fav ${it.favorite ? 'on' : ''}" aria-label="Избранное">${it.favorite ? I.starFill : I.star}</button>
  </div>`;
}

// Наклон карточки за курсором и блик
function attachTilt(card) {
  const t = card.querySelector('.tilt');
  if (!t) return;
  let raf = 0;
  card.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      card.style.setProperty('--rx', ((0.5 - y) * 16).toFixed(2) + 'deg');
      card.style.setProperty('--ry', ((x - 0.5) * 20).toFixed(2) + 'deg');
      card.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
      card.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
    });
  });
  card.addEventListener('pointerleave', () => { cancelAnimationFrame(raf); card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
}

function bindCommon(el, it) {
  el.addEventListener('click', e => {
    if (e.target.closest('.fav')) { e.stopPropagation(); patch(it.id, { favorite: !it.favorite }); return; }
    if (e.target.closest('select, label')) return;
    bus.emit('open', it.id);
  });
  el.addEventListener('keydown', e => { if (e.key === 'Enter') bus.emit('open', it.id); if (e.key === 'f' || e.key === 'а') patch(it.id, { favorite: !it.favorite }); });
  const sel = el.querySelector('select[data-act=status]');
  if (sel) sel.addEventListener('change', () => { if (sel.value === 'done') bus.emit('complete', it.id); else patch(it.id, { status: sel.value }); });
  enableDomDrag(el, () => S.items.find(x => x.id === it.id));
}

// Сетка без полной перестройки: неизменившиеся карточки остаются на месте (не перегружаются картинки и эффекты)
const cardKey = it => [it.updatedAt, it.metaUpdatedAt, it.status, it.favorite, it.user?.rating?.overall, it.images?.poster?.file].join('|');
export function renderGrid(root, list, { animate = false } = {}) {
  const old = new Map([...root.children].map(el => [el.dataset.id, el]));
  const tpl = document.createElement('template');
  const frag = document.createDocumentFragment();
  list.forEach((it, i) => {
    let el = old.get(it.id);
    if (!el || el.dataset.k !== cardKey(it) || animate) {
      tpl.innerHTML = cardHTML(it, Math.min(i, 24)); el = tpl.content.firstElementChild;
      el.dataset.k = cardKey(it); bindCommon(el, it); attachTilt(el);
    }
    old.delete(it.id); frag.append(el);
  });
  root.replaceChildren(frag);
  root.classList.toggle('enter', animate);
  if (animate) setTimeout(() => root.classList.remove('enter'), 1200);
}

export function renderList(root, list, { animate = false } = {}) {
  root.innerHTML = `<div class="row head"><span></span><span>Название</span><span>Рейтинг</span><span>Прогресс</span><span>Статус</span><span>Моя</span><span></span></div>` + list.map((it, i) => rowHTML(it, Math.min(i, 30))).join('');
  root.classList.toggle('enter', animate);
  for (const el of root.querySelectorAll('.row[data-id]')) { const it = list.find(x => x.id === el.dataset.id); bindCommon(el, it); }
  if (animate) setTimeout(() => root.classList.remove('enter'), 1200);
}

export { isAwaited };
