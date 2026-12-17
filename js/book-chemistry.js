// «Химия» книги: отношения героев, эмоциональные качели, диалоги и манера.
// Редакторские пометки только для книг, которые мы знаем точно. Для остальных
// подбор честно объясняет сходство по темам и сеттингу, без выдуманных деталей.
export const facetLabels={
 'rival-power':'героиня спорит с сильным мужчиной у власти',
 'foes-to-love':'от вражды к роману',
 'distrust-to-bond':'от недоверия к дружбе и чувствам',
 'fatal-passion':'роковая страсть',
 'hidden-past':'у героя тёмная тайна',
 'banter-trust':'от перепалок к доверию',
 'fun-danger':'смешное сменяется опасным',
 'hurt-attraction':'обида и притяжение одновременно',
 'dread':'тревога нарастает',
 'love-ruin':'любовь, которая разрушает',
 'sharp-banter':'острые словесные дуэли',
 'salon-wit':'остроумные светские диалоги',
 'first-person':'рассказ от первого лица',
 'irony':'ироничная интонация',
 'light-pace':'лёгкий быстрый темп',
 'gothic':'готическая атмосфера',
 'fairy':'сказочный тон',
 'many-voices':'несколько рассказчиков'
};
const kinds={rel:['rival-power','foes-to-love','distrust-to-bond','fatal-passion','hidden-past'],
 swing:['banter-trust','fun-danger','hurt-attraction','dread','love-ruin'],
 dialog:['sharp-banter','salon-wit'],
 style:['first-person','irony','light-pace','gothic','fairy','many-voices']};
const weights={rel:1.8,swing:2,dialog:1.45,style:.6};
const kindOf=f=>Object.keys(kinds).find(k=>kinds[k].includes(f));
// Ключ: название серии или книги (как в каталоге).
const profiles={
 'Академия проклятий':{pair:'Дэя и лорд-директор Риан Тьер',facets:['rival-power','foes-to-love','banter-trust','fun-danger','sharp-banter','first-person','irony','light-pace']},
 'Мир Белории':{pair:'Вольха и повелитель вампиров Лён',facets:['rival-power','distrust-to-bond','banter-trust','fun-danger','sharp-banter','first-person','irony','light-pace']},
 'Ходячий замок':{pair:'Софи и волшебник Хаул',facets:['distrust-to-bond','banter-trust','sharp-banter','irony','fairy']},
 'Гордость и предубеждение':{pair:'Элизабет и мистер Дарси',facets:['foes-to-love','hurt-attraction','salon-wit','irony']},
 'Джейн Эйр':{pair:'Джейн и мистер Рочестер',facets:['rival-power','hidden-past','dread','first-person','gothic']},
 'Грозовой перевал':{pair:'Кэтрин и Хитклиф',facets:['fatal-passion','love-ruin','gothic','many-voices']},
 'Ребекка':{pair:'безымянная рассказчица и мистер де Винтер',facets:['hidden-past','dread','first-person','gothic']}
};
export function chemistryOf(book){
 if(!book)return null;
 if(book.chemistry)return book.chemistry;
 for(const key of [book.series,book.title])if(Object.hasOwn(profiles,key))return profiles[key];
 return null;
}
// Совпадение «химии» двух книг: вес и понятные пункты для объяснения.
export function chemistryMatch(a,b){
 const x=chemistryOf(a),y=chemistryOf(b);
 if(!x||!y||x===y)return null;
 const shared=x.facets.filter(f=>y.facets.includes(f));
 if(!shared.length)return null;
 const score=shared.reduce((s,f)=>s+weights[kindOf(f)],0);
 const order=['rel','swing','dialog','style'];
 const sorted=[...shared].sort((p,q)=>order.indexOf(kindOf(p))-order.indexOf(kindOf(q)));
 return {score,shared:sorted,labels:sorted.map(f=>facetLabels[f]),pairs:[x.pair,y.pair],
  strong:shared.some(f=>['rel','swing'].includes(kindOf(f)))};
}
