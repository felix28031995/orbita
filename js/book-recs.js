import {seriesReferences} from './love-index.js';
import {catalog,findCatalogBook} from './book-catalog.js';
import {titleKey} from './verified-fantasy.js';
import {seriesIdFor,seriesProgress,volumeOf} from './book-series.js';
import {findAutoEdition} from './reader/auto-source.js';
import {sourceBooks} from './reader/sources.js';
import {freeEdition} from './free-editions.js';
import {readingTarget} from './reading-url.js';
import {chemistryOf,chemistryMatch,facetLabels} from './book-chemistry.js';
export {catalog,findCatalogBook,topics} from './book-catalog.js';

// A storefront, search result or a LoveRead reader URL alone isn't proof of full access.
// These Author.Today works were checked for both free access and completed text
// against the author's series listing and final chapter on 2026-12-17.
const verifiedOnline=new Set([295062,411358,688039,331578,213832].map(id=>'https://author.today/reader/'+id));
// Keep the primary edition for the mixed feed. Offer the reviewed alternative
// when the user explicitly selects LoveRead, preserving the URL on add.
const alternateByTitle=new Map(seriesReferences(catalog).filter(b=>b.editionKey==='lr:111114')
  .map(b=>[b.title+'|'+b.author,readingTarget(b.link).startUrl]));
const asLove=(b,entry)=>({...b,fileRecord:undefined,link:entry.url,access:'online',language:'русский',onlineOnly:true,
  paidElsewhere:b.access==='paid',free:{...entry,priority:2}});
const availableBooks=[...catalog,...sourceBooks.filter(b=>!findCatalogBook(b.title,b.author))].flatMap(b=>{
 if(b.supplement||b.access==='excerpt'||b.access==='writing')return [];
 // Онлайн-текст на LoveRead из проверенного списка (не отрывок и не «только платно»).
 const love=freeEdition(b.title,b.author);
 const loveOnline=love?.label==='LoveRead'?[asLove(b,love)]:[];
 if(b.access&&!['online','file','free'].includes(b.access))return loveOnline;
 if(verifiedOnline.has(b.freeReading)&&b.freeReading===b.source?.replace('/work/','/reader/')&&b.provider==='Author.Today')
   return [{...b,loveAlternative:alternateByTitle.get(b.title+'|'+b.author),free:{url:b.freeReading,label:'Author.Today',priority:2}}];
 const file=findAutoEdition(b);
 if(!file||file.language!=='русский')return loveOnline;
 return [{...b,loveAlternative:loveOnline[0]?.free.url,access:'file',language:file.language,fileRecord:file,free:{label:file.provider,priority:1}}];
});

