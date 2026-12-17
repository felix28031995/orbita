import {titleKey} from './verified-fantasy.js';
// Only suggest a Wikisource work if both the title and the author's surname match.
// A search hit or even a contents page does not certify that every chapter is present.
export async function findOpenEdition(name,author,request=fetch){
  const title=titleKey(name),who=titleKey(author).split(' ').filter(x=>x.length>2);
  if(!title||!who.length)return null;
  const url=new URL('https://ru.wikisource.org/w/api.php');
  url.search=new URLSearchParams({origin:'*',format:'json',action:'query',list:'search',srnamespace:'0',srlimit:'12',srprop:'',srsearch:'intitle:"'+title.slice(0,120)+'"'});
  const response=await request(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error('Викитека не ответила');
  const hits=(await response.json()).query?.search||[];
  const valid=hits.filter(hit=>{
    if(typeof hit.title!=='string'||hit.title.includes('/'))return false;
    const match=hit.title.match(/^(.+?)\s+\(([^()]+)\)$/u);
    return match&&titleKey(match[1])===title&&who.includes(titleKey(match[2]));
  });
  return valid.length===1?'https://ru.wikisource.org/wiki/'+encodeURIComponent(valid[0].title.replace(/ /g,'_')):null;
}
export function attachOpenLookup(root,name,author){
 const btn=root.querySelector('[data-check-wiki]');if(!btn)return;
 btn.onclick=async()=>{
  btn.disabled=true;
  const status=root.querySelector('[data-wiki-status]');
  status.textContent='Проверяю название и автора…';
  try{
   const url=await findOpenEdition(name,author);
   if(!url){status.textContent='Точного совпадения нет. Можно сохранить проверенную ссылку вручную.';return;}
   const a=document.createElement('a');a.textContent='Открыть на Викитеке ↗';a.href=url;a.rel='noopener noreferrer';a.target='_blank';a.className='btn';
   status.replaceChildren(a,' Совпали название и фамилия автора. Проверьте полноту издания перед сохранением.');
  }catch{status.textContent='Не удалось подключиться к Викитеке. Попробуйте ещё раз.';}
  finally{btn.disabled=false}
 };
}
