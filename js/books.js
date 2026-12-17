import {lookupSeries,seriesIdFor,seriesCountLabel,volumeOf} from './book-series.js';
import {openBookSeries} from './book-series-ui.js';
import {rememberAutoChoice} from './reader/auto-queue.js';
import {attachOpenLookup} from './open-edition.js';
import {S, API, upsert, patch} from './state.js';
import {openModal} from './dialogs.js';
import {esc, bus, toast, title} from './util.js';
import {readingTarget,bookBookmark,readingLocation} from './reading-url.js';
import {freeEdition,lookForLoveRead} from './free-editions.js';
import {bookCover,coverFor,downloadBookCover,normalizeBook} from './book-covers.js';
import {buildBookRecommendations, focuses, recKey, topics, findCatalogBook} from './book-recs.js';

let recsRoot;
bus.on('items',()=>{ if(recsRoot?.closest('.page.on')) renderBookRecommendations(recsRoot); });
const topicOptions = () => topics.map(t=>'<option>'+esc(t)+'</option>').join('');

const bookAdds=new Map();
const keyOf=(name,author)=>normalizeBook(name)+'|'+normalizeBook(author);
function existingBook(name,author,suggest){
  const wanted=suggest?.volume?volumeOf({kind:'book',meta:{titleRu:name,author}}):null;
  return S.allItems.find(it=>it.kind==='book'&&(
    wanted&&volumeOf(it)?.key===wanted.key ||
    keyOf(title(it),it.meta?.author)===keyOf(name,author)
  ))||null;
}
async function rememberBook(payload,choice){
 const key=keyOf(payload.titleRu,payload.author);
 if(bookAdds.has(key))return bookAdds.get(key);
 const add=async()=>{
  const existing=existingBook(payload.titleRu,payload.author,choice);
  const item=existing||((await API.addManual(payload)).item);
  if(!existing)upsert(item);
  // A verified, specifically selected edition survives the dialog without
  // foreign metadata being sent back to any catalog or stored as a file URL.
  if(!choice?.shelfOnly){rememberAutoChoice(item,choice);bus.emit(choice?.silent?'book-file-added':'added',item);}
  return {item,existing:!!existing};
 };
 const job=add();
 bookAdds.set(key,job);
 try{return await job;} finally{bookAdds.delete(key);}
}
export async function addBookSeriesCandidate(book,{download=false}={}){
 if(!book?.title||!book?.author||!Number.isInteger(book.volume)||book.volume<1||book.supplement)
  throw Error('Для этого тома нужны точные название и автор.');
 const reading=readingTarget(book.free?.url||freeEdition(book.title,book.author)?.url);
 const saved=await rememberBook({kind:'book',titleRu:book.title,author:book.author,genre:book.genre||'',
   themes:book.tags||[],setting:book.setting||'',voice:book.narrative?.join(', ')||'',
   places:book.dimensions||[],readingUrl:reading?.url||'',posterUrl:coverFor(book)}, {...book,silent:true,shelfOnly:!download});
 return saved.item;
}

