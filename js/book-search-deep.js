// Orbita download-first search. No history, ratings or profile are sent to providers.
import {titleKey} from './verified-fantasy.js';

const classics=[
 ['Анна Каренина','Лев Толстой','Anna Karenina','Leo Tolstoy'],
 ['Война и мир','Лев Толстой','War and Peace','Leo Tolstoy'],
 ['Преступление и наказание','Фёдор Достоевский','Crime and Punishment','Fyodor Dostoyevsky','Fyodor Dostoevsky'],
 ['Белые ночи','Фёдор Достоевский','White Nights','Fyodor Dostoyevsky','Fyodor Dostoevsky'],
 ['Маленькие женщины','Луиза Мэй Олкотт','Little Women','Louisa May Alcott'],
 ['Гордость и предубеждение','Джейн Остин','Pride and Prejudice','Jane Austen'],
 ['Грозовой перевал','Эмили Бронте','Wuthering Heights','Emily Brontë'],
 ['Три мушкетёра','Александр Дюма','Les Trois Mousquetaires','Alexandre Dumas'],
 ['Капитанская дочка','Александр Пушкин',"The Captain's Daughter",'Alexander Pushkin'],
 ['Фортуна Найджела','Вальтер Скотт','The Fortunes of Nigel','Walter Scott'],
 ['Гарри Поттер и философский камень','Дж. К. Роулинг','Harry Potter and the Philosopher’s Stone','J. K. Rowling','JK Rowling'],
];
const publisherReference=[
 {title:'Академия проклятий. Урок четвёртый: Как развести нечисть на деньги',author:'Елена Звёздная',
  series:'Академия проклятий',volume:4,genre:'Фэнтези',provider:'Эксмо',language:'ru',isbn:['9785699792313'],
  access:'catalog',link:'https://eksmo.ru/book/akademiya-proklyatiy-urok-chetvertyy-kak-razvesti-nechist-na-dengi-ITD598100/'},
 {title:'Harry Potter and the Philosopher’s Stone',author:'J. K. Rowling',series:'Harry Potter',volume:1,
  aliases:['Гарри Поттер и философский камень'],authorAliases:['Дж. К. Роулинг'],genre:'Фэнтези',
  provider:'Pottermore Publishing',language:'en',isbn:['9781781100219'],access:'catalog',
  link:'https://www.pottermorepublishing.com/publications/9781781100219-1-harry-potter-and-the-philosophers-stone/'},
 {title:'The Fortunes of Nigel',author:'Walter Scott',aliases:['Фортуна Найджела','Приключения Найджела'],
  authorAliases:['Вальтер Скотт'],language:'en',format:'EPUB',provider:'Project Gutenberg',access:'library',
  link:'https://www.gutenberg.org/ebooks/5950',note:'На сайте есть EPUB; файл здесь не проверен.'},
];
const isbnDigits=s=>String(s||'').replace(/[^0-9X]/gi,'').toUpperCase();
export function cleanISBN(input){
 const x=isbnDigits(input);
 if(/^\d{9}[\dX]$/.test(x) && [...x].reduce((s,c,i)=>s+(c==='X'?10:+c)*(10-i),0)%11===0)
  return finishISBN('978'+x.slice(0,9));
 return /^97[89]\d{10}$/.test(x)&&finishISBN(x.slice(0,12))===x?x:null;
}
function finishISBN(t){return t+(10-[...t].reduce((s,c,i)=>s+Number(c)*(i%2?3:1),0)%10)%10;}
const lat=s=>titleKey(s).normalize('NFD').replace(/\p{M}/gu,'').replace(/[а-я]/g,c=>({
 а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ж:'zh',з:'z',и:'i',й:'i',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'
})[c]);
const words=s=>s.split(' ').filter(Boolean);
const normLatin=s=>lat(s).replace(/([a-z])\1+/g,'$1').replace(/(?:ii|iy|yy)\b/g,'i');
const notCore=new Set(['номер','том','тома','урок','книга','часть','volume','vol','book','и','the','and','a','of','in','on','on','с','в','на']);
const volumeNames=['первый','второй','третий','четвертый','пятый','шестой','седьмой','восьмой','девятый','десятый'];
function numerals(s){
 return titleKey(s).replace(/(том|урок|книга|часть|volume|vol|book) (первый|второй|третий|четвертый|пятый|шестой|седьмой|восьмой|девятый|десятый|x|ix|viii|vii|vi|v|iv|iii|ii|i)(?= |$)/gu,(_,k,n)=>{
  const numbers=['i','ii','iii','iv','v','vi','vii','viii','ix','x'];
  return k+' '+((/^[ivx]+$/.test(n)?numbers:volumeNames).indexOf(n)+1);
 });
}
const allowedLang=new Set(['ru','en','pl','fr','de','es','uk','it','be','pt','ja','zh','cs','nl','sv','fi','no','tr','ar','la','hu','ro','da','el']);
const aliasesLang={'русский':'ru','английский':'en','польский':'pl','французский':'fr',rus:'ru',eng:'en',pol:'pl',fre:'fr',fra:'fr',ger:'de',deu:'de',spa:'es',ita:'it',ukr:'uk',bel:'be',por:'pt'};
function lang(x){const k=String(x||'').toLowerCase().split(/[-_]/,1)[0];return aliasesLang[k]|| (allowedLang.has(k)?k:null);}
export const languageName={ru:'русский',en:'английский',pl:'польский',fr:'французский',de:'немецкий',es:'испанский',uk:'украинский',it:'итальянский',be:'белорусский'};
const str=(x,n=200)=>typeof x==='string'?x.normalize().trim().slice(0,n):'';
const pts=(x,n=10)=>Array.isArray(x)?x.slice(0,n):[];
export function parseQuery(text, preferred='any'){
 const raw=str(text,120).replace(/[\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim();
 const maybeISBN=/^(?:isbn(?:-1[03])?\s*[:=]?\s*)?[\d][\d Xx-]{8,23}$/i.test(raw);
 const isbn=maybeISBN?cleanISBN(raw.replace(/^isbn(?:-1[03])?/i,'')):null;
 const pair=raw.match(/^(.+?)\s*(?:\s+[-—–]\s+|,\s*|\s+by\s+|\s+автор\s*:\s*)(.+)$/iu);
 const title=pair?.[1]||raw, author=pair?.[2]||'';
 const qtitle=numerals(title), volume=qtitle.match(/(?:^| )(\d{1,2})$/)?.[1];
 const core=words(qtitle).filter(w=>!notCore.has(w)&&!/^\d{1,2}$/.test(w));
 // Searches are sensitive to exact book identity. Keep both user text and verified bilingual alias.
 const type=classics.find(b=>b.some((entry,i)=>i%2===0&&i<3&&numerals(entry)===qtitle));
 const language=lang(preferred);
 return {raw,title,author,isbn,invalidISBN:maybeISBN&&!isbn,qtitle,core,volume:volume&&+volume>0?+volume:null,language,type};
}
function distanceWithin(x,y,n){
 if(Math.abs(x.length-y.length)>n)return false;
 let prev=Array.from({length:y.length+1},(_,i)=>i), prev2=prev;
 for(let i=1;i<=x.length;i++){
  const row=[i];for(let j=1;j<=y.length;j++){
   row[j]=Math.min(row[j-1]+1,prev[j]+1,prev[j-1]+(x[i-1]!==y[j-1]));
   if(i>1&&j>1&&x[i-1]===y[j-2]&&x[i-2]===y[j-1]) row[j]=Math.min(row[j],prev2[j-2]+1);
  }
  prev2=prev;prev=row;
 }
 return prev[y.length]<=n;
}
function token(w,c,fuzzy){
 if(w===c)return 0;
 if(w.length>=3&&!/\d/.test(w+c)&&c.startsWith(w))return 1;
 const x=normLatin(w),y=normLatin(c);
 if(x===y)return 1;
 return fuzzy&&!/\d/.test(x+y)&&Math.min(x.length,y.length)>=4&&distanceWithin(x,y,Math.min(x.length,y.length)>=8?2:1)?2:Infinity;
}
const authorWords=s=>words(normLatin(s)).filter(Boolean);
function personMatch(wanted,have){
 const w=authorWords(wanted),h=authorWords(have);
 if(!w.length||!h.length)return false;
 return w.every(x=>h.includes(x));
}
function identity(b,q){
 if(!q.isbn&&q.author&&!personMatch(q.author,b.author)&&!pts(b.authorAliases).some(x=>personMatch(q.author,x)))return Infinity;
 if(q.isbn)return pts(b.isbn,30).some(n=>cleanISBN(n)===q.isbn)?0:Infinity;
 const titles=[b.title,...pts(b.aliases),str(b.originalTitle),str(b.series)].filter(Boolean).map(numerals);
 const vol=b.volume||titles.map(s=>s.match(/(?:том|урок|книга|часть|volume|book) (\d{1,2})(?: |$)/)?.[1]).find(Boolean);
 if(q.volume&&Number(vol)!==q.volume&&!titles.some(x=>x===q.qtitle))return Infinity;
 if(titles.includes(q.qtitle))return 0;
 if(q.volume&&Number(vol)===q.volume&&titles.includes(q.core.join(' ')))return 1;
 const name=[b.author,...pts(b.authorAliases)].filter(Boolean).map(numerals);
 if(!q.author&&name.includes(q.qtitle))return 2;
 const terms=q.core;
 if(!terms.length)return Infinity;
 const scopes=q.author?titles:[...titles,...name,titles.join(' ')+' '+name.join(' ')];
 let best=Infinity;
 for(const scope of scopes){
  const pool=words(scope).filter(w=>!notCore.has(w));
  const scores=terms.map(t=>Math.min(...pool.map(w=>token(t,w,true))));
  if(scores.some(x=>!Number.isFinite(x)))continue;
  const miss=scores.filter(n=>n===2).length;
  if(miss>Math.max(1,Math.floor(terms.length/2)))continue;
  best=Math.min(best,miss?5+miss:3+scores.reduce((a,b)=>a+b,0)/10);
 }
 return best;
}
const languages=b=>new Set([lang(b.language),...pts(b.languages,25).map(lang)].filter(Boolean));
const ids=b=>pts(b.isbn,30).map(cleanISBN).filter(Boolean);
function expand(b){
 const found=classics.find(c=>[c[0],c[2]].some(x=>normLatin(x)===normLatin(b.title))&&[c[1],...c.slice(3)].some(a=>normLatin(a)===normLatin(b.author)));
 return found?{...b,aliases:[...pts(b.aliases),found[0],found[2]],authorAliases:[...pts(b.authorAliases),found[1],...found.slice(3)]}:b;
}
function order(hit,q){
 const set=languages(hit.b);const weight={file:-25,library:-13,online:-4,reference:-1,catalog:0};
 return hit.r*15+(weight[hit.b.access]||0)+(q.language?(set.has(q.language)?0:12):set.has('ru')?0:set.size?3:6);
}
export function rankEditions(list,q,{downloadsOnly=false,imagesOnly=false,coverFor=()=>true}={}){
 const dedup=[];
 const ordered=list.filter(b=>str(b.title)&&str(b.author)).map(expand).map(b=>({b,r:identity(b,q)}))
  .filter(({b,r})=>Number.isFinite(r)&&(!downloadsOnly||['file','library'].includes(b.access))&&(!imagesOnly||coverFor(b))&&(!q.language||languages(b).has(q.language)||!languages(b).size&&!downloadsOnly))
  .sort((a,b)=>order(a,q)-order(b,q));
 for(const {b} of ordered){
  const sameTitle=c=>numerals(c.title)===numerals(b.title)||pts(c.aliases).some(t=>numerals(t)===numerals(b.title))||pts(b.aliases).some(t=>numerals(t)===numerals(c.title));
  const existing=dedup.find(c=>{
   if(b.editionKey&&c.editionKey&&b.editionKey===c.editionKey)return true;
   const a=ids(c),z=ids(b);
   if(a.length&&z.length)return a.some(n=>z.includes(n));
   if(!sameTitle(c))return false;
   if(normLatin(c.author)!==normLatin(b.author)&&!pts(c.authorAliases).some(n=>normLatin(n)===normLatin(b.author)))return false;
   const l=languages(b),m=languages(c);
   if(l.size&&m.size&&![...l].some(n=>m.has(n)))return false;
   if(c.access!==b.access&&c.access&&b.access&&c.access!=='catalog'&&b.access!=='catalog')return false;
   if(c.language!==b.language&&c.language&&b.language)return false;
   if(c.translator&&b.translator&&normLatin(c.translator)!==normLatin(b.translator))return false;
   if(c.editionKey&&b.editionKey&&(c.access==='file'||b.access==='file'||c.provider===b.provider))return false;
   return true;
  });
  if(!existing){dedup.push({...b});if(dedup.length===25)break;}
  else if(!coverFor(existing)&&coverFor(b)&&normLatin(b.title)===normLatin(existing.title)&&b.language===existing.language){
   existing.cover=b.cover;existing.coverLanguage=b.coverLanguage;existing.localCover=b.localCover;
  }
 }
 return dedup;
}

// Download verification is never inferred from a search result or a substring match.
export function knownBooks(catalog,sourceBooks,editionsFor,freeEdition){
 const find=z=>{
  if(!editionsFor||!z.title||!z.author)return [];
  const records=editionsFor(z.title,z.author);
  return Array.isArray(records)?records:records?[records]:[];
 };
 const withLinks=catalog.map(b=>{
  const reading=freeEdition?.(b.title,b.author), supplied=b.access;
  return {...b,language:b.language||(b.localBook||b.localCover||b.series||reading ? /^[а-яё]/i.test(b.title)?'ru':null:null),
   access:reading?'online':'catalog',link:reading?.url||b.publisherUrl||b.source,
   note:reading?.label==='LoveRead'?'Чтение на LoveRead · без загрузки файла.':!reading&&supplied==='paid'?'У издателя платное издание.':!reading&&supplied==='excerpt'?'У издателя только отрывок.':b.note};
 });
 // Reader's sourceBooks contain the actual editions only. language must be declared.
 const download=sourceBooks.flatMap(b=>{
  const choices=find(b), candidates=choices.length?choices:[b];
  return candidates.flatMap(r=>{
   const l=lang(r.language||r.lang||b.language||b.lang);
   if(!l)return [];
   const auto=!!r.hash||!!r.parts?.length&&r.parts.every(p=>p.hash);
   const external=trustedBookLink(r.url);
   if(!auto&&!external)return [];
   return [{...b,language:l,editionKey:r.id||r.editionId||r.url||r.parts?.[0]?.url,
     format:str(r.format||b.format,18)||'TXT',translator:r.translator||b.translator,
     provider:r.provider||b.provider||'Проверенные открытые тексты',access:auto||r.direct?'file':'library',link:external,fileRecord:auto?r:null,note:r.note||null}];
  });
 });
 return [...download,...publisherReference,...withLinks];
}

function providerSignal(parent, timeout){
 const own=new AbortController();
 const stop=()=>own.abort();
 parent?.addEventListener('abort',stop,{once:true});
 if(parent?.aborted)own.abort();
 const alarm=setTimeout(stop,timeout);
 return {signal:own.signal,done(){clearTimeout(alarm);parent?.removeEventListener('abort',stop);}};
}
async function json(url, request, parent, timeout=5200){
 const scoped=providerSignal(parent,timeout);
 try{
  const res=await request(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:scoped.signal,redirect:'error'});
  if(res.status===404&&String(url).startsWith('https://wolnelektury.pl/api/books/'))return null;
  if(!res.ok)throw Error('catalog unavailable');
  return await res.json();
 }finally{scoped.done();}
}
const fields='key,title,author_name,isbn,cover_i,first_publish_year,editions,editions.key,editions.title,editions.language,editions.isbn,editions.cover_i';
const openPath=p=>typeof p==='string'&&/^\/(?:works\/OL[1-9]\d*W|books\/OL[1-9]\d*M)$/.test(p)?'https://openlibrary.org'+p:null;
function openRows(docs,q){
 return pts(docs,20).flatMap(d=>{
  const author=pts(d.author_name,3).map(x=>str(x,160)).filter(Boolean).join(', ');
  const editions=pts(d.editions?.docs,3), candidates=editions.length?editions:[d];
  return candidates.flatMap(e=>{
   const title=str(e.title||d.title), url=openPath(e.key||d.key);
   if(!title||!author||!url)return [];
   const num=Number.isSafeInteger(e.cover_i)&&e.cover_i>0?e.cover_i:null;
   const language=lang(pts(e.language,4)[0]); // edition language only, not a work-wide guess
   const isbn=pts(e.isbn,30).map(cleanISBN).filter(Boolean);
   // Exact ISBN search uses the ISBN attached to this edition, not every number on its work.
   if(q.isbn&&!isbn.includes(q.isbn))return [];
   return [{title,author,language,originalTitle:str(d.title),year:d.first_publish_year||null,
     genre:'',tags:[],isbn,editionKey:e.key,source:url,link:url,access:'catalog',provider:'Open Library',
     cover:num?'https://covers.openlibrary.org/b/id/'+num+'-M.jpg?default=false':null}];
  });
 });
}
async function openLookup(q, request, signal){
 if(q.isbn){
  const url=new URL('https://openlibrary.org/api/books');
  url.search=new URLSearchParams({bibkeys:'ISBN:'+q.isbn,format:'json',jscmd:'data'});
  const data=(await json(url,request,signal))?.['ISBN:'+q.isbn];
  const exact=pts(data?.identifiers?.isbn_13,20).concat(pts(data?.identifiers?.isbn_10,10)).map(cleanISBN);
  const title=str(data?.title),author=pts(data?.authors,3).map(x=>str(x.name,100)).join(', ');
  const target=String(data?.url||'').replace(/^http:/,'https:').match(/^https:\/\/openlibrary\.org(\/books\/OL\d+M)(?:\/[^?#]+)?$/);
  if(!exact.includes(q.isbn)||!title||!author||!target)return [];
  const link='https://openlibrary.org'+target[1], cover=String(data?.cover?.medium||'').replace(/^http:/,'https:');
  return [{title,author,isbn:[q.isbn],source:link,link,access:'catalog',provider:'Open Library',
   editionKey:target[1],year:str(data.publish_date,20),cover:/^https:\/\/covers\.openlibrary\.org\/b\/id\/[1-9]\d*-M\.jpg$/.test(cover)?cover+'?default=false':null}];
 }
 const url=new URL('https://openlibrary.org/search.json');
 // Separate explicit author: AND is imposed by the provider, and reapplied locally.
 const text=q.type?.[2]||q.title;
 const payload={lang:q.language||'ru',limit:'16',fields};
 if(q.author||q.type){payload.title=text;payload.author=q.type&&(!q.author||personMatch(q.author,q.type[1])||q.type.slice(3).some(x=>personMatch(q.author,x)))?q.type[3]:q.author;}
 else payload.q=text;
 url.search=new URLSearchParams(payload);
 return openRows((await json(url,request,signal))?.docs,q);
}
async function appleLookup(q,request,signal){
 if(q.isbn)return [];
 const url=new URL('https://itunes.apple.com/search');
 url.search=new URLSearchParams({term:q.raw,country:'pl',entity:'ebook',limit:'18'});
 return pts((await json(url,request,signal)).results,18).flatMap(d=>{
  const title=str(d.trackName),author=str(d.artistName);
  if(d.kind!=='ebook'||!Number.isSafeInteger(d.trackId)||d.trackId<1||!title||!author)return [];
  const source='https://books.apple.com/pl/book/id'+d.trackId;
  return [{title,author,language:lang(d.language),year:str(d.releaseDate,4),provider:'Apple Books',editionKey:'apple:'+d.trackId,source,link:source,access:'catalog',tags:[],
    cover:str(d.artworkUrl100,400).replace(/\/100x100bb\.jpg$/,'/400x600bb.jpg')}];
 });
}
const polishTitles={'кукла':'lalka','пан тадеуш':'pan-tadeusz','камо грядеши':'quo-vadis'};
function polishSlug(q){
 if(q.isbn||q.invalidISBN||q.language&&q.language!=='pl')return null;
 const x=polishTitles[q.qtitle]||(q.language==='pl'?lat(q.qtitle).replace(/ł/g,'l').replace(/\s+/g,'-'):null);
 return x&&/^[a-z0-9][a-z0-9-]{2,90}$/.test(x)?x:null;
}
// Check one exact title slug in the Polish Digital Library. The book-level API
// explicitly distinguishes previews and provides the complete edition's EPUB link.
// This verifies the publisher's record, not delivery of the file in this browser.
async function wolneLookup(q,request,signal){
 const key=polishSlug(q);
 const base='https://wolnelektury.pl';
 const book=await json(base+'/api/books/'+key+'/',request,signal,4700);
 const authors=pts(book?.authors,3).map(a=>str(a.name,100)).filter(Boolean);
 const epub=base+'/media/book/epub/'+key+'.epub', link=base+'/katalog/lektura/'+key+'/';
 const language=lang(book?.language), title=str(book?.title);
 if(!title||!authors.length||book.preview!==false||book.epub!==epub||book.parent!=null||book.url!==link||!language)return [];
 const isbn=cleanISBN(book.isbn_epub);
 const translator=pts(book.translators,3).map(a=>str(a.name,100)).join(', ');
 const russian=Object.keys(polishTitles).find(t=>polishTitles[t]===key);
 return [{title,author:authors.join(', '), aliases:russian?[russian]:[],language,isbn:isbn?[isbn]:[],
   translator,format:'EPUB',provider:'Wolne Lektury',source:link,link,access:'library',
   editionKey:'wl:'+key,note:'Библиотека помечает как полное издание; EPUB скачивается на её сайте.'}];
}
export async function preciseWiki(q,seeds,request,signal){
 if(q.isbn||q.invalidISBN||q.language&&q.language!=='ru'||!/[а-яё]/i.test(q.title))return [];
 const candidates=rankEditions(seeds,q).filter(b=>[b.title,...pts(b.aliases)].some(s=>numerals(s)===q.qtitle));
 // Require the author from the user's explicit query, or a single exact local title+author.
 const names=[...new Set(candidates.map(b=>titleKey(b.author)))];
 const author=q.author||(names.length===1?candidates[0].author:'');
 if(!author)return [];
 const url=new URL('https://ru.wikisource.org/w/api.php');
 url.search=new URLSearchParams({origin:'*',format:'json',formatversion:'2',action:'query',generator:'search',
  gsrnamespace:'0',gsrlimit:'8',gsrprop:'',gsrsearch:'intitle:"'+q.qtitle+'"',prop:'links',plnamespace:'102',pllimit:'30'});
 const hits=pts((await json(url,request,signal)).query?.pages,8).filter(h=>{
  if(typeof h.title!=='string'||h.title.includes('/'))return false;
  const m=h.title.match(/^(.+?)\s+\(([^()]+)\)$/u);
  return m&&numerals(m[1])===q.qtitle&&personMatch(m[2],author)
   &&pts(h.links,30).some(link=>link.ns===102&&personMatch(author,String(link.title||'').replace(/^Автор:/,'')));
 });
 if(hits.length!==1)return [];
 const link='https://ru.wikisource.org/wiki/'+encodeURIComponent(hits[0].title.replace(/ /g,'_'));
 return [{title:q.title,author,language:'ru',provider:'Викитека',source:link,link,access:'online',
  note:'Проверены название и автор. Экспорт и полнота файла не проверены.'}];
}

const cache=new Map();
export async function deepRemote(q,seeds,signal,onChange,request=fetch){
 if(signal.aborted||q.invalidISBN||q.raw.length<3)return {hits:[],failed:[],count:0};
 const jobs=[['Open Library',()=>openLookup(q,request,signal)]];
 if(!q.isbn)jobs.push(['Apple Books',()=>appleLookup(q,request,signal)]);
 if(!q.isbn&&(!q.language||q.language==='ru')&&/[а-яё]/i.test(q.raw))jobs.push(['RusLit',async()=>{
  const {discoverBooks}=await import('./reader/sources.js');
  return rankEditions(await discoverBooks(request),q);
 }]);
 const wikiEligible=!q.isbn&&(!q.language||q.language==='ru')&&/[а-яё]/i.test(q.title)
  &&(q.author||seeds.some(b=>[b.title,...pts(b.aliases)].some(t=>numerals(t)===q.qtitle)));
 if(wikiEligible)jobs.push(['Викитека',()=>preciseWiki(q,seeds,request,signal)]);
 const pl=polishSlug(q);
 if(pl)jobs.push(['Wolne Lektury',()=>wolneLookup(q,request,signal)]);
 const hits=[],failed=[];
 await Promise.all(jobs.map(async ([name,run])=>{
  const key=name+'|'+q.raw+'|'+q.language;
  try{
   const memo=cache.get(key);
   const rows=memo&&memo.expires>Date.now()?memo.rows:await run();
   if(signal.aborted)return;
   if(!memo||memo.expires<=Date.now()){if(cache.size>=30)cache.delete(cache.keys().next().value);cache.set(key,{rows,expires:Date.now()+90_000});}
   hits.push(...rows);onChange?.(hits);
  }catch{if(!signal.aborted)failed.push(name);}
 }));
 return {hits,failed,count:jobs.length};
}
export function trustedBookLink(raw){
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.port||u.username||u.password)return null;
  const signatures={
   'books.apple.com':/^\/(?:pl\/)?book\/id\d+$/,
   'openlibrary.org':/^\/(?:books\/OL\d+M|works\/OL\d+W)$/,
   'ru.wikisource.org':/^\/wiki\/[^/].{2,500}$/,
   'www.gutenberg.org':/^\/ebooks\/\d+$/,
   'wolnelektury.pl':/^\/(?:katalog\/lektura\/[a-z0-9-]+\/|media\/book\/epub\/[a-z0-9-]+\.epub)$/,
   'www.pottermorepublishing.com':/^\/publications\/[a-z0-9-]+\/$/,
   'eksmo.ru':/^\/(?:book|ebook|series)\/[a-z0-9-]+\/$/i,
   'tolstoy.ru':/^\/creativity\/fiction\/\d+\/$/,
   'www.tolstoy.ru':/^\/creativity\/fiction\/\d+\/$/,
   'loveread.me':/^\/(?:view_global|read_book|book-comments)\.php$/,
   'author.today':/^\/(?:work|reader)\/\d+$/,
  };
  if(u.hostname==='loveread.me'){
   const k=u.pathname==='/book-comments.php'?'book':'id';
   if(!/^[1-9]\d{0,7}$/.test(u.searchParams.get(k)||''))return null;
   const page=u.searchParams.get('p');
   if(page&&(!/^[1-9]\d{0,7}$/.test(page)||u.pathname!=='/read_book.php'))return null;
   u.search=new URLSearchParams({[k]:u.searchParams.get(k),...(page?{p:page}:{})});u.hash='';
  }
  return signatures[u.hostname]?.test(u.pathname)?u.href:null;
 }catch{return null;}
}
export function bookSourceSearch(q){
 if(!q||q.isbn||q.invalidISBN||q.raw.length<3)return [];
 const pg=new URL('https://www.gutenberg.org/ebooks/search/');
 const wikisource=new URL('https://ru.wikisource.org/wiki/Служебная:Поиск');
 const original=q.type?.[2];
 const links=[];
 if(q.language!=='ru'){
  const query=original||q.raw;
  if(/[a-z]/i.test(query)){
   pg.searchParams.set('query',query);
   links.push({label:'Искать EPUB в Project Gutenberg',url:pg.href});
  }
 }
 if(!q.language||q.language==='ru'){
  if(/[а-яё]/i.test(q.title)){
   wikisource.searchParams.set('search',q.raw);
   links.push({label:'Проверить выгрузку в Викитеке',url:wikisource.href});
  }
 }
 return links;
}