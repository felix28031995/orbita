import {API,S,upsert,patch} from '../state.js';
import {booksOnly,enabled} from '../sections.js';
import {bus,title,toast} from '../util.js';
import {confirmModal} from '../dialogs.js';
import {readBook} from './format.js';
import {renderSources,downloadFile,editionsFor} from './sources.js';
import {listFiles,attach,discard,readText,checkSpace,setSetting,getSetting} from './storage.js';
import {showReader} from './view.js';
import {autoChoiceFor,createAutoQueue} from './auto-queue.js';
import {autoAvailability,autoOptions,explainAvailability,findAutoEdition,lookupAutoEdition} from './auto-source.js';

const css=document.createElement('link');
css.rel='stylesheet';css.href=new URL('./reader.css',import.meta.url).href;document.head.append(css);

let busy=false;
const supported=()=>window.ORBITA_WEB && window.__orbitaIDB && enabled('book');
const inBooks=()=>booksOnly() || S.filter.kind==='book';
const itemFor=id=>S.items.find(it=>it.kind==='book' && it.id===id);
const fail=e=>toast(e.name==='Error'?e.message:'Браузер не смог сохранить книгу. Проверьте свободное место и доступ к хранилищу.',{kind:'err'});
// Only explicit adds queue files; loading or importing the library does not.
const localAdds=new WeakSet();
const recordKey=id=>'book-auto:'+id;
function bookCheckSpace(rows,book,id){
  try{checkSpace(rows,book,id)}
  catch(e){e.code='BOOK_QUOTA';throw e;}
}
export const autoDownload=createAutoQueue({getItem:itemFor,listFiles,downloadFile,readBook,checkSpace:bookCheckSpace,attach,
 resolveEdition:lookupAutoEdition,availability:explainAvailability,supported,
 recall:id=>getSetting(recordKey(id)),remember:(id,record)=>setSetting(recordKey(id),record)});
export {findAutoEdition,autoAvailability};
export async function lookupBookFile(id){
 if(!supported()||!itemFor(id))return null;
 return (await listFiles()).find(entry=>entry.id===id)||null;
}
export async function openBookFile(id){
 try{const entry=await lookupBookFile(id);if(!entry)return false;return !!(await open(entry));}
 catch(e){fail(e);return false;}
}
const noFileStatus={
 preview:'Есть только отрывок, полного файла нет.', online:'Есть чтение онлайн, скачиваемого файла нет.',
 paid:'Есть платное издание, проверенного бесплатного файла нет.',writing:'Публикация ещё не завершена.',
 catalog:'Есть карточка издания, полный файл не найден.',edition:'Проверенного файла именно этого издания нет.',
 external:'Скачать можно на сайте источника; автоматическая загрузка недоступна.',
 language:'Нет проверенного файла на выбранном языке.', missing:'Проверенного полного файла нет.',
 changed:'Загрузка отменена: карточка изменилась.',removed:'Загрузка отменена.'
};
function showAutoNotice(it,state){
  if(!state||!itemFor(it.id))return;
  if(state.status==='downloaded'&&state.reason!=='manual'){
   toast('Файл готов · '+title(it)+(state.language?' · '+state.language:''),{action:'Читать',onAction:()=>openBookFile(it.id)});return;
  }
  if(state.status==='error')toast(state.error||'Файл не загрузился.',{action:'Повторить',onAction:()=>retryBook(it)});
  else if(state.status==='no_file'&&state.reason!=='removed')toast(noFileStatus[state.reason]||noFileStatus.missing,{ms:3600});
}
async function retryBook(it){
 const opts=getSetting(recordKey(it.id))?.opts;
 if(opts?.hash&&!lookupAutoEdition(it,opts)){
  try{await (await import('./sources.js')).discoverBooks();}
  catch{toast('Не удалось проверить источник. Попробуйте ещё раз.');return;}
 }
 return autoDownload.retry(it.id).then(result=>showAutoNotice(it,result));
}
const onBookAdded=async it=>{
 if(it?.kind!=='book'||localAdds.has(it))return;
 const choice=autoChoiceFor(it); // WeakMap populated by actual add, never passed to external services
 const opts=autoOptions(choice||it);
 if(!choice&&it.meta?.author&&!lookupAutoEdition(it,opts)){
   // Explicit manual add. Only the public corpus index is requested.
   await import('./sources.js').then(m=>m.discoverBooks()).catch(()=>{});
 }
 autoDownload.enqueue(it,opts).then(result=>{
  if(result?.status==='downloaded')renderLocalBooks();
  if(!choice?.silent)showAutoNotice(it,result);
 });
};
bus.on('added',onBookAdded);
bus.on('book-file-added',onBookAdded);

