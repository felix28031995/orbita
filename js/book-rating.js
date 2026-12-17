import {openModal} from './dialogs.js';
import {patch} from './state.js';
import {esc,title,toast} from './util.js';

export function rateBook(book){
 const score=book.user?.rating?.overall;
 const m=openModal(`<div class="book-score"><h2>Оценить книгу</h2><p>${esc(title(book))}</p>
 <div class="book-score-options" role="group" aria-label="Оценка от 1 до 10">${Array.from({length:10},(_,i)=>`<button type="button" class="btn ${score===i+1?'primary':''}" aria-label="${i+1} из 10" aria-pressed="${score===i+1}" data-score="${i+1}">${i+1}</button>`).join('')}</div>
 <p class="muted small">Оценка влияет на подборку «Что дальше». Отмечать книгу прочитанной не нужно.</p>
 ${score==null?'':'<button type="button" class="link" data-score="">Убрать оценку</button>'}</div>`,{label:'Оценить книгу'});
 m.el.querySelector('.book-score').onclick=async e=>{
  const button=e.target.closest('[data-score]');if(!button||button.disabled)return;
  const n=button.dataset.score===''?null:Number(button.dataset.score);
  const buttons=[...m.el.querySelectorAll('[data-score]')];buttons.forEach(b=>b.disabled=true);
  try{await patch(book.id,{user:{rating:n==null?null:{...book.user?.rating,overall:n,at:new Date().toISOString()}}});
      m.close();toast(n==null?'Оценка убрана':'Оценка сохранена: '+n+'/10');}
  catch{buttons.forEach(b=>b.disabled=false);}
 };
 return m;
}
