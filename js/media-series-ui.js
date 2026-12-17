import { catalogOwner, mediaIndex, gameLinks, fraction } from './media-series.js';
import { watchState } from './watch-model.js';
import { previewOffers } from './watch.js';
import { esc, bus, toast, title, statusLabel, imgUrl, thumb, today } from './util.js';
import { S, API, upsert } from './state.js';
import { openModal } from './dialogs.js';

const action=(text,attr,cls='ghost')=>'<button type="button" class="btn '+cls+'" '+attr+'>'+esc(text)+'</button>';
const whereToPlay=id=>gameLinks(id).map(([label,url])=>'<a class="btn ghost" rel="noopener noreferrer" target="_blank" href="'+esc(url)+'">'+esc(label)+'</a>').join('');
export function gamesHTML(it){
  if(it.kind!=='game')return '';
  const pages=whereToPlay(it.ids?.steam);
  return '<section class="d-sec media-store"><h2>Где играть</h2>'+(pages?
    '<div class="series-volume-actions">'+pages+'</div><p class="muted small">Официальные страницы. Цена, языки и доступность зависят от магазина и региона.</p>':
    '<p class="muted small">Официальную страницу этой игры пока не удалось подтвердить.</p>')+'</section>';
}
export function seasonPicker(it,season){
  const eps=it.meta?.episodeList||[],p=watchState(it),now=today();
  const options=eps.filter(ep=>ep.s===season&&Number.isInteger(ep.e)&&ep.e>0&&(!ep.d||ep.d<=now));
  if(!options.length)return '';
  const preferred=options.find(ep=>ep.e===p.e&&p.s===ep.s)||options.find(ep=>!it.user?.watched?.includes(ep.s+'x'+ep.e))||options[0];
  return '<div class="media-pick"><label>Серия для просмотра<select data-play-episode>'+options.map(ep=>
    '<option value="'+ep.s+'x'+ep.e+'"'+(preferred===ep?' selected':'')+'>Серия '+ep.e+(ep.t?' · '+esc(ep.t):'')+'</option>').join('')+
    '</select></label>'+action('Где смотреть','data-open-episode')+'</div>';
}
export function bindSeasonPicker(el){
  const pick=el.querySelector('[data-play-episode]'),btn=el.querySelector('[data-open-episode]');
  if(!pick||!btn)return;
  btn.onclick=()=>{
    const [s,e]=pick.value.split('x'),f=el.querySelector('[data-mark]').elements;
    f.season.value=s;f.episode.value=e;
    f.episode.dispatchEvent(new Event('input',{bubbles:true}));
    el.querySelector('[data-where]')?.click();
  };
}
function cover(row,i){
  const img=thumb(imgUrl(row.item?.images?.poster));
  return '<div class="book-cover-art" aria-hidden="true">'+(img?'<img loading="lazy" decoding="async" alt="" src="'+esc(img)+'">':'<b>'+String(i+1).padStart(2,'0')+'</b>')+'</div>';
}
function record(item){
  if(!item)return '<span>Нет на полке</span>';
  let note=statusLabel(item);
  if(item.kind==='game'&&item.status!=='done'&&fraction(item))note+=' · '+Math.round(100*fraction(item))+'%';
  if(item.kind==='movie'&&item.status!=='done'){
    const p=watchState(item);
    if(p.marked)note+=' · '+p.minute+(p.total?' / '+p.total:'')+' мин';
  }
  if(item.user?.rating?.overall!=null)note+=' · Оценка '+item.user.rating.overall+'/10';
  return '<span>'+esc(note)+'</span>';
}

