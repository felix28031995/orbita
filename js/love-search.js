import {readingTarget} from './reading-url.js';

// Treat search results as untrusted text. Keep only a numeric book ID on a known host.
export function loveResult(url,label='',snippet=''){
 if(typeof url!=='string'||url.length>1600||typeof label!=='string')return null;
 const target=readingTarget(url);
 if(target?.provider!=='LoveRead')return null;
 // A long title is often truncated in the heading but present in the
 // reader's standard page description. Never use free-form review text.
 const description=typeof snippet==='string'&&snippet.slice(0,600).match(
   /Чтение книги «([^»]{1,200})»,\s*страница\s+\d+\.\s*Автор:\s*([^<>]{1,160}?)\.\s*Онлайн/iu);
 if(description&&!/…|\.{3}/.test(description[0]))label=description[1]+' | '+description[2];
 const name=label.slice(0,500).replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ')
   .replace(/\s+/gu,' ').trim()
   .replace(/\s*[-–—|]\s*(?:читать онлайн(?: на )?\s*)?LoveRead(?:\.(?:ec|me))?\s*$/iu,'')
   .replace(/^(?:(?:онлайн\s+)?книга|оглавление книги)\s+/iu,'')
   .replace(/,?\s*(?:[-–—]\s*)?страница\s+\d+\b/iu,'').trim();
 const match=name.match(/^(.+?)(?:\.?\s+автор\s*[:.]?\s+|\s+[–—]\s+|\s*\|\s*)([^|]+?)(?:\s*\|.*)?$/iu);
 const title=(match?match[1]:name).replace(/^«(.+)»$/u,'$1').replace(/\s*(?:\.\.\.|…)$/u,'').trim().slice(0,200);
 const author=(match?match[2]:'').replace(/\s*(?:\.\.\.|…)$/u,'').trim().slice(0,160);
 return {title,author,language:'ru',provider:'LoveRead',access:'reference',editionKey:'lr:'+target.id,
   link:target.startUrl,localBook:false,externalLove:true};
}

// Executed only in a sandboxed frame. No shared origin, cookies from the shelf,
// storage access or communication with the parent except these bounded messages.
function loadSearch(){
 const input=document.body.dataset;
 const query=decodeURIComponent(input.query);
 const send=(type,values={})=>parent.postMessage({orbita:'love-v1',type,...values},'*');
 const fail=()=>send('error');
 function rendered(name,q,promos,results){
   send('loaded',{count:results?.length||0});
   // Keep Google's results, attribution, pagination and original links intact.
   // Associate the extra action with the actual displayed book, never its position.
   requestAnimationFrame(()=>{
     const seen=new Set();
     for(const div of document.querySelectorAll('#lr-results .gsc-webResult.gsc-result')){
       const a=div.querySelector('a.gs-title[href]');
       if(!a)continue;
       let link;try{link=new URL(a.href);}catch{continue;}
       if(!/^https?:$/.test(link.protocol)||!/^(www\.)?loveread\.(me|ec)$/.test(link.hostname))continue;
       const field=link.pathname==='/book-comments.php'?'book':
          ['/read_book.php','/view_global.php','/contents.php'].includes(link.pathname)?'id':null;
       if(!field)continue;
       const id=link.searchParams.get(field);
       if(!/^[1-9]\d{0,15}$/.test(id)||seen.has(id)||link.username||link.password||link.port)continue;
       seen.add(id);
       if(div.querySelector('[data-pick]'))continue;
       const button=document.createElement('button');
       button.dataset.pick='';button.type='button';button.textContent=input.button;
       button.title=a.textContent.slice(0,200);
       button.addEventListener('click',e=>{
         e.preventDefault();e.stopPropagation();
         send('pick',{url:a.href,label:a.textContent.slice(0,500),
           snippet:div.querySelector('.gs-snippet')?.textContent.slice(0,600)});
       });
       div.appendChild(button);
     }
     window.scrollTo(0,0);
   });
 }
 function init(){
   try{
     const api=window.google.search.cse.element;
     api.render({div:'lr-results',tag:'searchresults-only',gname:'lr',
       attributes:{autoSearchOnLoad:false,enableHistory:false,linkTarget:'_blank',enableImageSearch:false,ivt:true,
         noResultsString:'По этому запросу ничего не найдено.'}});
     api.getElement('lr').execute(query);
   }catch{fail();}
 }
 window.__gcse={parsetags:'explicit',initializationCallback:init,searchCallbacks:{web:{rendered}}};
 const script=document.createElement('script');
 script.src='https://cse.google.com/cse.js?cx=c549cf6a3e4cc48c6&hl=ru';
 script.async=true;script.onerror=fail;
 document.head.appendChild(script);
}

