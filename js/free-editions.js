import {loveFantasy} from './love-fantasy.js';
import {seriesAdditions} from './book-series-data.js';
import {authorPicks} from './book-picks.js';
import {verifiedFantasy,titleKey} from "./verified-fantasy.js";
const LR='https://loveread.me/read_book.php';
const WK='https://ru.wikisource.org/wiki/';
const love=(id)=>({url:LR+'?id='+id+'&p=1',label:'LoveRead',priority:2});
const wiki=(path)=>({url:WK+path.split('/').map(encodeURIComponent).join('/'),label:'Викитека',priority:1});
const available=new Map([
 ['лорды не дремлют|мария самтенко',love(111115)],
 ['демоны не смеются|мария самтенко',love(126066)],
 ['гордость и предубеждение|джейн остин',love(2341)],
 ['грозовой перевал|эмили бронте',love(4519)],
 ['маленькие женщины|луиза мэй олкотт',love(26433)],
 ['убийство в восточном экспрессе|агата кристи',love(2651)],
 ['три мушкетера|александр дюма',love(1771)],
 ['анна каренина|лев толстой',wiki('Анна_Каренина_(Толстой)/Часть_I/Глава_I')],
 ['война и мир|лев толстой',wiki('Война_и_мир_(Толстой)')]
]);
const norm=s=>String(s||'').trim().toLowerCase().replace(/ё/g,'е').replace(/[«»"“”]/g,'').replace(/\s+/g,' ');
// Only curated reader IDs qualify. A search result never grants access.
const academyIds={4:44886,5:47794,6:53923,7:56138,8:61073};
const onlineKey=(title,author)=>titleKey(title)+'|'+titleKey(author);
const readers=new Map([...verifiedFantasy,...loveFantasy,...seriesAdditions.map(b=>({
 ...b,readId:b.seriesId==='academy-curses'?academyIds[b.volume]:
   b.seriesId==='howl'&&b.volume===2?5361:null
}))].filter(b=>b.readId).map(b=>[onlineKey(b.title,b.author),b.readId]));
export function freeEdition(title,author) {
 const id=readers.get(onlineKey(title,author));
 if(id)return love(id);
 const at=[...authorPicks,...seriesAdditions].find(b=>b.freeReading&&titleKey(b.title)===titleKey(title)&&titleKey(b.author)===titleKey(author));
 return at?{url:at.freeReading,label:'Author.Today',priority:1}:available.get(norm(title)+'|'+norm(author))||null;
}
export function lookForLoveRead(title,author) {
 const srh=Array.from([title,author].filter(Boolean).join(' ').trim().replace(/\s+/g,' ')).slice(0,90).join('');
 if(!srh)return 'https://loveread.me/';
 const u=new URL('https://loveread.me/search.php');
 u.search=new URLSearchParams({srh,searchBook:'yes',searchAuthor:'yes',searchSeriesBook:'yes'});
 u.hash='gsc.tab=0&gsc.q='+encodeURIComponent(srh)+'&gsc.page=1';
 return u.href;
}

export function googleLoveRead(title,author) {
 const u=new URL('https://www.google.com/search');
 u.search=new URLSearchParams({hl:'ru',q:[title,author,'(site:loveread.me OR site:loveread.ec)'].filter(Boolean).join(' ')});
 return u.href;
}
