import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../js/book-catalog.js';
import {looseReferences,seriesReferences,exactLove,hasLove,canLookupLove} from '../js/love-index.js';
import {knownBooks,rankEditions,parseQuery} from '../js/book-search-deep.js';
import {sourceBooks,editionsFor} from '../js/reader/sources.js';
import {freeEdition,lookForLoveRead,googleLoveRead} from '../js/free-editions.js';
import {readingTarget,bookBookmark} from '../js/reading-url.js';
import {findAutoEdition} from '../js/reader/auto-source.js';
import {loveResult,showLoveSearch} from '../js/love-search.js';

const local=knownBooks(catalog,sourceBooks,editionsFor,freeEdition);
const all=[...local.filter(hasLove),...seriesReferences(catalog),...looseReferences];
const lookup=value=>{
 const q=parseQuery(value,'ru');
 return exactLove(rankEditions(all,q),q).map(row=>readingTarget(row.link).id);
};

test('both public hosts map to the same reader and edition, irrespective of tracking fields',()=>{
 for(const [url,label] of [
  ['https://loveread.ec/book-comments.php?book=2377','Онлайн книга Ведьмак. Автор Анджей Сапковский - LoveRead'],
  ['http://www.loveread.me/read_book.php?id=2377&p=55','Книга Ведьмак, страница 55 – Анджей Сапковский - LoveRead'],
  ['loveread.ec/contents.php?id=2377','Оглавление книги «Ведьмак» – Анджей Сапковский | LoveRead.ec'],
  ['https://loveread.me/view_global.php?id=2377&extra=1#title','Ведьмак | Анджей Сапковский']
 ]){
  const b=loveResult(url,label);
  assert.equal(b.title,'Ведьмак');assert.equal(b.author,'Анджей Сапковский');
  assert.equal(b.link,'https://loveread.me/read_book.php?id=2377&p=1');
  assert.equal(b.editionKey,'lr:2377');
  assert.equal(b.access,'reference');assert.ok(!findAutoEdition(b));
 }
});
test('complete a truncated title from a structured reader caption',()=>{
 const b=loveResult('https://loveread.ec/read_book.php?id=44886&p=4','Академия Проклятий. Урок четвертый. Как развести на ...',
  'Чтение книги «Академия Проклятий. Урок четвертый. Как развести нечисть на деньги», страница 4. Автор: Елена Звездная. Онлайн бесплатно на LoveRead.ec.');
 assert.equal(b.title,'Академия Проклятий. Урок четвертый. Как развести нечисть на деньги');
 assert.equal(b.author,'Елена Звездная');
});
test('a pasted page can resume reading, but a search hit always begins at page 1',()=>{
 const url='https://loveread.ec/read_book.php?id=2377&p=23';
 assert.equal(bookBookmark({readingUrl:url}).page,23);
 assert.equal(readingTarget(loveResult(url).link).page,1);
 assert.equal(bookBookmark({readingUrl:loveResult(url).link,readingBookmark:url}).page,23);
 assert.equal(bookBookmark({readingUrl:loveResult(url).link,readingBookmark:url.replace('2377','4800')}),null);
});
test('reject other hosts, wrong routes, malformed links, credentials and ambiguous IDs',()=>{
 for(const bad of ['javascript:evil()','https://loveread.ec.example.org/read_book.php?id=1',
 'https://evil@loveread.me/view_global.php?id=1','https://loveread.me:555/read_book.php?id=7',
 'https://loveread.me/series-books.php?id=76','https://loveread.me/search.php?srh=Test',
 'https://loveread.me/read_book.php?id=0','https://loveread.me/read_book.php?id=2&id=3',
 'https://loveread.me/read_book.php?id=2&p=-1','https://loveread.me/read_book.php?id=2&p=2&p=3',
 'https://loveread.me/book-comments.php?book=999999999999999999999','https://author.today/work/2']){
  assert.equal(loveResult(bad),null,bad);
 }
});
test('name, author, series, Latin spelling and numeric titles, without sending URLs or ISBNs',()=>{
 for(const value of ['Ведьмак','Анджей Сапковский','Академия проклятий 4','Witcher','1984'])
  assert.ok(canLookupLove(parseQuery(value)),value);
 for(const value of ['','а','https://loveread.ec/read_book.php?id=23','loveread.me/contents.php?id=13','9785699792313','<test>'])
  assert.ok(!canLookupLove(parseQuery(value)),value);
});
test('external links preserve Cyrillic and special characters through both search mechanisms',()=>{
 const title='Академия проклятий 4 & #? + Эльф';
 const url=new URL(lookForLoveRead(title));
 assert.equal(url.origin,'https://loveread.me');assert.equal(url.pathname,'/search.php');
 assert.equal(url.searchParams.get('srh'),title);
 for(const name of ['searchBook','searchAuthor','searchSeriesBook'])assert.equal(url.searchParams.get(name),'yes');
 const hash=new URLSearchParams(url.hash.slice(1));
 assert.equal(hash.get('gsc.q'),title);assert.equal(hash.get('gsc.page'),'1');
 assert.equal(new URL(googleLoveRead(title)).searchParams.get('q'),title+' (site:loveread.me OR site:loveread.ec)');
});
test('all eight volumes, author collisions, and false-positive suppression',()=>{
 const ids=['40231','40986','42446','44886','47794','53923','56138','61073'];
 assert.deepEqual(lookup('Академия проклятий'),ids);
 ids.forEach((id,i)=>assert.deepEqual(lookup('Академия проклятий '+(i+1)),[id]));
 assert.deepEqual(lookup('Азазель').sort(),['2627','34981']);
 assert.deepEqual(lookup('Азазель, Борис Акунин'),['2627']);
 assert.deepEqual(lookup('Ведьмак'),[]);
 assert.ok(all.every(b=>!findAutoEdition(b)));
});
test('sandbox isolates publishers and stale results can no longer trigger a selection',t=>{
 const handlers=new Set(),statuses=[],selected=[];
 globalThis.window={addEventListener:(type,fn)=>handlers.add(fn),removeEventListener:(type,fn)=>handlers.delete(fn)};
 const frame={contentWindow:{},setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];},remove(){this.removed=true;}};
 globalThis.document={createElement:()=>frame};
 const dispose=showLoveSearch({isConnected:true,replaceChildren(){}},'Тест " /><script>',{
  onStatus:status=>statuses.push(status),onSelect:b=>selected.push(b)});
 t.after(()=>{dispose();delete globalThis.window;delete globalThis.document;});
 assert.ok(!frame.sandbox.includes('allow-same-origin'));
 assert.ok(!frame.srcdoc.includes('Тест " /><script>'));
 const send=(type,source=frame.contentWindow,origin='null')=>{
  for(const handle of handlers)handle({origin,source,data:{orbita:'love-v1',type,count:2,url:'loveread.ec/book-comments.php?book=2377',label:'Ведьмак'}});
 };
 send('pick',{});send('pick',frame.contentWindow,'https://other.invalid');
 assert.equal(selected.length,0);
 send('loaded');send('pick');assert.deepEqual(statuses,['results']);assert.equal(selected[0].title,'Ведьмак');
 dispose();send('pick');assert.ok(frame.removed);assert.equal(handlers.size,0);assert.equal(selected.length,1);
});
