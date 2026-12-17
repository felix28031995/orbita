import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,buildBookRecommendations,recKey} from '../js/book-recs.js';
import {seriesProgress,volumeOf} from '../js/book-series.js';
import {loveFantasy,loveSeries} from '../js/love-fantasy.js';
import {freeEdition} from '../js/free-editions.js';
import {readingTarget} from '../js/reading-url.js';
import {findAutoEdition} from '../js/reader/auto-source.js';
import {chemistryOf,facetLabels} from '../js/book-chemistry.js';

const book=(titleRu,overall=10,status='done')=>({kind:'book',status,meta:{titleRu},user:{rating:{overall}}});
const academy=book('Академия проклятий');
const recommend=(items=[],prefs={},taste={})=>buildBookRecommendations(items,[],true,taste,prefs);
const love={loveOnly:true,fantasy:true,limit:100};

test('Each new edition has a distinct reader and no automatic file download',()=>{
 assert.ok(loveFantasy.length>=60);
 assert.equal(new Set(loveFantasy.map(b=>b.readId)).size,loveFantasy.length);
 for(const b of loveFantasy){
  const reader=readingTarget(freeEdition(b.title,b.author).url);
  assert.equal(reader.id,String(b.readId));
  assert.equal(reader.page,1);
  assert.equal(reader.provider,'LoveRead');
  assert.ok(!findAutoEdition(b));
  for(const key of chemistryOf(b)?.facets||[])assert.ok(facetLabels[key],key);
 }
 assert.ok(!loveFantasy.some(b=>b.readId===133380));
});
test('Every new series progresses exactly one book at a time',()=>{
 assert.ok(loveSeries.length>=14);
 for(const series of loveSeries){
  const shelf=[];
  for(const {book:b} of seriesProgress(series.id,[]).main){
   const rec=recommend(shelf,love);
   const titles=rec.rows.filter(r=>r.series===series.title).map(r=>r.title);
   assert.deepEqual(titles,[b.title]);
   const item=book(b.title,9,'progress');
   shelf.push(item);
   assert.equal(volumeOf(item)?.volume,b.volume);
   assert.ok(!recommend(shelf,love).rows.some(r=>r.series===series.title));
   item.status='done';
  }
  assert.ok(!recommend(shelf,love).rows.some(r=>r.series===series.title));
 }
});
test('All eight Academy volumes on LoveRead and continuation after volume 3',()=>{
 const books=catalog.filter(b=>b.series==='Академия проклятий');
 assert.deepEqual(books.map(b=>Number(readingTarget(freeEdition(b.title,b.author).url).id)),
  [40231,40986,42446,44886,47794,53923,56138,61073]);
 const rec=recommend(books.slice(0,3).map(b=>book(b.title)),love);
 assert.equal(rec.rows[0].family,'next');
 assert.equal(rec.rows[0].volume,4);
 assert.equal(readingTarget(rec.rows[0].free.url).id,'44886');
});
test('Fantasy filter and source filter are applied before truncation',()=>{
 const {rows}=recommend([academy],love);
 assert.ok(rows.length>=20);
 assert.ok(rows.every(r=>r.genre==='Фэнтези'&&readingTarget(r.free.url)?.provider==='LoveRead'));
 assert.equal(new Set(rows.map(recKey)).size,rows.length);
 assert.ok(rows.find(r=>r.title==='Леди не летают'));
 assert.ok(recommend([academy],{limit:100}).rows.some(r=>r.free.label==='Author.Today'));
});
test('Matched relationships are explained and a poor rating suppresses continuation',()=>{
 const rows=recommend([academy],love).rows;
 const hit=rows.find(b=>b.title==='Профессия: ведьма');
 assert.ok(hit.score>rows.find(b=>b.title==='Факультет боевых магов').score);
 assert.match(hit.reason,/перепалок|опасным/);
 assert.equal(hit.referenceRating,10);
 assert.ok(!recommend([book('Академия проклятий',1)],{...love,academy:true}).rows.some(r=>r.family==='next'));
});
test('Reader ID suppresses duplicates when search abbreviated the title',()=>{
 const item={...book('Урок первый…'),user:{readingUrl:'https://loveread.ec/read_book.php?id=40231&p=21'}};
 assert.equal(volumeOf(item).volume,1);
 const rows=recommend([item],love).rows;
 assert.ok(rows.some(r=>r.volume===2&&r.series==='Академия проклятий'));
 assert.ok(!rows.some(r=>r.readId===40231));
});
test('Focus changes the order and gives specific reasons',()=>{
 for(const option of ['dialogue','swing','bond']){
  const base=recommend([],{...love,academy:false}).rows;
  const rows=recommend([],{...love,academy:false,[option]:true}).rows;
  assert.ok(rows[0].hits.length);
  assert.notDeepEqual(rows.map(recKey),base.map(recKey));
 }
});
test('More and hide are stable without mutating shelf or settings',()=>{
 const shelf=Object.freeze([academy]),opts=Object.freeze({loveOnly:true});
 const first=recommend(shelf,opts),more=recommend(shelf,love);
 assert.ok(first.more);
 assert.deepEqual(first.rows.map(recKey),more.rows.slice(0,first.rows.length).map(recKey));
 const hidden=recKey(first.rows[1]);
 assert.ok(!recommend(shelf,{...love,hidden:[hidden]}).rows.some(b=>recKey(b)===hidden));
 assert.deepEqual(recommend(shelf,opts),first);
});

test('Actual recommendation reasons are separate from descriptions and generic fallback',()=>{
 const rows=recommend([academy],love).rows;
 const hit=rows.find(r=>r.linked&&r.pitch);
 assert.ok(hit?.reason&&hit.description);
 assert.equal(hit.description,hit.pitch);
 assert.ok(!hit.reason.includes(hit.description));
 const generic=recommend([],{academy:false,fantasy:false,limit:100}).rows.find(r=>!r.linked);
 assert.ok(generic?.description);
 assert.equal(generic.reason,'');
});
