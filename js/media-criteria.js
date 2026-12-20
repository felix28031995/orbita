const groups = {
  screen: [
    ['Сюжет и герои', [
      ['screenTwists','Неожиданные повороты','plot twists?|unexpected twists?|неожиданн.{0,12}поворот'],
      ['screenNonlinear','Нелинейный сюжет','non.?linear narrative|nonchronological|нелинейн.{0,12}(?:сюжет|повеств)', 'Нелинейное повествование|Нелинейный сюжет'],
      ['screenMystery','Загадка и расследование','whodunit|detective investigation|детективн.{0,12}расследован', 'Детектив и расследование'],
      ['screenCharacter','Проработка персонажей','character study|character.driven|внутренн.{0,12}мир геро|психологический портрет','Психологизм'],
      ['screenEnsemble','Несколько важных героев','ensemble cast|multiple protagonists|ансамбль персонаж','Ансамбль героев'],
      ['screenChemistry','Отношения между героями','unlikely (?:friendship|alliance)|estranged (?:siblings|friends)|непрост.{0,10}отношени|неожиданн.{0,10}союз','Отношения героев'],
      ['screenAntihero','Антигерой и серая мораль','anti.hero|morally gra[ey]|антигерой|неоднозначн.{0,12}герой','Антигерой'],
      ['screenRomance','Любовная линия','romantic relationship|love story|любовн.{0,12}(?:лини|истор)','Любовная линия'],
      ['screenGrowth','Взросление и личные перемены','coming.of.age|rite of passage|история взросления','Взросление'],
      ['screenEthics','Моральные дилеммы','moral dilemma|ethical dilemma|моральн.{0,12}(?:выбор|дилемм)'],
    ]],
    ['Темп и режиссура', [
      ['screenPace','Динамичный темп','fast.paced|nonstop action|high.octane|динамичн.{0,12}(?:темп|боевик|действ)','Динамичная подача|Динамичный темп'],
      ['screenSlow','Неспешная подача','slow.burn|slow.paced|meditative|неспешн.{0,12}(?:сюжет|повеств|подач)','Неспешная подача'],
      ['screenSuspense','Напряжение и саспенс','suspense.ful|edge.of.your.seat|саспенс|напряженн.{0,12}атмосфер'],
      ['screenSetPieces','Масштабные экшен-сцены','action set pieces|elaborate stunt|масштабн.{0,16}(?:экшен|погон|битв)'],
      ['screenDialogue','Диалоги в центре','dialogue.driven|witty dialogue|диалог.{0,15}в центре|остроумн.{0,10}диалог'],
      ['screenVisual','Выразительный визуальный стиль','distinctive visual style|stylized visuals|выразительн.{0,15}визуальн|визуальн.{0,12}эксперимент'],
      ['screenDirector','Режиссёр'],
      ['screenMusic','Музыка как часть сюжета','musical film|music.driven|музыкальн.{0,12}фильм','Мюзикл'],
      ['screenPOV','Ненадёжный рассказчик','unreliable narrator|ненадежн.{0,12}рассказчик'],
      ['screenCast','Актёрский состав или актёры озвучки'],
    ]],
    ['Тон и мир', [
      ['screenDarkHumor','Чёрный юмор и сатира','dark comedy|black comedy|dark humou?r|absurdist comedy|черн.{0,12}(?:юмор|комеди)|абсурдистск','Чёрный юмор и сатира'],
      ['screenWarm','Тёплый и обнадёживающий тон','feel.good|heartwarming|uplifting story|тепл.{0,12}истори|жизнеутверждающ'],
      ['screenDark','Мрачная атмосфера','bleak atmosphere|gothic horror|мрачн.{0,12}атмосфер','Мрачная атмосфера'],
      ['screenTragedy','Трагедия','tragic story|tragedy|трагическ.{0,12}истори','Трагедия'],
      ['screenPsych','Психологическое напряжение','psychological (?:thriller|horror)|психологическ.{0,12}(?:триллер|хоррор)','Психологический триллер|Психологический хоррор'],
      ['screenNoir','Нуар','neo.noir|film noir|неонуар','Нуар'],
      ['screenSpec','Фантастическая идея','speculative fiction|alternate universe|альтернативн.{0,12}реальност','Альтернативная история|Фантастика'],
      ['screenMagic','Магия и мифология','(?:world of magic|mythology|магическ.{0,12}мир|мифологи)','Магия|Античность и мифы'],
      ['screenHistory','Историческая эпоха','historical drama|period drama|историческ.{0,12}(?:эпох|драм)','Средневековье|Викторианская эпоха|История'],
      ['screenReality','Основано на реальных событиях','based on (?:a true story|true events)|основан.{0,8} на реальн.{0,8} событи'],
    ]],
    ['Темы и формат', [
      ['screenSpace','Космос и первый контакт','first contact|space travel|первый контакт|космическ.{0,12}путешеств','Космос|Пришельцы'],
      ['screenCollapse','Постапокалипсис','post.apocalyp|постапокалип','Постапокалипсис'],
      ['screenHeist','Ограбления и аферы','heist|con artists|ограблени|аферист','Ограбление'],
      ['screenConspiracy','Заговоры и интриги','political intrigue|conspiracy|заговор|политическ.{0,12}интриг','Заговоры и интриги'],
      ['screenSurvival','Борьба за выживание','survival story|fight for survival|борьб.{0,8} за выживани','Выживание|Хоррор на выживание'],
      ['screenRepair','Семейные отношения','family dynamics|family reconciliation|семейн.{0,12}(?:отношени|конфликт)'],
      ['screenAnimation','Анимация',null,'Анимация|Аниме'],
      ['screenShort','Длительность фильма'],
      ['screenLimited','Мини-сериал','limited series|miniseries|mini.series|мини.сериал'],
      ['screenDocumentary','Документальное кино',null,'Документальный'],
    ]],
  ],
  game: [
    ['Бои и мастерство', [
      ['gameCombat','Динамичные бои','fast.paced combat|high.octane action|динамичн.{0,12}(?:бой|бои|сражен)','Динамичные бои'],
      ['gameChallenge','Сложно, но честно','tough but fair|challenging but fair|skill.based combat|честн.{0,12}сложност'],
      ['gameBoss','Запоминающиеся бои с боссами','boss fights|boss battles|битв.{0,9} с босс|сражен.{0,9} с босс'],
      ['gameMelee','Рукопашная и ближний бой','melee combat|hand.to.hand combat|ближн.{0,10}бой'],
      ['gameGunplay','Стрельба в центре','gunplay|first.person shooter|огнестрельн.{0,12}бой','Шутер'],
      ['gameStealth','Скрытное прохождение','stealth gameplay|stealth mechanics|скрытн.{0,12}прохож','Стелс'],
      ['gameTactics','Тактика и планирование','tactical combat|positioning matters|тактическ.{0,12}(?:бой|бои|сражен)'],
      ['gameTurn','Пошаговые сражения','turn.based combat|пошагов.{0,12}(?:бой|бои|сражен)'],
      ['gameMovement','Акробатика и мобильность','parkour|movement mechanics|паркyр|паркур|акробатик'],
      ['gamePhysics','Физика и разрушения','destructible environments|physics.based gameplay|разрушаем.{0,12}окружен'],
    ]],
    ['История и постановка', [
      ['gameCinematic','Кинематографичная постановка','cinematic (?:campaign|action|adventure|experience)|cinematic set pieces|кинематографич','Постановочные сцены'],
      ['gameStory','История в центре игры','story.driven|narrative.driven|story rich|сюжетн.{0,12}кампан','Сильный сюжет'],
      ['gameChoice','Выбор и последствия','choices matter|branching narrative|решения влияют|выбор.{0,30}последств','Выбор и последствия'],
      ['gameEndings','Несколько концовок','multiple endings|несколько концовок|разные концовки'],
      ['gameCharacters','Яркие герои и спутники','memorable characters|strong cast|companions with|запоминающ.{0,12}персонаж|ярк.{0,12}геро'],
      ['gameParty','Командная RPG со спутниками','party.based rpg|recruit companions|набирайте спутник|партийн.{0,8}рпг'],
      ['gameTwists','Неожиданные сюжетные повороты','plot twists?|unexpected twists?|неожиданн.{0,12}поворот','Неожиданные повороты'],
      ['gameHumor','Юмор и абсурд','dark comedy|black comedy|satirical|абсурдистск|черн.{0,10}юмор','Чёрный юмор и сатира'],
      ['gameHorror','Хоррор и саспенс','survival horror|psychological horror|хоррор на выживание|психологическ.{0,12}хоррор','Хоррор на выживание|Психологический хоррор'],
      ['gameWorldStory','История через окружение','environmental storytelling|повествован.{0,10}через окружен|истори.{0,10}через окружен'],
    ]],
    ['Структура и режимы', [
      ['gameVariety','Разнообразные миссии и механики','varied missions|variety of missions|varied objectives|gameplay variety|разнообразн.{0,12}(?:мисси|задани|механик)'],
      ['gameGrind','Меньше гринда и повторных зачисток','repetitive grind|grind.heavy|много гринда|повторяющ.{0,12}зачистк','Повторяющийся гринд',-1],
      ['gameOpen','Открытый мир','open world|открыт.{0,10}мир','Открытый мир'],
      ['gameLinear','Линейная кампания без открытого мира','linear campaign|linear levels|линейн.{0,12}кампан'],
      ['gameExploration','Исследование и секреты','hidden secrets|reward exploration|secret areas|спрятанн.{0,12}секрет|тайны окружени','Исследование мира'],
      ['gamePuzzles','Головоломки','environmental puzzles|puzzle solving|головоломк','Головоломка'],
      ['gameBuilds','Разные билды и стили игры','character builds|playstyles|build variety|разные билды|разные стили игры'],
      ['gameCraft','Крафт и строительство','base building|crafting system|крафт|строительство базы'],
      ['gameOnline','Онлайн-кооператив','online co.op|онлайн.кооператив|сетев.{0,10}кооператив'],
      ['gameLocal','Локальный кооператив','local co.op|couch co.op|split.screen|локальн.{0,10}кооператив|разделенн.{0,12}экран'],
    ]],
    ['Удобство, платформы и язык', [
      ['gameSolo','Одиночная кампания','single.player campaign|solo campaign|одиночн.{0,12}кампан'],
      ['gameModes','Соревновательный режим','competitive multiplayer|ranked pvp|соревновательн.{0,12}режим|рейтингов.{0,8} pvp'],
      ['gameQuick','Короткие игровые сессии','short play sessions|bite.sized levels|коротк.{0,12}(?:сесси|уровни)'],
      ['gameDifficulty','Выбор сложности','difficulty settings|difficulty options|настройк.{0,10}сложност|выбор сложност'],
      ['gameController','Поддержка геймпада','full controller support|controller recommended|поддержк.{0,10}геймпад'],
      ['gamePC','Версия для ПК'],
      ['gamePS5','Версия для PS5'],
      ['gameXbox','Версия для Xbox Series'],
      ['gameRussian','Русский язык в Steam'],
      ['gameVoice','Русская озвучка в Steam'],
    ]],
  ]
};