function button(root,label,action,cls=''){
  const b=document.createElement('button');b.type='button';b.className='btn '+cls;
  b.textContent=label;b.onclick=action;root.append(b);return b;
}
function upload(root,it){
  const input=document.createElement('input');input.type='file';input.hidden=true;
  input.accept='.epub,.fb2,.txt,application/epub+zip,application/x-fictionbook+xml,text/plain';
  input.dataset.localFile='';
  const b=button(root,it?'Загрузить файл':'Загрузить книгу',()=>input.click(),'lr-upload');
  b.title='EPUB, FB2, TXT · Только в этом браузере';
  input.onchange=()=>{
    const file=input.files[0];input.value='';
    if(file)importFile(file,it,b);
  };
  root.append(input);
}
async function importFile(file,it,b,edition){
    if(busy)return;
    const label=b.textContent;
    let release=it?autoDownload.beginManual(it.id):null;
    b.disabled=busy=true;b.textContent='Открываю…';
    try{
      const book=await readBook(file,{prose:edition?.provider==='GITenberg'}),rows=await listFiles();
      if(edition){book.title=edition.title+' · '+edition.language;book.author=edition.author}
      if(!supported())return;
      const same=rows.find(f=>f.hash===book.hash && itemFor(f.id));
      if(same && (!it||it.id===same.id))return await open(same);
      let card=it;
      if(!card){
        const key=s=>(s||'').trim().toLowerCase();
        const matches=S.items.filter(t=>t.kind==='book' && key(title(t))===key(book.title) &&
          (!t.meta?.author || !book.author || key(t.meta.author)===key(book.author)));
        if(matches.length===1 && await confirmModal('На полке уже есть «'+title(matches[0])+'». Прикрепить файл к этой карточке?',{ok:'Прикрепить',cancel:'Создать новую'}))card=matches[0];
      }
      if(card&&!release)release=autoDownload.beginManual(card.id);
      if(card && rows.some(r=>r.id===card.id) && !await confirmModal('Заменить местный файл и его позицию? Ссылка и оценка останутся.',{ok:'Заменить',danger:true}))return;
      if(!supported() || (card&&!itemFor(card.id)))return;
      checkSpace(rows,book,card?.id);
      if(!card){
        // This build handles API.addManual entirely inside web/boot.js. Never put book text into the app DB.
        const {item}=await API.addManual({kind:'book',titleRu:book.title,author:book.author,status:'progress'});
        upsert(item);localAdds.add(item);bus.emit('added',item);card=item;
      }
      if(edition){book.language=edition.language;book.source=edition.provider;}
      const entry=await attach(card.id,book);
      autoDownload.registered(entry);
      bus.emit('items',{changed:card.id});
      await open(entry);
    }catch(e){fail(e)}
    finally{release?.();busy=b.disabled=false;b.textContent=label}
}
async function open(entry){
  try{
    if(!itemFor(entry.id)||!supported()||document.querySelector('.lr-reader'))return;
    entry=(await listFiles()).find(r=>r.id===entry.id);
    if(!entry)throw Error('Файл недоступен.');
    const chapters=await readText(entry.id);
    if(!chapters?.length)throw Error('Файл недоступен. Загрузите его заново из карточки.');
    showReader(entry,chapters,()=>bus.emit('items',{changed:entry.id}));
    // Открыли книгу из планов — значит, начали читать: она появится в «Продолжить».
    const item=itemFor(entry.id);
    if(item?.status==='planned')patch(item.id,{status:'progress'}).catch(()=>{});
    return true;
  }catch(e){fail(e)}
}
export const hasReadingPosition=entry=>!!(entry&&(entry.pct>0||entry.chapter>0||entry.para>0||entry.offset>0||entry.top===false));
function resume(root,entry){
  const label=title(itemFor(entry.id));
  const b=button(root,'',()=>open(entry),'lr-resume');
  const action=document.createElement('b'),name=document.createElement('span'),pct=document.createElement('strong');
  action.textContent=hasReadingPosition(entry)?'Продолжить чтение':'Начать читать';name.textContent=label;pct.textContent=entry.pct+'%';
  b.title=label;b.append(action,name,pct);
  b.style.setProperty('--read',entry.pct+'%');
}