export function showLoveSearch(host,query,{onSelect,onStatus,attach=false}){
 const frame=document.createElement('iframe');
 frame.className='lr-search-frame';frame.title='Результаты поиска LoveRead';
 frame.setAttribute('sandbox','allow-scripts allow-popups allow-popups-to-escape-sandbox');
 frame.referrerPolicy='no-referrer';frame.setAttribute('aria-busy','true');
 let timer;
 function message(e){
   if(e.source!==frame.contentWindow||e.origin!=='null'||e.data?.orbita!=='love-v1'||!host.isConnected)return;
   if(e.data.type==='pick'){
     const book=loveResult(e.data.url,e.data.label,e.data.snippet);
     if(book)onSelect(book);
   }else if(e.data.type==='loaded'){
     clearTimeout(timer);
     frame.hidden=false;frame.removeAttribute('aria-busy');
     onStatus(e.data.count?'results':'none');
   }else if(e.data.type==='error'){
     clearTimeout(timer);frame.hidden=true;onStatus('unavailable');
   }
 }
 window.addEventListener('message',message);
 timer=setTimeout(()=>{if(host.isConnected)onStatus('timeout');},11000);
 frame.srcdoc=`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer">
 <style>
 html,body{margin:0;color-scheme:dark;font:15px/1.5 system-ui,sans-serif;background:#111318;color:#cbcbd2;overflow-wrap:anywhere}
 #lr-results :is(.gsc-control-cse,.gsc-webResult.gsc-result,.gsc-results,.gsc-above-wrapper-area,.gsc-results .gsc-cursor-box .gsc-cursor-page){background-color:#111318;border-color:#292b34}
 #lr-results .gsc-control-cse{padding:10px 16px}
 #lr-results .gsc-webResult.gsc-result{padding:16px 0;border-width:0 0 1px}
 #lr-results .gsc-results .gsc-cursor-box .gsc-cursor-page{display:inline-block;padding:10px;color:#ff977c}
 #lr-results .gsc-results .gsc-cursor-box .gsc-cursor-current-page{color:white}
 #lr-results .gs-webResult :is(.gs-title,.gs-title b){color:#faf8f3;font:600 17px/1.35 system-ui,sans-serif}
 #lr-results .gs-webResult a.gs-title:hover{text-decoration:underline}
 #lr-results .gs-webResult .gs-visibleUrl{color:#ff997e}
 #lr-results .gs-webResult :is(.gs-snippet,.gs-snippet b),#lr-results :is(.gsc-result-info,.gsc-orderby-label){color:#b4b6c1;font:14px/1.45 system-ui,sans-serif}
 #lr-results .gs-webResult img.gs-image{border-radius:8px;object-fit:contain}
 #lr-results .gsc-selected-option-container{color:#343644}
 [data-pick]{border:1px solid #774636;background:#31201e;color:#ffab91;cursor:pointer;min-height:44px;font:600 14px system-ui;padding:8px 14px;border-radius:22px;margin:10px 0 0}
 [data-pick]:hover,[data-pick]:focus-visible{background:#ff977c;color:#161721}
 @media(max-width:500px){
  #lr-results .gsc-control-cse{padding:5px 10px}
  #lr-results .gsc-result-info{font-size:12px;padding:4px}
  #lr-results .gs-webResult :is(.gs-title,.gs-title b){font-size:16px}
  #lr-results .gs-webResult img.gs-image{max-width:62px}
  [data-pick]{width:100%}
 }
 </style></head>
 <body data-query="${encodeURIComponent(query)}" data-button="${attach?'Выбрать для книги':'Добавить в Орбиту'}">
 <div id="lr-results"></div><script>(${loadSearch.toString()})();</script></body></html>`;
 host.replaceChildren(frame);
 return ()=>{clearTimeout(timer);window.removeEventListener('message',message);frame.remove();};
}
