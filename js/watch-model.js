import { safeUrl } from './watch-sources.js';

const positive = n => Number.isSafeInteger(n) && n > 0 && n <= 99999;
const key = (s,e) => s + 'x' + e;
const episodes = it => Array.isArray(it.meta?.episodeList) ? it.meta.episodeList : [];
const seen = it => new Set(Array.isArray(it.user?.watched) ? it.user.watched : []);
export const screen = it => it.kind === 'movie' || it.kind === 'series';

export function normalizeMark(it, raw) {
  const err = text => { throw Object.assign(new Error(text), {code:400}); };
  if (!screen(it) || !raw || typeof raw !== 'object') err('Неверная закладка');
  const { minute, total, s, e } = raw;
  if (!Number.isSafeInteger(minute) || minute < 0 || minute > 99999) err('Укажите минуту от 0 до 99 999');
  if (total !== 0 && total != null && (!positive(total) || minute > total)) err('Отметка не может быть больше длительности');
  const mark = { minute, total:total || 0 };
  if (it.kind === 'series') {
    if (!positive(s) || !positive(e)) err('Проверьте сезон и серию');
    if (episodes(it).length && !episodes(it).some(x => x.s === s && x.e === e)) err('Такой серии нет в списке');
    Object.assign(mark,{s,e});
  }
  if (raw.url) {
    mark.url = safeUrl(raw.url);
    if (!mark.url) err('Для ссылки нужен адрес https:// без пароля и логина');
  }
  return mark;
}

export function watchState(it) {
  const series = it.kind === 'series', eps = episodes(it), watched = seen(it);
  let mark = null;
  if (it.user?.watch) try { mark = normalizeMark(it,it.user.watch); } catch { /* Older or invalid import */ }
  if (series && mark && watched.has(key(mark.s,mark.e))) mark = null;
  const next = series && (mark || eps.find(x => !watched.has(key(x.s,x.e))));
  const s = next?.s || 1, e = next?.e || 1;
  const rt = eps.find(x => x.s === s && x.e === e)?.rt || it.meta?.runtime;
  const minute = mark?.minute || 0;
  const total = mark?.total || (positive(rt) && rt >= minute ? rt : 0);
  const fraction = total ? minute / total : 0;
  const count = eps.length || (positive(it.meta?.episodes) ? it.meta.episodes : 0);
  const done = eps.length ? eps.filter(x => watched.has(key(x.s,x.e))).length : watched.size;
  const ratio = series ? (count ? Math.min(1,(done+fraction)/count) : fraction) : fraction;
  return {s,e,minute,total,done,count,ratio,fraction,marked:!!mark,url:mark?.url || '',complete:!!eps.length && done===eps.length};
}

export function trackingPatch(it,raw) {
  const watch = normalizeMark(it,raw), user = {watch};
  if (it.kind === 'series') {
    const watched = seen(it);
    if (watched.delete(key(watch.s,watch.e))) user.watched = [...watched];
  }
  const moving = it.status === 'planned';
  return {user, ...(moving && (watch.minute || watch.e) ? {status:'progress'} : {})};
}

export function finishEpisode(it,s,e) {
  normalizeMark(it,{s,e,minute:0});
  const watched=seen(it);
  watched.add(key(s,e));
  // Do not guess the season boundary if an episode guide is present.
  const watch = !episodes(it).length && e < 99999 ? {s,e:e+1,minute:0,total:0} : null;
  return {user:{watched:[...watched],watch}, ...(it.status==='planned'?{status:'progress'}:{})};
}

export function watchedHours(it) {
  const state = watchState(it);
  if(it.kind==='movie')return (it.status==='done' ? state.total || 110 : state.minute)/60;
  const all=episodes(it), completed=seen(it), rt=it.meta?.runtime || 45;
  if(!all.length) return ((it.status==='done' ? state.count || state.done : state.done)*rt+(it.status==='done'?0:state.minute))/60;
  return all.reduce((n,x)=>n+(it.status==='done'||completed.has(key(x.s,x.e))?x.rt||rt:0),it.status==='done'?0:state.minute)/60;
}

export function watchCaption(it) {
  if(!screen(it) || it.status==='done')return '';
  const p=watchState(it);
  const time=p.minute + (p.total ? ' / '+p.total : '') + ' мин';
  if(it.kind==='movie')return p.minute ? time : '';
  if(p.complete)return 'Все серии просмотрены';
  if(!p.marked && (!p.done || !episodes(it).length))return '';
  return 'S'+p.s+' E'+p.e+(p.minute?' · '+time:'')+(p.done?' · '+p.done+(p.count?'/'+p.count:'')+' сер.':'');
}