const byLink=new Map();
for(const b of availableBooks)for(const url of [b.loveAlternative,b.free?.url]){
 const target=readingTarget(url);
 if(target)byLink.set(target.id,b);
}
const itemLink=b=>readingTarget(b.user?.readingUrl||b.user?.readingBookmark)?.id;
const knownFor=b=>byLink.get(itemLink(b))||volumeOf(b)||findCatalogBook(b.meta?.titleRu||b.meta?.titleOrig,b.meta?.author);
export const recKey=b=>seriesIdFor(b)||titleKey(b.title)+'|'+titleKey(b.author);
export const focuses={
  bond:'Химия героев', swing:'Эмоциональные качели', dialogue:'Острые диалоги'
};
const focusTags={
  bond:['banter-trust','foes-to-love','distrust-to-bond','rival-power','hurt-attraction','fatal-passion'],
  swing:['fun-danger','hurt-attraction','banter-trust','love-ruin'],
  dialogue:['sharp-banter','salon-wit']
};
const norm=s=>String(s||'').toLowerCase().trim().replace(/ё/g,'е');
function weight(b){
 const r=b.user?.rating?.overall;
 let w=b.status==='dropped'?-1.3: b.status==='done'?(r==null?.7:(r-5.5)/2.2):b.status==='progress'?.5:.22;
 if(b.status!=='done'&&typeof r==='number')w+=(r-5.5)/2.2;
 if(b.favorite)w+=1.2;
 return w;
}
export function buildBookRecommendations(items,_extra=[],_freeOnly=true,taste={},options={}){
 const genres=new Set((taste?.genres||[]).map(norm)), themes=new Set((taste?.themes||[]).map(norm));
 const books=items.filter(b=>b.kind==='book'), names=b=>b.meta?.titleRu||b.meta?.titleOrig;
 const shelf=new Map(books.map(b=>[b,knownFor(b)]));
 const owned=new Set(books.map(b=>titleKey(shelf.get(b)?.title||names(b))));
 const hidden=new Set(options.hidden||[]);
 const focusesOn=Object.keys(focusTags).filter(k=>options[k]);
 const fantasyOnly=options.fantasy??(genres.size===1?genres.has('фэнтези'):
    !genres.size&&!themes.size&&(!books.length||books.some(b=>shelf.get(b)?.series==='Академия проклятий')));
 const seriesStates=new Map();
 const seriesBooks=new Map();
 for(const b of books){
   const id=volumeOf(b)?.seriesId;
   if(!id)continue;
   if(!seriesBooks.has(id))seriesBooks.set(id,[]);
   seriesBooks.get(id).push(b);
 }
 const pool=options.loveOnly?availableBooks.flatMap(b=>b.free.label==='LoveRead'?[b]:
    b.loveAlternative?[asLove(b,{url:b.loveAlternative,label:'LoveRead'})]:[]):availableBooks;
 const rest=pool.filter(b=>{
   if(owned.has(titleKey(b.title))||hidden.has(recKey(b)))return false;
   if(fantasyOnly&&norm(b.genre)!=='фэнтези')return false;
   if(!b.series)return true;
   const id=seriesIdFor(b);
   if(!id)return false;
   if(!seriesStates.has(id))seriesStates.set(id,seriesProgress(id,seriesBooks.get(id)||[]));
   const next=seriesStates.get(id)?.next;
   return next?.book.volume===b.volume&&next.book.title===b.title&&!next.records.length;
 });
 const words=s=>String(s||'').split(',').map(norm).filter(Boolean);
 const motif=s=>norm(s)==='проклятие'?'проклятия':norm(s);
 // The preset is a comparison, never a fake rating or an item on the shelf.
 const academy=findCatalogBook('Академия проклятий');
 const dislikedAcademy=books.some(b=>shelf.get(b)?.series===academy.series&&
    ((b.user?.rating?.overall??10)<6||b.status==='dropped'));
 const defaultSeed=!books.length&&!themes.size&&(!genres.size||fantasyOnly);
 const useSeed=(options.academy??defaultSeed)&&!dislikedAcademy;
 const labels=books.map(b=>{
   const known=shelf.get(b);
   const vol=volumeOf(b);
   return {book:known||{title:names(b),series:vol?.series},short:known?.series||vol?.series||known?.title||names(b),title:known?.title||names(b),mood:known?.mood,pace:known?.pace,rating:b.user?.rating?.overall,
     series:known?.series,author:norm(b.meta?.author||known?.author),genre:b.meta?.genres?.[0]||known?.genre,
     tags:[...new Set([...(b.meta?.bookThemes||[]),...(known?.tags||[])].map(motif))],
     dimensions:[...new Set([...(known?.dimensions||[]),...(b.meta?.bookPlaces||[]),...words(b.meta?.bookSetting)])],
     narrative:[...new Set([...(known?.narrative||[]),...words(b.meta?.bookVoice)])],w:weight(b)};
 });
 // A long series should not count as eight independent favourites.
 const counts=new Map();
 for(const b of labels)if(b.series)counts.set(b.series,(counts.get(b.series)||0)+1);
 for(const b of labels)if(b.series)b.w/=counts.get(b.series);
 if(useSeed)labels.push({preset:true,book:academy,short:academy.series,title:academy.series,
   tags:academy.tags,genre:academy.genre,dimensions:['магическая академия'],
   narrative:academy.narrative,author:norm(academy.author),w:1.15});
 const broad=new Set(['магия','отношения','семья','дружба','ирония','тайна','приключения','взросление','общество','история','путешествия','любовь','юмор']);
 const genericPlaces=new Set(['выдуманный мир','современность','xix век','xx век','xxi век']);
 const specificVoice=new Set(['первое лицо','третье лицо','ирония']);
 const plainCue={'магическая академия':'жизнь в магической академии','первое лицо':'рассказ от первого лица','третье лицо':'рассказ от третьего лица','ирония':'ироничный тон'};
 const summary=book=>book.pitch||(book.plot?book.plot+(book.voice?' '+book.voice:''):book.setting?'Действие происходит здесь: '+book.setting+'.':'');
 const hasProfile=labels.some(b=>b.tags.length||b.dimensions.length||b.narrative.length||b.genre||b.author);
 const graded=rest.map(c=>{
   let score=0,strongest=null;
   const candidateTags=[...new Set(c.tags.map(motif))], continuation=!!(c.series&&c.volume>1);
   for(const b of labels){
     if(b.preset&&c.series===academy.series)continue;
     const shared=candidateTags.filter(t=>b.tags.includes(t));
     const author=!!b.author&&norm(c.author)===b.author, genre=c.genre===b.genre;
     const places=(c.dimensions||[]).filter(t=>b.dimensions.includes(t));
     const voices=(c.narrative||[]).filter(t=>b.narrative.includes(t));
     const series=c.series&&c.series===b.series;
     const mood=c.mood&&c.mood===b.mood,pace=c.pace&&c.pace===b.pace;
     const specific=shared.filter(t=>!broad.has(t)),exactPlace=places.filter(t=>!genericPlaces.has(t));
     const style=voices.filter(t=>!specificVoice.has(t));
     const broadOnly=shared.filter(t=>t!=='магия');
     const chem=series?null:chemistryMatch(c,b.book);
     const relevant=chem?.strong||series||author||exactPlace.length||specific.length>=2||
       (specific.length&&(genre||style.length))||
       (genre&&((broadOnly.length&&mood&&pace)||(style.length&&broadOnly.length)));
     if(!relevant)continue;
     const strength=(mood ? .65:0)+(pace ? .4:0)+(series?4:0)+(author?3:0)+(genre?1:0)+specific.length*1.5+(shared.length-specific.length)*.4+exactPlace.length*1.1+voices.length*.7+(chem?.score||0);
     const signal=b.w*strength;
     score+=signal;
     if(signal>0&&(!strongest||signal>strongest.signal)){
       const clues=[...new Set([...specific,...exactPlace,...voices,...broadOnly])].slice(0,3).map(t=>plainCue[t]||t);
       const why=series&&continuation?'Вы дочитали том '+(c.volume-1)+'. Дальше том '+c.volume+': «'+c.title+'».':
         chem?.strong?'Похоже на «'+b.short+'». Здесь в центре — '+chem.pairs[0]+'. '+chem.labels.slice(0,3).map((t,i)=>i?t:t[0].toUpperCase()+t.slice(1)).join(' · ')+'.':
         author?'От автора книги «'+b.title+'»'+(clues.length?' — снова '+clues.join(', '):'')+'.':
         'Похоже на «'+b.short+'». Совпадает '+(clues.length?clues.join(', '):c.genre.toLowerCase())+'.';
       strongest={signal,reason:why,rating:b.rating,reference:b.title};
     }
   }
   const matches=[...new Set([...candidateTags,...(c.narrative||[]),...(c.dimensions||[])].filter(t=>themes.has(norm(t))))];
   if(genres.has(norm(c.genre)))matches.unshift(c.genre);
   const facets=chemistryOf(c)?.facets||[];
   const cues=focusesOn.flatMap(k=>focusTags[k].filter(f=>facets.includes(f)).slice(0,1));
   const hits=[...new Set(cues)].map(f=>facetLabels[f]);
   if(hits.length&&score>=0){
     score+=cues.length*5+hits.length;
     if(!strongest)strongest={reason:'По вашему выбору — '+hits.join(', ')+'.'};
   }
   let fromTaste=false;
   if(matches.length&&score>=0){
     score+=matches.length*1.25;
     if(!strongest){fromTaste=true;strongest={reason:'По тесту вкуса: '+matches.slice(0,4).join(', ')+'.'};}
   }
   if(continuation&&strongest)strongest.reason='Следующий том серии «'+c.series+'» после тома '+(c.volume-1)+'.';
   return {...c,score,hits,fromTaste,continuation,reference:strongest?.reference,referenceRating:strongest?.rating,reason:[strongest?.reason,summary(c)].filter(Boolean).join(' ')||(c.tags.length?'Темы: '+c.tags.join(', ')+'.':'Русская классика в оригинале.'),linked:!!strongest};
 }).sort((a,b)=>b.score-a.score||(b.free?.priority||0)-(a.free?.priority||0));
 const eligible=graded.filter(c=>c.score>0&&c.linked||c.score===0&&
   (!(hasProfile||genres.size||themes.size)||fantasyOnly||options.loveOnly));
 const next=eligible.filter(c=>c.continuation);
 // Penalise repeated authors and near-identical plots within the visible list.

 const choose=(candidates,limit)=>{
   const picked=[],pending=candidates.filter(c=>!c.continuation);
   while(pending.length&&picked.length<limit){
     let best=0,top=-Infinity;
     pending.forEach((c,i)=>{
       const repeats=picked.filter(p=>p.author===c.author).length;
       const overlap=picked.reduce((max,p)=>Math.max(max,c.tags.filter(t=>p.tags.includes(t)).length/
         Math.max(1,new Set([...p.tags,...c.tags]).size)),0);
       const value=c.score/(1+.55*repeats)-repeats*.8-overlap*1.6;
       if(value>top){top=value;best=i;}
     });
     picked.push(pending.splice(best,1)[0]);
   }
   return picked;
 };
 const rows=[...next.map(c=>({...c,family:'next'})),
   ...choose(eligible,options.limit||9).map(c=>({...c,family:'similar'}))];
 return {personal:rows.some(c=>c.linked),rows,more:eligible.length>rows.length,
   academy:useSeed,dislikedAcademy,fantasy:fantasyOnly};
}
