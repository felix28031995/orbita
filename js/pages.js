import {showMediaPreview} from './media-preview.js';
import {topics as bookGenres} from './book-recs.js';
import {choices,enabled,visible,active} from './sections.js';
import {rateBook} from './book-rating.js';
import { whereButton, previewOffers } from './watch.js';
import { matchesMediaKind } from './media-kind.js';
// Разделы: Архив завершённых, Рекомендации, Статистика, Настройки
import { $, esc, debounce, title, origTitle, imgUrl, KIND, KIND_PL, STATUS, num, fmtDate, plural, hoursSpent, bus, toast, thumb, sfx, today, isAwaited, clamp, RARITY, RAR_COLOR, tierOfScore, SOUND_PACKS } from './util.js';
const recTier = c => tierOfScore(c.rating == null ? null : c.source === 'steam' ? c.rating / 10 : c.rating);
import { I, kindIcon } from './icons.js';
import { S, API, patch, upsert, load } from './state.js';
import { posterHTML } from './views.js';
import { rateDialog, confirmModal, burst, openModal } from './dialogs.js';

/* ───────────── Архив ───────────── */
const arch = { kind: 'all', sort: 'date' };
export function renderArchive(root) {
  if(!enabled(arch.kind))arch.kind='all';
  let done = S.items.filter(i => i.status === 'done' && matchesMediaKind(i, arch.kind));
  const all = S.items.filter(i => i.status === 'done');
  const rated = all.filter(i => i.user?.rating?.overall != null);
  const avg = rated.length ? rated.reduce((a, i) => a + i.user.rating.overall, 0) / rated.length : null;
  const hours = all.reduce((a, i) => a + hoursSpent(i), 0);
  const dateOf = i => i.user?.completedAt || i.updatedAt;
  done.sort(arch.sort === 'rating' ? (a, b) => (b.user?.rating?.overall ?? -1) - (a.user?.rating?.overall ?? -1) : arch.sort === 'title' ? (a, b) => title(a).localeCompare(title(b), 'ru') : (a, b) => dateOf(b).localeCompare(dateOf(a)));
  // Группировка по месяцам
  const groups = [];
  if (arch.sort === 'date') {
    for (const it of done) { const k = dateOf(it).slice(0, 7); let g = groups.find(x => x.k === k); if (!g) groups.push(g = { k, items: [] }); g.items.push(it); }
  } else groups.push({ k: '', items: done });
  const MONTH = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  root.innerHTML = `
    <header class="page-h">
      <div><span class="eyebrow">${I.archive} Горизонт событий</span><h1>Завершённое</h1>
      <p class="sub">Всё, что вы досмотрели и прошли. Ничего не удаляется: можно пересмотреть оценку или вернуть произведение в работу.</p></div>
      <div class="kpis">
        <div><b>${all.length}</b><span>${plural(all.length, 'произведение', 'произведения', 'произведений')}</span></div>
        <div><b>${Math.round(hours)}</b><span>${plural(Math.round(hours), 'час', 'часа', 'часов')} впечатлений</span></div>
        <div><b>${avg != null ? num(avg) : '—'}</b><span>средняя оценка</span></div>
      </div>
    </header>
    <div class="toolbar">
      <div class="seg" data-g="kind">${[['all','Всё'],...choices()].map(([k, v]) => `<button data-v="${k}" class="${arch.kind === k ? 'on' : ''}">${v}</button>`).join('')}</div>
      <label class="sel">Сортировка<select data-g="sort"><option value="date" ${arch.sort === 'date' ? 'selected' : ''}>По дате завершения</option><option value="rating" ${arch.sort === 'rating' ? 'selected' : ''}>По моей оценке</option><option value="title" ${arch.sort === 'title' ? 'selected' : ''}>По названию</option></select></label>
    </div>
    ${!done.length ? `<div class="empty"><div class="empty-hole"></div><h2>Здесь пока пусто</h2><p>Перетащите карточку из коллекции в воронку «Горизонт событий» в правом нижнем углу — и произведение окажется здесь вместе с вашей оценкой.</p></div>` : ''}
    ${groups.map(g => `<section class="a-group">${g.k ? `<h2 class="a-month">${MONTH[+g.k.slice(5, 7) - 1]} ${g.k.slice(0, 4)} <small>${g.items.length}</small></h2>` : ''}
      <div class="a-list">${g.items.map((it, i) => `<article class="a-card k-${it.kind}" data-id="${it.id}" style="--i:${i}">
        <button class="a-poster" data-open>${posterHTML(it)}</button>
        <div class="a-body">
          <span class="eyebrow">${kindIcon(it.kind)} ${KIND[it.kind]} · ${fmtDate(dateOf(it))}</span>
          <h3>${esc(title(it))}</h3>
          ${origTitle(it) ? `<p class="orig">${esc(origTitle(it))}</p>` : ''}
          ${it.user?.comment ? `<blockquote>${esc(it.user.comment)}</blockquote>` : ''}
          <div class="a-actions"><button class="btn sm" data-rate>${I.star}<span>${it.user?.rating?.overall != null ? 'Изменить оценку' : 'Оценить'}</span></button><button class="btn sm ghost" data-restore>${I.undo}<span>Вернуть</span></button></div>
        </div>
        <div class="a-score ${it.user?.rating?.overall == null ? 'none' : ''}" style="--h:${scoreHue(it.user?.rating?.overall)}">${it.user?.rating?.overall != null ? `<b>${num(it.user.rating.overall)}</b>` : '<span>без оценки</span>'}</div>
      </article>`).join('')}</div></section>`).join('')}`;
  root.querySelectorAll('[data-g=kind] button').forEach(b => b.onclick = () => { arch.kind = b.dataset.v; renderArchive(root); });
  root.querySelector('[data-g=sort]').onchange = e => { arch.sort = e.target.value; renderArchive(root); };
  root.querySelectorAll('.a-card').forEach(card => {
    const it = S.items.find(x => x.id === card.dataset.id);
    card.querySelector('[data-open]').onclick = () => bus.emit('open', it.id);
    card.querySelector('[data-rate]').onclick = () => it.kind==='book'?rateBook(it):rateDialog(it);
    card.querySelector('[data-restore]').onclick = () => restore(it, card);
  });
}
const scoreHue = v => v == null ? 220 : Math.round(v < 5 ? v * 6 : 30 + (v - 5) * 18);

async function restore(it, card) {
  const m = document.createElement('div');
  m.className = 'pop';
  m.innerHTML = `<p>Вернуть «${esc(title(it))}» в:</p><button data-s="planned">В планах</button><button data-s="progress">${it.kind === 'game' ? 'Играю' : 'Смотрю'}</button><button data-s="dropped">Заброшено</button>`;
  card.querySelector('.a-actions').append(m);
  const off = e => { if (!m.contains(e.target)) { m.remove(); removeEventListener('pointerdown', off, true); } };
  addEventListener('pointerdown', off, true);
  m.querySelectorAll('button').forEach(b => b.onclick = async () => {
    removeEventListener('pointerdown', off, true);
    card.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-40px) scale(.9) rotateX(20deg)', opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
    sfx('whoosh');
    await new Promise(r => setTimeout(r, 380));
    await patch(it.id, { status: b.dataset.s });
    toast(`«${title(it)}» вернулся в «${STATUS[b.dataset.s]}». Оценка и история сохранены.`, { action: 'Отменить', onAction: () => patch(it.id, { status: 'done' }) });
  });
}