export function openMediaSeries(id){
  const s=mediaIndex(S.items).byGroup.get(id)?.mediaSeries;
  if(!s)return;
  const game=s.kind==='game';
  const heading=s.entries?'На полке '+s.owned+' из '+s.rows.length+' в подборке':'Только на полке · полный состав неизвестен';
  const next=s.rows.indexOf(s.next);
  const cta=s.next?action((s.current?'Продолжить: ':'Дальше на полке: ')+title(s.next.item),(game?'data-card':'data-play')+'="'+next+'"','primary'):'';
  const rowHTML=(r,i)=>{
    const it=r.item,name=it?title(it):r.title;
    const label=r.part?'Часть '+r.part:(game?'Игра':'Фильм');
    const play=game?whereToPlay(it?.ids?.steam||r.id):action('Где смотреть','data-play="'+i+'"');
    const details=it?action('Карточка','data-card="'+i+'"'):action('+ На полку','data-add="'+i+'"');
    return '<li class="series-volume'+(r===s.next?' series-row-next':'')+'">'+
      '<div class="series-volume-cover">'+cover(r,i)+'</div><div class="series-volume-info">'+
      '<div class="series-volume-kicker">'+label+(r.year?' · '+esc(r.year):'')+
      (r===s.next?'<strong class="series-next">'+(s.current?'В процессе':'Дальше на полке')+'</strong>':'')+'</div>'+
      '<h3>'+esc(name)+'</h3><div class="series-volume-record">'+record(it)+'</div>'+
      '<div class="series-volume-actions">'+details+play+'</div></div></li>';
  };
  const strip=s.rows.map((r,i)=>[r,i]).filter(([r])=>r.item?.images?.poster).slice(0,3).map(([r,i])=>cover(r,i)).join('');
  const modal=openModal('<section class="series-sheet series-interactive media-sheet">'+
    '<header class="series-sheet-head">'+(strip?'<div class="series-cover-strip" aria-hidden="true">'+strip+'</div>':'')+
    '<div class="series-heading"><p class="eyebrow">'+esc(s.label)+'</p><h2>'+esc(s.name)+'</h2>'+
    '<div class="series-stats"><strong>'+esc(s.caption)+'</strong><span>'+esc(heading)+'</span></div>'+
    '<progress aria-label="Прогресс на полке" max="1" value="'+s.ratio+'"></progress>'+
    '<div class="series-primary">'+cta+'</div></div></header>'+
    '<div class="series-order"><h3>'+esc(s.order)+'</h3></div>'+
    (game?'<p class="muted small">Где играть: официальные магазины. Цена и доступность зависят от региона.</p>':'')+
    '<ol class="series-volumes">'+s.rows.map(rowHTML).join('')+'</ol></section>',
    {cls:'wide series-panel',label:'Серия «'+s.name+'»'});
  modal.el.onclick=async ev=>{
    const button=ev.target.closest('[data-card],[data-play],[data-add]');
    if(!button)return;
    const {card,play,add}=button.dataset,r=s.rows[+(card??play??add)];
    if(!r)return;
    if(r.item){
      modal.close();
      bus.emit(play!=null?'open:watch':'open',r.item.id);
    }else if(play!=null)previewOffers(r);
    else if(add!=null){
      if(S.allItems.some(it=>catalogOwner(it)===r.owner)){
        toast('Уже на полке. Проверьте включённые разделы.');return;
      }
      modal.el.querySelectorAll('[data-add]').forEach(b=>b.disabled=true);
      const old=button.textContent;button.textContent='Добавляю…';
      try{
        const {item}=await API.add({source:r.source,id:r.id,kind:r.kind,status:'planned',hint:{title:r.title,titleRu:r.title,animation:r.animation}});
        if(!item||catalogOwner(item)!==r.owner)throw new Error('Источник не подтвердил нужную часть');
        upsert(item);
        if(modal.el.isConnected&&!modal.el.classList.contains('out')){
          modal.close();openMediaSeries(id);
        }
      }catch(error){toast('Не добавлено: '+error.message,{kind:'err'});}
      finally{button.textContent=old;modal.el.querySelectorAll('[data-add]').forEach(b=>b.disabled=false);}
    }
  };
}
