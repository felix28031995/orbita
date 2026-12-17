// Read a bounded text-only subset of DRM-free EPUB, FB2 and TXT. Imported markup never reaches the page.
const MB = 1024 * 1024, invalid = 'Не удалось прочитать книгу. Проверьте формат и целостность файла.';
const tooBig = 'Книга слишком большая. До 20 МБ для EPUB, 10 МБ для FB2, 6 МБ для TXT.';
const unsupported = 'Нужна текстовая книга EPUB без защиты, FB2 или TXT.';
function check(value,msg=invalid){if(!value)throw new Error(msg)}
const utf8 = new TextDecoder('utf-8',{fatal:true});
const scrub = s => (s || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim();
const clean = s => scrub(s).replace(/\s+/g,' ');
function decode(bytes){
  if(bytes[0]===255 && bytes[1]===254)return new TextDecoder('utf-16le').decode(bytes);
  if(bytes[0]===254 && bytes[1]===255)return new TextDecoder('utf-16be').decode(bytes);
  check(!bytes.subarray(0,512).includes(0));
  try{return utf8.decode(bytes)}catch{return new TextDecoder('windows-1251').decode(bytes)}
}
const all = (root,name) => root.getElementsByTagNameNS('*',name);
const first = (root,name) => all(root,name)[0];
function xml(bytes){
  let raw=decode(bytes);
  check(!/<!ENTITY|<!DOCTYPE[^>]*\[|<\?xml-stylesheet/i.test(raw));
  // Strip simple legacy XHTML declaration before parsing; no DTD or external entities.
  raw=raw.replace(/<!DOCTYPE\s+[^<>]*>/gi,'').replace(/&nbsp;/g,'&#160;');
  check(!/<!DOCTYPE/i.test(raw));
  // Limit element allocation before the XML parser expands the tree.
  let tags=0;
  for(let i=raw.indexOf('<');i>=0;i=raw.indexOf('<',i+1))check(++tags<=240000,tooBig);
  const doc = new DOMParser().parseFromString(raw,'application/xml');
  check(!first(doc,'parsererror') && doc.getElementsByTagName('*').length < 150000);
  return doc;
}

const crcTable = Uint32Array.from({length:256},(_,c)=>{
  for(let i=0;i<8;i++)c = (c>>>1) ^ ((c&1)?0xedb88320:0);
  return c;
});
function checksum(bytes){
  let c=0xffffffff;
  for(const b of bytes)c=(c>>>8)^crcTable[(c^b)&255];
  return (~c)>>>0;
}
function archive(bytes){
  const dv = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16 = i => dv.getUint16(i,true), u32 = i => dv.getUint32(i,true);
  let e=bytes.length-22;
  const min=Math.max(0,e-65535);
  for(;e>=min;e--)if(u32(e)===0x06054b50 && e+22+u16(e+20)===bytes.length)break;
  check(e>=min && !u16(e+4) && !u16(e+6));
  const count=u16(e+10), entries=new Map();
  let i=u32(e+16), total=0;
  check(count && count===u16(e+8) && count<=1800 && i+u32(e+12)===e);
  for(let n=0;n<count;n++){
    check(i+46<=e && u32(i)===0x02014b50 && u16(i+34)===0);
    const flags=u16(i+8),method=u16(i+10),crc=u32(i+16),packed=u32(i+20),size=u32(i+24);
    const length=u16(i+28),offset=u32(i+42);
    check((flags&0x41)===0 && (method===0 || method===8),unsupported);
    check(length>0 && length<=720 && i+46+length<=e);
    const path=utf8.decode(bytes.subarray(i+46,i+46+length));
    check(!entries.has(path) && !/^[\/]|[\\:\x00-\x1f]|\/\/|(^|\/)\.{1,2}(\/|$)/.test(path));
    check((total+=size)<=48*MB && size<=14*MB && size<=Math.max(65536,packed*240),tooBig);
    check(offset+30<=u32(e+16) && u32(offset)===0x04034b50 && u16(offset+6)===flags && u16(offset+8)===method);
    const start=offset+30+u16(offset+26)+u16(offset+28);
    check(start+packed<=u32(e+16) && u16(offset+26)===length && utf8.decode(bytes.subarray(offset+30,offset+30+length))===path);
    if(!(flags&8))check(u32(offset+18)===packed && u32(offset+22)===size && u32(offset+14)===crc);
    if(!method)check(size===packed);
    entries.set(path,{start,packed,size,method,crc});
    i+=46+length+u16(i+30)+u16(i+32);
  }
  check(i===e);
  // Only requested spine documents are materialized. Reject output beyond the declared size before concatenation.
  return async path=>{
    const f=entries.get(path);
    check(f && f.size<=6*MB);
    const input=bytes.subarray(f.start,f.start+f.packed);
    if(!f.method){check(checksum(input)===f.crc);return input}
    const reader=new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const out=new Uint8Array(f.size);let used=0;
    try{
      while(true){
        const {value,done}=await reader.read();
        if(done)break;
        check((used+value.byteLength)<=out.length,tooBig);
        out.set(value,used);used+=value.byteLength;
      }
    }finally{await reader.cancel().catch(()=>{})}
    check(used===f.size && checksum(out)===f.crc);return out;
  };
}

function resolvePath(base,href){
  const parts=base.split('/');parts.pop();
  check(href && href.length<=1024);
  const local=decodeURIComponent(href.split('#')[0]);
  check(local && !/^[\/]|[\\:\x00-\x1f?]/.test(local));
  for(const p of local.split('/')){
    if(p==='..')check(parts.pop());
    else if(p!=='.' && p)parts.push(p);
  }
  return parts.join('/');
}

function collector(){
  let count=0,length=0,chapter=null;
  const chapters=[];
  function heading(txt){
    check(chapters.length<1600,tooBig);
    chapter={name:clean(txt).slice(0,180), paragraphs:[]};
    chapters.push(chapter);
  }
  function line(text){
    text=clean(text);if(!text)return;
    if(!chapter)heading('');
    check((length+=text.length)<=4200000,tooBig);
    for(let i=0;i<text.length;){
      check(++count<=65000,tooBig);
      if(chapter.paragraphs.length>=650 || (chapter.chars||0)>=75000)
        heading((chapter.name||'Текст').replace(/ · продолжение$/,'')+' · продолжение');
      let end=Math.min(text.length,i+1800);
      if(end<text.length){
        const split=text.lastIndexOf(' ',end);
        if(split>i+1400)end=split;
      }
      chapter.paragraphs.push(text.slice(i,end).trim());
      chapter.chars=(chapter.chars||0)+end-i;
      i=end;
    }
  }
  function finish(){
    const full=chapters.filter(c=>c.paragraphs.length);
    check(full.length,'В файле нет доступного текста. Для читалки нужна текстовая книга без защиты.');
    full.forEach((c,i)=>c.name ||= full.length===1?'Текст':i===0?'Начало':'Часть '+(i+1));
    return full;
  }
  return {heading,line,finish};
}
function content(root,out,fb2=false){
  const skip=/^(script|style|svg|math|iframe|frame|noscript|template|audio|video|img|image|object|embed|form|input|textarea|button|select|canvas|binary|head|nav)$/;
  const block=/^(p|section|div|article|address|aside|li|br|tr|blockquote|v|stanza|poem|subtitle|epigraph|text-author|pre|hr)$/;
  let buffer=[];
  function flush(){if(buffer.length){out.line(buffer.join(''));buffer=[]}}
  function visit(el,depth){
    check(depth<100);
    const name=el.localName.toLowerCase();
    if(skip.test(name) || el.hasAttribute('hidden') || el.getAttribute('aria-hidden')==='true')return;
    if((fb2 && name==='title')||/^h[1-4]$/.test(name)){
      flush();out.heading(el.textContent);return;
    }
    const separate=block.test(name);
    if(separate)flush();
    for(const n of el.childNodes){
      if(n.nodeType===1)visit(n,depth+1);
      else if(n.nodeType===3||n.nodeType===4)buffer.push(n.nodeValue);
    }
    if(separate)flush();
  }
  visit(root,0);flush();
}

async function epub(bytes,book,out){
  const read=archive(bytes);
  const container=xml(await read('META-INF/container.xml'));
  const path=resolvePath('',first(container,'rootfile')?.getAttribute('full-path'));
  const pkg=xml(await read(path));
  check(pkg.documentElement.localName==='package');
  const meta=first(pkg,'metadata');
  if(meta){book.title=first(meta,'title')?.textContent || book.title;book.author=first(meta,'creator')?.textContent}
  const files=new Map(),seen=new Set(),spine=first(pkg,'spine'),manifest=first(pkg,'manifest');
  check(spine && manifest);
  for(const item of all(manifest,'item')){
    if(/\bnav\b/.test(item.getAttribute('properties')))continue;
    if(['application/xhtml+xml','text/html'].includes(item.getAttribute('media-type')))
      files.set(item.getAttribute('id'),item.getAttribute('href'));
  }
  for(const ref of all(spine,'itemref')){
    if(ref.getAttribute('linear')==='no')continue;
    const href=files.get(ref.getAttribute('idref'));
    if(!href)continue;
    const name=resolvePath(path,href);
    if(seen.has(name))continue;
    seen.add(name);
    const page=first(xml(await read(name)),'body');check(page);
    out.heading('');content(page,out);
  }
}
export async function readBook(file,{prose=false}={}){
  const format=file.name.split('.').pop().toLowerCase();
  check(['epub','fb2','txt'].includes(format),unsupported);
  check(file.size>0,'Выбран пустой файл.');
  check(file.size<=({epub:20,fb2:10,txt:6}[format]*MB),tooBig);
  const bytes=new Uint8Array(await file.arrayBuffer());
  const out=collector(),book={format,title:file.name.replace(/\.[^.]+$/,''),author:''};
  try{
    if(format==='epub')await epub(bytes,book,out);
    if(format==='fb2'){
      const doc=xml(bytes),meta=first(doc,'title-info');
      check(doc.documentElement.localName==='FictionBook');
      if(meta){
        book.title=first(meta,'book-title')?.textContent || book.title;
        const a=first(meta,'author');
        if(a)book.author=['first-name','middle-name','last-name','nickname'].map(k=>first(a,k)?.textContent).filter(Boolean).join(' ');
      }
      for(const body of all(doc,'body'))content(body,out,true);
    }
    if(format==='txt'){
      // Public domain TXT editions often contain hard wraps within each paragraph.
      const raw=decode(bytes);
      const text=prose?raw.replace(/\r\n?/g,'\n').replace(/([^\n])\n(?=[^\n])/g,'$1 '):raw;
      for(const [row] of text.matchAll(/[^\r\n]+/g)){
        const line=row.trim();
        if(line.length<=150 && /^(?:(?:глава|часть|книга|том|chapter|part|пролог|эпилог)(?:\s|[.:]|$)|[IVXLCDM]{1,9}\.?$|#{1,4} )/i.test(line))
          out.heading(line.replace(/^#+ /,''));
        else out.line(line);
      }
    }
    book.title=clean(book.title).slice(0,160)||'Без названия';
    book.author=clean(book.author).slice(0,160);
    book.chapters=out.finish();
    book.size=JSON.stringify(book.chapters).length*2;
    book.hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    return book;
  }catch(e){if(e.name==='Error' && e.message)throw e;throw new Error(invalid)}
}
