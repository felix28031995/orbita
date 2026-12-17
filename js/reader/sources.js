// Public editions: never forward a title, profile, URL from a file, or private content to a search service.
// Project Gutenberg asks that readers choose their download on the book page, not via a hotlink.
const pg=(id,title,author,note='оригинал')=>({
  title,author,provider:'Project Gutenberg',format:'EPUB',language:'английский',note,
  url:'https://www.gutenberg.org/ebooks/'+id
});
const wolne=(slug,title,author)=>({
  title,author,provider:'Wolne Lektury',format:'EPUB',language:'польский',note:'оригинал',direct:true,
  url:'https://wolnelektury.pl/media/book/epub/'+slug+'.epub'
});
const git=(path,title,author,hash,note='оригинал')=>({
  title,author,provider:'GITenberg',format:'TXT',language:'английский',note,hash,
  url:'https://raw.githubusercontent.com/GITenberg/'+path
});
// https://github.com/d0rj/RusLit#license — public domain; no text bundled in the app.
const rus=(dir,title,author,hash)=>({
  title,author,hash,provider:'RusLit',format:'TXT',language:'русский',note:'оригинал',
  url:'https://raw.githubusercontent.com/d0rj/RusLit/4509680428729da225a73a22008133660f92bb7e/prose/'+dir+'/'+encodeURIComponent(title)+'.txt'
});
// RSD: source volumes are verified separately and joined only after all hashes match.
const rsd=(title,author,parts)=>({
  title,author,provider:'RSD',language:'русский',format:'TXT',note:parts.length>1?'все части':'оригинал',
  parts:parts.map(([name,hash])=>({url:'https://raw.githubusercontent.com/nevmenandr/RSD/506c235531eaf8dc74303e36bed0f9448a509088/author/fiction/period/19-2/nonbrevia/corpus/'+name+'.txt',hash}))
});
import {rsdBooks} from './rsd-books.js';
const editions=[
  rsd('Преступление и наказание','Фёдор Достоевский',[
    ['dostoevsky_prestuplenie','2f4f5c1bcb1c30cce4c49464f22aaf0b20fe65929097fdc0595f1c2d2864d939']
  ]),
  rsd('Анна Каренина','Лев Толстой',[
    ['tolstoy_karenina1','bdba996ee87a526ccb4e81e41f6af3d6e014186c695229be2b97d4f6d9be0269'],
    ['tolstoy_karenina2','174e733d0ba403e275223732838ee606a5f982377869f7c70d42e04314874d5e']
  ]),
  rsd('Война и мир','Лев Толстой',[
    ['tolstoy_vojna1','2b2aff459b0de2ce42b982f9eb230abbe6d1a87fc84f76c768204400b3757153'],
    ['tolstoy_vojna2','126e237f9fa1150d4f125012e56ccc64325b7d211eea4bda6ac19bb9d130e193'],
    ['tolstoy_vojna3','c13adede55782c8bd1982414943e3b8f775f8a202a8e303300846168bc19a4b6'],
    ['tolstoy_vojna4','1595bd81219ffbceb68ded235e5a5b1e6b5a7c8c4a2c5baadcb56deebc0f655c']
  ]),
  rus('Pushkin','Пиковая дама','Александр Пушкин','cbe14b989c4799fe99af572a3986937bac70f283d218499aa1ab75d0c4c6ecdb'),
  rus('Tolstoy','Воскресение','Лев Толстой','460a4e6b806954de1a8e8c7ce30e71a0ceea1c4701afd0947b77530614505080'),
  rus('Pushkin','Капитанская дочка','Александр Пушкин','515adac7fc6d756fc941820ce9071c5e7a2a3f1417d4cfadc0b89cdd35a83f0f'),
  rus('Dostoevsky','Белые ночи','Фёдор Достоевский','dd1a74446c5b2d92ae45693a8f4d0905d4dee77f969e5271542fb5bf9fd64dc9'),
  {title:'Анна Каренина',author:'Лев Толстой',provider:'Толстой.ру',language:'русский',format:'EPUB, FB2',url:'https://tolstoy.ru/creativity/fiction/636/'},
  {title:'Война и мир',author:'Лев Толстой',provider:'Толстой.ру',language:'русский',format:'EPUB, FB2',url:'https://www.tolstoy.ru/creativity/fiction/1071/'},
  pg(1342,'Гордость и предубеждение','Джейн Остин'),
  pg(768,'Грозовой перевал','Эмили Бронте'),
  pg(2554,'Преступление и наказание','Фёдор Достоевский','перевод Констанс Гарнетт'),
  wolne('pan-tadeusz','Пан Тадеуш','Адам Мицкевич'),
  wolne('lalka','Кукла','Болеслав Прус'),
  wolne('quo-vadis','Камо грядеши','Генрик Сенкевич'),
  git('Pride-and-Prejudice_1342/81db45c9c48c592f0b77f01fc59e677ad0a5634e/1342-0.txt','Гордость и предубеждение','Джейн Остин','48e0522844402a86a3ea98f0947ba85ea54838db3c59022299298ed968a5a163'),
  git('Crime-and-Punishment_2554/df32009e1d36b38bc4b010d6e19f8f529eeb4125/2554-0.txt','Преступление и наказание','Фёдор Достоевский','32d94b3ad762826e9b13a0dec8e0a29985725084ac9dcbe55552a45e6abdac87','перевод Констанс Гарнетт'),
  git('Anna-Karenina_1399/cb3b12d5db852936e5a3abc05ef02939c9dcfd6e/1399-0.txt','Анна Каренина','Лев Толстой','ed44f47853a75d27009a011ae6d243fa89b8e03806b1dfcc66c1a80658d6b0c4','перевод Констанс Гарнетт'),
  git('Wuthering-Heights_768/7f246b8eba2cf744e757f7425c90ad362ecb8a99/768.txt','Грозовой перевал','Эмили Бронте','2ff1cd2fa12ecff82da679e889ca7645e132e7bcfd55768ea42a955abe12c1e1'),
  git('Little-Women_514/2b0c302d954a57cfa42c95d88ef053fd1b1aef55/514.txt','Маленькие женщины','Луиза Мэй Олкотт','b20d98130841548c2137476e18fb1fe3bc7d666202985cafa09b5e02e54f7d7f'),
  ...rsdBooks.map(([name,title,author,hash])=>rsd(title,author,[[name,hash]])),
];
const normalize=s=>String(s||'').trim().toLowerCase().replace(/ё/g,'е').replace(/[«»"“”]/g,'').replace(/\s+/g,' ');
const authorKey=s=>normalize(s).replace(/^лев николаевич толстой$/,'лев толстой').replace(/^федор михайлович достоевский$/,'федор достоевский').replace(/^александр сергеевич пушкин$/,'александр пушкин');
export function editionsFor(title,author){
  return editions.filter(e=>normalize(e.title)===normalize(title) && authorKey(e.author)===authorKey(author))
    .sort((a,b)=>Number(b.language==='русский')-Number(a.language==='русский'));
}
export const sourceBooks=[...new Map(editions.map(({title,author})=>[title+'|'+author,{title,author,genre:'Классика',tags:[],localBook:true,provider:'Полные издания'}])).values()];
// Deduplicate concurrent requests. Never accept a URL from a search result.
let discovery;
export function discoverBooks(request=fetch){
 return discovery ||= import('./ruslit.js').then(m=>m.discoverRusLit(request)).then(rows=>{
  const found=[];
  for(const [dir,title,author,hash] of rows){
   if(editionsFor(title,author).some(e=>e.language==='русский'&&(e.hash||e.parts)))continue;
   const file=Object.freeze(rus(dir,title,author,hash));
   editions.push(file);
   found.push({title,author,genre:'Классика',tags:[],localBook:true,provider:file.provider,language:'ru',
    editionKey:file.url,access:'file',fileRecord:file,format:file.format,note:'Оригинал · проверка файла при загрузке'});
  }
  return found;
 }).catch(error=>{discovery=null;throw error;});
}
export async function downloadFile(e){
  const max=6*1024*1024;
  if(!editions.includes(e) || e.format!=='TXT')throw Error();
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);
  try{
    const chunks=[];let total=0;
    for(const part of e.parts||[e]){
      if(!part.hash || !part.url.startsWith('https://raw.githubusercontent.com/'))throw Error();
      const response=await fetch(part.url,{credentials:'omit',mode:'cors',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
      if(response.status!==200 || !response.body || Number(response.headers.get('Content-Length'))+total>max)throw Error();
      const reader=response.body.getReader(),pieces=[];
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        total+=value.byteLength;
        if(total>max)throw Error();
        pieces.push(value);
      }
      const blob=new Blob(pieces),bytes=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
      if(Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')!==part.hash)throw Error();
      if(chunks.length)chunks.push('\n\n');
      chunks.push(blob);
    }
    return new File(chunks,[e.title,e.language].join(' · ')+'.txt',{type:'text/plain;charset=utf-8'});
  }finally{clearTimeout(timeout);controller.abort()}
}
function save(file){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(file);a.download=file.name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
export function renderSources(root,title,author,importFile){
  const list=editionsFor(title,author);
  if(!list.length)return;
  const panel=document.createElement('div');panel.className='lr-sources';
  const heading=document.createElement('h3');heading.textContent='Полные издания';panel.append(heading);
  for(const entry of list){
    const row=document.createElement('div'),desc=document.createElement('div'),actions=document.createElement('div');
    const provider=document.createElement('strong'),meta=document.createElement('small');
    provider.textContent=entry.provider;
    meta.textContent=[entry.language,entry.note].filter(Boolean).join(' · ');
    desc.append(provider,meta);row.append(desc,actions);panel.append(row);
    if(entry.hash||entry.parts){
      for(const open of [true,false]){
        const b=document.createElement('button');b.type='button';b.className='btn'+(open?' lr-open-edition':'');
        b.textContent=open?'Открыть в читалке':'Скачать '+entry.format;
        b.onclick=async()=>{
          const label=b.textContent;
          panel.querySelectorAll('button').forEach(t=>t.disabled=true);
          b.textContent='Загружаю…';hint.hidden=true;
          try{
            const file=await downloadFile(entry);
            if(!panel.isConnected)return;
            if(open)await importFile(file,b,entry);else save(file);
          }catch{hint.textContent='Источник не ответил или файл изменился. Попробуйте другое издание.';hint.hidden=false}
          finally{b.textContent=label;panel.querySelectorAll('button').forEach(t=>t.disabled=false)}
        };
        actions.append(b);
      }
    }else{
      const link=document.createElement('a');
      link.textContent=entry.direct?'Скачать '+entry.format:entry.format+' на сайте ↗';
      link.className='btn';link.href=entry.url;link.target='_blank';link.rel='noopener noreferrer';
      actions.append(link);
    }
  }
  const hint=document.createElement('p');hint.className='muted small';hint.setAttribute('role','status');
  hint.textContent='Файл с другого сайта можно добавить кнопкой «Загрузить файл».';
  panel.append(hint);root.append(panel);
}