export async function renderLocalBooks(){
  const filters=document.querySelector('#page-library .filters');
  if(!filters)return;
  let row=document.getElementById('reader-shelf');
  if(!row){row=document.createElement('div');row.id='reader-shelf';filters.append(row)}
  row.hidden=true;row.replaceChildren();
  if(!supported() || !(inBooks()||S.filter.kind==='all'))return;
  const slot=document.createElement('div');slot.className='lr-actions';row.append(slot);
  try{
    const rows=await listFiles();
    if(!slot.isConnected || !supported())return;
    const latest=rows.filter(({id})=>{const it=itemFor(id);return it && !['done','dropped'].includes(it.status)}).sort((a,b)=>b.updated-a.updated)[0];
    if(latest)resume(slot,latest);
    if(inBooks()){
      upload(slot);
      if(!latest){
        const hint=document.createElement('small');hint.textContent='EPUB, FB2, TXT · На этом устройстве';slot.append(hint);
      }
    }
    row.hidden=!slot.childElementCount;
  }catch{if(inBooks()&&slot.isConnected){row.hidden=false;slot.textContent='Разрешите хранение данных, чтобы загружать книги.'}}
}
export async function bindLocalBook(el,it){
  const external=el.querySelector('.book-reading');
  if(!external||!supported())return;
  const section=document.createElement('section');section.className='d-sec lr-detail';
  section.innerHTML='<h2>Читать в Орбите</h2><div class="book-row"></div><p class="muted small">EPUB без защиты, FB2 или TXT. Текст и место чтения сохраняются только в этом браузере. В копию коллекции текст не входит.</p>';
  external.before(section);
  const actions=el.querySelector('.d-actions');
  const quick=actions&&document.createElement('span');
  if(quick){quick.className='lr-quick';actions.prepend(quick);}
  const slot=section.querySelector('.book-row');
  let revision=0,unsub;
  const redraw=async()=>{
    if(!section.isConnected){unsub?.();return;}
    const ver=++revision;
    try{
      const entry=await lookupBookFile(it.id);
      if(ver!==revision||!section.isConnected)return;
      slot.replaceChildren();section.querySelector('.lr-sources')?.remove();
      // Keep the main action beside the status, not below the notes or cover controls.
      quick?.replaceChildren();
      if(quick){
        if(entry){
          button(quick,hasReadingPosition(entry)?'Продолжить чтение'+(entry.pct?' · '+entry.pct+'%':''):'Читать',()=>open(entry),'primary');
        }else{
          const state=autoDownload.state(it.id);
          const link=external.querySelector('a.btn.primary');
          if(state?.status==='queued'||state?.status==='downloading'){
            const b=button(quick,state.status==='queued'?'В очереди':'Загружаю книгу…',()=>{},'primary');b.disabled=true;
          }else if(state?.status==='error'){
            button(quick,'Повторить загрузку',()=>retryBook(it),'primary');
          }else if(link&&!link.textContent.includes('Найти')){
            const a=link.cloneNode(true);
            a.textContent=link.textContent.includes('Продолжить')?'Продолжить онлайн ↗':link.hostname==='loveread.me'?'Читать на LoveRead ↗':'Читать онлайн ↗';quick.append(a);
          }else if(findAutoEdition(it)&&state?.reason!=='edition'){
            button(quick,'Скачать и читать',async()=>{
              const done=await autoDownload.enqueue(it,autoOptions(it));
              if(done?.status==='downloaded')openBookFile(it.id);
              else showAutoNotice(it,done);
            },'primary');
          }else{
            button(quick,'Найти файл',()=>import('../book-search.js').then(m=>m.searchBooksDialog([title(it),it.meta?.author].filter(Boolean).join(', '))),'ghost');
          }
        }
      }
      if(entry){
        if(entry.source){const source=document.createElement('small');source.className='lr-source-status muted';source.textContent='Готово · '+entry.source+(entry.language?' · '+entry.language:'');slot.append(source);}
        resume(slot,entry);
        button(slot,'Удалить файл',async()=>{
          if(!await confirmModal('Удалить текст и место чтения из этого браузера? Карточка, оценка и внешняя закладка останутся.',{ok:'Удалить файл',danger:true}))return;
          try{autoDownload.forget(it.id);await discard(it.id);bus.emit('items',{changed:it.id});await redraw();}catch(e){fail(e);}
        },'ghost');
        return;
      }
      const state=autoDownload.state(it.id);
      const hint=document.createElement('small');hint.className='lr-source-status muted';hint.setAttribute('role','status');
      slot.append(hint);
      if(state?.status==='queued'||state?.status==='downloading'){
        hint.textContent=state.status==='queued'?'Файл в очереди.':'Загружаю и проверяю полный файл…';
      }else if(state?.status==='error'){
        hint.textContent=state.error||'Файл не загрузился.';
        button(slot,'Повторить',()=>retryBook(it),'lr-retry');
      }else if(state?.status==='no_file'){
        hint.textContent=noFileStatus[state.reason]||noFileStatus.missing;
      }else if(!findAutoEdition(it)){
        hint.textContent=noFileStatus[autoAvailability(it)?.reason]||noFileStatus.missing;
      }else hint.remove();
      upload(slot,it);
      renderSources(section,title(it),it.meta?.author,(file,b,edition)=>importFile(file,it,b,edition));
    }catch{if(ver===revision&&section.isConnected)slot.textContent='Хранилище браузера недоступно.';}
  };
  unsub=autoDownload.subscribe(id=>{if(id===it.id)redraw();else if(!section.isConnected)unsub();});
  await redraw();
}