export function addBookDialog(prefill='', suggestion=null) {
  const match=suggestion || findCatalogBook(prefill);
  const otherLanguage=match?.language&&!['ru','русский'].includes(match.language);
  const readingFor=(name,author)=>{
    if(match&&keyOf(name,author)===keyOf(match.title,match.author)){
      if(otherLanguage)return '';
      const chosen=readingTarget(match.link||match.free?.url);
      if(chosen?.provider==='LoveRead')return match.keepPage?chosen.url:chosen.startUrl;
    }
    return freeEdition(name,author)?.url||'';
  };
  const m=openModal(`<form class="manual"><h2>Добавить книгу</h2>
  ${match?'<div class="book-add-preview">'+bookCover(match)+'<span class="muted small">'+(coverFor(match)?esc(match.coverLanguage||'Обложка подтянется на полку'):'Обложки у этого издания нет. Можно загрузить свою.')+'</span></div>':''}
  <div class="fgrid">
    <label>Название<input name="titleRu" value="${esc(match?.title||prefill)}" required maxlength="200" autofocus></label>
    <label>Автор<input name="author" value="${esc(match?.author||'')}" maxlength="160"></label>
    <label>Жанр<select name="genre"><option value="">Не выбран</option>${topicOptions()}</select></label>
    <label>Обложка<input name="poster" type="file" accept="image/jpeg,image/png,image/webp"></label>
    <label class="wide">Сеттинг<input name="setting" maxlength="160" placeholder="Например: Англия, XIX век" value="${esc(match?.setting||'')}"></label>
    <label class="wide">Темы сюжета<input name="themes" maxlength="200" placeholder="Например: взросление, месть" value="${esc(match?.tags?.join(', ')||'')}"></label>
    <label class="wide">Манера повествования<input name="voice" maxlength="160" placeholder="Например: первое лицо, медленный темп" value="${esc(match?.narrative?.join(', ')||'')}"></label>
    <label class="wide">Ссылка на книгу<input name="readingUrl" type="url" inputmode="url" value="${esc(readingFor(match?.title,match?.author))}" placeholder="LoveRead, Викитека или Author.Today"></label>
  </div>
  <p class="muted small">Ссылка необязательна. Её можно добавить позже. <a href="https://loveread.me/" target="_blank" rel="noopener noreferrer">Открыть LoveRead ↗</a></p>
  <div class="btns"><button type="button" class="btn ghost" data-c>Отмена</button><button type="submit" class="btn primary">Добавить</button></div>
  </form>`,{label:'Добавить книгу'});
  const f=m.el.querySelector('form');
  if(match?.genre)f.elements.genre.value=match.genre;
  const syncReading=()=>{f.elements.readingUrl.value=readingFor(f.elements.titleRu.value,f.elements.author.value);};
  if(!match?.externalLove)for(const field of ['titleRu','author'])f.elements[field].addEventListener('input',syncReading);
  f.querySelector('[data-c]').onclick=()=>m.close();
  f.onsubmit=async e=>{
    e.preventDefault();
    const d=new FormData(f), name=String(d.get('titleRu')).trim(), raw=String(d.get('readingUrl')).trim();
    if(!name)return;
    const link=raw?readingTarget(raw):null;
    if(raw&&!link){toast('Вставьте ссылку с LoveRead, Викитеки или Author.Today',{kind:'err'});return;}
    const file=d.get('poster');
    if(file?.size>3*1024*1024){toast('Обложка должна быть до 3 МБ',{kind:'err'});return;}
    const selected=findCatalogBook(name,d.get('author'));
    const submit=f.querySelector('[type=submit]');
    submit.disabled=true;
    try{
      const sameMatch=match&&normalizeBook(name)===normalizeBook(match.title)&&normalizeBook(d.get('author'))===normalizeBook(match.author);
      const automatic=match?.externalLove?{...selected,...match,title:name,author:d.get('author')}:sameMatch?match:selected;
      const poster=file?.size?await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=fail;r.readAsDataURL(file);}):await downloadBookCover(automatic);
      const result=await rememberBook({kind:'book',titleRu:name,author:d.get('author')||selected?.author||'',genre:d.get('genre')||selected?.genre||'',themes:String(d.get('themes')||'').toLowerCase().split(',').map(s=>s.trim()).filter(Boolean).slice(0,12).concat(selected?.tags||[]).filter((t,i,arr)=>arr.indexOf(t)===i),setting:d.get('setting'),voice:d.get('voice'),places:match?.dimensions||selected?.dimensions||[],readingUrl:link?.url||'',poster,posterUrl:poster?null:coverFor(automatic)},automatic);
      m.close();toast(result.existing?'Книга уже на полке.':result.item.images?.poster?'Книга добавлена с обложкой':'Книга добавлена без обложки. Её можно подобрать в карточке.');
    }catch(err){toast(err.message||'Не удалось сохранить книгу',{kind:'err'});}
    finally{submit.disabled=false;}
  };
  return m;
}

export function renderResumeReading(root, items, openBook){
  let recent=null;
  for(const item of items){
    if(item.kind!=='book'||item.status==='done'||item.status==='dropped')continue;
    const mark=bookBookmark(item.user);
    if(!mark)continue;
    const at=item.user?.readingBookmarkAt||item.updatedAt||item.addedAt||'';
    if(!recent||at>recent.at)recent={item,mark,at};
  }
  root.hidden=!recent;
  if(!recent){root.replaceChildren();delete root.dataset.key;return;}
  const {item,mark}=recent, key=item.id+'|'+mark.url+'|'+title(item);
  if(root.dataset.key===key)return;
  root.dataset.key=key;
  root.innerHTML=`<div class="resume-copy"><strong>${esc(title(item))}</strong><span>Закладка: ${esc(readingLocation(mark))}</span></div>
    <a class="btn primary" href="${esc(mark.url)}" target="_blank" rel="noopener noreferrer">Продолжить чтение</a>
    <button class="btn ghost" type="button" data-resume-book>К закладке</button>`;
  root.querySelector('[data-resume-book]').onclick=()=>openBook(item.id);
}

