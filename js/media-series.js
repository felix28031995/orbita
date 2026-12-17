// IDs refer to the specific releases, not titles. The lists are bounded selections,
// not a claim that every spin-off/remake/edition or a free copy is available.
import { animationKind } from './media-kind.js';
import { watchState } from './watch-model.js';
const films=[
 ['lotr','Властелин колец','Кинотрилогия',[
  ['tt0120737','Братство кольца',2001],['tt0167261','Две крепости',2002],['tt0167260','Возвращение короля',2003]]],
 ['matrix','Матрица','Основные фильмы',[
  ['tt0133093','Матрица',1999],['tt0234215','Матрица: Перезагрузка',2003],['tt0242653','Матрица: Революция',2003],['tt10838180','Матрица: Воскрешение',2021]]],
 ['dragon','Как приручить дракона','Мультфильмы · трилогия',[
  ['tt0892769','Как приручить дракона',2010],['tt1646971','Как приручить дракона 2',2014],['tt2386490','Как приручить дракона 3',2019]],'cartoon'],
 ['evangelion','Rebuild of Evangelion','Аниме · полнометражные фильмы',[
  ['tt0923811','Евангелион 1.0',2007],['tt0860906','Евангелион 2.0',2009],['tt0860907','Евангелион 3.0',2012],['tt2458948','Евангелион 3.0+1.0',2021]],'anime']
];
const games=[
 ['witcher','Ведьмак','Игры · основная трилогия',[
   ['20900','Ведьмак',2007],['20920','Ведьмак 2: Убийцы королей',2011],['292030','Ведьмак 3: Дикая Охота',2015]]],
 ['portal','Portal','Основные игры',[
   ['400','Portal',2007],['620','Portal 2',2011]]]
];
const known=new Map();
for(const [kind,catalog] of [['movie',films],['game',games]]){
  const source=kind==='movie'?'imdb':'steam';
  for(const [key,name,label,list,animation] of catalog){
    const entries=list.map(([id,title,year])=>({source,kind,id,title,year,animation,owner:source+':'+id}));
    const group={key:'msg_'+key,name,label,kind,entries};
    for(const entry of entries)known.set(entry.owner,group);
  }
}
function ownerOf(kind,id){
  if(kind==='movie'&&/^tt\d{7,10}$/.test(id))return 'imdb:'+id;
  if(kind==='game'&&/^[1-9]\d{0,9}$/.test(id))return 'steam:'+id;
  return null;
}
export function catalogOwner(it){return ownerOf(it.kind,it.kind==='movie'?it.ids?.imdb:it.ids?.steam);}
const number=n=>Number.isSafeInteger(n)&&n>0;
const qid=q=>/^Q[1-9]\d*$/.test(q);
const nameOf=s=>typeof s==='string'?s.trim().slice(0,160):'';
const live=c=>c?.rank!=='deprecated'&&c?.mainsnak?.datavalue?.value!=null;
const value=c=>c.mainsnak.datavalue.value;

// Only an unambiguous series claim with its own ordinal qualifies. A label hit
// or a genre alone never establishes membership; games may have fuzzy WD hits.
export function certifiedPart(kind,externalId,wd,tmdb){
  const owner=ownerOf(kind,externalId);
  if(!owner||known.has(owner))return null;
  const collection=tmdb?.collection;
  if(kind==='movie'&&number(tmdb?.id)&&number(collection?.id)&&nameOf(collection.name))
    return {source:'tmdb',owner,id:collection.id,name:nameOf(collection.name),record:tmdb.id};
  const claims=wd?.claims;
  const ids=claims?.[kind==='movie'?'P345':'P1733'];
  const series=Array.isArray(claims?.P179)?claims.P179.filter(live):[];
  if(!qid(wd?.id)||!Array.isArray(ids)||!ids.some(c=>live(c)&&value(c)===String(externalId))||series.length!==1)return null;
  const id=value(series[0])?.id,ordinal=series[0].qualifiers?.P1545;
  if(!qid(id)||!Array.isArray(ordinal)||ordinal.length!==1)return null;
  const n=ordinal[0]?.datavalue?.value;
  if(!/^[1-9]\d{0,4}$/.test(n))return null;
  return {source:'wikidata',id,owner,part:+n,record:wd.id};
}
export function namedPart(part,labels){
  if(!part)return null;
  if(part.source==='tmdb')return part;
  const name=nameOf(labels?.[part.id]);
  return name?{...part,name}:null;
}
function membership(it){
  const owner=catalogOwner(it);
  if(!owner)return null;
  const preset=known.get(owner);
  if(preset)return preset;
  const f=it.meta?.franchise;
  if(!f||f.owner!==owner||!nameOf(f.name))return null;
  const tmdb=f.source==='tmdb'&&it.kind==='movie'&&number(f.id)&&number(f.record)&&it.ids?.tmdb===f.record;
  const wd=f.source==='wikidata'&&qid(f.id)&&qid(f.record)&&it.ids?.wikidata===f.record&&number(f.part);
  if(!tmdb&&!wd)return null;
  return {key:'msg_'+it.kind+'_'+f.source+'_'+f.id,kind:it.kind,name:nameOf(f.name),label:(it.kind==='movie'?'Фильмы':'Игры')+' · '+(wd?'Wikidata':'TMDB'),source:f.source};
}
export function gameLinks(id){
  if(!ownerOf('game',id))return [];
  const links=[['Steam','https://store.steampowered.com/app/'+id+'/']];
  const gog={'20900':'the_witcher','20920':'the_witcher_2','292030':'the_witcher_3_wild_hunt'}[id];
  if(gog)links.push(['GOG','https://www.gog.com/en/game/'+gog]);
  if(String(id)==='292030')links.push(['PlayStation','https://www.playstation.com/en-pl/games/the-witcher-3-wild-hunt/']);
  return links;
}