/* ───────────── Рекомендации ───────────── */
let recsState = { data: null, loading: false, kind: 'all', err: null, mood: localStorage.getItem('orbita.mood') || 'any' };
// Режимы под настроение: веса жанров и тем (сеттинг/сюжет). Пересортировка мгновенная, на клиенте
const MOODS = {
  any: { label: 'Любое' },
  chill: { label: 'Расслабиться', g: { 'Комедия': 2, 'Приключения': 1.2, 'Семейный': 1.5, 'Анимация': 1.5, 'Мелодрама': 1, 'Фэнтези': 0.6, 'Спорт': 0.8, 'Гонки': 0.8, 'Головоломка': 0.8 }, t: { 'Исследование мира': 1, 'Открытый мир': 0.6, 'Любовная линия': 0.8, 'Чёрный юмор и сатира': 1 }, minus: ['Ужасы', 'Триллер'] },
  thrill: { label: 'Пощекотать нервы', g: { 'Ужасы': 2, 'Триллер': 1.8, 'Мистика': 1.5, 'Криминал': 1 }, t: { 'Хоррор на выживание': 2, 'Психологический хоррор': 2, 'Психологический триллер': 1.6, 'Зомби': 1.5, 'Сверхъестественное': 1.4, 'Слэшер и маньяки': 1.6, 'Космический ужас': 1.6, 'Выживание': 1, 'Мрачная атмосфера': 1 } },
  think: { label: 'Подумать', g: { 'Драма': 1.6, 'Детектив': 1.6, 'Биография': 1.2, 'История': 1, 'Фантастика': 0.8 }, t: { 'Детектив и расследование': 1.6, 'Психологический триллер': 1.3, 'Заговоры и интриги': 1.4, 'Путешествия во времени': 1.4, 'Антиутопия': 1.2, 'ИИ и роботы': 1.2, 'Сильный сюжет': 1.4, 'Нуар': 1.2 } },
  epic: { label: 'Эпик', g: { 'Фэнтези': 1.6, 'Боевик': 1, 'Экшен': 1, 'Военный': 1.3, 'RPG': 1.4, 'Открытый мир': 1.6, 'Приключения': 1 }, t: { 'Эпическое фэнтези': 2, 'Тёмное фэнтези': 1.6, 'Драконы': 1.4, 'Война': 1.3, 'Космос': 1.3, 'Средневековье': 1.3, 'Самураи и ниндзя': 1.4, 'Викинги': 1.4, 'Античность и мифы': 1.4, 'Открытый мир': 1.6, 'Супергерои': 1.1 } },
  short: { label: 'На вечер', kinds: ['movie'] },
};
function moodScore(c, m) {
  const M = MOODS[m]; if (!M || m === 'any') return 1;
  if (M.kinds) return M.kinds.includes(c.kind) ? 1 : 0;
  let s = 0; for (const g of c.genres || []) s += M.g?.[g] || 0; for (const t of c.themes || []) s += M.t?.[t] || 0;
  if (M.minus) for (const g of c.genres || []) if (M.minus.includes(g)) s -= 1.5;
  return s;
}
const rHue = v => Math.round(v < 5 ? v * 6 : 30 + (v - 5) * 18);
const stars10 = (cls = '') => `<div class="r10 ${cls}" role="group" aria-label="Оценка от 1 до 10">${Array.from({ length: 10 }, (_, i) => `<button data-n="${i + 1}" style="--h:${rHue(i + 1)}" aria-label="${i + 1} из 10">${i + 1}</button>`).join('')}</div>`;
// Подсветка «до» выбранной цифры при наведении
function bindR10(box, onPick) {
  const btns = [...box.querySelectorAll('[data-n]')];
  const paint = n => btns.forEach((b, i) => b.classList.toggle('lit', i < n));
  btns.forEach((b, i) => { b.onmouseenter = () => paint(i + 1); b.onfocus = () => paint(i + 1); b.onclick = e => { e.stopPropagation(); paint(i + 1); onPick(i + 1, b); }; });
  box.onmouseleave = () => paint(+box.dataset.v || 0);
}
const toRate = () => S.items.filter(i => i.kind!=='book'&& i.status !== 'dropped' && i.user?.rating?.overall == null && !isAwaited(i))
  .sort((a, b) => (b.status === 'done') - (a.status === 'done') || (b.status === 'progress') - (a.status === 'progress'));
const seenWord = k => k === 'game' ? 'Прошёл' : 'Посмотрел';