export function bookReadingHTML(it){
  const u=it.user||{}, saved=bookBookmark(u), source=readingTarget(u.readingUrl);
  const available=freeEdition(title(it),it.meta?.author);
  const target=saved||source||readingTarget(available?.url), href=target?.url||lookForLoveRead(title(it),it.meta?.author);
  return `<section class="d-sec book-reading" aria-label="Чтение">
    <h2>Чтение</h2>
    <div class="book-row">
      ${target?'<a class="btn primary" href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+(saved?'Продолжить чтение':target.provider==='LoveRead'?'Открыть на LoveRead ↗':'Начать читать')+'</a>':
       '<button type="button" class="btn primary" data-lookup-love>Найти на LoveRead</button><span class="small muted" role="status" data-lookup-status></span><a class="link small" href="'+esc(href)+'" target="_blank" rel="noopener noreferrer" data-lookup-more hidden>Открыть поиск на LoveRead ↗</a>'}
      ${saved?'<span class="muted" data-reading-location>Закладка: '+esc(readingLocation(saved))+'</span>':''}
    </div>
    ${!target&&it.meta?.author?'<button class="btn ghost" data-check-wiki>Проверить Викитеку</button><p class="small muted" role="status" data-wiki-status>Для поиска отправим только название книги.</p>':''}
    <form data-bookmark class="book-form book-bookmark">
      <label>Ссылка на страницу или главу<input name="url" type="text" inputmode="url" maxlength="1600" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="Например, адрес страницы LoveRead"></label>
      <button class="btn ghost" type="button" data-paste-bookmark hidden>Вставить ссылку</button>
      ${target?.provider==='LoveRead'?'<label class="book-page-number">Или номер страницы<input name="page" type="text" inputmode="numeric" pattern="[1-9][0-9]*" maxlength="8" placeholder="Например, 12"></label>':''}
      <button class="btn" type="submit">${target?'Сохранить закладку':'Сохранить ссылку'}</button>
    </form>
    <p class="muted small">Откройте книгу, скопируйте адрес текущей страницы и вернитесь сюда. Для LoveRead можно вместо адреса вписать номер страницы. Орбита не видит ваш прогресс на другом сайте.</p>
  </section>`;
}
export function bindBookReading(el,it) {
  attachOpenLookup(el,title(it),it.meta?.author);
  const f=el.querySelector('[data-bookmark]');
  if(!f)return;
  const search=el.querySelector('[data-lookup-love]');
  if(search)search.onclick=async()=>{
    const msg=el.querySelector('[data-lookup-status]'),more=el.querySelector('[data-lookup-more]');
    search.disabled=true;
    try{
      const {searchBooksDialog}=await import('./book-search.js');
      if(!search.isConnected)return;
      searchBooksDialog([title(it),it.meta?.author].filter(Boolean).join(', ').slice(0,120),{pickLove:book=>{
        if(!f.isConnected)return;
        const target=readingTarget(book.link);
        f.elements.url.value=target.page>1&&book.keepPage?target.url:'https://loveread.me/book-comments.php?book='+target.id;
        if(f.elements.page)f.elements.page.value='';
        msg.textContent=[book.title,book.author,'Проверьте ссылку и нажмите «Сохранить ссылку».'].filter(Boolean).join(' · ');
        more.hidden=true;f.elements.url.focus();
      }});
    }catch{msg.textContent='Откройте поиск и вставьте ссылку на книгу.';more.hidden=false;}
    finally{search.disabled=false;}
  };
  const paste=f.querySelector('[data-paste-bookmark]');
  if(navigator.clipboard?.readText){
    paste.hidden=false;
    paste.onclick=async()=>{
      try{const value=await navigator.clipboard.readText();if(value){f.elements.url.value=value.trim();if(f.elements.page)f.elements.page.value='';}else toast('Сначала скопируйте адрес страницы.');}
      catch{toast('Удерживайте поле ссылки и выберите «Вставить».');}
    };
  }
  f.onsubmit=async e=>{
    e.preventDefault();
    const raw=f.elements.url.value.trim(), page=f.elements.page?.value.trim();
    const source=readingTarget(it.user?.readingUrl)||readingTarget(freeEdition(title(it),it.meta?.author)?.url)||bookBookmark(it.user);
    let target=raw?readingTarget(raw):null;
    if(raw&&!target){toast('Нужна ссылка на книгу или страницу с LoveRead, Викитеки или Author.Today',{kind:'err'});return;}
    if(page&&!(target?.explicitPage)){
      const base=target||source;
      if(base?.provider==='LoveRead')target=readingTarget(base.startUrl.replace(/&p=1$/,'&p='+page));
    }
    if(!target){toast('Вставьте адрес страницы или введите её номер',{kind:'err'});return;}
    if(source&&source.id!==target.id){toast('Ссылка ведёт на другую книгу. Откройте её карточку.',{kind:'err'});return;}
    const user={readingUrl:source?.url||target.startUrl};
    if(target.explicitPage)user.readingBookmark=target.url;
    const button=f.querySelector('[type=submit]');button.disabled=true;
    try{
      const data=await API.patch(it.id,{user,...(target.explicitPage&&it.status==='planned'?{status:'progress'}:{})});
      f.elements.url.blur();f.elements.page?.blur();
      upsert(data.item);
      toast(target.explicitPage?'Закладка сохранена: '+readingLocation(target):'Ссылка сохранена. Чтобы запомнить место, укажите страницу или главу.');
    }catch(error){toast('Не удалось сохранить: '+error.message,{kind:'err'});}
    finally{button.disabled=false;}
  };
}

