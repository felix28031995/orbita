import {openModal} from './dialogs.js';
import {API} from './state.js';
import {esc} from './util.js';

const names=val=>Array.isArray(val)?val.filter(x=>typeof x==='string'&&x.trim()):[];
const russianNotes={voice:'Steam отмечает поддержку русского языка и полной озвучки.',
  listed:'Русский указан в Steam; звуковая дорожка не отмечена.',
  'not-listed':'В карточке Steam русский не указан.'};
function comparison(c){
  if(!c.comparison)return '';
  const q=c.comparison;
  const groups=[...new Set(q.rows.map(r=>r.group))];
  return '<h3>Сравнение с «'+esc(q.anchor)+'»</h3><p class="muted">Сопоставимо '+q.known+' из 40. 10/10 — совпадение по признаку, не обещание, что произведение понравится. «Нет данных» не считается нулём.</p>'+
    groups.map(group=>{
      const list=q.rows.filter(r=>r.group===group);
      return '<details class="rec-compare-group"><summary>'+esc(group)+' · '+list.filter(r=>r.score!=null).length+' из '+list.length+'</summary><dl>'+
        list.map(r=>'<div class="rec-compare-row"><dt>'+esc(r.label)+'</dt><dd><strong>'+(r.score==null?'Нет данных':r.score+'/10')+
          '</strong><small>Образец: '+esc(r.left)+(r.leftSource?' ('+esc(r.leftSource)+')':'')+
          ' · Вариант: '+esc(r.right)+(r.rightSource?' ('+esc(r.rightSource)+')':'')+'</small></dd></div>').join('')+
        '</dl></details>';
    }).join('');
}
function details(c,extra){
  const directors=names(extra?.directors).length?names(extra.directors):names(c.directors);
  const cast=names(extra?.cast).length?names(extra.cast):names(c.cast);
  const voice=names(extra?.voiceActors).length?names(extra.voiceActors):names(c.voiceActors);
  const studios=names(extra?.studios), developers=names(extra?.developers);
  const platforms=[...new Set([...names(c.platforms),...names(extra?.platforms)])];
  const duration=extra?.runtimeMinutes||c.runtimeMinutes;
  const lang=extra?.steamRussian||c.steamRussian;
  const data=[
    ['Режиссёр',directors.join(', ')],
    [c.animation?'Актёрский состав по каталогу':'Актёры',cast.join(', ')],
    ['Японская озвучка (AniList)',voice.join(', ')],
    ['Студия',studios.join(', ')],
    ['Разработчик',developers.join(', ')],
    ['Платформы',c.kind==='game'?(platforms.join(', ')||'Нет подтверждённых данных'):''],
    ['Русский язык',c.kind==='game'?(russianNotes[lang]||'Нет подтверждённых данных'):''],
    [c.kind==='series'?'Эпизод':'Длительность',Number.isFinite(duration)?duration+' мин':''],
    ['Оценка каталога',c.ratingLabel],
    ['Темы',names(c.themes).join(', ')],
  ];
  const synopsis=c.descRu||extra?.about||c.desc||'В доступных источниках нет описания.';
  const infoLink=c.source==='steam'&&/^\d+$/.test(c.id)?'https://store.steampowered.com/app/'+c.id+'/' :
    c.source==='imdb'&&/^tt\d+$/.test(c.id)?'https://www.imdb.com/title/'+c.id+'/' :
    c.source==='anilist'&&/^\d+$/.test(c.id)?'https://anilist.co/anime/'+c.id+'/':'';
  return '<p class="rec-preview-synopsis">'+esc(synopsis)+'</p><dl class="rec-preview-meta">'+
    data.filter(([,v])=>v).map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+
    '</dl><h3>Почему в подборке</h3><ul>'+names(c.reasons).map(r=>'<li>'+esc(r)+'</li>').join('')+'</ul>'+
    comparison(c)+(infoLink?'<p><a class="btn sm" href="'+infoLink+'" target="_blank" rel="noopener noreferrer">Открыть карточку источника</a></p>':'');
}
export function showMediaPreview(c){
  const m=openModal('<div class="rec-preview"><h2>'+esc(c.title)+'</h2><p class="muted">Просмотр без добавления в коллекцию</p>'+
    '<div data-preview-info>'+details(c,null)+'</div><p data-preview-status class="muted" role="status">Уточняем данные у источника…</p></div>',{label:'Подробнее: '+c.title});
  API.recInfo(c).then(extra=>{
    if(!m.el.isConnected||m.el.classList.contains('out'))return;
    if(extra?.available)m.el.querySelector('[data-preview-info]').innerHTML=details(c,extra);
    m.el.querySelector('[data-preview-status]').textContent=extra?.available?'Карточка: '+extra.source+'.':'Показаны данные из подборки; дополнительные сведения недоступны.';
  }).catch(()=>{
    if(m.el.isConnected)m.el.querySelector('[data-preview-status]').textContent='Дополнительные сведения недоступны. Коллекция не изменена.';
  });
}
