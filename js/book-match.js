import {titleKey} from './verified-fantasy.js';

function closeWord(word, candidate) {
  // At most one typo (including transposed adjacent letters) on longer words.
  if(candidate.includes(word))return true;
  if(word.length<4||Math.abs(word.length-candidate.length)>1)return false;
  let i=0;
  while(i<word.length&&word[i]===candidate[i])i++;
  if(word.length>candidate.length)return word.slice(i+1)===candidate.slice(i);
  if(word.length<candidate.length)return word.slice(i)===candidate.slice(i+1);
  return word.slice(i+1)===candidate.slice(i+1)||
    (word[i]===candidate[i+1]&&word[i+1]===candidate[i]&&word.slice(i+2)===candidate.slice(i+2));
}
export function rankBook(b,query){
 const q=titleKey(query);
 if(!q)return Infinity;
 const titles=[b.title,...(b.aliases||[])].map(titleKey);
 if(titles.includes(q))return 0;
 const fields=[...titles,b.author,b.series,b.volume?'том '+b.volume:''].map(titleKey);
 if(fields.some(t=>t.includes(q)))return 1;
 const words=fields.join(' ').split(/ +/);
 const parts=q.split(' ');
 if(parts.every(w=>words.some(t=>/^\d+$/.test(w)?w===t:t.includes(w))))return 2;
 return parts.every(w=>words.some(t=>closeWord(w,t)))?3:Infinity;
}
export function searchLocal(list,q){
 return list.map(book=>({book,rank:rankBook(book,q)})).filter(x=>isFinite(x.rank)).sort((a,b)=>a.rank-b.rank).map(x=>x.book);
}
