import { esc, bus, toast, title } from './util.js';
import { patch, S } from './state.js';
import { openModal } from './dialogs.js';
import { screen, watchState, trackingPatch, finishEpisode, watchCaption } from './watch-model.js';
import { directSources, lookupOffers, safeUrl, resumeLink, fullEmbedUrl } from './watch-sources.js';

const link=(url,caption,cls='link')=>'<a class="'+cls+'" href="'+esc(url)+'" rel="noreferrer" referrerpolicy="no-referrer">'+esc(caption)+'</a>';
const field=(name,label,value,min=1)=>'<label>'+label+'<input type="number" step="1" min="'+min+'" max="99999" inputmode="numeric" name="'+name+'" value="'+value+'"'+(name==='total'?' placeholder="—"':' required')+'></label>';

export function whereButton(it,cls){
  return screen(it)?'<button type="button" class="'+cls+'" data-where>Где смотреть</button>':'';
}
const offersHTML='<div data-full></div><h3>Проверенные ссылки с русской озвучкой</h3><small data-audio></small><div class="ow-links" data-free></div>'+
 '<section data-external><h3>Другие варианты</h3><div data-pl aria-live="polite"></div>'+
 '<div data-exact-page><small>Если у вас есть точный внешний адрес, добавьте его в «Мою ссылку» в карточке.</small></div>'+
 '<div class="ow-links"><a class="btn" href="https://www.justwatch.com/pl" rel="noreferrer" referrerpolicy="no-referrer">Открыть каталог JustWatch · Польша</a></div>'+
 '<small>Введите название в поиске каталога. Есть платные варианты; русская озвучка не гарантирована.</small></section>';
export function previewOffers(c){
  if(!screen(c))return;
  const ref={kind:c.kind,ids:{imdb:c.source==='imdb'?c.id:c.imdb,tmdb:c.tmdb},meta:{titleRu:c.title,titleOrig:c.titleOrig,year:c.year}};
  const modal=openModal('<div class="ow ow-preview"><h2>'+esc(c.title)+'</h2>'+offersHTML+
    '<small>'+(c.kind==='series'?'Показана первая серия. ':'')+'Чтобы сохранить минуту или выбрать серию, добавьте в планы и откройте карточку.</small></div>',{label:'Где смотреть'});
  fillSources(modal.el,ref,{s:1,e:1},[],()=>true);
}
function showEmbed(source,it,s,e,minute) {
  const part=it.kind==='series'?'сезон '+s+', серия '+e:'полный фильм';
  const src=fullEmbedUrl(source.embed,minute);
  if(!src)return;
  const name=[it.meta?.titleRu,it.meta?.titleOrig].find(t=>typeof t==='string' && t.trim())?.slice(0,250) || 'Смотреть в Орбите';
  let player;
  const dlg=openModal(
    '<div class="player ow-embed-player"></div><div class="ow-player-note">'+
    '<p class="player-cap">'+esc(name+' · '+part+' · '+source.label)+'</p>'+
    '<p>Если видео здесь не запускается, попробуйте точную ссылку. Минуту просмотра нужно сохранить вручную.</p>'+
    link('https://rutube.ru/video/'+source.embed+'/','Открыть на RUTUBE','btn')+' '+link(resumeLink(source.url,minute),'Открыть на YouTube','btn')+'</div>',
    {cls:'video ow-embed', label:name+' · '+part, onClose:()=>player?.replaceChildren()});
  player=dlg.el.querySelector('.ow-embed-player');
  const frame=document.createElement('iframe');
  frame.title=name+' · '+part;
  frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.allow='encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen=true;
  dlg.el.querySelector('.m-x').focus();
  frame.src=src;
  player.append(frame);
}
function fullSource(panel,source,it,s,e) {
  const box=panel.querySelector('[data-full]');
  if(!source){
    box.innerHTML='<small>Полное видео для встроенного просмотра не подтверждено'+(it.kind==='series'?' для этой серии':'')+'.</small>';
    return;
  }
  const action=it.kind==='series'?'Смотреть серию '+e+' в Орбите':'Смотреть полный фильм в Орбите';
  box.innerHTML='<div class="ow-links"><button type="button" class="btn primary">'+action+'</button></div>'+
    '<small>'+esc(source.label)+' · Русский звук'+
    ' · RUTUBE загрузится по нажатию. Доступ зависит от страны и площадки.</small>';
  box.querySelector('button').onclick=()=>showEmbed(source,it,s,e,Number(panel.querySelector('[name=minute]')?.value || 0));
}

