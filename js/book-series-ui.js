import {bookCover} from './book-covers.js';
import {openModal} from './dialogs.js';
import {esc,num,statusLabel,bus} from './util.js';
import {S} from './state.js';
import {seriesProgress,seriesCountLabel,seriesPreflight} from './book-series.js';
import {bookBookmark,readingTarget,readingLocation} from './reading-url.js';
import {editionsFor} from './reader/sources.js';
import * as reader from './reader/index.js';
import * as books from './books.js';

// Keep the series visual treatment independent of the global library and reader themes.
const style=document.createElement('link');
style.rel='stylesheet';style.href=new URL('../css/series-sheet.css',import.meta.url).href;document.head.append(style);
const {autoDownload,autoAvailability,lookupBookFile,openBookFile}=reader;
const reasonLabels={
  preview:'Только отрывок',online:'Чтение онлайн · без файла',catalog:'Только каталог',paid:'Платное издание',external:'Скачать у источника',edition:'Это издание недоступно для загрузки',
  language:'Нет подтверждённого файла на выбранном языке',missing:'Полный файл не подтверждён',manual:'Файл можно загрузить вручную'
};
const external=(href,label)=>'<a class="btn ghost" rel="noopener noreferrer" target="_blank" href="'+esc(href)+'">'+esc(label)+'</a>';
function availability(b){
  if(autoAvailability)return autoAvailability(b);
  if(editionsFor(b.title,b.author).some(x=>x.language==='русский'&&(x.hash||x.parts?.length)))return {status:'queued'};
  return {status:'no_file',reason:b.access==='paid'?'catalog':b.access==='excerpt'?'preview':b.free?'online':'missing'};
}
function availabilityLabel(s,b){
  if(s?.status==='downloaded')return 'Скачано на это устройство';
  if(s?.status==='downloading')return 'Скачивается…';
  if(s?.status==='queued')return 'В очереди на скачивание';
  if(s?.status==='available')return 'Есть полный файл';
  if(s?.status==='error')return 'Не удалось скачать';
  if(b.access==='paid'&&b.free?.label==='LoveRead')return 'LoveRead · только онлайн, без файла';
  if(b.access==='writing')return 'Текст дописывается';
  if(reasonLabels[s?.reason])return reasonLabels[s.reason];
  return 'Полный файл не подтверждён';
}
const isDone=(v,files)=>v.records.some(r=>r.status==='done'||files.get(r.id)?.complete);
const bestRecord=(v,files)=>[...v.records].sort((a,b)=>{
  const rank=r=>files.get(r.id)?2000+Number(files.get(r.id).pct||0):bookBookmark(r.user)?1500:r.status==='progress'?1000:0;
  return rank(b)-rank(a);
})[0];
function strip(books){
  return '<div class="series-cover-strip" aria-hidden="true">'+books.slice(0,3).map(bookCover).join('')+'</div>';
}
export function openBookSeries(id,addBook) {
  let s=seriesProgress(id,S.items);
  if(!s)return;
  const nodes=[...s.main,...s.extras], files=new Map();
  let active=true,batch=false,message='',rev=0;
  const off=[];
  const m=openModal('<section class="series-sheet series-interactive"><div class="series-sheet-main"></div><p class="series-live" role="status" aria-live="polite"></p></section>',{
    cls:'wide series-panel',label:'Серия «'+s.title+'»',onClose:()=>{active=false;off.forEach(f=>f?.())}
  });
  const body=m.el.querySelector('.series-sheet-main'), live=m.el.querySelector('.series-live');
  // Accessible status colors are supplemental to the text, never the only signal.
  function stateFor(b,r){
    if(r&&files.get(r.id))return {status:'downloaded'};
    const stored=r&&autoDownload?.state(r.id);
    if(stored)return stored;
    const source=availability(b);
    return source.status==='queued'?{status:'available'}:source;
  }
  function statusHTML(b,r){
    const state=stateFor(b,r);
    const st=state.status;
    return '<p class="series-state" data-file-state="'+esc(st)+'"><i aria-hidden="true"></i>'+esc(availabilityLabel(state,b))+'</p>';
  }
  function recordRow(b,r){
    const file=files.get(r.id);
    const mark=bookBookmark(r.user),link=mark||readingTarget(r.user?.readingUrl)||readingTarget(b.free?.url);
    const score=r.user?.rating?.overall; const state=stateFor(b,r);
    return `<div class="series-volume-record" data-volume-id="${esc(r.id)}">
      <div class="series-volume-copy">${statusHTML(b,r)}<p>${file?.complete?'Прочитано':esc(statusLabel(r))}${file&&!file.complete?' · '+esc(file.pct||0)+'%':''}${score!=null?' · '+esc(num(score))+'/10':''}</p>
      ${mark&&!file?'<p>Закладка: '+esc(readingLocation(mark))+'</p>':''}</div>
      <div class="series-volume-actions">
        ${file?'<button type="button" class="btn primary" data-read-volume="'+esc(r.id)+'">'+(reader.hasReadingPosition(file)?'Продолжить чтение':'Читать')+'</button>':
            link?external(link.url,mark?'Продолжить онлайн':link.provider==='LoveRead'?'Читать на LoveRead':'Читать онлайн'):''}
        ${state.status==='error'?'<button type="button" class="btn" data-retry-volume="'+esc(r.id)+'">Повторить</button>':''}
        <button type="button" class="btn ghost" data-open-volume="${esc(r.id)}">Открыть том</button>
      </div>
    </div>`;
  }
  function entry(v,i,next){
    const b=v.book, upcoming=next?.book.key===b.key;
    // The title of the volume doesn't repeat the series name in every row.
    const short=b.title.startsWith(s.title+'. ')?b.title.slice(s.title.length+2):b.title;
    return `<li class="series-volume${upcoming?' series-row-next':''}" ${b.volume?'data-volume="'+b.volume+'"':''}>
      <div class="series-volume-cover" aria-hidden="true">${bookCover(b)}</div><div class="series-volume-info">
      <div class="series-volume-kicker">${b.volume?'Том '+b.volume:'Дополнение'}${upcoming?'<strong class="series-next">Дальше по порядку</strong>':''}</div>
      <h3>${esc(short)}</h3>
      ${v.records.length?v.records.map(r=>recordRow(b,r)).join(''):statusHTML(b)}
      <div class="series-volume-actions">
        ${!v.records.length?'<button type="button" class="btn" data-add-volume="'+i+'">Добавить том</button>':''}
        ${!v.records.length&&b.free?external(b.free.url,b.free.label==='LoveRead'?'Читать на LoveRead':'Читать онлайн'):''}
        ${b.source?external(b.source,b.access==='paid'?'К изданию':b.access==='excerpt'?'Отрывок':'Об издании'):''}
      </div>
      </div>
    </li>`;
  }
  function render(){
    if(!active)return;
    const was=document.activeElement, focusIndex=[...body.querySelectorAll('button,a')].indexOf(was);
    s=seriesProgress(id,S.items);if(!s)return;
    const total=s.total||s.known,done=s.main.filter(v=>isDone(v,files)).length;
    const added=s.main.filter(v=>v.records.length).length, next=s.main.find(v=>!isDone(v,files));
    const retryOrNew=v=>!v.records.length || !!autoAvailability && availability(v.book).status==='queued' &&
      v.records.some(r=>!files.get(r.id) && !['queued','downloading','downloaded','error'].includes(autoDownload?.state(r.id)?.status));
    const gate=seriesPreflight(s,files,availability);
    const canAdd=s.main.some(v=>!v.records.length||gate.ok&&retryOrNew(v));
    const best=next&&bestRecord(next,files),nextFile=best&&files.get(best.id);
    const nextMark=best&&bookBookmark(best.user);
    const nextLabel=nextFile?(reader.hasReadingPosition(nextFile)?'Продолжить чтение':'Читать'):nextMark?'Продолжить онлайн':best?'Открыть следующий том':'Перейти к тому '+next?.book.volume;
    const nextAttr=nextFile?'data-read-volume="'+esc(best.id)+'"':best&&!nextMark?'data-open-volume="'+esc(best.id)+'"':'data-next-link';
    body.innerHTML=`<header class="series-sheet-head">
      ${strip(s.main.map(v=>v.book))}
      <div class="series-heading">
        <p class="eyebrow">Серия книг · ${esc(seriesCountLabel(s))}</p>
        <h2>${esc(s.title)}</h2><p class="series-byline">${esc(s.author)}</p>
        <div class="series-stats"><strong>Прочитано ${done} из ${total}</strong><span>На полке ${added} из ${total}</span></div>
        <progress max="${total||1}" value="${done}" aria-label="Прогресс чтения серии"></progress>
        <div class="series-primary">
          ${canAdd||batch?`<button type="button" class="btn primary" data-series-add ${batch?'disabled':''}>${batch?'Добавляю тома…':gate.ok?'Добавить и скачать серию':'Добавить без скачивания'}</button>`:''}
          ${next?nextMark&&!nextFile?external(nextMark.url,nextLabel):'<button type="button" class="btn '+(canAdd?'ghost':'primary')+'" '+nextAttr+'>'+nextLabel+'</button>':''}
        </div>
      </div>
    </header>
    ${!gate.ok?'<p class="small series-note" role="status">Серия без автозагрузки: '+esc(gate.reason)+'</p>':''}
    <div class="series-order"><h3>Порядок чтения</h3>${s.source?external(s.source,s.sourceLabel||'Порядок серии'):''}</div>
    ${s.note?'<p class="small series-note">'+esc(s.note)+'</p>':''}
    <ol class="series-volumes">${s.main.map((v,i)=>entry(v,i,next)).join('')}</ol>
    ${s.extras.length?'<div class="series-order"><h3>Дополнения</h3></div><ul class="series-volumes">'+s.extras.map((v,i)=>entry(v,i+s.main.length,next)).join('')+'</ul>':''}`;
    live.textContent=message;
    // Restore the exact control when a queue state changes while using a keyboard.
    if(focusIndex>=0 && was.tagName==='BUTTON'){
      const data=[...was.attributes].find(a=>a.name.startsWith('data-'));
      if(data)[...body.querySelectorAll('button')].find(x=>x.getAttribute(data.name)===data.value)?.focus({preventScroll:true});
    }
  }
  async function refresh(){
    if(!active)return;
    const request=++rev;
    s=seriesProgress(id,S.items);if(!s)return;
    const ids=[...s.main,...s.extras].flatMap(v=>v.records.map(r=>r.id));
    if(lookupBookFile){
      const offers=await Promise.all(ids.map(async id=>[id,await lookupBookFile(id).catch(()=>null)]));
      if(!active||request!==rev)return;
      files.clear();for(const [id,file] of offers)if(file)files.set(id,file);
    }
    render();
  }
  function addVolume(v){
    m.close();addBook('',v.book);
  }
  async function addAll(){
    if(batch)return;
    if(!books.addBookSeriesCandidate){message='Добавление всей серии пока недоступно. Тома можно добавить по одному.';live.textContent=message;return}
    const gate=seriesPreflight(s,files,availability);
    const work=s.main.filter(v=>!v.records.length||gate.ok&&availability(v.book).status==='queued'&&
      v.records.some(r=>!files.get(r.id) && !['queued','downloading','downloaded','error'].includes(autoDownload?.state(r.id)?.status)));
    batch=true;let done=0,failed=0;
    message='Добавляю '+work.length+' томов';render();
    for(const v of work){
      try{await books.addBookSeriesCandidate(v.book,{download:gate.ok});done++}catch{failed++}
      message='Обработано '+(done+failed)+' из '+work.length;
      await refresh();
    }
    batch=false;message=failed?'Не удалось добавить '+failed+' из '+work.length+' томов. Можно повторить.':gate.ok?'Тома на полке. Ход загрузки указан у каждого тома.':'Добавлены только карточки. Файлы не скачивались.';await refresh();
  }
  body.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b)return;
    const d=b.dataset;
    if(d.seriesAdd!==undefined){await addAll();return}
    if(d.retryVolume){
      try{await autoDownload?.retry(d.retryVolume)}catch{message='Не удалось снова скачать том.'}
      await refresh();return
    }
    if(d.nextLink!==undefined){m.el.querySelector('.series-row-next')?.scrollIntoView({block:'start'});m.el.querySelector('.series-row-next [data-add-volume]')?.focus({preventScroll:true});return}
    if(d.readVolume){
      m.close();try{if(await openBookFile?.(d.readVolume))return}catch{}
      bus.emit('open',d.readVolume);return
    }
    if(d.openVolume){m.close();bus.emit('open',d.openVolume);return}
    if(d.addVolume!==undefined)addVolume(nodes[+d.addVolume]);
  });
  if(autoDownload)off.push(autoDownload.subscribe(rid=>{if([...s.main,...s.extras].some(v=>v.records.some(r=>r.id===rid)))refresh()}));
  off.push(bus.on('items',refresh));
  render();refresh();
  return m;
}
