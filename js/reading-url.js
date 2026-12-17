const BASE='https://loveread.me';
const numeric = s => /^[1-9]\d*$/.test(s||'') && Number.isSafeInteger(Number(s));
const wikiName=s=>s.trim().replace(/ +/g,'_');

export function readingTarget(value) {
  let raw=String(value||'').trim(),u;
  if (/^(?:www\.)?loveread\.(?:me|ec)\/|^ru\.wikisource\.org\/|^author\.today\//i.test(raw)) raw='https://'+raw;
  try { u=new URL(raw); } catch { return null; }
  if(u.username||u.password||u.port||!['https:','http:'].includes(u.protocol))return null;
  if(u.hostname==='ru.wikisource.org'&&u.pathname.startsWith('/wiki/')){
    let segments;try{segments=u.pathname.slice(6).split('/').map(decodeURIComponent);}catch{return null;}
    if(!segments[0]||segments[0].includes(':'))return null;
    u.protocol='https:';u.search='';
    return {id:'wiki:'+wikiName(segments[0]),page:null,explicitPage:segments.length>1||!!u.hash,provider:'Викитека',url:u.href,startUrl:u.origin+'/wiki/'+encodeURIComponent(wikiName(segments[0]))};
  }
  if(u.hostname==='author.today'){
    const path=/^\/(reader|work)\/([1-9]\d*)(?:\/([1-9]\d*))?\/?$/.exec(u.pathname);
    if(!path||(path[1]==='work'&&path[3]))return null;
    const startUrl='https://author.today/reader/'+path[2];
    return {id:'at:'+path[2],page:null,explicitPage:!!path[3],provider:'Author.Today',url:startUrl+(path[3]?'/'+path[3]:''),startUrl};
  }
  if(!/^(?:www\.)?loveread\.(?:me|ec)$/.test(u.hostname))return null;
  if(['id','book','p'].some(k=>u.searchParams.getAll(k).length>1))return null;
  let id,page,explicitPage=false;
  if(u.pathname==='/read_book.php'){
    id=u.searchParams.get('id');page=u.searchParams.get('p');
    if(page!==null&&!numeric(page))return null;
    explicitPage=page!==null;
  } else if(u.pathname==='/book-comments.php')id=u.searchParams.get('book');
  else if(['/view_global.php','/contents.php'].includes(u.pathname))id=u.searchParams.get('id');
  else return null;
  if(!numeric(id))return null;
  const startUrl=BASE+'/read_book.php?id='+id+'&p=1';
  return {id,page:Number(page||1),explicitPage,provider:'LoveRead',startUrl,url:BASE+'/read_book.php?id='+id+'&p='+Number(page||1)};
}

export function advancedReadingTarget(target) {
  return !!(target?.explicitPage&&(target.page===null||target.page>1));
}

export function bookBookmark(user={}) {
  const saved=readingTarget(user.readingBookmark),source=readingTarget(user.readingUrl);
  return saved?.explicitPage&&(!source||source.id===saved.id)?saved:advancedReadingTarget(source)?source:null;
}

export function readingLocation(target) {
  if(target?.page)return 'стр. '+target.page;
  if(!target)return '';
  if(target.provider==='Author.Today')return 'сохранённая глава на Author.Today';
  const u=new URL(target.url);
  try{
    const label=decodeURIComponent(u.hash.slice(1)||u.pathname.split('/').slice(2).join(' / ')).replace(/_/g,' ');
    return label?label.slice(0,100):'сохранённая глава';
  }catch{return 'сохранённая глава';}
}