// «Оцените известное»: лента популярного и лучшего + поиск; оценка в один клик добавляет в завершённые
function knownDialog() {
  return new Promise(resolve => {
    const available=choices().filter(([k])=>k!=='book');
    const st = { kind: available[0][0], sort: 'famous', page: 0, items: [], loading: false, more: true, q: '', rated: 0, skipped: new Set(JSON.parse(localStorage.getItem('orbita.knownSkip') || '[]')) };
    const m = openModal(`<div class="known">
      <div class="known-h"><div><span class="eyebrow">${I.spark} Быстрая оценка</span><h2>Что вы уже видели?</h2><p class="sub">Наведите на постер и нажмите оценку. «Не видел» просто убирает карточку.</p></div>
        <div class="known-count"><b>0</b><span>оценено</span></div></div>
      <div class="known-bar">
        <div class="seg" data-kinds>${available.map(([k, v]) => `<button data-k="${k}" class="${k === st.kind ? 'on' : ''}">${v}</button>`).join('')}</div>
        <div class="seg" data-sorts><button data-s="famous" class="on">Культовое</button><button data-s="top">Сейчас популярно</button></div>
        <label class="known-q">${I.search || ''}<input type="search" placeholder="Найти по названию…" autocomplete="off"></label>
      </div>
      <div class="known-grid"></div>
      <div class="known-foot"><button class="btn" data-more>Показать ещё</button></div>
    </div>`, { cls: 'wide known-modal', label: 'Оценить известное', onClose: () => { localStorage.setItem('orbita.knownSkip', JSON.stringify([...st.skipped].slice(-600))); resolve(st.rated); } });
    const el = m.el, grid = el.querySelector('.known-grid'), more = el.querySelector('[data-more]'), cnt = el.querySelector('.known-count b');
    const key = c => c.source + ':' + c.id;
    const owned = c => S.items.some(i => (c.source === 'imdb' && i.ids?.imdb === c.id) || (c.source === 'steam' && i.ids?.steam === c.id));
    const card = (c, i) => `<article class="kc" data-key="${esc(key(c))}" style="--i:${i % 40}">
      <div class="kc-p"><img src="${thumb(c.poster)}" alt="" loading="lazy" onerror="this.closest('.kc').remove()"><div class="kc-o">${stars10('kc-r')}<button class="btn xs ghost" data-skip>Не видел</button></div></div>
      <b>${esc(c.title)}</b><small>${esc([c.year, c.rating].filter(Boolean).join(' · '))}</small></article>`;
    const append = (list, reset) => {
      const fresh = list.filter(c => !st.skipped.has(key(c)) && !owned(c) && !st.items.some(x => key(x) === key(c)));
      const start = reset ? 0 : st.items.length;
      if (reset) { st.items = []; grid.innerHTML = ''; }
      st.items.push(...fresh);
      grid.insertAdjacentHTML('beforeend', fresh.map((c, i) => card(c, start + i)).join(''));
      fresh.forEach(c => bindCard(grid.querySelector(`.kc[data-key="${CSS.escape(key(c))}"]`), c));
      if (!st.items.length && !st.loading) grid.innerHTML = `<p class="muted known-empty">${st.q ? 'Ничего не нашлось.' : 'Здесь всё уже оценено — попробуйте другую вкладку.'}</p>`;
    };
    const load = async (reset = false) => {
      if (st.loading) return; st.loading = true; more.disabled = true; more.textContent = 'Загружаю…';
      if (reset) { st.page = 0; grid.innerHTML = Array.from({ length: 12 }, () => '<div class="kc sk"></div>').join(''); }
      try {
        if (st.q) { const r = await API.search(st.q, st.kind); append((r.results || []).map(x => ({ source: x.source, id: x.id, kind: x.kind, title: x.titleRu || x.title, year: x.year, animation:x.animation, poster: x.thumb, rating: x.source === 'steam' ? 'Steam' : 'IMDb' })).filter(x => x.poster), true); st.more = false; }
        else { const r = await API.popular(st.kind, st.sort, st.page); append(r.items, reset); st.more = r.more; st.page++; if (st.items.length < 12 && st.more && st.page < 6) { st.loading = false; return load(); } }
      } catch (e) { toast(e.message, { kind: 'err' }); }
      st.loading = false; more.disabled = false; more.textContent = 'Показать ещё'; more.hidden = !st.more;
    };
    function bindCard(cardEl, c) {
      if (!cardEl) return;
      bindR10(cardEl.querySelector('.r10'), (n, btn) => {
        // Мгновенный отклик: оценка видна сразу, сохранение идёт в фоне
        cardEl.classList.add('rated');
        cardEl.querySelector('.kc-p').insertAdjacentHTML('beforeend', `<div class="kc-ok"><b style="--h:${rHue(n)}">${n}</b><span>${I.check} в завершённых</span></div>`);
        st.rated++; cnt.textContent = st.rated; cnt.parentElement.animate([{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: 400, easing: 'cubic-bezier(.2,1.6,.4,1)' });
        burst(btn, rHue(n)); sfx('ding');
        (async () => {
          const r = await API.add({ source: c.source, id: c.id, kind: c.kind, status: 'done', hint: { title: c.title, animation: c.animation } });
          upsert(r.item);
          await patch(r.item.id, { user: { rating: { overall: n, criteria: {}, at: new Date().toISOString() }, completedAt: new Date().toISOString() } });
        })().catch(e => { cardEl.classList.remove('rated'); cardEl.querySelector('.kc-ok')?.remove(); st.rated--; cnt.textContent = st.rated; toast('Не удалось сохранить: ' + e.message, { kind: 'err' }); });
      });
      cardEl.querySelector('[data-skip]').onclick = e => { e.stopPropagation(); st.skipped.add(key(c)); cardEl.classList.add('gone'); setTimeout(() => cardEl.remove(), 350); };
    }
    el.querySelectorAll('[data-kinds] [data-k]').forEach(b => b.onclick = () => { st.kind = b.dataset.k; el.querySelectorAll('[data-kinds] button').forEach(x => x.classList.toggle('on', x === b)); load(true); });
    el.querySelectorAll('[data-sorts] [data-s]').forEach(b => b.onclick = () => { st.sort = b.dataset.s; st.q = ''; el.querySelector('.known-q input').value = ''; el.querySelectorAll('[data-sorts] button').forEach(x => x.classList.toggle('on', x === b)); load(true); });
    el.querySelector('.known-q input').addEventListener('input', debounce(e => { st.q = e.target.value.trim(); st.more = true; load(true); }, 400));
    more.onclick = () => load();
    load(true);
  });
}

// Начальная анкета не меняет настройки видимости, оценки и состав коллекции.
const TASTE_GENRES = ['Фантастика', 'Фэнтези', 'Ужасы', 'Триллер', 'Детектив', 'Драма', 'Комедия', 'Боевик', 'Приключения', 'Криминал', 'Мелодрама', 'Мистика', 'Военный'];
const GAME_GENRES = ['RPG', 'Шутер', 'Открытый мир', 'Стратегия'];
const TASTE_THEMES = ['Постапокалипсис', 'Киберпанк', 'Космос', 'Зомби', 'Путешествия во времени', 'Психологический триллер', 'Мрачная атмосфера', 'Средневековье', 'Супергерои', 'Детектив и расследование', 'Чёрный юмор и сатира', 'Самураи и ниндзя'];
const BOOK_THEMES = ['Магическая академия','Ведьмы','Магия','Расследование','Тайна','Ирония','Отношения','Дружба','Семья','Взросление','Интриги','Готика','Первое лицо','Несколько голосов'];
export function tasteTest(initial='media') {
  return new Promise(resolve => {
    const sections = choices(), saved = S.settings, savedKinds = saved.tasteKinds || [];
    const selected = sections.map(([k])=>k).filter(k=>savedKinds.includes(k));
    const st = {kinds:new Set(selected.length ? selected : sections.map(([k])=>k)), deck:[], i:0, answered:0, rated:0};
    const hasMedia = () => [...st.kinds].some(k=>k!=='book');
    const hasBooks = () => st.kinds.has('book');
    const mediaEnabled = sections.some(([k])=>k!=='book');
    const sets = {g:new Set(saved.tasteGenres), t:new Set(saved.tasteThemes),
      bg:new Set(saved.bookTaste?.genres), bt:new Set(saved.bookTaste?.themes)};
    const chips = (list,name) => list.map(g => `<button type="button" class="tt-chip${sets[name].has(g)?' on':''}" aria-pressed="${sets[name].has(g)}" data-${name}="${esc(g)}">${esc(g)}</button>`).join('');
    const m = openModal(`<div class="taste-test">
      <section class="tt-step on" data-step="1">
        <span class="eyebrow">${I.spark} Тест вкуса · 1 минута</span>
        <h2>${mediaEnabled?'Что вам нравится?':'Что любите читать?'}</h2>
        <p class="sub">${mediaEnabled?'Отметьте интересы для подборок. Разделы коллекции не изменятся.':'Выберите любимые жанры, сюжеты и стиль рассказа.'}</p>
        <div class="tt-kinds">${sections.map(([k,v])=>`<button type="button" class="tt-kind" data-kind="${k}">${kindIcon(k)}<span>${v}</span></button>`).join('')}</div>
        <div class="seg tt-tabs"><button type="button" data-tab="media">Экран и игры</button><button type="button" data-tab="book">Для чтения</button></div>
        ${mediaEnabled?`<div class="tt-fields" data-panel="media">
          <h3>Жанры</h3><div class="tt-chips">${chips(TASTE_GENRES,'g')}${enabled('game')?chips(GAME_GENRES,'g'):''}</div>
          <h3>Миры и атмосфера</h3><div class="tt-chips">${chips(TASTE_THEMES,'t')}</div>
        </div>`:''}
        ${enabled('book')?`<div class="tt-fields" data-panel="book">
          <h3>Жанры книг</h3><div class="tt-chips">${chips(bookGenres,'bg')}</div>
          <h3>Сюжет и повествование</h3><div class="tt-chips">${chips(BOOK_THEMES,'bt')}</div>
        </div>`:''}
        <div class="tt-foot"><button type="button" class="btn ghost" data-skip-test>Пропустить</button><button type="button" class="btn primary" data-next>Дальше</button></div>
      </section>
      <section class="tt-step" data-step="2">
        <div class="tt-top"><span class="eyebrow">Знакомо? Оцените</span><div class="tt-prog"><i></i></div><b class="tt-n"></b></div>
        <div class="tt-stage"></div>
        <div class="tt-foot"><button type="button" class="btn ghost" data-finish>Готово</button></div>
      </section>
    </div>`, { cls:'taste-modal', label:'Тест вкуса', onClose:()=>finish(false) });
    const el=m.el;
    let done=false, tab=initial;
    function pressed(b,on){b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));}
    function sync(){
      if(!hasBooks())tab='media';else if(!hasMedia())tab='book';
      el.querySelector('.tt-tabs').hidden=!(hasBooks()&&hasMedia());
      const selectedMedia=sections.filter(([k])=>k!=='book'&&st.kinds.has(k));
      el.querySelector('[data-tab="media"]').textContent=selectedMedia.length===1?selectedMedia[0][1]:(st.kinds.has('game')?'Экран и игры':'Для просмотра');
      el.querySelectorAll('[data-tab]').forEach(b=>pressed(b,b.dataset.tab===tab));
      el.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==tab);
      el.querySelectorAll('[data-kind]').forEach(b=>pressed(b,st.kinds.has(b.dataset.kind)));
      el.querySelectorAll('[data-g]').forEach(b=>b.hidden=GAME_GENRES.includes(b.dataset.g)&&!st.kinds.has('game'));
      el.querySelector('[data-next]').textContent=hasMedia()?'Дальше':'К подборке';
    }
    el.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;sync()});
    el.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{
      const k=b.dataset.kind;
      if(st.kinds.has(k)){if(st.kinds.size===1)return;st.kinds.delete(k);}
      else{st.kinds.add(k);tab=k==='book'?'book':'media';}
      sync();sfx('tick');
    });
    for(const [name,set] of Object.entries(sets))el.querySelectorAll('[data-'+name+']').forEach(b=>b.onclick=()=>{
      const g=b.dataset[name];if(set.has(g))set.delete(g);else set.add(g);pressed(b,set.has(g));sfx('tick');
    });
    sync();
    async function finish(save) {
      if(done)return;
      done=true;
      const changes={tasteDone:true};
      if(save){
        changes.tasteKinds=[...savedKinds.filter(k=>!enabled(k)),...st.kinds];
        if(hasMedia()){
          changes.tasteGenres=[...sets.g].filter(g=>g!=='Аниме'&&(!GAME_GENRES.includes(g)||st.kinds.has('game')||!enabled('game')));
          changes.tasteThemes=[...sets.t];
        }
        if(hasBooks())changes.bookTaste={genres:[...sets.bg],themes:[...sets.bt]};
      }
      try {
        if(save||!saved.tasteDone)S.settings=(await API.settings(changes)).settings;
      } catch {
        toast('Не удалось сохранить тест. Попробуйте ещё раз.',{kind:'err'});
        if(save&&el.classList.contains('in')){done=false;return;}
        resolve(false);return;
      }
      recsState.data=null;
      resolve(save);
      if(save){m.close();bus.emit('taste-saved',tab);}
    }
    el.querySelector('[data-skip-test]').onclick=()=>m.close();
    el.querySelector('[data-finish]').onclick=()=>finish(true);
    const stage = el.querySelector('.tt-stage'), prog = el.querySelector('.tt-prog i'), num = el.querySelector('.tt-n');
    el.querySelector('[data-next]').onclick = async () => {
      if(!hasMedia()) return finish(true);
      el.querySelector('[data-step="1"]').classList.remove('on'); el.querySelector('[data-step="2"]').classList.add('on');
      el.querySelector('.m-box').scrollTop=0;
      stage.innerHTML = '<div class="tt-card sk"></div>';
      const lists = await Promise.all([...st.kinds].filter(k=>k!=='book').map(k=>API.popular(k,'famous',0).then(r=>r.items||[]).catch(()=>[])));
      if(done||!el.isConnected)return;

      // Перемешиваем типы по очереди, берём самое известное
      const owned = c => S.items.some(i => (c.source === 'imdb' && i.ids?.imdb === c.id) || (c.source === 'steam' && i.ids?.steam === c.id));
      const per = Math.ceil(18 / lists.length);
      const used=new Set();
      const src = lists.map(l => l.filter(c=>c.poster&&!owned(c)).slice(0,per+6).filter(c => {const key=c.source+':'+c.id;if(used.has(key))return false;used.add(key);return true;}));
      for (let r = 0; st.deck.length < 18 && src.some(l => l[r]); r++) for (const l of src) if (l[r] && st.deck.length < 18) st.deck.push(l[r]);
      if (!st.deck.length) { stage.innerHTML = '<p class="muted">Не удалось загрузить список — проверьте интернет. Подборка всё равно учтёт выбранные жанры.</p>'; return; }
      show();
    };
    function show() {
      if(done||!el.isConnected)return;
      const c = st.deck[st.i];
      prog.style.width = (st.i / st.deck.length * 100) + '%'; num.textContent = `${Math.min(st.i + 1, st.deck.length)} / ${st.deck.length}`;
      if (!c) { stage.innerHTML = `<div class="tt-end"><h2>Готово!</h2><p class="sub">Оценено: ${st.rated}. Собираю подборку под ваш вкус…</p></div>`; setTimeout(() => finish(true), 900); return; }
      const seen = c.kind === 'game' ? 'Играли' : 'Смотрели';
      stage.innerHTML = `<article class="tt-card">
        <div class="tt-poster"><img src="${esc(thumb(c.poster))}" alt="" referrerpolicy="no-referrer"></div>
        <div class="tt-info"><small>${esc(c.animation==='anime'?'Аниме':c.animation==='cartoon'?'Мультфильм':KIND[c.kind] || '')}${c.year ? ' · ' + c.year : ''}</small><h3>${esc(c.title)}</h3>
          <p class="tt-q">${seen}? Поставьте оценку:</p>${stars10('tt-r')}
          <div class="tt-acts"><button type="button" class="btn sm" data-want>${I.plus || ''}<span>Хочу</span></button><button type="button" class="btn sm ghost" data-unseen>Не ${c.kind === 'game' ? 'играл' : 'видел'}</button><button type="button" class="btn sm ghost" data-nope>Не моё</button></div></div>
      </article>`;
      const card = stage.querySelector('.tt-card');
      card.querySelector('img').onerror = () => next(card, 0);
      bindR10(card.querySelector('.r10'), (n, btn) => {
        burst(btn, rHue(n)); sfx('ding'); st.rated++;
        (async () => { const r = await API.add({ source: c.source, id: c.id, kind: c.kind, status: 'done', hint: { title: c.title, animation: c.animation } }); upsert(r.item); await patch(r.item.id, { user: { rating: { overall: n, criteria: {}, at: new Date().toISOString() }, completedAt: new Date().toISOString() } }); })().catch(() => {});
        next(card, 1);
      });
      card.querySelector('[data-want]').onclick = () => { API.add({ source: c.source, id: c.id, kind: c.kind, status: 'planned', hint: { title: c.title, animation: c.animation } }).then(r => r.item && upsert(r.item)).catch(() => {}); toast('Добавлено в планы'); next(card, 1); };
      card.querySelector('[data-unseen]').onclick = () => next(card, -1);
      card.querySelector('[data-nope]').onclick = () => { API.hideRec(c.source + ':' + c.id).catch(() => {}); next(card, -1); };
    }
    function next(card, dir) {
      st.i++; if (dir) st.answered++;
      card.classList.add(dir >= 0 ? 'out-r' : 'out-l'); sfx('tick');
      setTimeout(show, 260);
    }
  });
}

