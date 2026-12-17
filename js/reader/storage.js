import {privateShelf} from '../sections.js';

const namespace=privateShelf?'orbita-books.reader':'orbita.reader';
const records=new Map();
let ready;
async function run(mode,fn){
  const db=await (ready ||= new Promise((ok,fail)=>{
    const req=indexedDB.open(namespace,1);
    req.onupgradeneeded=()=>{req.result.createObjectStore('books');req.result.createObjectStore('text')};
    req.onsuccess=()=>ok(req.result);
    req.onerror=()=>fail(req.error);
  }));
  return new Promise((ok,fail)=>{
    const tx=db.transaction(['books','text'],mode);
    const q=fn(tx.objectStore('books'),tx.objectStore('text'));
    tx.oncomplete=()=>ok(q?.result);
    tx.onabort=()=>fail(tx.error);
    tx.onerror=()=>fail(tx.error);
  });
}
export async function listFiles(){
  const rows=await run('readonly',books=>books.getAll());
  records.clear();
  for(const entry of rows){
    const stamp=getSetting(entry.id);
    if(stamp?.hash===entry.hash && stamp.updated>entry.updated){
      const {chapter,para,offset,pct,top,updated,complete}=stamp;
      Object.assign(entry,{chapter,para,offset,pct,top,updated,complete});
    }
    records.set(entry.id,entry);
  }
  return rows;
}
export function checkSpace(rows,book,id){
  const others=rows.filter(b=>b.id!==id);
  if(others.length>=200 || others.reduce((n,b)=>n+b.size,0)+book.size>96*1024*1024)
    throw Error('Для следующей книги нужно освободить место. Удалите ненужные файлы в читалке.');
}
export function getSetting(key){
  try{return JSON.parse(localStorage.getItem(namespace+':'+key))}catch{return null}
}
export function setSetting(key,value){
  try{localStorage.setItem(namespace+':'+key,JSON.stringify(value));return true}catch{return false}
}
export async function attach(id,book,exclusive=false){
  const {chapters,...entry}=book;
  Object.assign(entry,{id,updated:Date.now(),pct:0,chapter:0,para:0,offset:0});
  await run('readwrite',(books,text)=>{
    if(exclusive){books.add(entry,id);text.add(chapters,id)}
    else{books.put(entry,id);text.put(chapters,id)}
  });
  records.set(id,entry);
  return entry;
}
export async function discard(id){
  await run('readwrite',(books,text)=>{books.delete(id);text.delete(id)});
  records.delete(id);
  try{localStorage.removeItem(namespace+':'+id)}catch{}
}
export const readText=id=>run('readonly',(_,text)=>text.get(id));
export function checkpoint(entry){
  // A stale tab must never resurrect a removed file or overwrite its replacement.
  return run('readwrite',books=>{
    const q=books.get(entry.id);
    q.onsuccess=()=>{
      if(q.result?.hash===entry.hash && q.result.updated<=entry.updated)books.put(entry,entry.id);
    };
  });
}

export const localPercent=id=>records.get(id)?.pct;
