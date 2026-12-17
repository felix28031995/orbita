// Public, full works published by the rightsholder. No trailer, recommendation,
// or free-trial URL can enter this list via imported library metadata.
// The year disambiguates manual entries (notably Znachor).
// Verified official embeds only. Mosfilm’s public page uses this exact RUTUBE
// iframe; it played in a real browser (01:32:24), 2026-12-17.
// https://mosfilm.ru/cinema/films/ivan-vasilevich-menyaet-professiyu/
const full = [
  {kind:'movie', imdb:['tt0070233'], titles:['Иван Васильевич меняет профессию','Ivan Vasilievich: Back to the Future','Ivan Vasilievich Changes Professions','Ivan Vasilyevich Changes Occupation'], years:[1973],
    label:'Мосфильм', language:'ru', video:'TQ8onQu5QKY', rutube:'de108b940b59e5e9d361077328ca9201'},
  {kind:'movie', imdb:['tt0084953'], titles:['Знахарь','Znachor','The Quack'], years:[1981,1982],
    label:'Ninateka', language:'pl', url:'https://ninateka.pl/movies,1/znachor--jerzy-hoffman,11103'},
  {kind:'movie', imdb:['tt1254207'], titles:['Big Buck Bunny','Большой Бак Банни','Большой кролик Бак'], years:[2008],
    label:'Blender · YouTube', language:'silent', video:'YE7VzlLtp-4'},
  {kind:'movie', imdb:['tt1727587'], titles:['Sintel','Синтел'], years:[2010],
    label:'Blender · YouTube', language:'en', video:'eRsGyueVLvQ'},
  {kind:'series', imdb:['tt0146370'], titles:['Bolek i Lolek','Болек и Лёлек','Болек и Лелек'], years:[1963],
    label:'Studio Filmów Rysunkowych', language:'silent', episodes:{'1x1':'-Yu2uXHvce4'}},
  {kind:'series', imdb:['tt1884856','tt13056038'], titles:['Маша и Медведь','Masha i Medved','Masha and the Bear','Masza i Niedźwiedź'], years:[2007,2009],
    label:'Маша и Медведь', language:'ru', episodes:{'1x1':'1V3ZY_TXKwU','1x2':'o6wdh1KZeW0'}},
  {kind:'series', imdb:['tt1884856','tt13056038'], titles:['Маша и Медведь','Masha i Medved','Masha and the Bear','Masza i Niedźwiedź'], years:[2007,2009],
    label:'Masza i Niedźwiedź', language:'pl', episodes:{'1x1':'Qu43LckTOEs'}}
];

const embeds = new Set(full.flatMap(row=>row.rutube?[row.rutube]:[]));

export function fullEmbedUrl(id,minute) {
  if(!embeds.has(id))return '';
  const src=new URL('https://rutube.ru/play/embed/'+id+'/');
  src.searchParams.set('autoplay','false');
  if(Number.isSafeInteger(minute) && minute>0 && minute<=99999)src.searchParams.set('t',String(minute*60));
  return src.href;
}

export function safeUrl(raw) {
  if(typeof raw!=='string' || raw.length>2048)return '';
  try {
    const u=new URL(raw.trim());
    return u.protocol==='https:' && !u.username && !u.password ? u.href : '';
  } catch { return ''; }
}

export function resumeLink(url,minute) {
  const clean=safeUrl(url);
  if(!clean)return '';
  const u=new URL(clean);
  const id = u.hostname==='youtu.be' ? u.pathname.slice(1) :
    ['www.youtube.com','youtube.com','m.youtube.com'].includes(u.hostname) && u.pathname==='/watch' ? u.searchParams.get('v') : '';
  if(!/^[a-zA-Z0-9_-]{11}$/.test(id || ''))return clean;
  return 'https://www.youtube.com/watch?v='+id+(minute>0?'&t='+minute*60+'s':'');
}

export function directSources(it,s,e) {
  const matches = row => row.kind===it.kind && (it.ids?.imdb ? row.imdb.includes(it.ids.imdb) :
    row.years.includes(Number(it.meta?.year)) && [it.meta?.titleOrig,it.meta?.titleRu].some(t=>
      typeof t==='string' && row.titles.some(title=>title.toLowerCase()===t.trim().toLowerCase())));
  return full.filter(matches).flatMap(row=>{
    const video=row.video || row.episodes?.[s+'x'+e];
    const url=row.url || (video ? 'https://www.youtube.com/watch?v='+video : '');
    return url ? [{label:row.label,language:row.language,url,embed:embeds.has(row.rutube)?row.rutube:null}] : [];
  });
}

// JustWatch via TMDB lists providers, not episode-level deep links.
// https://developer.themoviedb.org/reference/tv-season-watch-providers
// https://developer.themoviedb.org/reference/movie-watch-providers
export function plOffers(data) {
  const pl=data?.results?.PL;
  const link=safeUrl(pl?.link);
  if(!link || new URL(link).hostname!=='www.themoviedb.org')return [];
  const found=new Map();
  for(const type of ['free','ads'])for(const p of Array.isArray(pl[type]) ? pl[type] : []){
    const name=typeof p?.provider_name==='string' && p.provider_name.trim();
    if(name && !found.has(name))found.set(name,{name,type,link});
  }
  return [...found.values()];
}

const recent = new Map();
export async function lookupOffers(it,s,key,send=fetch) {
  const tv=it.kind==='series';
  if(!key || (!tv && it.kind!=='movie') || (tv && !(Number.isSafeInteger(s)&&s>0)))return [];
  const type=tv?'tv':'movie';
  const get=async path=>{
    const u=new URL('https://api.themoviedb.org/3'+path), headers={};
    if(key.length>40)headers.Authorization='Bearer '+key;
    else u.searchParams.set('api_key',key);
    const res=await send(u.href,{headers,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(7000)});
    if(!res.ok)throw new Error('Проверка каталога недоступна');
    return res.json();
  };
  let id=Number(it.ids?.tmdb);
  const imdb=it.ids?.imdb;
  if((!Number.isSafeInteger(id)||id<1) && /^tt\d+$/.test(imdb)){
    const match=await get('/find/'+imdb+'?external_source=imdb_id');
    id=match[type+'_results']?.[0]?.id;
  }
  if(!Number.isSafeInteger(id)||id<1)return [];
  const path='/'+type+'/'+id+(tv?'/season/'+s:'')+'/watch/providers';
  const hit=recent.get(path);
  if(hit && Date.now()-hit.time<600000)return hit.rows;
  const rows=plOffers(await get(path)).filter(r=>new RegExp('^/'+type+'/'+id+'(?:[-/]|$)').test(new URL(r.link).pathname));
  if(recent.size>100)recent.clear();
  recent.set(path,{time:Date.now(),rows});
  return rows;
}