const define = (kind, group, [id,label,pattern,tags='',direction=1])=>[
  id,kind,label,group,pattern ? new RegExp(pattern,'iu') : null,tags.split('|').filter(Boolean),direction
];
export const CRITERIA=Object.entries(groups).flatMap(([kind,list])=>list.flatMap(([group,rows])=>rows.map(row=>define(kind,group,row))));
const canon=x=>String(x||'').toLowerCase().replace(/ё/g,'е').trim();
export function readSteamAvailability(data){
  const platforms=data?.platforms?.windows===true?['PC']:[];
  let steamRussian=null;
  if(typeof data?.supported_languages==='string' && data.supported_languages.trim()){
    const raw=data.supported_languages.split(/<br\s*\/?>/i)[0];
    const russian=raw.split(',').find(x=>/^(?:russian|русский)(?:\s|\*|$)/i.test(x.replace(/<[^>]+>/g,'').trim()));
    steamRussian=russian ? (/\*/.test(russian)?'voice':'listed') : 'not-listed';
  }
  return {platforms,steamRussian};
}
const scopeOf=c=>c.kind==='game'?'game':'screen';
const labelOf={tag:'жанр или тег',description:'вывод из описания',catalog:'характеристика из каталога'};
export function runtimeOf(value){
  if(typeof value==='string'){
    const h=value.match(/(\d{1,2})\s*(?:hours?|hrs?|h|ч)(?=\s|\d|$)/i);
    const m=value.match(/(\d{1,3})\s*(?:minutes?|mins?|m|мин)(?=\s|[.]|$)/i);
    value=h ? Number(h[1])*60+Number(m?.[1]||0) : m ? Number(m[1]) : /^\d{1,3}$/.test(value.trim()) ? Number(value) : null;
  }
  return Number.isFinite(value)&&value>=1&&value<=900?value:null;
}
export function mediaEvidence(c){
  const scope=scopeOf(c), tags=new Set([...(c.genres||[]), ...Object.keys(c.themes||{}).filter(t=>Number(c.themes[t])>0)].map(canon));
  const body=canon([c.descRu,c.descEn,c.desc,c.aboutRu].filter(Boolean).join(' ')).slice(0,10000);
  const platforms=new Set((Array.isArray(c.platforms)?c.platforms:[]).map(canon));
  const duration=runtimeOf(c.runtimeMinutes??(c.kind==='movie' ? c.runtime : null));
  const available={
    gamePC:platforms.has('pc')||platforms.has('windows'),
    gamePS5:platforms.has('ps5')||platforms.has('playstation 5'),
    gameXbox:['xbox series x','xbox series s','xbox series x|s'].some(x=>platforms.has(x)),
    gameRussian:['listed','voice'].includes(c.steamRussian)||['text','full'].includes(c.ruLocalization?.level),
    gameVoice:c.steamRussian==='voice'||c.ruLocalization?.level==='full',
    screenAnimation:['anime','cartoon'].includes(c.animation),
  };
  const explicitlyAbsent={
    gameRussian:c.steamRussian==='not-listed',
    gameVoice:c.steamRussian==='not-listed'||c.steamRussian==='listed',
    gameGrind:/\b(?:no grind(?:ing)?|grind.free)\b|(?:нет|без) гринда/.test(body) && !/\bnot grind.free\b/.test(body),
    screenAnimation:!!c.animation && !available.screenAnimation,
  };
  const map=new Map();
  for(const [id,value] of [['screenDirector',c.directors],['screenCast',c.voiceActors?.length?c.voiceActors:c.cast]]){
    const credits=Array.isArray(value)?[...new Set(value.filter(n=>typeof n==='string'&&n.trim()))].slice(0,8):[];
    if(scope==='screen'&&credits.length)map.set(id,{value:credits,source:'catalog'});
  }
  for(const [id,kind,, ,pattern,topic] of CRITERIA){
    if(kind!==scope) continue;
    if(id==='screenShort' && c.kind==='movie' && duration!=null){map.set(id,{value:duration,source:'catalog'});continue;}
    if(available[id]){map.set(id,{value:true,source:'catalog'});continue;}
    if(explicitlyAbsent[id]){map.set(id,{value:false,source: id==='gameGrind'?'description':'catalog'});continue;}
    const tag=topic.find(t=>tags.has(canon(t)));
    if(tag){map.set(id,{value:true,source:'tag'});continue;}
    if(pattern?.test(body))map.set(id,{value:true,source:'description'});
  }
  return map;
}
export function compareEvidence(scope,left,right,{compact=false}={}){
  const rows=[], hits=[]; let known=0, same=0, coverage=0, disagreements=0;
  for(const [id,kind,label,group] of CRITERIA){
    if(kind!==scope) continue;
    const a=left.get(id), b=right.get(id);
    const logistic=/^game(?:PC|PS5|Xbox|Russian|Voice)$/.test(id);
    const factor=logistic?.45:1;
    const confidence=(a?.source==='description'||b?.source==='description') ? .78 : 1;
    let score=null;
    if(a&&b){
      if(id==='screenShort')score=Math.max(1,10-Math.round(Math.abs(a.value-b.value)/6));
      else if(Array.isArray(a.value)&&Array.isArray(b.value)){
        const names=new Set(a.value.map(canon)), common=b.value.filter(n=>names.has(canon(n))).length;
        score=common ? Math.max(2,1+Math.round(9*common/Math.max(a.value.length,b.value.length))) : 1;
      } else score=a.value===b.value?10:1;
      known++;
      const points=(score-1)/9;
      same+=points*factor*confidence;
      disagreements+=(1-points)*factor*confidence;
      coverage+=factor*confidence;
    }
    const format=v=>Array.isArray(v?.value)?v.value.join(', '):typeof v?.value==='number'?v.value+' мин':v?.value===true?'есть признаки':v?.value===false?'явно отсутствует':'нет данных';
    if(!compact) rows.push({id,label,group,score,left:format(a),right:format(b),leftSource:labelOf[a?.source]||null,rightSource:labelOf[b?.source]||null});
    if(score!=null&&score>=8)hits.push({id,label,score});
  }
  return {rows,known,strength:coverage?Math.max(-.55,(same-.65*disagreements)/(coverage+3)):0,
    hits};
}
export function compareMedia(anchor,candidate){
  return compareEvidence(scopeOf(anchor),mediaEvidence(anchor),scopeOf(anchor)===scopeOf(candidate)?mediaEvidence(candidate):new Map());
}
