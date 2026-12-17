
const genres={'Роман':'romance','Детектив':'detective and mystery fiction','Фэнтези':'fantasy','Фантастика':'science fiction','Приключения':'adventure stories','История':'historical fiction','Классика':'classics'};
const base='https://openlibrary.org';
const cache=new Map();
const normalize=s=>String(s||'').trim().toLowerCase().replace(/ё/g,'е');
const facets=[
 [/friendship/i,'дружба'],[/famil(y|ies)|parent/i,'семья'],[/love|romance|marriage/i,'отношения'],
 [/magic|wizard|witchcraft/i,'магия'],[/detective|mystery|secrecy/i,'тайна'],[/murder|crime|criminal/i,'преступление'],
 [/survival/i,'выживание'],[/revenge/i,'месть'],[/sea stor|seafaring|sailors|pirates/i,'море'],
 [/coming.of.age|bildungsroman/i,'взросление'],[/politics|political/i,'интриги'],[/gothic/i,'готика'],
 [/war fiction|military|wars/i,'война'],[/joke|humor|satire/i,'ирония'],[/ecolog/i,'экология'] ];
export function mapOpenBooks(docs,genre,{requireRussian=true}={}) {
 return (Array.isArray(docs)?docs:[]).flatMap(d=>{
   const edition=d.editions?.docs?.[0];
   const name=edition?.title || d.title, author=(d.author_name||[]).slice(0,2).join(', ');
   const trustedNumber=n=>Number.isSafeInteger(n)&&n>0;
   const candidate=trustedNumber(edition?.cover_i)?edition.cover_i:trustedNumber(d.cover_i)?d.cover_i:null;
   const cover=candidate?'https://covers.openlibrary.org/b/id/'+candidate+'-M.jpg?default=false':null;
   const coverLanguage=!cover?'':edition?.cover_i&&edition.language?.includes('rus')?'Обложка русского издания':!edition?.cover_i?'Обложка одного из изданий':'';
   if(!name||(requireRussian&&!/^[а-яё]/i.test(name.trim()))||!author||!/^\/works\/OL[1-9]\d*W$/.test(d.key))return [];
   const subjects=(d.subject||[]).slice(0,90).join('; ');
   const places=(d.place||[]).filter(s=>typeof s==='string').slice(0,3);
   const morePlaces=places.flatMap(p=>/middle.?earth/i.test(p)?['средиземье','выдуманный мир']:/england|yorkshire|london|cornwall/i.test(p)?['англия']:[]);
   return [{title:name,author,genre,key:d.key,source:base+d.key,
     cover,coverLanguage,year:d.first_publish_year||null,tags:facets.filter(([re])=>re.test(subjects)).map(([,s])=>s),
     setting:places.join(', '),dimensions:[...new Set([...morePlaces,...places.map(normalize)])],plot:'',voice:'',narrative:[]}];
 });
}
export async function fetchBookCandidates(genre) {
 if(!genres[genre])return [];
 if(cache.has(genre))return await cache.get(genre);
 const url=new URL('/search.json',base);
 url.search=new URLSearchParams({q:'subject:"'+genres[genre]+'" language:rus',lang:'ru',limit:'32',fields:'key,title,author_name,subject,place,first_publish_year,cover_i,editions,editions.title,editions.cover_i,editions.language'});
 const work=fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000)})
  .then(async r=>{if(!r.ok)throw Error('Книжный каталог временно не отвечает');return mapOpenBooks((await r.json()).docs,genre);});
 cache.set(genre,work);
 try{return await work;}catch(e){cache.delete(genre);throw e;}
}

export async function searchOpenBooks(title,signal){
 const url=new URL('/search.json',base);
 url.search=new URLSearchParams({q:title.trim().slice(0,160),lang:'ru',limit:'12',fields:'key,title,author_name,subject,place,first_publish_year,cover_i,editions,editions.title,editions.cover_i,editions.language'});
 const hard=AbortSignal.timeout(9000);
 const reqSignal=signal&&typeof AbortSignal.any==='function'?AbortSignal.any([signal,hard]):(signal||hard);
 const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:reqSignal});
 if(!r.ok)throw Error('Книжный каталог временно не отвечает');
 return mapOpenBooks((await r.json()).docs,'',{requireRussian:false});
}
