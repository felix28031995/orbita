import {volumeOf,lookupSeries} from './book-series.js';
import {visible} from './sections.js';
import {initialView} from './render-budget.js';
import {rankBook} from './book-match.js';
// Клиентское состояние, API и синхронизация с сервером
import { bus, isAwaited, title, toast } from './util.js';

export const S = {
  allItems: [], get items(){return this.allItems.filter(visible)},set items(rows){this.allItems=rows}, settings: {}, activity: [], version: '', dataDir: '',
  filter: { kind: 'all', status: 'active', q: '', sort: 'added', genre: '' },
  view: initialView(),
  online: true,
};

async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts, body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Ошибка ' + res.status), { status: res.status });
  return data;
}
export const API = {
  state: () => api('/api/state'),
  search: (q, kind) => api('/api/search', { method: 'POST', body: { q, kind } }),
  add: (c) => api('/api/items', { method: 'POST', body: c }),
  addManual: (c) => api('/api/items/manual', { method: 'POST', body: c }),
  patch: (id, body) => api('/api/items/' + id, { method: 'PATCH', body }),
  remove: (id) => api('/api/items/' + id, { method: 'DELETE' }),
  undelete: (id) => api(`/api/items/${id}/undelete`, { method: 'POST' }),
  refresh: (id) => api(`/api/items/${id}/refresh`, { method: 'POST' }),
  refreshAll: () => api('/api/refresh-all', { method: 'POST' }),
  recs: (refresh, similar) => {
    const q=new URLSearchParams();
    if(refresh)q.set('refresh','1');
    if(similar)q.set('similar',similar);
    return api('/api/recs'+(q.size?'?'+q:''));
  },
  recInfo: ({source,id,kind}) => api('/api/rec-info?'+new URLSearchParams({source,id,kind})),
  hideRec: (key) => api('/api/recs/hide', { method: 'POST', body: { key } }),
  popular: (kind, sort, page) => api(`/api/popular?kind=${kind}&sort=${sort}&page=${page}`),
  settings: (s) => api('/api/settings', { method: 'PUT', body: s }),
  importData: (payload, mode) => api('/api/import', { method: 'POST', body: { payload, mode } }),
  backups: () => api('/api/backups'),
  restore: (name) => api('/api/backups/restore', { method: 'POST', body: { name } }),
  backupNow: () => api('/api/backups/create', { method: 'POST' }),
  lan: () => api('/api/lan'),
  lanSet: body => api('/api/lan', { method: 'POST', body }),
  seed: () => api('/api/seed', { method: 'POST' }),
};

export async function load() {
  const st = await API.state();
  Object.assign(S, { items: st.items, settings: st.settings, activity: st.activity, version: st.version, dataDir: st.dataDir, seeding: st.seeding });
  window.__sound = !!S.settings.sound; window.__vol = (S.settings.soundVol ?? 70) / 100; window.__pack = S.settings.soundPack || 'classic';
  bus.emit('items');
  return st;
}

export function upsert(item) {
  const i = S.allItems.findIndex(x => x.id === item.id);
  if (i >= 0) S.allItems[i] = item; else S.allItems.push(item);
  bus.emit('items', { changed: item.id });
}

// Оптимистичное обновление
export async function patch(id, body) {
  const it = S.items.find(x => x.id === id);
  if (!it) return;
  const snapshot = JSON.parse(JSON.stringify(it));
  if (body.status) it.status = body.status;
  if ('favorite' in body) it.favorite = body.favorite;
  if (body.user) Object.assign(it.user, body.user);
  bus.emit('items', { changed: id });
  try { const r = await API.patch(id, body); upsert(r.item); return r.item; }
  catch (e) { upsert(snapshot); toast('Не удалось сохранить: ' + e.message, { kind: 'err' }); throw e; }
}

export function connectEvents() {
  let es;
  const open = () => {
    es = new EventSource('/api/events');
    es.addEventListener('item', e => { upsert(JSON.parse(e.data)); });
    es.addEventListener('removed', e => { const { id } = JSON.parse(e.data); S.items = S.allItems.filter(i => i.id !== id); bus.emit('items'); });
    es.addEventListener('reload', () => load());
    es.addEventListener('seed', e => bus.emit('seed', JSON.parse(e.data)));
    es.addEventListener('refreshed', e => { const d = JSON.parse(e.data); toast(`Данные обновлены: ${d.count}`); });
    es.onopen = () => { if (!S.online) { S.online = true; bus.emit('online', true); load(); } };
    es.onerror = () => { if (S.online) { S.online = false; bus.emit('online', false); } };
  };
  open();
}

// Фильтрация и сортировка
import { matchesMediaKind, animationKind } from './media-kind.js';

export function filtered(f = S.filter) {
  const q = f.q.trim().toLowerCase();
  let list = S.items.filter(it => {
    if (!matchesMediaKind(it, f.kind)) return false;
    switch (f.status) {
      case 'active': if (it.status === 'done') return false; break;
      case 'all': break;
      case 'favorite': if (!it.favorite) return false; break;
      case 'awaited': if (!isAwaited(it)) return false; break;
      default: if (it.status !== f.status) return false;
    }
    if (f.genre && !(it.meta?.genres || []).includes(f.genre)) return false;
    if (q) {
      const series=lookupSeries(volumeOf(it)?.seriesId);
      const hay = [it.meta?.titleRu, it.meta?.titleOrig, series?.title, series?.catalogName, it.meta?.author, ...(it.meta?.genres || []), ...(it.meta?.directors || []), ...(it.meta?.developers || []), ...(it.meta?.cast || []), it.meta?.year, it.user?.notes].join(' ').toLowerCase();
      if (!q.split(/\s+/).every(w => hay.includes(w)) && !(it.kind==="book"&&Number.isFinite(rankBook({title:title(it),author:it.meta?.author},q)))) return false;
    }
    return true;
  });
  const rt = it => it.meta?.ratings?.imdb || it.meta?.ratings?.kp || (it.meta?.ratings?.metacritic ? it.meta.ratings.metacritic / 10 : null) || (it.meta?.ratings?.steam?.pct ? it.meta.ratings.steam.pct / 10 : 0);
  const S_ = {
    added: (a, b) => b.addedAt.localeCompare(a.addedAt),
    title: (a, b) => title(a).localeCompare(title(b), 'ru'),
    release: (a, b) => (b.meta?.released || '').localeCompare(a.meta?.released || ''),
    rating: (a, b) => rt(b) - rt(a),
    mine: (a, b) => (b.user?.rating?.overall ?? -1) - (a.user?.rating?.overall ?? -1),
    progress: (a, b) => (b.user?.progress || b.user?.watched?.length || 0) - (a.user?.progress || a.user?.watched?.length || 0),
    updated: (a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''),
  }[f.sort] || ((a, b) => 0);
  list.sort(S_);
  return list;
}

export function counts() {
  const c = { all: 0, movie: 0, series: 0, book: 0, game: 0, cartoon: 0, anime: 0, planned: 0, progress: 0, done: 0, dropped: 0, favorite: 0, awaited: 0, active: 0 };
  for (const it of S.items) {
    if (matchesMediaKind(it, S.filter.kind)) {
      c[it.status]++; if (it.favorite) c.favorite++; if (isAwaited(it)) c.awaited++; if (it.status !== 'done') c.active++; c.all++;
    }
    c[it.kind]++;
    const animation = animationKind(it);
    if (animation) c[animation]++;
  }
  c.total = S.items.length;
  return c;
}
