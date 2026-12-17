import {catalog} from './book-catalog.js';
import {seriesData} from './book-series-data.js';
import {titleKey} from './verified-fantasy.js';
import {freeEdition} from './free-editions.js';
import {readingTarget,bookBookmark} from './reading-url.js';

const bySeries=new Map(seriesData.map(s=>[s.catalogName,s]));
const byId=new Map(seriesData.map(s=>[s.id,{...s,members:[]}]));
const byTitle=new Map();
const refs=new Map();
const unique=m=>m.length===1?m[0]:null;
for(const b of catalog){
  const s=bySeries.get(b.series);
  if(!s)continue;
  const itemKey=s.id+'-'+(b.volume||titleKey(b.title));
  if(byId.get(s.id).members.some(v=>v.key===itemKey))continue;
  const free=freeEdition(b.title,b.author);
  const rec={...b,seriesId:s.id,key:itemKey,free};
  byId.get(s.id).members.push(rec);
  const alternate=[b.title,...(b.aliases||[])];
  if(s.id==='academy-curses'){
    alternate.push(b.title.replace(/^Академия проклятий\. /i,''));
    if(b.volume===3)alternate.push('Урок третий: Тайны бывают смертельными','Академия проклятий. Урок третий: Тайны бывают смертельными');
  }
  for(const name of new Set(alternate.map(titleKey).filter(Boolean))){
    if(!byTitle.has(name))byTitle.set(name,[]);
    byTitle.get(name).push(rec);
  }
  const link=readingTarget(free?.url)||readingTarget(b.source);
  if(link)refs.set(link.id,rec);
}

export const displaySeriesId=id=>'bsg_'+id;
export const isSeriesDisplayId=id=>typeof id==='string'&&id.startsWith('bsg_')&&byId.has(id.slice(4));
export const seriesIdFor=book=>bySeries.get(book?.series)?.id||null;
export function volumeOf(item){
  if(item?.kind!=='book')return null;
  const meta=item.meta||{}, author=titleKey(meta.author);
  const found=[...new Set([meta.titleRu,meta.titleOrig].flatMap(n=>byTitle.get(titleKey(n))||[]))].filter(b=>!author||titleKey(b.author)===author);
  const linked=refs.get((readingTarget(item.user?.readingUrl)||bookBookmark(item.user))?.id);
  // The exact reader ID also resolves abbreviated titles imported from search.
  if(linked&&(!found.length||found.includes(linked)))return linked;
  return unique(found);
}
export function lookupSeries(id){
  return byId.get(id)||null;
}
export function seriesProgress(id,items){
  const s=lookupSeries(id);
  if(!s)return null;
  const owned=new Map();
  for(const it of items){
    const vol=volumeOf(it);
    if(vol?.seriesId!==id)continue;
    if(!owned.has(vol.key))owned.set(vol.key,[]);
    owned.get(vol.key).push(it);
  }
  const pack=book=>({book,records:owned.get(book.key)||[]});
  const main=s.members.filter(b=>!b.supplement).sort((a,b)=>a.volume-b.volume).map(pack);
  const extras=s.members.filter(b=>b.supplement).map(pack);
  const done=main.filter(v=>v.records.some(r=>r.status==='done')).length;
  return {...s,done,main,extras,owned,next:main.find(v=>!v.records.some(r=>r.status==='done'))||null,known:main.length};
}
// Gate only the batch operation. Individual books are still independent.
export function seriesPreflight(series,files,availability){
 const rows=series.main;
 if(!Number.isSafeInteger(series.total)||series.total<1||series.total!==rows.length||
   rows.some((v,i)=>v.book.volume!==i+1||!v.book.title||!v.book.author)){
   return {ok:false,reason:'Состав или порядок серии не подтверждён.'};
 }
 const missing=[];
 for(const {book,records} of rows){
  if(records.some(r=>files.get(r.id)?.language==='русский'))continue;
  const state=availability(book);
  if(state?.status==='queued'&&state.language==='русский'&&!['paid','writing','excerpt'].includes(book.access))continue;
  const why=book.access==='paid'?(book.free?.label==='LoveRead'?'платно у издателя, на LoveRead только онлайн':'платно'):book.access==='writing'?'не завершён':
   book.access==='excerpt'||state?.reason==='preview'?'отрывок':state?.reason==='online'?'только онлайн':
   state?.reason==='external'?'только на сайте источника':'нет проверенного файла на русском';
  missing.push({volume:book.volume,why});
 }
 if(!missing.length)return {ok:true,reason:''};
 // Коротко: подряд идущие тома с одной причиной склеиваем («тома 4–8: платно»).
 const parts=[];
 for(const m of missing){const last=parts[parts.length-1];if(last&&last.why===m.why&&last.to===m.volume-1)last.to=m.volume;else parts.push({from:m.volume,to:m.volume,why:m.why});}
 return {ok:false,reason:parts.map(p=>(p.from===p.to?'том '+p.from:'тома '+p.from+'–'+p.to)+': '+p.why).join('; ')+'.'};
}
export function seriesCountLabel(s) {
  const num=s.total||s.known;
  const tail=num%100,n=num%10;
  const form=s.unit==='novel'?['роман','романа','романов']:['том','тома','томов'];
  const count=num+' '+form[tail>=11&&tail<=14?2:n===1?0:n>=2&&n<=4?1:2];
  return s.total?count:'Известно: '+count;
}
export function seriesReadLabel(s) {
  return 'Прочитано '+s.done+' из '+(s.total||s.known)+(s.total?'':' известных');
}
export function groupLibrarySeries(list,items,coverFor){
  const seen=new Set();
  return list.flatMap(it=>{
    const vol=volumeOf(it);
    if(!vol)return [it];
    if(seen.has(vol.seriesId))return [];
    seen.add(vol.seriesId);
    const s=seriesProgress(vol.seriesId,items);
    const cover=s.main[0]?.book&&coverFor(s.main[0].book);
    const all=[...s.owned.values()].flat();
    const updatedAt=all.reduce((a,x)=>(x.updatedAt||x.addedAt||'')>a?(x.updatedAt||x.addedAt||''):a,'');
    const status=s.total&&s.done===s.total?'done':s.done||all.some(x=>x.status==='progress')?'progress':'planned';
    return [{id:displaySeriesId(s.id),kind:'book',status,bookSeries:s,addedAt:it.addedAt,updatedAt,metaUpdatedAt:updatedAt,
      meta:{titleRu:s.title,author:s.author,genres:it.meta?.genres||[],ratings:{}},images:cover?{poster:{url:cover,cors:true}}:it.images,user:{rating:null}}];
  });
}

