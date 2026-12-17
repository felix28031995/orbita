import {animationKind} from './media-kind.js';
export const labels={movie:'Фильмы',series:'Сериалы',game:'Игры',cartoon:'Мультфильмы',anime:'Аниме',book:'Книги'};
// This flag is chosen at packaging time per isolated site origin, never from a link/query.
export const privateShelf=document.documentElement.dataset.space==='books';
const key=privateShelf?'orbita-books.sections':'orbita.sections';
const defaults=privateShelf?['book']:Object.keys(labels);
let saved;
try{saved=JSON.parse(localStorage.getItem(key));}catch{}
const valid=defaults.filter(k=>Array.isArray(saved)&&saved.includes(k));
export const active=new Set(valid.length?valid:defaults);
export const enabled=k=>active.has(k);
export const booksOnly=()=>active.size===1&&enabled('book');
export const visible=it=>enabled(animationKind(it)||it.kind);
export const choices=()=>Object.entries(labels).filter(([k])=>enabled(k));
export function sectionSettings(root,onUpdate){
 const el=document.createElement('section');el.className='panel module-picker';
 el.innerHTML='<h2>Разделы Орбиты</h2><p class="muted small">'+(privateShelf?'Этот адрес предназначен для книг.':'Выберите, что показывать на этом устройстве. Скрытые карточки, оценки и прогресс сохраняются.')+'</p><div>'+defaults.map(k=>'<label><input type="checkbox" value="'+k+'" '+(enabled(k)?'checked':'')+(privateShelf?' disabled':'')+'><span>'+labels[k]+'</span></label>').join('')+'</div><small role="status"></small>';
 const header=root.querySelector('header,h1');if(header)header.after(el);else root.prepend(el);
 el.onchange=({target})=>{
   const msg=el.querySelector('small'), k=target.value;
   if(!defaults.includes(k)||privateShelf)return;
   if(!target.checked&&active.size===1){target.checked=true;msg.textContent='Оставьте хотя бы один раздел.';return;}
   if(target.checked)active.add(k);else active.delete(k);
   try{localStorage.setItem(key,JSON.stringify([...active]));msg.textContent='Сохранено';}
   catch{msg.textContent='Настройки действуют до перезагрузки.';}
   onUpdate();
 };
}
