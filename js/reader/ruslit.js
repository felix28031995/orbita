// Whole, public directory only. No search terms, library or reader data sent.
// The directory signature and file digests refer to the same immutable corpus.
import {authors,digests,directoryHash} from './ruslit-index.js';
const revision='4509680428729da225a73a22008133660f92bb7e';
const endpoint='https://api.github.com/repos/d0rj/RusLit/git/trees/'+revision+'?recursive=1';
export async function discoverRusLit(request=fetch){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),3000);
 const max=512*1024;
 try {
  const res=await request(endpoint,{credentials:'omit',mode:'cors',referrerPolicy:'no-referrer',redirect:'error',signal:ctrl.signal}).catch(()=>null);
  if(!res||!res.ok){
    const {default:entries}=await import('./ruslit-backup.js');
    return checkedDirectory({sha:revision,truncated:false,tree:entries.map(([path,size])=>({path,size,type:'blob'}))});
  }
  if(!res.body||Number(res.headers.get('Content-Length'))>max)throw Error('RusLit unavailable');
  const reader=res.body.getReader(), chunks=[];
  let size=0;
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   if((size+=value.byteLength)>max)throw Error('RusLit directory too large');
   chunks.push(value);
  }
  return checkedDirectory(JSON.parse(await new Blob(chunks).text()));
 }finally{clearTimeout(timer);ctrl.abort();}
}
async function checkedDirectory(data){
  if(data.truncated!==false||data.sha!==revision||!Array.isArray(data.tree))throw Error('Incomplete directory');
  const rows=data.tree.filter(x=>x.type==='blob'&&/^prose\/[^/]+\/[^/]+\.txt$/u.test(x.path))
    .sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  const bytes=new TextEncoder().encode(rows.map(r=>r.path+'\t'+r.size).join('\n'));
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==directoryHash)throw Error('Unexpected public catalog');
  return rows.flatMap(({path},i)=>{
    const [,dir,name]=path.split('/');
    return digests[i]&&authors[dir]?[[dir,name.slice(0,-4),authors[dir],digests[i]]]:[];
  });
}