export function renderBookRecommendations(root,limit=9){
  recsRoot=root;
  const prefs=S.settings.bookDiscovery||{};
  const hidden=Array.isArray(prefs.hidden)?prefs.hidden:[];
  const rec=buildBookRecommendations(S.items,[],true,S.settings.bookTaste,{...prefs,hidden,limit});
  const switches={loveOnly:'Только LoveRead',fantasy:'Только фэнтези',academy:'Как в «Академии проклятий»',...focuses};
  if(rec.dislikedAcademy)delete switches.academy;
  const active={...prefs,academy:rec.academy,fantasy:rec.fantasy};
  const card=(row)=>{
    const idx=rec.rows.indexOf(row),id=seriesIdFor(row),series=id&&lookupSeries(id);
    const read=row.free.url?'<a class="btn primary" target="_blank" rel="noopener noreferrer" href="'+esc(row.free.url)+'">Читать · '+esc(row.free.label)+' ↗</a>':'';
    const name=series?.title||row.title;
    const sub=series?'Том '+row.volume+' · '+seriesCountLabel({...series,known:series.members.filter(b=>!b.supplement).length}):row.genre;
    return `<article class="d-sec book-rec" data-family="${row.family}" ${id?'data-series-card="'+esc(id)+'"':''}>
      ${bookCover(row)}
      <span class="eyebrow">${esc(row.free.label)} · ${esc(sub)}</span>
      <h2>${esc(name)}</h2>
      ${series&&name!==row.title?'<p class="series-next">'+esc(row.title)+'</p>':''}
      <p>${esc(row.author)}</p>
      ${row.hits.length?'<p class="small series-next">'+esc(row.hits.join(' · '))+'</p>':''}
      ${row.description?'<p>'+esc(row.description)+'</p>':''}
      ${row.reason?`<div class="rec-why"><h4>Почему вам понравится</h4>
        <p class="book-why">${esc(row.reason)}</p>
        ${row.referenceRating>=8?'<p class="small muted">Ваша оценка «'+esc(row.reference)+'» — '+esc(row.referenceRating)+'/10.</p>':''}
      </div>`:''}
      ${row.source?'<a class="muted small" href="'+esc(row.source)+'" rel="noopener noreferrer" target="_blank">Об издании ↗</a>':''}
      ${row.fileRecord?'<p class="small muted">Файл загрузится при добавлении на полку.</p>':''}
      <div class="book-row">${read}
        <button type="button" class="btn" data-rec="${idx}">${series?'Добавить том':'В список чтения'}</button>
        ${series?'<button type="button" class="btn" data-open-series="'+esc(id)+'">Открыть серию</button>':''}
      </div>
      <button type="button" class="link small" data-dismiss="${idx}">${series?'Скрыть серию':'Скрыть книгу'}</button>
    </article>`;
  };
  function group(id,label){
    const rows=rec.rows.filter(r=>r.family===id);
    return rows.length?`<section class="book-rec-group"><h2>${label}</h2><div class="book-recs">${rows.map(card).join('')}</div></section>`:'';
  }
  root.innerHTML=`<h1>Что дальше</h1>
    <p class="muted">Учитываем ваши оценки и историю чтения. Выберите, что сейчас важнее в книге.</p>
    <div class="tt-chips" role="group" aria-label="Настроить подбор">
      ${Object.entries(switches).map(([k,label])=>`<button type="button" class="tt-chip${active[k]?' on':''}" data-choice="${k}" aria-pressed="${!!active[k]}">${esc(label)}</button>`).join('')}
    </div>
    <div class="book-row"><button class="btn" type="button" data-taste>Тест вкуса</button>
      ${hidden.length?'<button type="button" class="link" data-restore>Вернуть скрытые ('+hidden.length+')</button>':''}
    </div>
    <p class="muted small">LoveRead открывается в новой вкладке. Для продолжения сохраните номер страницы в карточке книги. Наличие текста зависит от сайта.</p>
    ${rec.rows.length?group('next','Следующий том')+group('similar',rec.personal?'Похожие книги':'Что попробовать'):
      '<p role="status">Совпадений пока нет. Измените фильтры или найдите книгу по названию.</p>'}
    ${rec.more?'<button class="btn" type="button" data-more-books>Показать ещё</button>':''}
    <button class="btn ghost" type="button" data-love-search>Поиск по LoveRead</button>`;
  async function update(change,keepLimit=false){
    root.querySelectorAll('[data-choice],[data-dismiss],[data-restore]').forEach(b=>b.disabled=true);
    try{
      S.settings=(await API.settings({bookDiscovery:{...prefs,...change}})).settings;
    }catch{toast('Не удалось сохранить выбор',{kind:'err'});}
    if(root.isConnected)renderBookRecommendations(root,keepLimit?limit:9);
  }
  root.querySelectorAll('[data-choice]').forEach(btn=>btn.onclick=()=>{
    const k=btn.dataset.choice;
    return update({[k]:!active[k]});
  });
  root.querySelectorAll('[data-dismiss]').forEach(btn=>btn.onclick=()=>{
    const row=rec.rows[+btn.dataset.dismiss];
    return update({hidden:[...hidden,recKey(row)]},true);
  });
  const restore=root.querySelector('[data-restore]');
  if(restore)restore.onclick=()=>update({hidden:[]});
  const more=root.querySelector('[data-more-books]');
  if(more)more.onclick=()=>renderBookRecommendations(root,limit+9);
  root.querySelector('[data-love-search]').onclick=async()=>{
    const {searchBooksDialog}=await import('./book-search.js');
    const dialog=searchBooksDialog();
    dialog.el.querySelector('[data-love]').click();
  };
  root.querySelector('[data-taste]').onclick=async()=>{const {tasteTest}=await import('./pages.js');tasteTest('book')};
  root.querySelectorAll('[data-open-series]').forEach(btn=>btn.onclick=()=>openBookSeries(btn.dataset.openSeries,addBookDialog));
  root.querySelectorAll('[data-rec]').forEach(btn=>btn.onclick=()=>addBookDialog('',rec.rows[+btn.dataset.rec]));
}

export function renderBookSettings(root){
  root.innerHTML=`<h1>Настройки</h1><section class="d-sec book-reading"><h2>Книги и закладки</h2><p class="muted">Полка хранится в этом браузере. Чтобы перенести её на другой телефон или сохранить перед очисткой браузера, скачайте резервную копию.</p><div class="book-row"><a href="/api/export?images=1" class="btn primary">Скачать копию</a><label class="btn">Импортировать копию<input type="file" accept="application/json,.json" hidden></label></div></section>`;
  root.querySelector('input').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    try{
      const data=JSON.parse(await f.text());
      const r=await fetch('/api/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload:data,mode:'merge'})});
      const result=await r.json();if(!r.ok)throw Error(result.error||'Не удалось прочитать копию');
      toast('Книг добавлено: '+result.added+' · обновлено: '+result.updated);
    }catch(err){toast(err.message,{kind:'err'});}
    e.target.value='';
  };
}
