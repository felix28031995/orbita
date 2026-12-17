import {esc} from './util.js';
const preset=new Map([
 ['гордость и предубеждение','pride.webp'],['грозовой перевал','wuthering.jpg'],
 ['маленькие женщины','little.jpg'],['убийство в восточном экспрессе','orient.webp'],['три мушкетера','musketeers.webp'],
 ['анна каренина','anna.jpg'],['война и мир','war-peace.jpg']
]);
export const normalizeBook=s=>String(s||'').trim().toLowerCase().replace(/ё/g,'е').replace(/[«»"“”]/g,'').replace(/\s+/g,' ');
export function coverFor(b){
 if(!b)return null;
 if(typeof b.cover==='string'&&/^https:\/\/cdn\.eksmo\.ru\/v2\/ITD\d+\/COVER\/cover1__w220\.jpg$/.test(b.cover))return b.cover;
 if(typeof b.cover==='string'&&/^https:\/\/cm\.author\.today\/content\/20\d\d\/\d\d\/\d\d\/[0-9a-f]{32}\.jpg$/.test(b.cover))return b.cover;
 if(/^(?:academy-[123]|witch-[123]|moving-castle)\.webp$/.test(b.localCover||''))return './covers/'+b.localCover;
 if(typeof b.cover==='string'&&/^https:\/\/is\d+-ssl\.mzstatic\.com\/image\/thumb\/[a-zA-Z0-9._%/-]+\/\d+x\d+bb\.jpg$/.test(b.cover))return b.cover;
 const local=preset.get(normalizeBook(b.title));
 if(local&&b.localBook)return './covers/'+local;
 return typeof b.cover==='string'&&/^https:\/\/covers\.openlibrary\.org\/b\/id\/[1-9]\d*-M\.jpg\?default=false$/.test(b.cover)?b.cover:null;
}
export function bookCover(book){
 const src=coverFor(book);
 return `<span class="book-cover-art"><span aria-hidden="true">${esc(book.title)}</span>${src?`<img alt="Обложка: ${esc(book.title)}" src="${esc(src)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">`:''}</span>`;
}
export async function downloadBookCover(book){
 const url=coverFor(book);if(!url)return null;
 try{
  const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8500)});
  if(!res.ok)return null;
  const blob=await res.blob();
  if(!['image/jpeg','image/webp','image/png'].includes(blob.type)||blob.size<1024||blob.size>3*1024*1024)return null;
  return await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=fail;reader.readAsDataURL(blob);});
 }catch{return null;}
}

