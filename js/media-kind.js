const anime = /^(?:anime|аниме)$/iu;
const cartoon = /^(?:animation|cartoon|анимация|мультфильм(?:ы)?|мультсериал(?:ы)?)$/iu;
const japanese = /^(?:jp|jpn|japan|япония|日本)$/iu;
export function animationKind(item) {
  if (item.kind !== 'movie' && item.kind !== 'series') return null;
  if(item.meta?.animation==='anime'||item.meta?.animation==='cartoon')return item.meta.animation;
  const { genres, country } = item.meta || {};
  const labels = Array.isArray(genres) ? genres : [];
  if (labels.some(genre => anime.test(String(genre).trim()))) return 'anime';
  if (!labels.some(genre => cartoon.test(String(genre).trim()))) return null;
  const countries = Array.isArray(country) ? country : String(country || '').split(/[,;|]/u);
  return japanese.test(String(countries[0]||'').trim()) ? 'anime' : 'cartoon';
}
export function matchesMediaKind(item, kind) {
  return kind === 'all' || (kind === 'anime' || kind === 'cartoon' ? animationKind(item) === kind : item.kind === kind);
}

export async function popularAnimation(provider, animation, sort, page) {
  const pools=await Promise.all(['movie','series'].map(async kind=>{
    const list=await provider.cinemetaCatalog(kind,'Animation',sort==='top'?'top':'imdbRating');
    return list.filter(m=>/^tt\d+$/.test(m.imdb_id||m.id)&&m.poster&&
      animationKind({kind,meta:{genres:m.genres||m.genre,country:m.country}})===animation)
      .map(m=>({source:'imdb',id:m.imdb_id||m.id,kind,animation,title:m.name,year:parseInt(m.releaseInfo||m.year)||null,poster:m.poster}));
  }));
  const rows=[];
  for(let i=0;pools.some(p=>p[i]);i++)for(const p of pools)if(p[i])rows.push(p[i]);
  return rows.slice(page*40,(page+1)*40);
}
