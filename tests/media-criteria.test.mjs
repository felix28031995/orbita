import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CRITERIA, compareMedia, readSteamAvailability, runtimeOf} from '../js/media-criteria.js';
import {rank} from '../js/media-rank.js';
const c=(id,kind,desc,more={})=>({id,kind,source:kind==='game'?'steam':'imdb',title:id,desc,genres:['Драма'],...more});
test('ровно 40 критериев кино/сериалов и 40 игр; идентификаторы уникальны',()=>{
  assert.equal(CRITERIA.length,80);
  assert.equal(CRITERIA.filter(x=>x[1]==='game').length,40);
  assert.equal(CRITERIA.filter(x=>x[1]==='screen').length,40);
  assert.equal(new Set(CRITERIA.map(x=>x[0])).size,80);
});
test('похожий фильм поднимается выше популярного, один клик задаёт конкретный образец',()=>{
  const exemplar=c('Любимый','movie','A slow-burn story with an unreliable narrator and unexpected twists.');
  const similar=c('Похожий','movie','A slow-burn film; an unreliable narrator and plot twists.');
  const popular=c('Популярный','movie','A heartwarming film.',{quality:.95});
  const result=rank([similar,popular,c('Game','game','Unexpected twists.')],[],new Map(),{anchor:exemplar});
  assert.deepEqual(result.map(x=>x.id),['Похожий','Популярный']);
  assert.ok(result[0].comparison.rows.some(r=>r.id==='screenTwists'&&r.score===10));
  assert.equal(result[1].comparison.known,0);
});
test('неизвестный факт не равен несовпадению; явные противоположности дают 1/10',()=>{
  const a=c('a','game','A grind-heavy game.');
  const b=c('b','game','No grinding. A short story.');
  const none=c('c','game','A short story.');
  assert.equal(compareMedia(a,b).rows.find(r=>r.id==='gameGrind').score,1);
  assert.equal(compareMedia(a,none).rows.find(r=>r.id==='gameGrind').score,null);
  assert.equal(compareMedia(a,none).strength,0);
});
test('платформа и русский не подменяют друг друга; язык Steam не переносится на PS5',()=>{
  const a=c('a','game','',{platforms:['PS5'],steamRussian:'voice'});
  const data=readSteamAvailability({platforms:{windows:true},supported_languages:'English<strong>*</strong>, Russian<br><strong>*</strong> languages with full audio support'});
  assert.deepEqual(data,{platforms:['PC'],steamRussian:'listed'});
  const rows=compareMedia(a,c('b','game','',data)).rows;
  assert.equal(rows.find(r=>r.id==='gamePS5').score,null);
  assert.equal(rows.find(r=>r.id==='gameVoice').score,1);
  assert.equal(rows.find(r=>r.id==='gameRussian').score,10);
});
test('длительность сравнивается по метаданным и даёт градацию от 1 до 10',()=>{
  assert.equal(runtimeOf('2h 4min'),124);
  const a=c('a','movie','',{runtimeMinutes:98});
  const sample=n=>compareMedia(a,c('b','movie','',{runtimeMinutes:n})).rows.find(r=>r.id==='screenShort').score;
  assert.equal(sample(98),10);
  assert.equal(sample(110),8);
  assert.equal(sample(176),1);
  assert.equal(sample(undefined),null);
});
test('режиссёр и состав сравниваются отдельно; аниме не смешивается с мультфильмами',()=>{
  const exemplar=c('a','series','',{animation:'anime',directors:['Naoko Yamada'],voiceActors:['Aoi Yuki','Saori Hayami']});
  const similar=c('b','movie','',{animation:'anime',directors:['Naoko Yamada'],voiceActors:['Aoi Yuki','Kana Hanazawa']});
  const cartoon=c('c','series','',{animation:'cartoon',directors:['Naoko Yamada'],voiceActors:['Aoi Yuki','Saori Hayami']});
  const ordinary=c('d','series','',{directors:['Naoko Yamada']});
  const result=rank([similar,cartoon,ordinary],[],new Map(),{anchor:exemplar});
  assert.deepEqual(result.map(x=>x.id),['b']);
  const rows=result[0].comparison.rows;
  assert.equal(rows.length,40);
  assert.equal(rows.find(r=>r.id==='screenDirector').score,10);
  assert.equal(rows.find(r=>r.id==='screenCast').score,6);
  assert.equal(compareMedia(exemplar,c('missing','series','')).rows.find(r=>r.id==='screenCast').score,null);
});
