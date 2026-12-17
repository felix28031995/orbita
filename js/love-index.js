// Deliberately small, explicitly matched external references. No third-party code,
// requests or copies of books. This module does not grant reading/file eligibility.
import {titleKey} from './verified-fantasy.js';
import {readingTarget} from './reading-url.js';
export const hasLove=b=>readingTarget(b?.link)?.provider==='LoveRead';
export const isLinkQuery=text=>/:\/\/|[<>]|^(?:(?:www\.)?loveread\.(?:me|ec)\/|(?:javascript|data|mailto):)/i.test(text.trim());
export const canLookupLove=q=>!!q&&!q.isbn&&!q.invalidISBN&&(!q.language||q.language==='ru')&&
 q.raw.length>=2&&/[\p{L}\d]/u.test(q.raw)&&!isLinkQuery(q.raw);
const reference=(id,fields)=>({...fields,provider:'LoveRead',access:'reference',link:'https://loveread.me/book-comments.php?book='+id,
 editionKey:'lr:'+id,language:'ru',note:'Внешняя карточка, без скачивания файла.'});
const books=[
 [23114,'Ла Брава','Элмор Леонард'],
 [2627,'Азазель','Борис Акунин'],
 [34981,'Азазель','Юсуф Зейдан'],
 [117899,'Академия Теней','Елена Звездная'],
 [108701,'Падение Прайма. Том 1','Роман Афанасьев',1],
 [108702,'Падение Прайма. Том 2','Роман Афанасьев',2],
 [108703,'Падение Прайма. Том 3','Роман Афанасьев',3],
];
export const looseReferences=books.map(([id,title,author,volume])=>reference(id,{title,author,volume}));

// Cross-checked series references augment search only, not the free-edition registry.
const pointers=[
 ['Академия проклятий','Елена Звездная',{4:44886,5:47794,6:53923,7:56138,8:61073}],
 ['Драконья цепь','Мария Самтенко',{1:111114}]
];
export function seriesReferences(catalog){
 return catalog.flatMap(b=>{
  const no=pointers.find(([series,author])=>series===b.series&&author===b.author)?.[2][b.volume];
  if(!no)return [];
  return [reference(no,b)];
 });
}
export function exactLove(rows,q){
 if(!q||!rows.length)return rows;
 const exactSeries=rows.filter(b=>b.series&&q.volume===b.volume&&titleKey(b.series)===q.core.join(' '));
 if(exactSeries.length===1)return exactSeries;
 const sameTitle=rows.filter(b=>titleKey(b.title)===titleKey(q.title));
 if(sameTitle.length&&!rows.some(b=>b.series&&titleKey(b.series)===titleKey(q.title)))return sameTitle;
 // The local shortcuts sit above the full results. A fuzzy match such as
 // «ведьма» for «Ведьмак» must not outrank a correct result from the web.
 return rows.filter(b=>{
  const tokens=titleKey([b.title,b.author,b.series,...(b.aliases||[])].join(' ')).split(' ');
  return q.core.every(part=>tokens.some(word=>word.startsWith(part)));
 });
}

export function oneLoveReference(title,author,rows=looseReferences){
 const exact=rows.filter(b=>titleKey(b.title)===titleKey(title)&&(!author||titleKey(b.author)===titleKey(author)));
 return exact.length===1?exact[0]:null;
}

