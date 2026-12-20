import {rank,signal} from '../js/media-rank.js';
import assert from 'node:assert/strict';
import test from 'node:test';
const list=(candidates,items,opts={})=>rank(candidates,items,new Map(),opts);
const lib=(id,kind,title,genres,rating,themes={},descRu='',status='done')=>({id,kind,status,meta:{titleRu:title,genres,themes,descRu},user:{rating:{overall:rating}}});
const c=(id,kind,title,genres,themes={},desc='',quality=0)=>({id,source:kind==='game'?'steam':'imdb',kind,title,genres,themes,desc,quality});
test('выбор и последствия важнее общего RPG и популярности',()=>{
  const liked=lib('bg','game','Baldur’s Gate 3',['RPG','Фэнтези'],10,{},'Решения влияют на сюжет. Несколько концовок.');
  const broad=c('1','game','Популярная RPG',['RPG','Экшен'],{},'',.95);
  const fitting=c('2','game','Нелинейная игра',['Приключения'],{},'Choices matter; your decisions change the ending.',.45);
  const result=list([broad,fitting],[liked]);
  assert.equal(result[0].id,'2');
  assert.match(result[0].reasons[0],/Baldur.*Выбор и последствия/);
  assert.equal(result[1].match,null);
});
test('оценка 2 учитывается даже если добавлена в планы; предпочтения кино не перетекают в игры',()=>{
  const liked=lib('1','movie','Любимый триллер',['Триллер','Драма'],10,{'Нуар':1,'Заговоры и интриги':1});
  const drop=lib('2','game','Не моё',['Симулятор','Открытый мир'],2,{'Исследование мира':1},'Повторяющиеся зачистки.', 'planned');
  const rough=c('100','game','Повторяющиеся задания',['Симулятор','Открытый мир'],{'Исследование мира':1},'Repetitive grind',.9);
  const good=c('101','game','Другая игра',['Шутер'],{},'',.3);
  const vague=c('102','game','Игра с одним общим тегом',['Триллер'],{'Нуар':1},'',.35);
  const selected=list([rough,good,vague],[liked,drop]);
  assert.ok(signal(drop)<-1);
  assert.equal(selected.at(-1).id,'100');
  assert.equal(selected.find(x=>x.id==='102').match,null);
});
test('скрытые и уже добавленные не возвращаются; дубли с тем же годом объединяются, ремейки остаются',()=>{
  const it=lib('owned','movie','Уже смотрел',['Драма'],8); it.meta.year=2000;
  const a={...c('1','movie','Уже смотрел',['Драма']),year:2000};
  const b={...c('2','movie','Новый фильм',['Драма']),year:2010};
  const copy={...b,id:'3'};
  const remake={...b,id:'4',year:2020};
  const hidden=c('5','movie','Скрыт',['Драма']);
  assert.deepEqual(Array.from(list([a,b,copy,remake,hidden],[it],{hidden:['imdb:5']}),x=>x.id),['2','4']);
});
test('без оценок нет выдуманного процента и все форматы видны в начале',()=>{
  const items=Array.from({length:26},(_,i)=>c(String(i),'game','Игра '+i,['Экшен'],{},'',1));
  items.push(c('30','movie','Фильм',['Боевик']),c('31','series','Сериал',['Драма']));
  const ranked=list(items,[]);
  assert.deepEqual(Array.from(ranked.slice(0,3),x=>x.kind),['movie','series','game']);
  assert.ok(ranked.every(x=>x.match===null));
  assert.equal(ranked.length,26);
});
test('настройка вкуса влияет на подбор, но не заявляет наличие перевода без подтверждения',()=>{
  const a=c('a','game','Игра без данных',['Шутер'],{'Киберпанк':1});
  const b={...c('b','game','Игра с русским',['Шутер'],{'Киберпанк':1}),ruLocalization:{level:'text',label:'Русские субтитры'}};
  const ranked=list([a,b],[],{settings:{tasteThemes:['Киберпанк']}});
  assert.equal(ranked[0].id,'b');
  assert.ok(ranked.find(x=>x.id==='a').reasons.every(r=>!/субтитры/.test(r)));
});
test('автоматический режим использует планы без оценки, но высокие оценки важнее',()=>{
  const planned=lib('p','movie','Похожий из планов',['Триллер'],null,{},'An unreliable narrator; unexpected twists.','planned');
  const rated=lib('r','movie','Мой фильм на 10',['Драма'],10,{},'A heartwarming story with an unlikely friendship.');
  const saved=c('similar','movie','Похожий на планы',['Триллер'],{},'An unreliable narrator; unexpected twists.');
  const priority=c('strong','movie','Похожий на оценённый',['Драма'],{},'Heartwarming story about an unlikely friendship.');
  let ranked=list([saved,priority],[planned]);
  assert.equal(ranked[0].id,'similar');
  assert.match(ranked[0].reasons[0],/Из планов.*Похожий из планов/);
  assert.equal(ranked[0].comparison.rows.length,40);
  ranked=list([saved,priority],[planned,rated]);
  assert.equal(ranked[0].id,'strong');
  assert.equal(ranked[0].comparison.anchor,'Мой фильм на 10');
  assert.equal(ranked[0].comparison.known,2);
});
test('планы не возвращают в подбору уже добавленную карточку',()=>{
  const it=lib('p','movie','Фильм в планах',['Драма'],null,{},'A plot twist.','planned');
  it.ids={imdb:'tt1'};
  const result=list([c('tt1','movie','Тот же фильм',['Драма'],{},'A plot twist.')],[it]);
  assert.equal(result.length,0);
});
