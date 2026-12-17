// Files are local to this browser. Queue stores only short status metadata, never book bytes.
const savedChoices=new WeakMap();
export function rememberAutoChoice(item,choice){
 if(item&&typeof item==='object'&&choice)savedChoices.set(item,choice);
}
export function autoChoiceFor(item){return savedChoices.get(item)||null;}

// Dependencies isolate reader/IndexedDB integration and enforce exclusive writes.
export function createAutoQueue({
 getItem,listFiles,downloadFile,readBook,checkSpace,attach,resolveEdition,availability,
 remember=()=>{},recall=()=>null,supported=()=>true,maxQueued=100
}){
 const queue=[], pending=new Map(), states=new Map(), subscribers=new Set(), manual=new Map();
 let scheduled=false, active=false;
 const state=id=>states.get(id)||recall(id)?.state||null;
 function update(id,next){
  const value=Object.freeze({...next});
  if(states.size>=500&&!states.has(id)){
   const old=[...states.keys()].find(k=>!pending.has(k));if(old)states.delete(old);
  }
  states.set(id,value);
  for(const fn of subscribers){try{fn(id,value);}catch(e){console.error('Reader state subscriber failed',e);}}
  return value;
 }
 const safeId=x=>typeof x==='string'&&x.length>0&&x.length<=120&&/^[\w-]+$/.test(x);
 const language=e=>e?.language||null;
 const provider=e=>e?.provider||null;
 function copiedOpts(options,edition){
  // A retry can recover the same selected edition by its registry identity.
  const hash=edition?.hash||edition?.parts?.[0]?.hash;
  return {language:options?.language||language(edition)||'русский', hash:hash||options?.hash||null,
   respectEdition:!!options?.respectEdition, access:options?.access||null};
 }
 async function waitManual(id){
  // Manual input that starts during hashing also wins. No background overwrites.
  while(manual.has(id))await manual.get(id).promise;
 }
 function beginManual(id){
  if(!safeId(id))return ()=>{};
  let gate=manual.get(id);
  if(gate){gate.count++;}
  else{
   let release;
   const promise=new Promise(resolve=>{release=resolve;});
   gate={count:1,release,promise};manual.set(id,gate);
  }
  let released=false;
  return ()=>{
   if(released)return;released=true;
   if(--gate.count===0){manual.delete(id);gate.release();}
  };
 }
 function registered(entry){
  if(!entry||!safeId(entry.id))return null;
  remember(entry.id,null);
  return update(entry.id,{status:'downloaded',reason:entry.source?null:'manual',
   language:entry.language||null,provider:entry.source||null,pct:Number(entry.pct)||0});
 }
 function setNoFile(id,result){
  remember(id,null);
  return update(id,{status:'no_file',reason:result?.reason||'missing',
   language:result?.language||null,provider:result?.provider||null});
 }
 function storeError(id,opts,reason='load',message='Проверенный файл не загрузился. Можно повторить.'){
  const status={status:'error',reason,error:message,language:opts.language||null};
  remember(id,{state:status,opts});
  return update(id,status);
 }
 const same=(a,b)=>a===b; // registry objects are immutable entries from trusted locally bundled sources
 async function work(job){
  const {id,opts,source}=job;
  const avail=()=>!job.cancelled&&getItem(id)&&supported();
  let existing;
  try{
   if(!avail())return update(id,{status:'no_file',reason:'removed'});
   await waitManual(id);
   if(!avail())return update(id,{status:'no_file',reason:'removed'});
   existing=(await listFiles()).find(entry=>entry.id===id);
   if(existing)return registered(existing);
   if(!source)return setNoFile(id,availability?.(getItem(id),opts));
   if(!same(resolveEdition(getItem(id),opts),source))return setNoFile(id,{reason:'changed',language:opts.language});
   update(id,{status:'downloading',language:language(source),provider:provider(source)});
   const file=await downloadFile(source);
   const book=await readBook(file,{prose:source.provider==='GITenberg'});
   await waitManual(id);
   if(!avail()||!same(resolveEdition(getItem(id),opts),source))return setNoFile(id,{reason:'changed',language:opts.language});
   const rows=await listFiles();
   if(!avail()||!same(resolveEdition(getItem(id),opts),source))return setNoFile(id,{reason:'changed',language:opts.language});
   const found=rows.find(entry=>entry.id===id);
   if(found)return registered(found);
   checkSpace(rows,book,id);
   // attach(true) uses IDB add, not put. A race with another tab/manual import
   // cannot overwrite checkpoint data or the winning local text.
   const entry=await attach(id,{...book,title:source.title,author:source.author,source:provider(source),
    language:language(source)},true);
   if(!avail())return update(id,{status:'no_file',reason:'removed'});
   return registered(entry);
  }catch(error){
   if(error?.name==='ConstraintError'){
    try{const entry=(await listFiles()).find(e=>e.id===id);if(entry)return registered(entry);}catch{}
   }
   if(!avail())return update(id,{status:'no_file',reason:'removed'});
   if(error?.name==='QuotaExceededError'||error?.code==='BOOK_QUOTA')
    return storeError(id,opts,'quota','Недостаточно места для книги. Освободите место и повторите.');
   return storeError(id,opts);
  }
 }
 function pump(){
  scheduled=false;
  if(active||!queue.length)return;
  active=true;
  const job=queue.shift();
  run(job,true);
 }
 async function run(job,consumesSlot){
  let result;
  try{result=await work(job);}
  catch{result=storeError(job.id,job.opts);}
  finally{
   pending.delete(job.id);
   if(consumesSlot){active=false;schedule();}
   job.resolve(result);
  }
 }
 function schedule(){
  if(!scheduled&&queue.length){scheduled=true;queueMicrotask(pump);}
 }
 function enqueue(item,options={}){
  const id=item?.id;
  if(!safeId(id)||item.kind!=='book'||!getItem(id)||!supported())return Promise.resolve(null);
  if(pending.has(id))return pending.get(id).promise;
  // A choice (including a negative exact-edition restriction) is tied to this single add.
  const opts=copiedOpts(options,resolveEdition(item,options));
  const source=resolveEdition(item,opts);
  if(pending.size>=maxQueued)
   return Promise.resolve(storeError(id,opts,'limit','Очередь уже заполнена. Повторите после загрузки остальных книг.'));
  let resolve;
  const promise=new Promise(r=>{resolve=r;});
  const job={id,opts,source,resolve,promise};
  pending.set(id,job);remember(id,{state:null,opts});
  if(!source){
   // Metadata-only books never occupy a download slot or trigger HTTP.
   queueMicrotask(()=>run(job,false));return promise;
  }
  queue.push(job);update(id,{status:'queued',language:language(source)||opts.language,provider:provider(source)});
  schedule();return promise;
 }
 function retry(id){
  if(pending.has(id))return pending.get(id).promise;
  const item=getItem(id),opts=recall(id)?.opts;
  if(!item||!opts||state(id)?.status!=='error')return Promise.resolve(state(id));
  return enqueue(item,opts);
 }
 function forget(id){
  remember(id,null);states.delete(id);
  const job=pending.get(id);if(job)job.cancelled=true;
 }
 return {enqueue,retry,state,beginManual,registered,forget,subscribe(fn){subscribers.add(fn);return ()=>subscribers.delete(fn);}};
}