// Exact external pages checked in a browser by on-page title and year.
// Do not derive URLs from title or this site's suffixes; neither playback
// nor Russian audio is established by its page metadata.
const exactTitlePages=new Map([
  ['tt33764258',{year:2026,title:'Одиссею',url:'https://kinogomy.net/films/42251-odisseya-268.html'}],
  ['tt0133093',{year:1999,title:'Матрицу',url:'https://kinogomy.net/films/2702-matrica-2026.html'}],
  ['tt0816692',{year:2014,title:'Интерстеллар',url:'https://kinogomy.net/films/104-interstellar-2026.html'}],
]);
function exactTitlePage(it) {
  const match=it.kind==='movie' && exactTitlePages.get(it.ids?.imdb);
  if(!match || (it.meta?.year && Number(it.meta.year)!==match.year))return null;
  return {url:match.url,caption:'Открыть «'+match.title+'» ('+match.year+') на Kinogomy.net'};
}

async function fillSources(panel,it,{s,e},guide,isCurrent){
    const series=it.kind==="series";
    const local=panel.querySelector('[data-free]'), remote=panel.querySelector('[data-pl]');
    const selected=series?' · S'+s+' E'+e:'';
    if(series&&(!(s>0&&e>0)||(guide.length&&!guide.some(x=>x.s===s&&x.e===e)))){
      panel.querySelector('[data-full]').replaceChildren();
      local.textContent='Укажите существующую серию';remote.textContent='';return;
    }
    const outside=exactTitlePage(it);
    if(outside)panel.querySelector('[data-exact-page]').innerHTML=
      '<div class="ow-links">'+link(outside.url,outside.caption,'btn')+'</div>'+
      '<small>Внешняя страница. Воспроизведение и русская озвучка не проверены.</small>';
    const direct=directSources(it,s,e).filter(o=>o.language==='ru');
    fullSource(panel,direct.find(o=>o.embed),it,s,e);
    local.innerHTML=direct.map(o=>link(o.url,'Русская озвучка · '+o.label+selected,'btn')).join('');
    panel.querySelector('[data-audio]').textContent=direct.length
      ?'Русская дорожка. Доступ из Польши зависит от площадки.'
      :'Бесплатный просмотр с русской озвучкой не подтверждён.';
    const key=S.settings.tmdbKey?.trim();
    let offers=[],failed=false;
    if(key && (it.ids?.tmdb || it.ids?.imdb)){
      remote.textContent='Проверяю предложения в Польше…';
      try{offers=await lookupOffers(it,s,key);}catch{failed=true;}
      if(!isCurrent() || !panel.isConnected)return;
    }
    if(offers.length){
      remote.innerHTML='<div class="ow-links">'+offers.map(o=>link(o.link,o.name+(o.type==='ads'?' · с рекламой':' · бесплатно'),'btn')).join('')+'</div><small>Польша · язык не проверен. JustWatch через TMDB · '+(series?'сезон '+s+', доступность отдельной серии уточните':'каталог площадок, не сам плеер')+'</small>';
      return;
    }
    const msg=failed?'Не удалось проверить предложения автоматически.':'Дополнительные бесплатные предложения не подтверждены.';
    const tmdb=Number(it.ids?.tmdb);
    const page=Number.isSafeInteger(tmdb)&&tmdb>0
      ? 'https://www.themoviedb.org/'+(series?'tv/':'movie/')+tmdb+(series?'/season/'+s:'')+'/watch?locale=PL'
      : '';
    const manual=page?' '+link(page,'Проверить '+(series?'сезон':'фильм')+' в TMDB'):'';
    const tip=!key&&!direct.length&&(it.ids?.tmdb||it.ids?.imdb)?'<small>Для автопоиска по Польше нужен ключ TMDB в настройках.</small>':'';
    remote.innerHTML='<small>'+msg+manual+'</small>'+tip;
  }

export function watchHTML(it) {
  if(!screen(it))return '';
  const p=watchState(it), series=it.kind==='series';
  return `<section class="d-sec ow" tabindex="-1">
    ${offersHTML}
    <div class="sec-h"><h2>${watchCaption(it)?'Продолжить просмотр':'Просмотр'}</h2><strong>${esc(watchCaption(it))}</strong></div>
    <div class="ep-bar" data-bar ${!p.total?'hidden':''}><i style="width:${100*p.fraction}%"></i></div>
    <form data-mark>
      <div class="ow-fields">
        ${series?field('season','Сезон',p.s)+field('episode','Серия',p.e):''}
        ${field('minute','Где я, мин',p.minute,0)}
        ${field('total','Всего, мин',p.total || '')}
      </div>
      <div class="ow-actions"><button type="submit" class="btn primary">Сохранить</button>
        ${it.status==='done'?'':'<button type="button" class="btn" data-finish>'+(series?'Серия просмотрена':'Фильм просмотрен')+'</button>'}
      </div>
      <details data-k="watch-url"${p.url?' open':''}><summary>${p.url?'Моя ссылка':'Добавить свою ссылку'}${series?' на серию':''}</summary>
        <input type="url" aria-label="Ссылка на просмотр" autocomplete="off" name="watchUrl" placeholder="https://…" value="${esc(p.url)}">
      </details>
      <small role="alert" data-problem></small>
    </form>
    <div class="ow-links" data-mine></div>

    <small>На другом сайте отмечайте минуту вручную. YouTube откроется с неё, в остальных плеерах перемотайте сами.</small>
    <label class="ow-local">Свой видеофайл · автосохранение<input type="file" accept="video/*" data-file></label>
  </section>`;
}

