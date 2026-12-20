import assert from 'node:assert/strict';
import test from 'node:test';

test('route re-ranks current ratings, isolates formats and persists hiding without changing the shelf', async () => {
  const film={id:'a',kind:'movie',status:'done',ids:{},meta:{titleRu:'Любимый детектив',genres:['Триллер','Детектив'],descRu:'Неожиданные повороты.',year:2001},images:{},user:{rating:{overall:10}}};
  const game={id:'b',kind:'game',status:'done',ids:{},meta:{titleRu:'Любимая RPG',genres:['RPG'],descRu:'Решения влияют на сюжет.',year:2022},images:{},user:{rating:{overall:10}}};
  const anime={id:'c',kind:'series',status:'done',ids:{anilist:'111'},meta:{titleRu:'Любимое аниме',animation:'anime',genres:['Аниме'],year:2022},images:{},user:{rating:{overall:8}}};
  const book={id:'d',kind:'book',status:'done',meta:{titleRu:'Книга',genres:['Ужасы']},user:{rating:{overall:10}}};
  const shelf=[film,game,anime,book], original=structuredClone(shelf);
  const state={items:shelf,settings:{proxyUrl:'https://test.invalid/?source={url}',autoRefresh:false},schema:2,activity:[]};
  const storage=new Map([['library',state]]);
  const queries=[];
  const old=globalThis.fetch;
  globalThis.document={documentElement:{dataset:{}}};
  globalThis.localStorage={getItem:()=>null};
  globalThis.__orbitaIDB={get:async k=>storage.get(k),set:async(k,v)=>storage.set(k,v),keys:async()=>[...storage.keys()],del:async k=>storage.delete(k)};
  globalThis.fetch=async raw=>{
    let u=new URL(String(raw));
    if(u.hostname==='test.invalid')u=new URL(u.searchParams.get('source'));
    queries.push(decodeURIComponent(u.href));
    let payload={results:{bindings:[]}};
    if(u.pathname.includes('/catalog/')){
      payload={metas:[{id:'tt91001',name:'Обычный триллер',genres:['Thriller'],imdbRating:'8.9',releaseInfo:'2019'},
      {id:'tt91002',name:'Дело под мостом',genres:['Mystery','Thriller'],imdbRating:'7.4',description:'An unlikely alliance uncovers unexpected twists.',releaseInfo:'2021'}]};
      if(u.pathname.includes('/series/')) payload={metas:[{id:'tt91003',name:'Чужой город',genres:['Drama'],imdbRating:'7.8'}]};
    } else if(u.pathname.includes('/meta/movie/tt91002'))payload={meta:{name:'Дело под мостом',description:'Полное описание',runtime:'104 min',director:['Director Test'],cast:['Actor Test']}};
    else if(u.pathname.includes('/search/results/')) payload={items:[101,102].map(id=>({logo:'https://test.invalid/apps/'+id+'/logo',name:'Test game '+id}))};
    else if(u.pathname.includes('/GetItems/')) payload={response:{store_items:[101,102].map((id,i)=>({
      appid:id,success:1,name:['Обычная RPG','Игра с выбором'][i],assets:{library_capsule:'poster.jpg'},
      reviews:{summary_filtered:{percent_positive: i ? 88 : 95}},tagids:[122],basic_info:{short_description:i?'Choices matter; your decisions change the ending.':'Find weapons and seek treasure.'}
    }))}};
    else if(u.pathname.includes('/GetTagList/')) payload={response:{tags:[{tagid:122,name:'RPG'}]}};
    return Response.json(payload);
  };
  // Avoid production polling intervals keeping the test process alive.
  const realInterval=globalThis.setInterval, realTimeout=globalThis.setTimeout;
  try {
    globalThis.setInterval=(...args)=>realInterval(...args).unref();
    globalThis.setTimeout=(fn,ms,...args)=>ms>=60000?realTimeout(fn,ms,...args).unref():realTimeout(fn,ms,...args);
    const {default:app}=await import('../js/web/backend.js');
    await app.start();
    const first=await app.handle('GET','/api/recs',null);
    const targeted=await app.handle('GET','/api/recs?similar=a',null);
    assert.ok(targeted.list.every(x=>x.kind==='movie' && x.comparison.rows.length===40));
    assert.equal(targeted.list[0].id,'tt91002');
    assert.equal(targeted.list[0].comparison.rows.find(x=>x.id==='screenTwists').score,10);
    assert.equal(app.db().recsCache.sig,first.sig);
    const preview=await app.handle('GET','/api/rec-info?source=imdb&id=tt91002&kind=movie',null);
    assert.deepEqual(preview.directors,['Director Test']);
    assert.equal(preview.runtimeMinutes,104);
    assert.equal(preview.about,'Полное описание');
    await assert.rejects(app.handle('GET','/api/rec-info?source=imdb&id=bad&kind=movie',null),{code:400});
    assert.deepEqual(app.db().items,original);
    assert.ok(queries.some(s=>s.includes('/genre=Mystery.json')));
    assert.ok(queries.some(s=>s.includes('tags=122')));
    assert.equal(first.list.find(x=>x.kind==='game').id,'102');
    assert.match(first.list.find(x=>x.id==='102').reasons[0],/Любимая RPG.*Выбор и последствия/);
    assert.match(first.list.find(x=>x.id==='tt91002').reasons[0],/Любимый детектив.*Неожиданные повороты/);
    assert.equal(first.list.find(x=>x.id==='101').match,null);
    assert.deepEqual(app.db().items,original);
    await app.handle('POST','/api/recs/hide',{key:'steam:102'});
    assert.ok(!(await app.handle('GET','/api/recs',null)).list.some(x=>x.id==='102'));
    app.db().items[0].user.rating.overall=2;
    const newResult=await app.handle('GET','/api/recs',null);
    assert.notEqual(newResult.sig,first.sig);
    assert.ok(newResult.list.find(x=>x.id==='tt91002').reasons.every(r=>!r.includes('Любимый детектив')));
    assert.deepEqual(app.db().items.slice(1),original.slice(1));
  } finally {
    globalThis.fetch=old;
    globalThis.setInterval=realInterval; globalThis.setTimeout=realTimeout;
  }
});