export async function renderRecs(root, { refresh = false } = {}) {
  const anchor=recsState.anchor||'';
  let refreshT = null;
  const scheduleRefresh = () => {
    clearTimeout(refreshT);
    refreshT = setTimeout(async () => {
      recsState.updating = true; root.querySelector('.recs-upd')?.classList.add('on');
      try { const next = await API.recs(false,anchor); if((recsState.anchor||'')===anchor)recsState.data = next; } catch (e) { toast(e.message, { kind: 'err' }); }
      recsState.updating = false;
      if (root.isConnected) draw({ flip: true });
    }, 650);
  };
  const draw = ({ flip = false } = {}) => {
    const d = recsState.data;
    if(!enabled(recsState.kind))recsState.kind='all';
    let list = (d?.list || []).filter(c=>{const it={kind:c.kind,meta:c};return visible(it)&&matchesMediaKind(it,recsState.kind)});
    if (recsState.mood !== 'any') list = list.map(c => ({ c, m: moodScore(c, recsState.mood) })).filter(x => x.m > 0.5).sort((a, b) => (b.m * 0.35 + b.c.match / 100) - (a.m * 0.35 + a.c.match / 100)).map(x => x.c);
    // FLIP: запоминаем старые позиции карточек и ширины полос вкуса
    const oldPos = new Map(), oldBars = new Map();
    if (flip) {
      root.querySelectorAll('.rec[data-key]').forEach(c => oldPos.set(c.dataset.key, c.getBoundingClientRect()));
      root.querySelectorAll('.taste-bars [data-g]').forEach(b => oldBars.set(b.dataset.g, b.querySelector('u').style.width));
    }
    const references=S.items.filter(it=>['movie','series','game'].includes(it.kind)&&visible(it))
      .sort((a,b)=>(b.user?.rating?.overall||0)-(a.user?.rating?.overall||0)||Number(!!b.favorite)-Number(!!a.favorite)||title(a).localeCompare(title(b),'ru'));
    const pending = toRate();
    const tasteMax = d?.profile?.topGenres?.[0]?.w || 1;
    root.innerHTML = `
      <header class="page-h"><div><span class="eyebrow">${I.spark} Персонально</span><h1>Что дальше</h1>
        <p class="sub">Подбор строится на ваших оценках, завершённом, избранном и брошенном. Каждая оценка сразу меняет подборку.</p></div>
        ${d?.profile ? `<div class="taste"><h3>Ваш вкус сейчас <small class="muted">${d.profile.signals} ${plural(d.profile.signals, 'сигнал', 'сигнала', 'сигналов')}</small></h3><div class="taste-bars">${d.profile.topGenres.filter(g => g.w > 0).slice(0, 6).map(g => `<div data-g="${esc(g.g)}"><span>${esc(g.g)}</span><i><u style="width:${clamp(g.w / tasteMax, 0.05, 1) * 100}%"></u></i></div>`).join('') || '<p class="muted">Оцените пару произведений — и здесь появится профиль.</p>'}</div>
        ${d.profile.topThemes?.length ? `<div class="taste-th"><small class="muted">Сеттинг и сюжет:</small> ${d.profile.topThemes.slice(0, 7).map(t => `<span class="th">${esc(t.t)}</span>`).join('')}</div>` : ''}
        ${d.profile.avoid.length ? `<p class="muted">Обычно не заходит: ${esc(d.profile.avoid.join(', '))}</p>` : ''}</div>` : ''}
      </header>
      <div class="known-cta"><div><b>Оцените то, что смотрели и проходили раньше</b><span>Подборка из ваших разделов: клик по цифре — и это в «Завершённых» и в вашем вкусе.</span></div><div class="known-btns"><button class="btn" data-taste>Тест вкуса</button><button class="btn primary" data-known>${I.spark}<span>Оценить известное</span></button></div></div>
      ${pending.length ? `<section class="qrate">
        <div class="qrate-h"><h2>Оцените — и подборка станет точнее</h2><span class="muted">${pending.length} без оценки · клик по цифре сразу засчитывает «${seenWord('movie').toLowerCase()} / ${seenWord('game').toLowerCase()}»</span></div>
        <div class="qrate-row">${pending.slice(0, 14).map((it, i) => `<article class="qr" data-id="${it.id}" style="--i:${i}">
          <div class="qr-p">${posterHTML(it)}<span class="qr-st">${esc(it.status === 'done' ? (it.kind === 'game' ? 'Пройдено' : 'Просмотрено') : STATUS[it.status]?.label || '')}</span></div>
          <h3 title="${esc(title(it))}">${esc(title(it))}</h3>
          ${stars10()}
          <div class="qr-a">${it.status !== 'done' ? `<button class="btn xs" data-seen>${I.check || '✓'}<span>${seenWord(it.kind)}</span></button>` : ''}<button class="btn xs ghost" data-drop>Не моё</button><button class="btn xs ghost" data-full title="Подробная оценка">⋯</button></div>
        </article>`).join('')}</div>
      </section>` : ''}
      <label class="rec-anchor"><span>Подобрать похожее на</span><select data-rec-anchor aria-label="Образец для сравнения по 40 критериям"><option value="">По всему моему вкусу</option>${references.map(it=>`<option value="${esc(it.id)}" ${String(it.id)===anchor?'selected':''}>${esc(title(it))} · ${esc(KIND[it.kind])}</option>`).join('')}</select></label>
      <div class="toolbar">
        <div class="seg">${[['all','Всё'],...choices().filter(([k])=>k!=='book')].map(([k, v]) => `<button data-k="${k}" class="${recsState.kind === k ? 'on' : ''}">${v}</button>`).join('')}</div>
        <div class="seg mood" title="Под настроение">${Object.entries(MOODS).map(([k, v]) => `<button data-mood="${k}" class="${recsState.mood === k ? 'on' : ''}">${v.label}</button>`).join('')}</div>
        <button class="btn sm" data-refresh>${I.refresh}<span>Подобрать заново</span></button>
        ${d?.at ? `<small class="muted">Обновлено ${fmtDate(d.at)}</small>` : ''}
        <span class="recs-upd ${recsState.updating ? 'on' : ''}"><i></i>Пересчитываю под ваш вкус…</span>
      </div>
      ${recsState.loading ? `<div class="recs-loading"><div class="scanner"></div><p>Анализирую ваш вкус и перебираю каталоги…</p><div class="recs-grid">${Array.from({ length: 6 }, () => '<div class="rec sk"></div>').join('')}</div></div>` : ''}
      ${recsState.err ? `<div class="empty"><h2>Не удалось получить рекомендации</h2><p>${esc(recsState.err)}</p></div>` : ''}
      ${!recsState.loading && d ? `<div class="recs-grid">${list.map((c, i) => `<article class="rec k-${c.kind} ${c.surprise ? 'surprise' : ''} ${flip ? 'noanim' : ''}" style="--i:${i}" data-key="${c.source}:${c.id}">
        <div class="rec-p"><img src="${thumb(c.poster)}" alt="" loading="lazy" onerror="this.style.opacity=0">${c.match == null ? '' : `<span title="Индекс совпадения признаков, не прогноз оценки" class="match" style="--m:${c.match}"><b>${c.match}%</b><small>по вкусу</small></span>`}</div>
        <div class="rec-b"><span class="eyebrow">${kindIcon(c.kind)} ${KIND[c.kind]}${c.year ? ' · ' + c.year : ''}${c.ratingLabel ? ' · ' + esc(c.ratingLabel) : ''}</span>
          <h3>${esc(c.title)}</h3>${c.titleOrig ? `<p class="orig">${esc(c.titleOrig)}</p>` : ''}
          <p class="g">${esc(c.genres.slice(0, 3).join(', '))}</p>
          ${c.themes?.length ? `<div class="rec-th">${c.themes.slice(0, 5).map(t => `<span class="th ${c.themesHit?.includes(t) ? 'hit' : ''}">${esc(t)}</span>`).join('')}</div>` : ''}
          ${c.descRu ? `<p class="rec-d" data-more>${esc(c.descRu)}</p>` : ''}
          <div class="rec-why"><h4>Почему в подборке</h4>
            <ul class="why">${c.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
            ${c.similar?.length ? `<p class="sim">Похоже на ваши ${c.similar.map(x => `<b>«${esc(x.title)}»</b>${x.rating != null ? ` <span class="sr">${String(x.rating).replace('.', ',')}/10</span>` : x.fav ? ' <span class="sr">★</span>' : ''}`).join(' и ')} — общее: ${esc([...new Set(c.similar.flatMap(x => x.shared))].slice(0, 4).join(', ').toLowerCase())}.</p>` : ''}
          </div>
          <div class="rec-a"><button type="button" class="btn sm" data-preview>Подробнее</button>${whereButton(c,'btn sm')}<button class="btn sm primary" data-add>${I.plus}<span>В планы</span></button><button class="btn sm" data-seen>${seenWord(c.kind)}</button><button class="btn sm ghost" data-hide>Не интересно</button></div>
          <div class="rec-rate" hidden><span>Ваша оценка:</span>${stars10('sm')}<button class="btn xs ghost" data-norate>Без оценки</button></div>
        </div></article>`).join('')}</div>${!list.length ? '<div class="empty"><h2>Пока нечего предложить</h2><p>Оцените несколько произведений или добавьте больше в коллекцию.</p></div>' : ''}` : ''}`;

    // Анимации пересчёта: карточки переезжают на новые места, новые всплывают, полосы вкуса растут
    if (flip) {
      root.querySelectorAll('.rec[data-key]').forEach((c, i) => {
        const o = oldPos.get(c.dataset.key);
        if (!o) { c.animate([{ opacity: 0, transform: 'scale(.92) translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: i * 25, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }); return; }
        const n = c.getBoundingClientRect(); const dx = o.left - n.left, dy = o.top - n.top;
        if (Math.abs(dx) + Math.abs(dy) > 2) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 750, easing: 'cubic-bezier(.2,.8,.2,1)' });
      });
      root.querySelectorAll('.taste-bars [data-g]').forEach(b => { const u = b.querySelector('u'), w = u.style.width, ow = oldBars.get(b.dataset.g) || '0%'; if (ow !== w) { u.style.width = ow; requestAnimationFrame(() => requestAnimationFrame(() => { u.style.width = w; })); b.classList.add('grew'); } });
    }

    root.querySelectorAll('.seg [data-k]').forEach(b => b.onclick = () => { recsState.kind = b.dataset.k; draw(); });
    root.querySelectorAll('.seg [data-mood]').forEach(b => b.onclick = () => { recsState.mood = b.dataset.mood; localStorage.setItem('orbita.mood', recsState.mood); draw(); });
    root.querySelector('[data-rec-anchor]').onchange = e => {
      recsState.anchor=e.target.value;recsState.data=null;recsState.kind='all';recsState.mood='any';
      renderRecs(root);
    };
    root.querySelector('[data-refresh]').onclick = () => renderRecs(root, { refresh: true });
    root.querySelector('[data-known]').onclick = async () => { const n = await knownDialog(); if (n) scheduleRefresh(); };
    root.querySelector('[data-taste]').onclick = () => tasteTest();

    // Быстрая оценка своей коллекции
    root.querySelectorAll('.qr[data-id]').forEach(card => {
      const it = S.items.find(x => x.id === card.dataset.id);
      const gone = (label) => {
        card.classList.add('done'); card.insertAdjacentHTML('beforeend', `<div class="qr-ok">${label}</div>`);
        setTimeout(() => { card.style.width = card.offsetWidth + 'px'; card.classList.add('out'); setTimeout(() => card.remove(), 520); }, 650);
        scheduleRefresh();
      };
      bindR10(card.querySelector('.r10'), async (n, btn) => {
        card.querySelector('.r10').dataset.v = n;
        const body = { user: { rating: { overall: n, criteria: it.user?.rating?.criteria || {}, at: new Date().toISOString() } } };
        if (it.status !== 'done') { body.status = 'done'; body.user.completedAt = new Date().toISOString(); }
        burst(btn, rHue(n)); sfx('ding'); gone(`<b style="--h:${rHue(n)}">${n}</b><span>учтено</span>`);
        patch(it.id, body).catch(() => {});
      });
      card.querySelector('[data-seen]')?.addEventListener('click', async () => {
        try { await patch(it.id, { status: 'done', user: { completedAt: new Date().toISOString() } }); sfx('tick'); card.querySelector('[data-seen]').remove(); card.querySelector('.qr-st').textContent = it.kind === 'game' ? 'Пройдено' : 'Просмотрено'; card.classList.add('pulse'); scheduleRefresh(); } catch {}
      });
      card.querySelector('[data-drop]').onclick = async () => { try { await patch(it.id, { status: 'dropped' }); sfx('tick'); gone('<span>Учту: не ваше</span>'); } catch {} };
      card.querySelector('[data-full]').onclick = async () => { const v = await rateDialog(it, { justCompleted: it.status !== 'done' }); if (v != null) gone(`<b style="--h:${rHue(v)}">${String(v).replace('.', ',')}</b><span>учтено</span>`); };
    });

    // Карточки рекомендаций
    root.querySelectorAll('.rec-d[data-more]').forEach(p => { if (p.scrollHeight > p.clientHeight + 4) { p.classList.add('can'); p.onclick = () => p.classList.toggle('open'); } });
    root.querySelectorAll('.rec[data-key]').forEach(card => {
      const key = card.dataset.key; const ci = key.indexOf(':'); const source = key.slice(0, ci), id = key.slice(ci + 1);
      const c = recsState.data.list.find(x => x.source === source && x.id === id);
      const fly = () => { recsState.data.list = recsState.data.list.filter(x => x !== c); setTimeout(() => { card.style.transition = 'opacity .4s, transform .4s'; card.style.opacity = 0; card.style.transform = 'scale(.9)'; }, 600); };
      card.querySelector('[data-preview]')?.addEventListener('click',()=>showMediaPreview(c));
      card.querySelector('[data-where]')?.addEventListener('click',()=>previewOffers(c));
      card.querySelector('[data-add]').onclick = async (e) => {
        const btn = e.currentTarget; btn.disabled = true; btn.querySelector('span').textContent = 'Добавляю…';
        try {
          const r = await API.add({ source, id, kind: c.kind, status: 'planned', hint: { title: c.title, animation: c.animation } });
          upsert(r.item); burst(btn, 30); sfx('ding');
          btn.querySelector('span').textContent = 'Добавлено'; card.classList.add('added'); fly(); scheduleRefresh();
        } catch (er) { toast(er.message, { kind: 'err' }); btn.disabled = false; btn.querySelector('span').textContent = 'В планы'; }
      };
      // «Уже смотрел/играл»: добавить в завершённые с оценкой — это тоже обучает подборку
      const rr = card.querySelector('.rec-rate');
      card.querySelector('[data-seen]').onclick = () => { rr.hidden = false; card.querySelector('.rec-a').hidden = true; rr.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' }); };
      const addSeen = (n, btn) => {
        burst(btn, n ? rHue(n) : 140); sfx('ding');
        rr.innerHTML = `<span class="seen-ok">${I.check} В коллекции${n ? ` · <b style="--h:${rHue(n)}">${n}/10</b>` : ''}</span>`;
        card.classList.add('added'); fly();
        (async () => {
          const r = await API.add({ source, id, kind: c.kind, status: 'done', hint: { title: c.title, animation: c.animation } });
          upsert(r.item);
          if (n) await patch(r.item.id, { user: { rating: { overall: n, criteria: {}, at: new Date().toISOString() }, completedAt: new Date().toISOString() } });
          scheduleRefresh();
        })().catch(er => toast('Не удалось сохранить: ' + er.message, { kind: 'err' }));
      };
      bindR10(rr.querySelector('.r10'), addSeen);
      rr.querySelector('[data-norate]').onclick = e => addSeen(null, e.currentTarget);
      card.querySelector('[data-hide]').onclick = async () => {
        card.style.transition = 'opacity .3s, transform .3s'; card.style.opacity = 0; card.style.transform = 'translateX(30px)';
        await API.hideRec(key);
        recsState.data.list = recsState.data.list.filter(x => x !== c);
        setTimeout(() => draw({ flip: true }), 300);
      };
    });
  };
  if (!recsState.data || refresh) {
    recsState.loading = true; recsState.err = null; draw();
    try {
      const result=await API.recs(refresh,anchor);
      if(!root.isConnected||(recsState.anchor||'')!==anchor)return;
      recsState.data=result;
    } catch (e) {
      if(!root.isConnected||(recsState.anchor||'')!==anchor)return;
      recsState.err=e.message;
    }
    recsState.loading = false;
  }
  if (root.isConnected) draw();
}
bus.on('items', () => { /* профиль меняется — при следующем открытии сервер пересчитает по подписи */ recsState.stale = true; });
export function recsNeedsRefresh() { if (recsState.stale) { recsState.stale = false; recsState.data = null; } }

/* ───────────── Статистика ───────────── */
export function renderStats(root) {
  const items = S.items;
  const done = items.filter(i => i.status === 'done');
  const by = k => items.filter(i => i.kind === k);
  const rated = items.filter(i => i.user?.rating?.overall != null);
  const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
  const hScreen = items.filter(i => i.kind !== 'game').reduce((a, i) => a + hoursSpent(i), 0);
  const hGame = items.filter(i => i.kind === 'game').reduce((a, i) => a + hoursSpent(i), 0);
  const planTotal = items.filter(i => i.status !== 'dropped').length;
  const planPct = planTotal ? done.length / planTotal : 0;
  const inProgress = items.filter(i => i.status === 'progress').length;
  // Жанры: количество и средняя оценка
  const G = {};
  for (const it of items) for (const g of it.meta?.genres || []) { G[g] = G[g] || { n: 0, r: [], done: 0 }; G[g].n++; if (it.status === 'done') G[g].done++; if (it.user?.rating?.overall != null) G[g].r.push(it.user.rating.overall); }
  const genres = Object.entries(G).map(([g, v]) => ({ g, n: v.n, done: v.done, avg: avg(v.r), score: v.n + v.done * 0.5 + (avg(v.r) ?? 5) / 5 })).sort((a, b) => b.score - a.score).slice(0, 8);
  const gMax = Math.max(1, ...genres.map(g => g.n));
  const top = rated.slice().sort((a, b) => b.user.rating.overall - a.user.rating.overall).slice(0, 10);
  // Активность: 26 недель
  const act = {};
  for (const a of S.activity) { const d = a.at.slice(0, 10); act[d] = (act[d] || 0) + 1; }
  for (const it of items) for (const h of it.user?.history || []) { const d = h.at.slice(0, 10); if (!S.activity.length) act[d] = (act[d] || 0) + 1; }
  const weeks = 26, cells = [];
  const end = new Date(); const start = new Date(end); start.setDate(end.getDate() - (weeks * 7 - 1) - ((end.getDay() + 6) % 7 === 6 ? 0 : 0));
  const dayIdx = d => (d.getDay() + 6) % 7;
  start.setDate(start.getDate() - dayIdx(start));
  const aMax = Math.max(1, ...Object.values(act));
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) { const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; cells.push({ k, n: act[k] || 0 }); }
  // Завершения по месяцам (12)
  const months = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; months.push({ k, label: d.toLocaleDateString('ru-RU', { month: 'short' }).replace('.', ''), movie: 0, series: 0, game: 0, book:0 }); }
  for (const it of done) { const k = (it.user?.completedAt || it.updatedAt).slice(0, 7); const m = months.find(x => x.k === k); if (m) m[it.kind]++; }
  const mMax = Math.max(1, ...months.map(m => m.movie + m.series + m.game + m.book));
  // Средние оценки по критериям
  const critKeys = { plot: 'Сюжет', characters: 'Персонажи', atmosphere: 'Атмосфера', visual: 'Визуал', surprise: 'Неожиданность', gameplay: 'Геймплей', variety: 'Механики', staging: 'Постановка', difficulty: 'Сложность' };
  const critAvg = Object.entries(critKeys).map(([k, v]) => ({ k: v, v: avg(rated.map(i => i.user.rating.criteria?.[k]).filter(x => x != null)) })).filter(x => x.v != null);
  const status = ['planned', 'progress', 'done', 'dropped'].map(s => ({ s, n: items.filter(i => i.status === s).length }));
  const C = 2 * Math.PI * 70;

  root.innerHTML = `
  <header class="page-h"><div><span class="eyebrow">${I.chart} Статистика</span><h1>${done.length ? `Вы завершили ${done.length} из ${planTotal}` : 'Ваша коллекция в цифрах'}</h1>
    <p class="sub">${items.length} ${plural(items.length, 'произведение', 'произведения', 'произведений')} в коллекции${inProgress ? `, ${inProgress} в процессе` : ''}${items.filter(isAwaited).length ? `, ${items.filter(isAwaited).length} ждут релиза` : ''}.</p></div></header>
  <section class="st-hero">
    <div class="st-ring"><svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="70"/>${planPct > 0 ? `<circle class="v" cx="80" cy="80" r="70" style="--len:${C * planPct}px;--c:${C}px"/>` : ""}</svg>
      <div><b data-count="${Math.round(planPct * 100)}">0</b><span>% плана выполнено</span></div></div>
    <div class="tiles">
      ${tile('В коллекции', items.length, `${by('movie').length} фильм. · ${by('series').length} сер. · ${by('game').length} игр · ${by('book').length} книг`)}
      ${tile('Завершено', done.length, `${done.filter(i => i.kind === 'movie').length} · ${done.filter(i => i.kind === 'series').length} · ${done.filter(i => i.kind === 'game').length}`)}
      ${tile('Часов просмотра', Math.round(hScreen), 'фильмы и серии')}
      ${tile('Часов в играх', Math.round(hGame), 'по вашим данным и HowLongToBeat')}
      ${tile('Средняя оценка', avg(rated.map(i => i.user.rating.overall)), `${rated.length} ${plural(rated.length, 'оценка', 'оценки', 'оценок')}`, true)}
      ${tile('Избранное', items.filter(i => i.favorite).length, 'отмечено звездой')}
    </div>
  </section>
  <div class="st-grid">
    <section class="panel"><h2>Средняя оценка по видам</h2>
      <div class="bars">${['movie', 'series', 'game', 'book'].filter(enabled).map(k => { const a = avg(rated.filter(i => i.kind === k).map(i => i.user.rating.overall)); return `<div class="bar k-${k}" title="${KIND_PL[k]}: ${a != null ? num(a) : 'нет оценок'}"><span>${KIND_PL[k]}</span><i><u style="--w:${(a || 0) * 10}%"></u></i><b>${a != null ? num(a) : '—'}</b></div>`; }).join('')}</div></section>
    <section class="panel"><h2>Статусы</h2>
      <div class="stack">${status.filter(s => s.n).map(s => `<i class="s-${s.s}" style="flex:${s.n}" title="${STATUS[s.s]}: ${s.n}"></i>`).join('') || '<i style="flex:1"></i>'}</div>
      <ul class="legend">${status.map(s => `<li class="s-${s.s}"><i></i>${STATUS[s.s]} <b>${s.n}</b></li>`).join('')}</ul></section>
    <section class="panel wide"><h2>Любимые жанры</h2>
      ${genres.length ? `<div class="bars genres">${genres.map(g => `<div class="bar" title="${esc(g.g)}: ${g.n} в коллекции, ${g.done} завершено${g.avg != null ? ', средняя ' + num(g.avg) : ''}"><span>${esc(g.g)}</span><i><u style="--w:${g.n / gMax * 100}%"></u><u class="d" style="--w:${g.done / gMax * 100}%"></u></i><b>${g.n}${g.avg != null ? ` · ${num(g.avg)}` : ''}</b></div>`).join('')}</div><p class="muted small">Светлая часть — завершённые. Справа — количество и ваша средняя оценка.</p>` : '<p class="muted">Жанры появятся после загрузки данных.</p>'}</section>
    <section class="panel wide"><h2>Лучшее по моим оценкам</h2>
      ${top.length ? `<ol class="toplist">${top.map((it, i) => `<li data-id="${it.id}" class="${i < 3 ? 'podium p' + (i + 1) : ''}"><span class="n">${i + 1}</span>${i < 3 ? `<span class="tp">${posterHTML(it, 'sm')}</span>` : ''}<span class="tt">${esc(title(it))}<small>${KIND[it.kind]}${it.meta?.year ? ' · ' + it.meta.year : ''}</small></span><b>${num(it.user.rating.overall)}</b></li>`).join('')}</ol>` : '<p class="muted">Завершите и оцените что-нибудь — здесь появится ваш личный топ.</p>'}</section>
    <section class="panel wide"><h2>Активность за полгода</h2>
      <div class="heat" style="--w:${Math.ceil(cells.length / 7)}">${cells.map(c => `<i title="${fmtDate(c.k)}: ${c.n} ${plural(c.n, 'действие', 'действия', 'действий')}" style="--a:${c.n ? 0.25 + 0.75 * c.n / aMax : 0}"></i>`).join('')}</div>
      <div class="heat-l"><span>меньше</span><i style="--a:0"></i><i style="--a:.35"></i><i style="--a:.65"></i><i style="--a:1"></i><span>больше</span></div></section>
    <section class="panel wide"><h2>Завершено по месяцам</h2>
      <div class="months">${months.map(m => `<div class="mcol" title="${m.label}: фильмов ${m.movie}, сериалов ${m.series}, игр ${m.game}, книг ${m.book}"><div class="mstack">${['game', 'series', 'movie', 'book'].map(k => m[k] ? `<i class="k-${k}" style="height:${m[k] / mMax * 100}%"></i>` : '').join('')}</div><span>${m.label}</span></div>`).join('')}</div>
      <ul class="legend kinds"><li class="k-movie"><i></i>Фильмы</li><li class="k-series"><i></i>Сериалы</li><li class="k-game"><i></i>Игры</li><li class="k-book"><i></i>Книги</li></ul></section>
    ${critAvg.length ? `<section class="panel wide"><h2>Что вы цените</h2><p class="muted small">Средние баллы по подробным критериям</p><div class="bars">${critAvg.map(c => `<div class="bar"><span>${c.k}</span><i><u style="--w:${c.v * 10}%"></u></i><b>${num(c.v)}</b></div>`).join('')}</div></section>` : ''}
  </div>`;
  // Анимация счётчиков
  root.querySelectorAll('[data-count]').forEach(el => {
    const target = +el.dataset.count, dec = el.dataset.dec === '1';
    const t0 = performance.now();
    const step = () => { const k = Math.min(1, (performance.now() - t0) / 1100); const e = 1 - Math.pow(1 - k, 3); el.textContent = dec ? num(target * e) : Math.round(target * e).toLocaleString('ru-RU'); if (k < 1) requestAnimationFrame(step); };
    step();
  });
  root.querySelectorAll('.toplist li').forEach(li => li.onclick = () => bus.emit('open', li.dataset.id));
  requestAnimationFrame(() => root.classList.add('shown'));
}
function tile(label, value, sub, dec = false) {
  return `<div class="tile"><span>${esc(label)}</span><b ${value != null ? `data-count="${dec ? Math.round(value * 10) / 10 : value}" ${dec ? 'data-dec="1"' : ''}` : ''}>${value != null ? 0 : '—'}</b><small>${esc(sub || '')}</small></div>`;
}

/* ───────────── Настройки ───────────── */
export async function renderSettings(root) {
  const s = S.settings;
  root.innerHTML = `
  <header class="page-h"><div><span class="eyebrow">${I.gear} Настройки</span><h1>Данные и источники</h1>
    <p class="sub">Всё сохраняется автоматически на вашем компьютере. Папка с данными живёт отдельно от приложения, поэтому обновления её не трогают.</p></div></header>
  <div class="set-grid">
    <section class="panel"><h2>Источники</h2>
      <p class="muted">Без ключей работают IMDb, Cinemeta, Wikidata, Википедия, TVMaze, Steam и HowLongToBeat. Ключи добавляют русские описания и кадры из TMDB, рейтинг Кинопоиска и данные RAWG.</p>
      <form class="keys">
        <label>Ключ TMDB <small>API Key или Read Access Token — <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">получить</a></small><input name="tmdbKey" value="${esc(s.tmdbKey || '')}" autocomplete="off" spellcheck="false"></label>
        <label>Ключ Кинопоиска <small>kinopoiskapiunofficial.tech — <a href="https://kinopoiskapiunofficial.tech/" target="_blank" rel="noopener">получить</a></small><input name="kpKey" value="${esc(s.kpKey || '')}" autocomplete="off" spellcheck="false"></label>
        <label>Ключ RAWG <small>для игр без Steam — <a href="https://rawg.io/apidocs" target="_blank" rel="noopener">получить</a></small><input name="rawgKey" value="${esc(s.rawgKey || '')}" autocomplete="off" spellcheck="false"></label>
        <div class="btns"><button class="btn primary">Сохранить ключи</button><button type="button" class="btn" data-refresh-all>${I.refresh}<span>Обновить данные всех произведений</span></button></div>
      </form>
      <label class="switch"><input type="checkbox" name="autoRefresh" ${s.autoRefresh ? 'checked' : ''}><i></i><span>Автоматически обновлять рейтинги, даты релизов и новые серии</span></label>
    </section>
    <section class="panel"><h2>Интерфейс</h2>
      <label class="switch"><input type="checkbox" name="sound" ${s.sound ? 'checked' : ''}><i></i><span>Звуки интерфейса</span></label>
      <div class="snd-row"><span>Громкость</span><input type="range" name="soundVol" min="0" max="100" step="1" value="${s.soundVol ?? 70}"><b class="snd-val">${s.soundVol ?? 70}%</b></div>
      <div class="snd-row"><span>Звук прокрутки</span><div class="seg snd-pack">${Object.entries(SOUND_PACKS).map(([k, v]) => `<button type="button" data-pack="${k}" class="${(s.soundPack || 'classic') === k ? 'on' : ''}">${v}</button>`).join('')}</div><button type="button" class="btn ghost small" data-snd-test>Послушать</button></div>
      <label class="switch"><input type="checkbox" name="lowfx" ${s.quality === 'low' ? 'checked' : ''}><i></i><span>Экономный режим графики (для слабых видеокарт)</span></label>
      <h3>Горячие клавиши</h3>
      <dl class="keys-help"><dt>← →</dt><dd>листать орбиту</dd><dt>Enter</dt><dd>открыть произведение</dd><dt>Пробел</dt><dd>рассмотреть карточку</dd><dt>N</dt><dd>добавить</dd><dt>/</dt><dd>поиск по коллекции</dd><dt>1 2 3</dt><dd>3D · сетка · список</dd><dt>R</dt><dd>рулетка вечера</dd><dt>F</dt><dd>в избранное</dd><dt>D</dt><dd>завершить текущее</dd></dl>
    </section>
    <section class="panel wide lan"><h2>Доступ с телефона</h2>
      <p class="muted">Откройте Орбиту на телефоне через домашний Wi-Fi. Ссылка содержит секретный ключ: без неё никто в сети не увидит коллекцию. Компьютер должен быть включён, а Орбита — запущена.</p>
      <label class="switch"><input type="checkbox" name="lan" ${s.lanAccess ? 'checked' : ''}><i></i><span>Разрешить вход с телефона по Wi-Fi</span></label>
      <div class="lan-box"></div>
    </section>
    <section class="panel wide"><h2>Резервные копии</h2>
      <p class="muted">Каждый день Орбита сама делает копию базы и хранит 30 последних. Перед импортом и восстановлением создаётся дополнительная копия.</p>
      <div class="btns">
        <a class="btn primary" href="/api/export" download>${I.download}<span>Экспорт (данные)</span></a>
        <a class="btn" href="/api/export?images=1" download>${I.download}<span>Полный экспорт с изображениями</span></a>
        <label class="btn">${I.upload}<span>Импорт из файла</span><input type="file" accept="application/json,.json" hidden data-import></label>
        <button class="btn ghost" data-backup>Сделать копию сейчас</button>
      </div>
      <div class="imp-mode"><label><input type="radio" name="impmode" value="merge" checked> Объединить с текущей коллекцией</label><label><input type="radio" name="impmode" value="replace"> Заменить полностью</label></div>
      <div class="backups"><p class="muted">Загрузка списка копий…</p></div>
      <p class="muted small">Папка данных: <code>${esc(S.dataDir)}</code> · версия ${esc(S.version)}</p>
    </section>
  </div>`;
  const form = root.querySelector('form.keys');
  form.onsubmit = async e => { e.preventDefault(); const fd = new FormData(form); const r = await API.settings(Object.fromEntries(fd)); S.settings = r.settings; toast('Ключи сохранены. Обновите данные, чтобы подтянуть новые источники.', { action: 'Обновить всё', onAction: () => API.refreshAll() }); };
  root.querySelector('[data-refresh-all]').onclick = async () => { await API.refreshAll(); toast('Обновляю данные в фоне — это займёт пару минут'); };
  root.querySelector('[name=autoRefresh]').onchange = e => API.settings({ autoRefresh: e.target.checked }).then(r => S.settings = r.settings);
  const demo = () => { sfx('tick', { force: true }); setTimeout(() => sfx('tick', { force: true }), 110); setTimeout(() => sfx('tick', { force: true }), 220); setTimeout(() => sfx('seat', { force: true }), 400); };
  const volIn = root.querySelector('[name=soundVol]'); let volT = 0;
  volIn.oninput = () => { window.__vol = volIn.value / 100; root.querySelector('.snd-val').textContent = volIn.value + '%'; if (performance.now() - volT > 140) { volT = performance.now(); sfx('tick', { force: true }); } };
  volIn.onchange = () => API.settings({ soundVol: +volIn.value }).then(r => S.settings = r.settings);
  root.querySelectorAll('[data-pack]').forEach(b => b.onclick = () => { window.__pack = b.dataset.pack; root.querySelectorAll('[data-pack]').forEach(x => x.classList.toggle('on', x === b)); demo(); API.settings({ soundPack: b.dataset.pack }).then(r => S.settings = r.settings); });
  root.querySelector('[data-snd-test]').onclick = demo;
  root.querySelector('[name=sound]').onchange = e => { window.__sound = e.target.checked; API.settings({ sound: e.target.checked }).then(r => S.settings = r.settings); sfx('ding'); };
  root.querySelector('[name=lowfx]').onchange = e => { const q = e.target.checked ? 'low' : 'high'; API.settings({ quality: q }).then(r => { S.settings = r.settings; bus.emit('quality', q); }); };
  const lanBox = root.querySelector('.lan-box');
  const lanRender = info => {
    if (!info) { lanBox.innerHTML = '<p class="muted">Настройка доступна только на компьютере, где запущена Орбита.</p>'; return; }
    if (!info.enabled) { lanBox.innerHTML = ''; return; }
    if (!info.listening) { lanBox.innerHTML = '<p class="muted">Перезапускаю сервер для доступа по сети…</p>'; return; }
    if (!info.urls.length) { lanBox.innerHTML = '<p class="muted">Компьютер не подключён к локальной сети.</p>'; return; }
    const main = info.urls[0];
    lanBox.innerHTML = `<div class="lan-grid"><div class="lan-qr">${info.qr || ''}</div><div class="lan-text">
      <ol><li>Телефон должен быть в той же сети Wi-Fi, что и компьютер.</li><li>Наведите камеру телефона на QR-код и откройте ссылку.</li><li>Добавьте страницу на экран «Домой» — Орбита откроется как приложение.</li></ol>
      <p class="muted small">Если Windows спросит про брандмауэр для Node.js — разрешите доступ в частных сетях.</p>
      <div class="lan-url"><code>${esc(main.url)}</code><button class="btn ghost" data-copy>Копировать</button></div>
      ${info.urls.length > 1 ? `<p class="muted small">Другие адреса: ${info.urls.slice(1).map(u => `<code>${esc(u.ip)}</code>`).join(' ')}</p>` : ''}
      <button class="link" data-rotate>Сменить ключ (старые ссылки перестанут работать)</button></div></div>`;
    lanBox.querySelector('[data-copy]').onclick = () => navigator.clipboard?.writeText(main.url).then(() => toast('Ссылка скопирована'));
    lanBox.querySelector('[data-rotate]').onclick = async () => lanRender(await API.lanSet({ rotate: true }));
  };
  const lanLoad = async (tries = 0) => {
    let info = null; try { info = await API.lan(); } catch (er) { if (er.status === 403) return lanRender(null); if (tries < 12) return setTimeout(() => lanLoad(tries + 1), 800); }
    lanRender(info);
    if (info && info.enabled !== info.listening && tries < 12) setTimeout(() => lanLoad(tries + 1), 900);
  };
  root.querySelector('[name=lan]').onchange = async e => {
    try { const r = await API.lanSet({ enabled: e.target.checked }); S.settings.lanAccess = r.enabled; lanRender(r); if (r.restarting) setTimeout(() => lanLoad(), 1500); }
    catch (er) { e.target.checked = !e.target.checked; toast(er.message, { kind: 'err' }); }
  };
  if(window.ORBITA_WEB){root.querySelector('.lan').hidden=true;root.querySelector('header .sub').textContent='Коллекция хранится в этом браузере на этом устройстве. Перед очисткой данных сделайте экспорт.';} else lanLoad();
  root.querySelector('[data-backup]').onclick = async () => { const r = await API.backupNow(); toast('Копия создана: ' + r.name); listBackups(); };
  root.querySelector('[data-import]').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const mode = root.querySelector('[name=impmode]:checked').value;
    try {
      const text = await f.text(); const payload = JSON.parse(text);
      if (mode === 'replace' && !(await confirmModal('Заменить всю коллекцию содержимым файла? Перед этим будет сделана резервная копия.', { ok: 'Заменить', danger: true }))) return;
      const r = await API.importData(payload, mode);
      await load();
      toast(mode === 'replace' ? 'Коллекция восстановлена из файла' : `Импорт: добавлено ${r.added}, обновлено ${r.updated}`);
    } catch (er) { toast('Импорт не удался: ' + er.message, { kind: 'err' }); }
    e.target.value = '';
  };
  const listBackups = async () => {
    const box = root.querySelector('.backups');
    try {
      const r = await API.backups();
      box.innerHTML = r.backups.length ? `<ul>${r.backups.slice(0, 12).map(b => `<li><span>${esc(b.name)}</span><small>${(b.size / 1024).toFixed(0)} КБ · ${new Date(b.mtime).toLocaleString('ru-RU')}</small><button class="link" data-restore="${esc(b.name)}">Восстановить</button></li>`).join('')}</ul>` : '<p class="muted">Копий пока нет — первая появится сегодня.</p>';
      box.querySelectorAll('[data-restore]').forEach(b => b.onclick = async () => {
        if (!(await confirmModal(`Восстановить коллекцию из копии ${b.dataset.restore}? Текущее состояние сохранится отдельной копией.`, { ok: 'Восстановить' }))) return;
        await API.restore(b.dataset.restore); await load(); toast('Восстановлено');
      });
    } catch { box.innerHTML = '<p class="muted">Не удалось получить список копий.</p>'; }
  };
  listBackups();
}

export { today };