export function bindWatch(el,it) {
  const panel=el.querySelector('.ow');
  if(!panel)return;
  el.querySelector('[data-where]')?.addEventListener('click',()=>{
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:'start',behavior:'instant'});
  });
  const form=panel.querySelector('form'), f=form.elements, p=watchState(it);
  const series=it.kind==='series', guide=it.meta?.episodeList || [];
  const err=panel.querySelector('[data-problem]');
  const fields=()=>({s:+f.season?.value,e:+f.episode?.value,minute:+f.minute.value,total:+f.total.value,url:f.watchUrl.value.trim()});
  const bad=text=>{err.textContent=text;};
  let lookup=0;

  function redraw(){
    const {minute,total,url}=fields(),bar=panel.querySelector('[data-bar]');
    bar.hidden=!total;
    bar.firstElementChild.style.width=Math.max(0,Math.min(100,minute/total*100))+'%';
    for (const a of panel.querySelectorAll('[data-free] a'))a.href=resumeLink(a.href,minute);
    panel.querySelector('[data-mine]').innerHTML=safeUrl(url)?link(resumeLink(url,minute),'Открыть мою ссылку'+(minute?' · '+minute+' мин':''),'btn'):'';
  }
  function sources(){
    const run=++lookup;
    fillSources(panel,it,fields(),guide,()=>run===lookup);
  }
  function updateSources(){
    sources();
    redraw();
  }
  form.oninput=event=>{
    bad('');
    if(['season','episode'].includes(event.target.name)){
      const {s,e}=fields(),back=s===p.s && e===p.e;
      f.minute.value=back?p.minute:0;
      f.watchUrl.value=back?p.url:'';
      f.total.value=(back?p.total:guide.find(x=>x.s===s&&x.e===e)?.rt || it.meta?.runtime) || '';
      updateSources();
    }else redraw();
  };
  form.onsubmit=async ev=>{
    ev.preventDefault();
    let changes;
    try{changes=trackingPatch(it,fields());}catch(e){bad(e.message);return;}
    document.activeElement?.blur();
    try{
      const item=await patch(it.id,changes);
      if(item?.user?.watch)toast('Место сохранено');
    }catch{ /* patch displays its own error and restores the snapshot */ }
  };
  panel.querySelector('[data-finish]')?.addEventListener('click',async()=>{
    if(!series){bus.emit('complete',it.id);return;}
    const {s,e}=fields();
    if(p.marked && (p.s!==s || p.e!==e)){bad('Сначала сохраните новую позицию.');return;}
    try{
      const saved=await patch(it.id,finishEpisode(it,s,e));
      if(saved && watchState(saved).complete)toast('Все серии просмотрены',{action:'Завершить',onAction:()=>bus.emit('complete',it.id)});
    }catch(e){bad(e.message);}
  });
  panel.querySelector('[data-file]').onchange=ev=>{
    const file=ev.target.files[0];ev.target.value='';
    if(!file)return;
    try{
      const pos=trackingPatch(it,fields()).user.watch;
      localPlayer(it,pos,file);
    }catch(e){bad(e.message);}
  };
  updateSources();
}

// A local file never leaves the device. Browsers require selecting it again
// after reload. Only the position is saved alongside the current item.
function localPlayer(it,pos,file){
  const src=URL.createObjectURL(file);
  const modal=openModal('<div class="player"><video controls playsinline></video></div><p class="player-cap" aria-live="polite">Позиция сохраняется на этом устройстве. После перезагрузки выберите файл снова.</p>',
    {cls:'video',label:title(it),onClose:()=>{
      video.pause();remember();
      window.removeEventListener('pagehide',remember);
      URL.revokeObjectURL(src);
    }});
  const video=modal.el.querySelector('video'),label=modal.el.querySelector('p');
  let last=-1,hasPlayed=false;
  function remember(){
    if(!hasPlayed||!Number.isFinite(video.duration))return;
    const minute=Math.floor(video.currentTime/60);
    if(last===minute)return;
    last=minute;
    patch(it.id,trackingPatch(it,{...pos,minute,total:Math.ceil(video.duration/60)}))
      .then(saved=>{if(saved && last===minute)label.textContent='Сохранено · '+minute+' мин';})
      .catch(()=>{last=-1;label.textContent='Не удалось сохранить позицию';});
  }
  video.onloadedmetadata=()=>{if(pos.minute*60<video.duration)video.currentTime=pos.minute*60;};
  video.onplaying=()=>{hasPlayed=true;};
  video.ontimeupdate=video.onpause=remember;
  video.onerror=()=>{label.textContent='Браузер не смог открыть этот файл';};
  window.addEventListener('pagehide',remember);
  video.src=src;
}
