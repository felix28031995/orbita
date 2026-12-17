import {searchOpenBooks} from './open-books.js';
import {rankBook} from './book-match.js';
import {titleKey} from './verified-fantasy.js';
import {coverFor} from './book-covers.js';

export function appleBooks(rows) {
 return (Array.isArray(rows)?rows:[]).flatMap(d=>{
   if(d.kind!=='ebook'||!Number.isSafeInteger(d.trackId)||typeof d.trackName!=='string'||typeof d.artistName!=='string')return [];
   const tags=Array.isArray(d.genres)?d.genres:[], genres=tags.join(' ');
   const genre=[[/fantasy|фэнтези/i,'Фэнтези'],[/mystery|детектив/i,'Детектив'],[/science fiction|фантастика/i,'Фантастика'],[/romance|роман/i,'Роман'],[/adventure|приключения/i,'Приключения'],[/historical|историческ/i,'История'],[/classics|классика/i,'Классика']].find(([re])=>re.test(genres))?.[1]||'';
   return [{title:d.trackName.normalize(),author:d.artistName.normalize(),year:String(d.releaseDate||'').slice(0,4),provider:'Apple Books',genre,tags:[],
     source:'https://books.apple.com/book/id'+d.trackId,cover:String(d.artworkUrl100||'').replace(/\/100x100bb\.jpg$/,'/400x600bb.jpg')}];
 });
}
async function searchAppleBooks(q,signal){
 const url=new URL('https://itunes.apple.com/search');
 url.search=new URLSearchParams({country:'us',entity:'ebook',limit:'25',term:q.trim().slice(0,160)});
 const timer=AbortSignal.timeout(7500);
 const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:signal&&AbortSignal.any?AbortSignal.any([signal,timer]):timer});
 if(!response.ok)throw Error('Apple Books');
 return appleBooks((await response.json()).results);
}
export function mergeBooks(local,external,q,imagesOnly){
 const key=b=>titleKey(b.title).replace(/(урок|том|книга) (первый|второй|третий|четвертый|пятый|шестой|седьмой|восьмой|девятый|десятый)(?= |$)/gu,(_,k,n)=>k+' '+('первый второй третий четвертый пятый шестой седьмой восьмой девятый десятый'.split(' ').indexOf(n)+1))+'|'+titleKey(b.author);
 const found=new Map();
 for(const b of [...local,...external]){
   const k=key(b),prev=found.get(k);
   if(!prev||(coverFor(b)&&!coverFor(prev)))found.set(k,prev?{...prev,cover:b.cover,coverLanguage:b.provider||b.coverLanguage}:b);
 }
 const score=b=>(Number.isFinite(rankBook(b,q))?rankBook(b,q):5)+(coverFor(b)?0:0.5);
 return [...found.values()].filter(b=>!imagesOnly||coverFor(b)).sort((a,b)=>score(a)-score(b)).slice(0,24);
}
export async function searchProviders(q,signal,onChange){
 const work=[searchOpenBooks(q,signal),searchAppleBooks(q,signal)];
 const hits=[];let ok=0;
 await Promise.all(work.map(async task=>{
   let rows;try{rows=await task;}catch{return;}
   if(signal.aborted)return;
   hits.push(...rows);ok++;onChange(hits);
 }));
 return ok;
}
