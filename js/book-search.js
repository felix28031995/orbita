import {bookCover,coverFor,downloadBookCover} from './book-covers.js';
import {catalog} from './book-recs.js';
import {openModal} from './dialogs.js';
import {addBookDialog} from './books.js';
import {esc,toast} from './util.js';
import {API,upsert} from './state.js';
import {freeEdition,lookForLoveRead,googleLoveRead} from './free-editions.js';
import {looseReferences,hasLove,canLookupLove,isLinkQuery,seriesReferences,exactLove} from './love-index.js';
import {loveResult,showLoveSearch} from './love-search.js';
import {readingTarget} from './reading-url.js';
import {lookupSeries,seriesIdFor} from './book-series.js';
import {openBookSeries} from './book-series-ui.js';
import {parseQuery,rankEditions,knownBooks,languageName,deepRemote,trustedBookLink,bookSourceSearch} from './book-search-deep.js';

const extraSeries=[...seriesReferences(catalog),...looseReferences];
const labels={file:'Полный файл',library:'Скачать у источника',online:'Читать онлайн',reference:'Внешняя ссылка',catalog:'Только каталог'};
const languageOptions=Object.entries({any:'Все языки',...languageName});
const loadReader=()=>import('./reader/sources.js').catch(()=>null);
function linkFor(book){
 const link=trustedBookLink(book.link||book.source);
 return link?'<a class="link small" href="'+esc(link)+'" target="_blank" rel="noopener noreferrer">'+
  esc(hasLove(book)?'Открыть на LoveRead ↗':book.access==='file'?'Скачать ↗':book.access==='library'?'К скачиванию ↗':book.access==='online'?'Читать ↗':'Открыть источник ↗')+'</a>':'';
}
function saveFile(file){
 const url=URL.createObjectURL(file),a=document.createElement('a');
 a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30_000);
}
export function searchBooksDialog(prefill='',{coverForId=null,pickLove=null}={}){
 let disposeLove,closed=false;
 let request,queued,timer,results=[],remote=[],loveOnly=!!pickLove,reader=null,local=knownBooks(catalog,[],null,freeEdition),lastStart=0;
 const dialog=openModal('<div class="add book-search">'+
  '<h2>'+(coverForId?'Найти обложку':pickLove?'Ссылка с LoveRead':'Поиск книг')+'</h2>'+
  '<p class="sub">'+(coverForId?'Для поиска отправим запрос в каталоги.':
    'Для поиска в интернете отправим только запрос. Поиск LoveRead работает через Google.')+'</p>'+
  '<form class="book-row book-search-form"><label>'+(pickLove?'Книга, автор, серия или ссылка':'Название, автор, серия или ISBN')+
  '<input type="search" name="title" value="'+esc(typeof prefill==='string'?prefill:'')+'" autofocus maxlength="1600" autocomplete="off"></label>'+
  '<label'+(pickLove?' hidden':'')+'>Язык издания<select name="lang">'+languageOptions.map(([id,n])=>'<option value="'+esc(id)+'">'+esc(n)+'</option>').join('')+'</select></label>'+
  '<button class="btn primary" type="submit">Найти</button></form>'+
  (coverForId||pickLove?'':'<div class="lr-actions">'+
   '<button class="btn ghost" type="button" data-love>Искать по LoveRead</button>'+
   '<label class="small"><input type="checkbox" data-downloads> Только со скачиванием</label></div>')+
  '<p class="hint" role="status">Введите название, серию с номером тома или автора.'+
  (coverForId?'':' Можно вставить ссылку на книгу с LoveRead.')+'</p>'+
  '<div data-love-tools class="lr-links"></div><div class="results" aria-label="Найденные книги"></div>'+
  '<div data-love-remote></div><div class="hint" data-more></div>'+
  (coverForId||pickLove?'':'<button class="link" data-manual type="button">Добавить вручную</button>')+'</div>',
  {cls:'wide',label:coverForId?'Найти обложку':pickLove?'Поиск LoveRead':'Найти книгу',onClose(){
    closed=true;clearTimeout(timer);request?.abort();queued=null;disposeLove?.();
  }});
 const form=dialog.el.querySelector('form'),input=form.elements.title,lang=form.elements.lang;
 const out=dialog.el.querySelector('.results'),status=dialog.el.querySelector('[role=status]'),only=dialog.el.querySelector('[data-downloads]');
 const more=dialog.el.querySelector('[data-more]'),query=()=>parseQuery(input.value,lang.value);
 const loveBtn=dialog.el.querySelector('[data-love]');
 const tools=dialog.el.querySelector('[data-love-tools]'),host=dialog.el.querySelector('[data-love-remote]');
 const poolLove=()=>[...local.filter(hasLove),...extraSeries];
 const choose=book=>{
  if(closed)return;
  dialog.close();
  if(pickLove)pickLove(book);else addBookDialog('',book);
 };
 const selectLove=book=>{
  const id=readingTarget(book.link)?.id;
  const known=poolLove().find(row=>readingTarget(row.link)?.id===id);
  choose(known?{...known,...book,title:known.title,author:known.author}:book);
 };
 const mobileTips=()=>{
  if(loveOnly||coverForId)return;
  const spaces=bookSourceSearch(query()).map(x=>'<a class="link small" href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">'+esc(x.label)+' ↗</a>');
  if(canLookupLove(query()))spaces.unshift('<a class="link small" href="'+esc(lookForLoveRead(query().raw))+'" target="_blank" rel="noopener noreferrer">На LoveRead ↗</a>');
  more.innerHTML=spaces.length&&!coverForId?'<p class="small">Другие источники · '+spaces.join(' · ')+'</p>':'';
 };
 const draw=()=>{
  const pool=loveOnly?poolLove():[...local,...remote,...extraSeries];
  results=rankEditions(pool,query(),{coverFor,downloadsOnly:!!only?.checked,imagesOnly:!!coverForId});
  if(loveOnly)results=exactLove(results,query());
  out.innerHTML=results.map((b,i)=>{
   const action=b.fileRecord&&reader?.downloadFile?
    '<button data-get="'+i+'" type="button" class="link small">Скачать '+esc(b.format)+'</button>':linkFor(b);
   const tag=labels[b.access]||labels.catalog;
   const sid=seriesIdFor(b), series=sid&&lookupSeries(sid);
   const wholeSeries=series&&!pickLove?'<button class="link small" data-series-link="'+esc(sid)+'" type="button">Серия: '+esc(series.title)+' ↗</button>':'';
   const details=[b.author,b.volume?'Том '+b.volume:null,b.language?languageName[b.language]||b.language:'Язык не указан',b.format,b.year,b.isbn?.[0]?'ISBN '+b.isbn[0]:null].filter(Boolean).join(' · ');
   return '<div class="deep-book-result"><button class="res" data-hit="'+i+'" type="button">'+
    '<span class="rimg book-result-cover">'+bookCover(b)+'</span><span class="rtx"><b>'+esc(b.title)+'</b><small>'+esc(details)+
    '</small></span><span class="rsrc">'+esc(hasLove(b)?'LoveRead':b.provider||'Каталог полки')+'</span></button>'+
    (coverForId?'':'<div class="book-row small" style="padding:0 10px 8px;gap:8px;align-items:center">'+
     '<span class="pill">'+esc(tag)+'</span>'+wholeSeries+action+(b.note?'<span class="muted">'+esc(b.note)+'</span>':'')+'</div>')+'</div>';
  }).join('');
 };
 const clear=()=>{
  clearTimeout(timer);queued=null;request?.abort();remote=[];
  disposeLove?.();disposeLove=null;tools.replaceChildren();more.replaceChildren();
  out.replaceChildren();results=[];
 };
 const mode=active=>{
  loveOnly=active;
  const panel=dialog.el.querySelector('.book-search');
  panel.classList.toggle('lr-active',active);
  panel.querySelector('h2').textContent=active?'Поиск LoveRead':'Поиск книг';
  panel.querySelector('.sub').textContent=active?'Google ищет по страницам LoveRead.':
   'Для поиска в интернете отправим только запрос. Поиск LoveRead работает через Google.';
  input.parentElement.firstChild.textContent=active?'Книга, автор, серия или ссылка':'Название, автор, серия или ISBN';
  lang.parentElement.hidden=active;
  out.classList.toggle('lr-local',active);
  if(loveBtn){
   loveBtn.textContent=active?'← Все источники':'Искать по LoveRead';
   if(active)only.checked=false;
  }
 };
 const fromLink=()=>{
  const raw=input.value.trim();
  if(!isLinkQuery(raw)){
   if(raw.length<=120)return false;
   status.textContent='Сократите запрос до 120 символов.';return true;
  }
  const book=coverForId?null:loveResult(raw);
  if(!book){status.textContent=coverForId?'Для поиска обложки введите название.':'Нужна ссылка на конкретную книгу LoveRead или её название.';return true;}
  const target=readingTarget(raw);
  const known=poolLove().find(b=>readingTarget(b.link)?.id===target.id);
  status.textContent=(known?[known.title,known.author].filter(Boolean).join(' · '):'Книга № '+target.id+' на LoveRead')+
   (target.page>1?' · стр. '+target.page:'');
  const btn=document.createElement('button');btn.type='button';btn.className='btn ghost';
  btn.textContent=pickLove?'Выбрать для книги':'Добавить по ссылке';
  btn.onclick=()=>selectLove({...book,link:target.url,keepPage:true});
  tools.append(btn);return true;
 };
 const refresh=()=>{
  clear();
  if(fromLink())return;
  const q=query();
  if(q.raw.length<2){status.textContent='Введите хотя бы два символа.';return;}
  if(q.invalidISBN){status.textContent='Проверьте контрольную цифру ISBN.';return;}
  mobileTips();draw();
  status.textContent=loveOnly?'Нажмите «Найти» для поиска на LoveRead.':
   results.length?'Найдены совпадения. Выберите книгу или продолжите поиск в интернете.':'Выберите источник для поиска в интернете.';
 };
 const searchLove=()=>{
  clear();
  if(fromLink())return;
  const q=query();
  if(!canLookupLove(q)){
   status.textContent=q.language&&q.language!=='ru'?'Для LoveRead выберите русский или все языки.':
    'Введите название, автора или серию. Для ISBN используйте общий поиск.';input.focus();return;
  }
  mode(true);draw();
  tools.innerHTML='<span>Искать отдельно</span>'+
   '<a class="link small" href="'+esc(lookForLoveRead(q.raw))+'" target="_blank" rel="noopener noreferrer">LoveRead ↗</a>'+
   '<a class="link small" href="'+esc(googleLoveRead(q.raw))+'" target="_blank" rel="noopener noreferrer">Google ↗</a>';
  status.textContent='Ищу на LoveRead…';
  const messages={
   results:pickLove?'Выберите книгу, чтобы привязать ссылку.':'Выберите книгу или откройте её на LoveRead.',
   none:'В интернете совпадений нет. Попробуйте фамилию автора или часть названия.',
   timeout:'Поиск занимает больше времени. Можно открыть запрос по ссылкам ниже.',
   unavailable:'Встроенный поиск недоступен. Откройте запрос по ссылке ниже или вставьте адрес книги.'
  };
  disposeLove=showLoveSearch(host,q.raw,{attach:!!pickLove,onSelect:selectLove,
   onStatus:state=>{if(!closed)status.textContent=messages[state];}});
 };
 if(loveBtn)loveBtn.onclick=()=>{
  if(loveOnly){mode(false);refresh();return;}
  if(!input.value.trim()){mode(true);refresh();input.focus();return;}
  searchLove();
 };
 const check=async q=>{
  if(queued!==q)return;
  lastStart=Date.now();
  const ctl=new AbortController();request=ctl;
  status.textContent='Проверяю книжные каталоги…';
  const info=await deepRemote(q,local,ctl.signal,hits=>{
   if(ctl.signal.aborted||request!==ctl)return;
   remote=hits.slice();draw();
  });
  if(ctl.signal.aborted||request!==ctl)return;
  const hasDownload=results.some(b=>['file','library'].includes(b.access));
  status.textContent=(info.failed.length?'Не ответили: '+info.failed.join(', ')+'. ':'')+
   (coverForId?(results.length?'Выберите нужную обложку.':'Обложки не найдены.'):
    hasDownload?'Доступные способы скачивания показаны под книгой.':
    results.length?'Подтверждённого полного файла не найдено. Ниже есть карточки изданий.':
    'Подтверждённого полного файла не найдено. Уточните язык, автора или ISBN.');
 };
 form.onsubmit=e=>{
  e.preventDefault();
  if(isLinkQuery(input.value)){
   refresh();tools.querySelector('button')?.click();return;
  }
  if(loveOnly){searchLove();return;}
  refresh();
  const q=query();if(q.invalidISBN||q.raw.length<2||input.value.trim().length>120)return;
  queued=q;timer=setTimeout(()=>check(q),Math.max(0,lastStart+1250-Date.now()));
 };
 input.addEventListener('input',refresh);
 lang.addEventListener('change',refresh);
 only?.addEventListener('change',()=>{
  if(isLinkQuery(input.value))return;
  draw();
 });
 out.onclick=async e=>{
  const series=e.target.closest('[data-series-link]');
  if(series){
   const id=series.dataset.seriesLink;if(!lookupSeries(id))return;
   dialog.close();openBookSeries(id,addBookDialog);return;
  }
  const get=e.target.closest('[data-get]');
  if(get){
   const b=results[+get.dataset.get];if(!b?.fileRecord||get.disabled||!reader?.downloadFile)return;
   get.disabled=true;get.textContent='Проверяю файл…';
   try{saveFile(await reader.downloadFile(b.fileRecord));toast('Скачивание началось');}
   catch{toast('Не удалось проверить файл у источника. Попробуйте позже.',{kind:'err'});}
   finally{get.disabled=false;get.textContent='Скачать '+b.format;}
   return;
  }
  const btn=e.target.closest('[data-hit]'),book=btn&&results[+btn.dataset.hit];
  if(!book||btn.disabled)return;
  if(!coverForId){choose(hasLove(book)?{...book,externalLove:true}:book);return;}
  request?.abort();btn.disabled=true;
  try{
   const data=await downloadBookCover(book);
   const r=await API.patch(coverForId,{posterUpload:data,posterUrl:data?null:coverFor(book)});
   if(!r.item.images?.poster)throw Error('Не удалось сохранить обложку');
   upsert(r.item);dialog.close();toast('Обложка обновлена');
  }catch(err){toast(err.message||'Не удалось сохранить обложку',{kind:'err'});}
  finally{btn.disabled=false;}
 };
 dialog.el.querySelector('[data-manual]')?.addEventListener('click',()=>{const name=input.value.trim();dialog.close();addBookDialog(isLinkQuery(name)?'':name);});
 loadReader().then(module=>{
  if(closed||!module||!dialog.el.isConnected)return;
  reader=module;local=knownBooks(catalog,module.sourceBooks||[],module.editionsFor,freeEdition);
  if(query().raw.length>=2){if(disposeLove||queued||request&&!request.signal.aborted)draw();else refresh();}
 });
 if(pickLove){mode(true);searchLove();}else if(input.value.trim().length>=2)refresh();else out.replaceChildren();
 return dialog;
}