export function fraction(it){
  if(!it)return 0;
  if(it.status==='done')return 1;
  return it.kind==='game'?Math.min(1,Math.max(0,Number(it.user?.progress)||0)/100):watchState(it).ratio;
}
function makeGroup(def,items){
  const byId=new Map(items.map(it=>[catalogOwner(it),it]));
  if(new Set(items.map(animationKind)).size>1||byId.size!==items.length||(!def.entries&&items.length<2))return null;
  let order='По дате выхода';
  let rows;
  if(def.entries)rows=def.entries.map(entry=>({...entry,item:byId.get(entry.owner)}));
  else{
    rows=items.map(item=>({item,kind:item.kind,owner:catalogOwner(item),title:item.meta.titleRu||item.meta.titleOrig||'Без названия',year:item.meta.year,
      part:item.meta.franchise.part,date:item.meta.released}));
    if(def.source==='wikidata'){
      if(new Set(rows.map(r=>r.part)).size!==rows.length)return null;
      rows.sort((a,b)=>a.part-b.part);
      order='По номеру части · Wikidata';
    }else if(rows.every(r=>/^\d{4}-\d{2}-\d{2}$/.test(r.date))&&new Set(rows.map(r=>r.date)).size===rows.length)
      rows.sort((a,b)=>a.date.localeCompare(b.date));
    else order='На полке · порядок не подтверждён';
  }
  const done=items.filter(it=>it.status==='done').length;
  const active=rows.filter(r=>r.item&&r.item.status!=='done'&&r.item.status!=='dropped');
  const current=active.find(r=>r.item.status==='progress'||fraction(r.item)>0);
  const next=current||(order.startsWith('На полке')?null:active[0]);
  const ratio=items.reduce((sum,it)=>sum+fraction(it),0)/items.length;
  const caption=(def.kind==='movie'?'Просмотрено: ':'Пройдено: ')+done+' из '+items.length+' на полке';
  const display=next?.item||items[0];
  const updatedAt=items.reduce((d,it)=>String(it.updatedAt||it.addedAt||'')>d?String(it.updatedAt||it.addedAt||''):d,'');
  const status=done===items.length?'done':current||done?'progress':display.status;
  return {id:def.key,kind:def.kind,status,addedAt:items[0].addedAt,updatedAt,metaUpdatedAt:updatedAt,
    mediaSeries:{...def,rows,order,next,current,done,ratio,caption,owned:items.length},
    meta:{titleRu:def.name,ratings:{},genres:display.meta?.genres||[],animation:animationKind(display)},
    images:display.images,user:{rating:null}};
}
// All data stays on original items. No series ID is persisted, rated or sent for mutation.
export function mediaIndex(pool){
  const groups=new Map(),byItem=new Map(),byGroup=new Map(),realIds=new Set(pool.map(it=>it.id));
  for(const it of pool){
    const def=membership(it);
    if(!def)continue;
    if(!groups.has(def.key))groups.set(def.key,{def,items:[]});
    groups.get(def.key).items.push(it);
  }
  for(const {def,items} of groups.values()){
    const card=makeGroup(def,items);
    if(!card||realIds.has(card.id))continue;
    byGroup.set(def.key,card);
    for(const it of items)byItem.set(it.id,card);
  }
  return {byItem,byGroup};
}
export function groupMedia(list,index){
  const seen=new Set(),out=[];
  for(const it of list){
    const card=index.byItem.get(it.id);
    if(!card){out.push(it);continue;}
    if(!seen.has(card.id)){seen.add(card.id);out.push(card);}
  }
  return out;
}
