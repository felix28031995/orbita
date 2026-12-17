import {catalog,findCatalogBook} from './book-catalog.js';
import {titleKey} from './verified-fantasy.js';
import {seriesIdFor,seriesProgress,volumeOf} from './book-series.js';
import {findAutoEdition} from './reader/auto-source.js';
import {sourceBooks} from './reader/sources.js';
import {freeEdition} from './free-editions.js';
import {chemistryMatch} from './book-chemistry.js';
export {catalog,findCatalogBook,topics} from './book-catalog.js';

// A storefront, search result or a LoveRead reader URL alone isn't proof of full access.
// These Author.Today works were checked for both free access and completed text
// against the author's series listing and final chapter on 2026-12-17.
const verifiedOnline=new Set([295062,411358,688039,331578,213832].map(id=>'https://author.today/reader/'+id));
const availableBooks=[...catalog,...sourceBooks.filter(b=>!findCatalogBook(b.title,b.author))].flatMap(b=>{
 if(b.supplement||b.access==='excerpt'||b.access==='writing')return [];
 // Онлайн-текст на LoveRead из проверенного списка (не отрывок и не «только платно»).
 const love=freeEdition(b.title,b.author);
 const loveOnline=love?.label==='LoveRead'?[{...b,access:'online',language:'русский',onlineOnly:true,paidElsewhere:b.access==='paid',free:{...love,priority:0}}]:[];
 if(b.access&&!['online','file','free'].includes(b.access))return loveOnline;
 if(verifiedOnline.has(b.freeReading)&&b.freeReading===b.source?.replace('/work/','/reader/')&&b.provider==='Author.Today')
   return [{...b,free:{url:b.freeReading,label:'Author.Today',priority:2}}];
 const file=findAutoEdition(b);
 if(!file||file.language!=='русский')return loveOnline;
 return [{...b,access:'file',language:file.language,fileRecord:file,free:{label:file.provider,priority:1}}];
});

const norm=s=>String(s||'').toLowerCase().trim().replace(/ё/g,'е');
function weight(b){
 const r=b.user?.rating?.overall;
 let w=b.status==='dropped'?-1.3: b.status==='done'?(r==null?.7:(r-5.5)/2.2):b.status==='progress'?.5:.22;
 if(b.status!=='done'&&typeof r==='number')w+=(r-5.5)/2.2;
 if(b.favorite)w+=1.2;
 return w;
}
// Keep the old call signature, but do not grant catalog data or user preferences a bypass.
export function buildBookRecommendations(items,_extra=[],_freeOnly=true,taste={}){
 const genres=new Set((taste?.genres||[]).map(norm)), themes=new Set((taste?.themes||[]).map(norm));
 const books=items.filter(b=>b.kind==='book'), names=b=>b.meta?.titleRu||b.meta?.titleOrig;
 const owned=new Set(books.map(b=>titleKey(volumeOf(b)?.title||findCatalogBook(names(b),b.meta?.author)?.title||names(b))));
 const seriesStates=new Map();
 const rest=availableBooks.filter(b=>{
   if(owned.has(titleKey(b.title)))return false;
   if(!b.series)return true;
   const id=seriesIdFor(b);
   if(!id)return false;
   if(!seriesStates.has(id))seriesStates.set(id,seriesProgress(id,books));
   const next=seriesStates.get(id)?.next;
   return next?.book.volume===b.volume&&next.book.title===b.title&&!next.records.length;
 });
 const words=s=>String(s||'').split(',').map(norm).filter(Boolean);
 const motif=s=>norm(s)==='проклятие'?'проклятия':norm(s);
 const labels=books.map(b=>{
   const known=findCatalogBook(names(b),b.meta?.author);
   const vol=volumeOf(b);
   return {book:known||{title:names(b),series:vol?.series},short:known?.series||vol?.series||known?.title||names(b),title:known?.title||names(b),mood:known?.mood,pace:known?.pace,rating:b.user?.rating?.overall,
     series:known?.series,author:norm(b.meta?.author||known?.author),genre:b.meta?.genres?.[0]||known?.genre,
     tags:[...new Set([...(b.meta?.bookThemes||[]),...(known?.tags||[])].map(motif))],
     dimensions:[...new Set([...(known?.dimensions||[]),...(b.meta?.bookPlaces||[]),...words(b.meta?.bookSetting)])],
     narrative:[...new Set([...(known?.narrative||[]),...words(b.meta?.bookVoice)])],w:weight(b)};
 });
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
     if(signal>.15&&(!strongest||signal>strongest.signal)){
       const clues=[...new Set([...specific,...exactPlace,...voices,...broadOnly])].slice(0,3).map(t=>plainCue[t]||t);
       const why=series&&continuation?'Вы дочитали том '+(c.volume-1)+'. Дальше том '+c.volume+': «'+c.title+'».':
         chem?.strong?'Как в «'+b.short+'» ('+chem.pairs[1]+'): здесь '+chem.pairs[0]+'. Совпадает: '+chem.labels.slice(0,4).join('; ')+'.':
         author?'От автора книги «'+b.title+'»'+(clues.length?' — снова '+clues.join(', '):'')+'.':
         'Как в «'+b.short+'»: '+(clues.length?clues.join(', '):c.genre.toLowerCase())+'.';
       strongest={signal,reason:why,rating:b.rating,reference:b.title};
     }
   }
   const matches=[...new Set([...candidateTags,...(c.narrative||[]),...(c.dimensions||[])].filter(t=>themes.has(norm(t))))];
   if(genres.has(norm(c.genre)))matches.unshift(c.genre);
   let fromTaste=false;
   if(matches.length&&score>=0){
     score+=matches.length*1.25;
     if(!strongest){fromTaste=true;strongest={reason:'По тесту вкуса: '+matches.slice(0,4).join(', ')+'.'};}
   }
   return {...c,score,fromTaste,continuation,reference:strongest?.reference,referenceRating:strongest?.rating,reason:[strongest?.reason,summary(c)].filter(Boolean).join(' ')||(c.tags.length?'Темы: '+c.tags.join(', ')+'.':'Русская классика в оригинале.'),linked:!!strongest};
 }).sort((a,b)=>b.score-a.score||(b.free?.priority||0)-(a.free?.priority||0));
 const eligible=graded.filter(c=>(!(hasProfile||genres.size||themes.size)||(c.linked&&c.score>0))&&c.score>=-.2);
 const next=eligible.filter(c=>c.continuation).slice(0,3);
 const choose=(candidates,limit)=>{
   const authors=new Map();
   return candidates.filter(c=>!c.continuation).filter(c=>{
     const a=norm(c.author), n=authors.get(a)||0;
     if(n>=2)return false;authors.set(a,n+1);return true;
   }).slice(0,limit);
 };
 const rows=[...next.map(c=>({...c,family:'next'})),...choose(eligible,9).map(c=>({...c,family:'similar'}))];
 return {personal:rows.some(c=>c.linked),rows};
}

