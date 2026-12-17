import {loveSeries} from './love-fantasy.js';
// IDs are stable and independent from display names. Counts below describe the main sequence.
const E='https://eksmo.ru/cicle/akademiya-proklyatiy-ID23/';
const A='https://author.today/work/series/';
export const seriesData=[
 ...loveSeries,
 {id:'academy-curses',catalogName:'Академия проклятий',title:'Академия проклятий',author:'Елена Звездная',total:8,source:E,sourceLabel:'Порядок томов у Эксмо'},
 {id:'volha',catalogName:'Мир Белории',title:'Профессия: ведьма',author:'Ольга Громыко',total:3,unit:'novel',source:'https://www.gbs.spb.ru/ru/search/detail/?id=f0a315753c8171b19c4d5f1c123011da',sourceLabel:'Трилогия в каталоге библиотеки',note:'Три основных романа о Вольхе. «Альфа-Книга» также включает сборник «Ведьмины байки» в издательскую тетралогию; «Белорские хроники» — отдельный сборник этого мира.'},
 {id:'dragon-chain',catalogName:'Драконья цепь',title:'Драконья цепь',author:'Мария Самтенко',total:3,source:A+'31813',sourceLabel:'Список цикла от автора',note:'Автор перечисляет три основных расследования. «Похищенная в летний полдень» — самостоятельная история в том же мире.'},
 {id:'shevtsova-magic',catalogName:'Любовь Зла или Университет Магического Искусства',title:'Любовь Зла или Университет Магического Искусства',author:'Наталья Шевцова',total:4,source:A+'40046',sourceLabel:'Список завершённого цикла'},
 {id:'witch-crime',catalogName:'Преступление для ведьмы',title:'Преступление для ведьмы',author:'Ирина Аленина',source:A+'65029',sourceLabel:'Известные книги цикла',note:'Цикл не завершён; второй том ещё пишется.'},
 {id:'witch-school',catalogName:'Ведьма в академии магии',title:'Ведьма в академии магии',author:'Дора Коуст',total:6,source:A+'34062',sourceLabel:'Список завершённого цикла',note:'Шесть основных частей, бонус отдельно.'},
 {id:'howl',catalogName:'Ходячий замок',title:'Ходячий замок',author:'Диана Уинн Джонс',total:3,source:'https://azbooka.ru/books/vozdushnyy-zamok',sourceLabel:'Порядок цикла у Азбуки'},
 {id:'mystery-university',catalogName:'Университет тайн',title:'Университет тайн',author:'Алла Биглова',source:A+'59854',sourceLabel:'Известные книги цикла',note:'Цикл не завершён; второй том ещё пишется.'}
];
const D=Object.fromEntries(seriesData.map(s=>[s.id,s]));
const academy=[
 [4,'Урок четвертый: Как развести нечисть на деньги','akademiya-proklyatiy-urok-chetvertyy-kak-razvesti-nechist-na-dengi-ITD598100',598100],
 [5,'Урок пятый: Как не запутаться в древних клятвах','akademiya-proklyatiy-urok-pyatyy-kak-ne-zaputatsya-v-drevnikh-klyatvakh-ITD607689',607689],
 [6,'Урок шестой: Как обыграть принца Хаоса','akademiya-proklyatiy-urok-shestoy-kak-obygrat-printsa-khaosa-ITD809188',809188],
 [7,'Урок седьмой: Опасность кровного наследия','akademiya-proklyatiy-urok-sedmoy-opasnost-krovnogo-naslediya-ITD809198',809198],
 [8,'Урок восьмой: Как выйти замуж за темного лорда','akademiya-proklyatiy-urok-vosmoy-kak-vyyti-zamuzh-za-temnogo-lorda-ITD840958',840958]
].map(([volume,title,slug,id])=>({seriesId:'academy-curses',volume,title:'Академия проклятий. '+title,aliases:[title],source:'https://eksmo.ru/ebook/'+slug+'/',cover:'https://cdn.eksmo.ru/v2/ITD'+String(id).padStart(15,'0')+'/COVER/cover1__w220.jpg',access:'paid'}));
const works=[
 ['dragon-chain',2,317139,'Лорды не дремлют','paid'],
 ['dragon-chain',3,428089,'Демоны не смеются','paid'],
 ['dragon-chain',null,652324,'Похищенная в летний полдень','paid'],
 ['shevtsova-magic',2,411854,'Осторожно! Влюбленная ведьма!','paid'],
 ['shevtsova-magic',3,419521,'Магически и не только... одаренная семерка и их декан','paid'],
 ['shevtsova-magic',4,428480,'Особо Опасна Благими Намерениями','paid'],
 ['witch-crime',2,698848,'Преступление для ведьмы. Пока смерть не разлучит','writing'],
 ['witch-school',2,331581,'Ведьма в академии магии. Фиолетовый рубин','paid'],
 ['witch-school',3,335962,'Ведьма в академии магии. Делу время','paid'],
 ['witch-school',4,343852,'Ведьма в академии магии. Пески времени','paid'],
 ['witch-school',5,348215,'Ведьма в академии магии. Чужая невеста','paid'],
 ['witch-school',6,354954,'Ведьма в академии магии. Корона императора','paid'],
 ['witch-school',null,354959,'Ведьма в академии магии. Бонус','free'],
 ['mystery-university',2,666775,'Хозяйка магической академии','writing']
].map(([seriesId,volume,id,title,access])=>({seriesId,volume,title,access,source:'https://author.today/work/'+id,freeReading:access==='free'?'https://author.today/reader/'+id:null}));
export const seriesAdditions=[...academy,...works,
 {seriesId:'howl',volume:2,title:'Воздушный замок',source:'https://azbooka.ru/books/vozdushnyy-zamok',access:'paid'},
 {seriesId:'howl',volume:3,title:'Дом с характером',source:'https://azbooka.ru/books/dom-s-kharakterom',access:'paid'},
 {seriesId:'volha',title:'Ведьмины байки',source:'https://www.armada.ru/avGro.htm',access:'unknown'},
 {seriesId:'volha',title:'Белорские хроники',source:'https://www.armada.ru/Otryv/BeloHron.pdf',access:'excerpt'}
].map(b=>({...b,series:D[b.seriesId].catalogName,author:D[b.seriesId].author,genre:'Фэнтези',tags:[],localBook:true,supplement:b.volume==null}));

