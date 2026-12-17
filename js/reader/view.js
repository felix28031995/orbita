import {checkpoint,setSetting,getSetting} from './storage.js';

export function showReader(entry,chapters,onClose){
  const dlg=document.createElement('dialog');dlg.className='lr-reader';dlg.lang='ru';
  dlg.setAttribute('aria-labelledby','lr-title');
  dlg.innerHTML='<header><button type="button" class="lr-back" aria-label="Вернуться на полку">‹</button><div><small><i aria-hidden="true"></i> ОРБИТА</small><strong id="lr-title"></strong></div><button type="button" class="lr-find" aria-label="Поиск по книге" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.8"/><path d="M16 16l5 5"/></svg></button><button type="button" class="lr-type" aria-expanded="false" aria-label="Настроить чтение">Аа</button></header>'+
   '<div class="lr-tools" hidden><div><button type="button" data-size="-1" aria-label="Уменьшить шрифт">А−</button><output></output><button type="button" data-size="1" aria-label="Увеличить шрифт">А+</button></div><button type="button" data-face>Шрифт</button><button type="button" data-theme>Бумага</button></div>'+
   '<div class="lr-lookup" hidden role="search"><label><input class="bare" type="search" autocomplete="off" placeholder="Найти в книге" aria-label="Найти в книге" maxlength="96"><small role="status"></small></label><button type="button" aria-label="Предыдущее совпадение" data-hit="-1" disabled>↑</button><button type="button" data-hit="1" aria-label="Следующее совпадение" disabled>↓</button></div>'+
   '<div tabindex="0" role="region" aria-label="Текст книги" class="lr-page"><article><h1></h1><div></div></article></div>'+
   '<button type="button" class="lr-unfocus" aria-label="Показать панели" hidden>Аа</button><footer><progress max="100" value="0" aria-label="Прочитано"></progress><div class="lr-controls"><button type="button" data-dir="-1" aria-label="Назад">←</button><label><span aria-hidden="true">☰</span><select aria-label="Оглавление"></select><small class="lr-chapter"></small></label><div><output></output><small>книги</small></div><button type="button" data-dir="1" aria-label="Дальше">→</button></div><small class="lr-alert" role="status" hidden></small></footer>';
  const q=s=>dlg.querySelector(s), page=q('.lr-page'), article=q('article div'), toc=q('select'), warn=q('.lr-alert'), tools=q('.lr-tools');
  const previous=q('[data-dir="-1"]'),next=q('[data-dir="1"]');
  q('#lr-title').textContent=entry.title;
  const before=[];let total=0;
  chapters.forEach((c,i)=>{before.push(total);total+=c.chars;toc.add(new Option(c.name,String(i)))});
  const pref=getSetting('type') || {};
  let size=Math.max(15,Math.min(32,Number(pref.size)||(innerWidth<620?18:20))),paper=!!pref.paper,sans=!!pref.sans;
  let index=0,lines=[],timer=0,closed=false,finished=!!entry.complete;
  const clamp=(n,max)=>Math.min(max,Math.max(0,n||0));
  function style(){
    dlg.classList.toggle('lr-paper',paper);
    dlg.classList.toggle('lr-sans',sans);
    dlg.style.setProperty('--fontsize',size+'px');q('.lr-tools output').textContent=size;
    q('[data-theme]').textContent=paper?'Ночь':'Бумага';
    q('[data-face]').textContent=sans?'Без засечек':'Книжный';
    q('[data-size="-1"]').disabled=size<=15;q('[data-size="1"]').disabled=size>=32;
  }
  function position(){
    const y=page.scrollTop, end=page.scrollHeight-page.clientHeight;
    let a=0,b=lines.length-1;
    while(a<b){
      const m=Math.ceil((a+b)/2);
      if(lines[m].offsetTop<=y)a=m;else b=m-1;
    }
    const p=lines[a];
    // Preserve a position in the small gap after a paragraph without counting it as more text.
    const offset=clamp((y-p.offsetTop)/Math.max(1,p.offsetHeight),1.8);
    const fraction=Math.min(offset,1);
    const current=chapters[index];
    const read=Number(p.dataset.start)+fraction*current.paragraphs[a].length;
    const atEnd=end>1 && y>=end-1;
    if(index!==chapters.length-1||y<end-1)finished=false;
    const pct=finished?100:Math.min(100,Math.floor(100*(before[index]+(atEnd?current.chars:read))/total));
    previous.disabled=!index && y<=1;const last=index===chapters.length-1 && y>=end-1;
    next.textContent=last?'✓':'→';next.disabled=last&&pct===100;
    next.setAttribute('aria-label',last?'Завершить чтение':'Дальше');
    q('footer output').textContent=pct+'%';q('progress').value=pct;
    q('.lr-chapter').textContent=(index+1)+' из '+chapters.length+' · '+(atEnd||finished?100:Math.floor(100*read/current.chars))+'% раздела';
    return {chapter:index,para:a,offset,top:y<=1,pct,complete:finished};
  }
  function persist(){
    clearTimeout(timer);
    checkpoint(entry).catch(()=>{warn.hidden=false;warn.textContent='Не удалось сохранить позицию в хранилище.'});
  }
  function save(now=false){
    if(closed||!lines.length)return;
    const pos=position();
    Object.assign(entry,pos,{updated:Date.now()});
    // A small synchronous checkpoint survives closing the tab before an IndexedDB transaction completes.
    setSetting(entry.id,{...pos,hash:entry.hash,updated:entry.updated});
    clearTimeout(timer);
    if(now)persist();else timer=setTimeout(persist,250);
  }
  function restore(pos){
    const p=lines[clamp(pos.para,lines.length-1)];
    page.scrollTop=pos.top||(!pos.para&&!pos.offset&&pos.top==null)?0:p.offsetTop+clamp(pos.offset,1.8)*p.offsetHeight;
  }
  function chapter(i,pos){
    index=clamp(i,chapters.length-1);toc.value=String(index);
    const section=chapters[index];
    q('h1').textContent=section.name==='Текст'?entry.title:section.name;
    let start=0;
    lines=section.paragraphs.map(text=>{
      const p=document.createElement('p');p.textContent=text;p.dataset.start=start;start+=text.length;return p;
    });
    article.replaceChildren(...lines);
    if(pos==='end')page.scrollTop=page.scrollHeight;
    else if(pos)restore(pos);
    else page.scrollTop=0;
    save(true);
  }
  function step(dir){
    if(dir===1 && page.scrollTop+page.clientHeight>=page.scrollHeight-1){
      if(index+1<chapters.length)chapter(index+1);
      else{finished=true;save(true)}
    }else if(dir===-1 && page.scrollTop<=1){
      if(index)chapter(index-1,'end');
    }else{
      page.scrollTop+=dir*Math.max(40,page.clientHeight-size*2);
      save(true);
    }
    page.focus({preventScroll:true});
  }
  function setType(action){
    const pos=position();
    action();style();
    setSetting('type',{paper,sans,size});restore(pos);save(true);
  }
  previous.onclick=()=>step(-1);next.onclick=()=>step(1);
  toc.onchange=()=>{chapter(+toc.value);page.focus({preventScroll:true})};
  // Selection lives only in this dialog; book text and searches are never sent to any provider.
  const finder=q('.lr-lookup'),input=q('.lr-lookup input'),find=q('.lr-find'),type=q('.lr-type');
  let matches=[],which=0,searchDelay=0,highlight,press;
  function clearMark(){
    if(!highlight)return;
    const parent=highlight.parentNode;
    highlight.replaceWith(document.createTextNode(highlight.textContent));parent?.normalize();highlight=null;
  }
  function showMatch(n){
    if(!matches.length)return;
    which=(n+matches.length)%matches.length;
    const [ci,pi,at,len]=matches[which];
    if(ci!==index)chapter(ci);
    clearMark();
    const p=lines[pi],text=chapters[ci].paragraphs[pi];
    highlight=document.createElement('mark');highlight.textContent=text.slice(at,at+len);
    p.replaceChildren(text.slice(0,at),highlight,text.slice(at+len));
    finder.querySelector('small').textContent=(which+1)+'/'+matches.length+(matches.length===1000?'+':'');
    const y=highlight.getBoundingClientRect().top-page.getBoundingClientRect().top;
    page.scrollTop+=y-page.clientHeight*.3;save(true);
  }
  function search(){
    clearTimeout(searchDelay);clearMark();matches=[];
    const fold=s=>s.toLowerCase().replace(/ё/g,'е');
    const needle=fold(input.value.trim());
    if(needle){
      scan:for(let c=0;c<chapters.length;c++){
        const paragraphs=chapters[c].paragraphs;
        for(let i=0;i<paragraphs.length;i++){
          const text=fold(paragraphs[i]);
          for(let at=text.indexOf(needle);at>=0;at=text.indexOf(needle,at+needle.length)){
            matches.push([c,i,at,needle.length]);if(matches.length===1000)break scan;
          }
        }
      }
    }
    finder.querySelectorAll('button').forEach(b=>b.disabled=!matches.length);
    finder.querySelector('small').textContent=needle?'Нет':'';
    if(matches.length)showMatch(0);
  }
  const jumpNext=()=>{if(!matches.length)search();else showMatch(which+1)};
  q('[data-hit="1"]').onclick=jumpNext;
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();jumpNext()}};
  q('[data-hit="-1"]').onclick=()=>showMatch(which-1);
  input.oninput=()=>{clearTimeout(searchDelay);matches=[];searchDelay=setTimeout(search,220)};
  function panels(mode){
    setType(()=>{
      tools.hidden=mode!=='type';finder.hidden=mode!=='search';
      type.setAttribute('aria-expanded',!tools.hidden);find.setAttribute('aria-expanded',!finder.hidden);
      dlg.classList.toggle('lr-focus',mode==='focus');q('.lr-unfocus').hidden=mode!=='focus';
      if(finder.hidden){clearTimeout(searchDelay);clearMark()}
    });
    if(!finder.hidden){input.focus({preventScroll:true});input.select()}
    else page.focus({preventScroll:true});
  }
  type.onclick=()=>panels(tools.hidden?'type':'');
  find.onclick=()=>panels(finder.hidden?'search':'');
  const focusMode=()=>panels(dlg.classList.contains('lr-focus')?'':'focus');
  q('.lr-unfocus').onclick=focusMode;
  page.addEventListener('pointerdown',e=>{press={x:e.clientX,y:e.clientY,t:performance.now()}});
  page.addEventListener('pointercancel',()=>press=null);
  page.addEventListener('pointerup',e=>{
    if(!press||e.button!==0||performance.now()-press.t>600||!getSelection()?.isCollapsed)return;
    const dx=e.clientX-press.x,dy=e.clientY-press.y;
    press=null;
    if(Math.abs(dx)>55&&Math.abs(dy)<35){step(dx<0?1:-1);return}
    if(Math.abs(dx)>6||Math.abs(dy)>6)return;
    if(!finder.hidden||!tools.hidden){panels('');return}
    if(e.clientX<innerWidth*.18)step(-1);
    else if(e.clientX>innerWidth*.82)step(1);
    else focusMode();
  });
  tools.onclick=({target:b})=>{
    if(!b.matches('button'))return;
    setType(()=>{
      if(b.hasAttribute('data-size'))size+=Number(b.dataset.size);
      if(b.hasAttribute('data-theme'))paper=!paper;
      if(b.hasAttribute('data-face'))sans=!sans;
    });
  };
  dlg.onkeydown=e=>{
    e.stopPropagation();
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();panels('search');return}
    if(e.target===toc || e.target===input || e.altKey || e.ctrlKey || e.metaKey)return;
    if(e.key.toLowerCase()==='f'){e.preventDefault();focusMode();return}
    if(e.key===' '&&e.target===page){e.preventDefault();step(e.shiftKey?-1:1);return}
    if(['ArrowRight','PageDown','ArrowLeft','PageUp'].includes(e.key)){
      e.preventDefault();step(['ArrowRight','PageDown'].includes(e.key)?1:-1);
    }
  };
  function hide(){if(document.visibilityState==='hidden')save(true)}
  function leave(){save(true)}
  function close(){
    save(true);closed=true;resize.disconnect();clearTimeout(searchDelay);
    document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',leave);
    dlg.close();dlg.remove();onClose();
  }
  q('.lr-back').onclick=close;
  dlg.oncancel=e=>{e.preventDefault();if(!tools.hidden||!finder.hidden||dlg.classList.contains('lr-focus'))panels('');else close()};
  document.addEventListener('visibilitychange',hide);
  window.addEventListener('pagehide',leave);
  style();document.body.append(dlg);dlg.showModal();
  chapter(entry.chapter,entry);
  let width=page.clientWidth;
  const resize=new ResizeObserver(()=>{
    if(width===page.clientWidth||closed)return;
    width=page.clientWidth;restore(entry);save(true);
  });
  resize.observe(page);
  page.onscroll=()=>{if(page.clientWidth===width)save()};page.focus({preventScroll:true});
}
