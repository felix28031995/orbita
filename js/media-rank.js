import {animationKind} from './media-kind.js';
import {mediaEvidence,compareEvidence} from './media-criteria.js';
'use strict';

// Rank against the viewer's own examples. Broad labels are weak signals, not substitutes for overlap.
const KINDS = ['movie', 'series', 'game'];
const CAPS = { movie: 14, series: 12, game: 24 };
const norm = v => String(v ?? '').toLowerCase().replace(/ё/g, 'е').normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const unique = x => [...new Set(x.filter(Boolean))];
const weak = new Set(['боевик','экшен','приключения','драма','инди','открытый мир','атмосферность','исследование мира','история']);
const grade = it => {
  const r = Number(it.user?.rating?.overall);
  return Number.isFinite(r) && r >= 1 && r <= 10 ? r : null;
};
function signal(it, trailers = new Set()) {
  const r = grade(it);
  if (r != null && r < 5) return -(5 - r) / 2.4 - (it.status === 'dropped' ? 0.25 : 0);
  if (it.status === 'dropped') return r != null && r >= 7 ? 0.15 : -0.5;
  if (r != null && r >= 7) return 0.5 + (r - 7) * 0.32 + (it.favorite ? 0.32 : 0);
  if (it.favorite) return 1.15;
  if (r != null) return 0.1;
  return it.status === 'done' ? 0.48 : it.status === 'progress' ? 0.25 : trailers.has(it.id) ? 0.22 : 0.16;
}
const SIGNALS = [
  ['Кооператив', 'game', /co[ -]?op|cooperative|кооператив|совместн\w* (?:игр|прохож)/iu],
  ['Выбор и последствия','game', /choices matter|branching (?:story|narrative)|multiple endings|решения влияют|выбор.{0,30}последств|несколько концовок/iu],
  ['Постановочные сцены','game', /cinematic (?:action|campaign|adventure|experience)|cinematic set pieces|кинематографич|постановочн.{0,12}сцен/iu],
  ['Динамичные бои','game', /fast[- ]paced (?:combat|action)|high[- ]octane (?:combat|action)|динамичн.{0,12}(?:бой|бо[еи]|сражен)|скоростн.{0,12}бо[еи]/iu],
  ['Повторяющийся гринд','game', /grind[- ]heavy|repetitive grind|(?:много|постоянн.{0,7}) гринд|повторяющ.{0,12}зачистк/iu],
  ['Нелинейное повествование','screen', /non[- ]?linear narrative|nonchronological|нелинейн.{0,12}(?:сюжет|повеств)/iu],
  ['Неожиданные повороты','screen', /plot twists?|unexpected twists?|неожиданн.{0,12}поворот/iu],
  ['Абсурд и чёрный юмор','screen', /dark comedy|black comedy|dark humou?r|absurdist comedy|ч[её]рн.{0,10}(?:юмор|комеди)|абсурдистск/iu],
  ['Динамичный темп','screen', /fast[- ]paced|nonstop action|high[- ]octane|динамичн.{0,10}(?:темп|боевик|действ)/iu],
  ['Отношения героев','screen', /unlikely alliance|unlikely friendship|estranged (?:siblings|friends)|неожиданн.{0,10}союз|непрост.{0,10}отношени/iu]
];
const family = kind => kind === 'game' ? 'game' : 'screen';
const title = x => x.titleRu || x.titleOrig || x.title || '';
function features(kind, genres, themes, description, people) {
  const f = new Map();
  function add(type, label, value) {
    const n = norm(label);
    if (!n || !(value > 0)) return;
    const key = type + ':' + n;
    if (!f.has(key) || f.get(key).value < value) f.set(key,{type,label,value});
  }
  for (const g of genres || []) add('genre',g,weak.has(norm(g)) ? .18 : .5);
  for (const [t,w] of Object.entries(themes || {})) add('theme',t,(weak.has(norm(t)) ? .24 : 1.1) * Math.min(1,Number(w)||0));
  for (const [t,k,pattern] of SIGNALS) if(family(kind)===k && pattern.test(description)) add('style',t,.95);
  for (const p of (people||[]).slice(0,5)) add('people',p,.42);
  return f;
}
const same = (a,b) => family(a.kind) === family(b.kind);
const keyOf = c => c.source + ':' + c.id;
const fingerprint = (k,t,y) => y && norm(t) ? k+':'+norm(t)+':'+y : '';
const aliases = (kind,obj) => unique([obj.title,obj.titleOrig,obj.titleRu].map(t=>fingerprint(kind,t,obj.year)));
const description = o => [o.descRu,o.descEn,o.desc,o.aboutRu].filter(Boolean).join(' ').slice(0,2400);
const names = (kind,o) => kind === 'game' ? o.developers||[] : [...(o.directors||[]).slice(0,2),...(o.cast||[]).slice(0,3)];
function overlap(c,l,freq,N) {
  const shared = [];
  let common = 0, total = 0;
  for (const k of new Set([...c.f.keys(),...l.f.keys()])) {
    const a = c.f.get(k), b = l.f.get(k);
    if (!same(c,l) && a?.type !== 'theme') continue;
    const rel = Math.max(.45,Math.min(1.3,1.3 / Math.log2(2 + 5*((freq.get(k)||0)/N))));
    total += Math.max(a?.value||0,b?.value||0)*rel;
    if (!a || !b || (!same(c,l) && (valuesWeak(a) || valuesWeak(b)))) continue;
    const v = Math.min(a.value,b.value)*rel;
    common += v; shared.push({...a,v});
  }
  shared.sort((a,b)=>b.v-a.v);
  const meaningful = shared.filter(x=>x.type!=='people' && !valuesWeak(x));
  const rich = meaningful.some(x=>x.type==='theme'||x.type==='style');
  // One generic genre, creator, or tenuous cross-media link is not a close match.
  const justified = same(c,l) ? rich || meaningful.length>=2 : meaningful.length>=2;
  const strength = common ? .6*Math.min(1,common/1.8)+.4*common/Math.max(.7,total) : 0;
  return {strength:strength*(justified ? 1 : .40), shared:meaningful, justified};
}
const valuesWeak = f => weak.has(norm(f.label));

function rank(candidates, items, themesOf, {owned = new Set(), hidden = [], settings = {}, trailers = [], anchor = null} = {}) {
  const watched = new Set(trailers);
  const anchorEvidence=anchor ? mediaEvidence(anchor) : null;
  const animation=c=>animationKind({kind:c.kind,meta:c});
  const anchorAnimation=anchor&&animation(anchor);
  const known = new Set([...owned,...hidden]), knownAliases = new Set();
  const examples = [];
  for (const it of items) {
    if (!KINDS.includes(it.kind)) continue;
    for (const [src,id] of Object.entries(it.ids || {})) if(id) known.add(src+':'+id);
    const m=it.meta||{};
    for (const a of aliases(it.kind,m)) knownAliases.add(a);
    const w=signal(it,watched);
    if(Math.abs(w)<.14 || !title(m)) continue;
    examples.push({ kind:it.kind, title:title(m), w, rating:grade(it), fav:!!it.favorite, done:it.status==='done', status:it.status,
      f:features(it.kind,m.genres,{...m.themes,...themesOf.get(it.id)?.themes},description(m),names(it.kind,m)),
      evidence:mediaEvidence({...m,kind:it.kind,themes:{...m.themes,...themesOf.get(it.id)?.themes}}) });
  }
  const pos=examples.filter(x=>x.w>0), neg=examples.filter(x=>x.w<0);
  for (const c of candidates) if (hidden.includes(keyOf(c))) neg.push({kind:c.kind,w:-.45,
    f:features(c.kind,c.genres,c.themes,description(c),[])});
  const pool = candidates.filter(c=> KINDS.includes(c.kind) && (!anchor || (anchorAnimation ? animation(c)===anchorAnimation : c.kind===anchor.kind&&!animation(c))) && title(c) && !known.has(keyOf(c)) &&
    !aliases(c.kind,c).some(a=>knownAliases.has(a)) && !c.comingSoon);
  const freq=new Map();
  const clusters = new Map();
  for(const c of pool) {
    const f=features(c.kind,c.genres,c.themes,description(c),c.people);
    clusters.set(c,f);
    for(const k of f.keys()) freq.set(k,(freq.get(k)||0)+1);
  }
  const references = new Map();
  const ordered = pool.map(c => {
    const f=clusters.get(c), N=pool.length||1, reasons=[], matchThemes=[];
    const p={kind:c.kind,f}, evidence=mediaEvidence(c);
    const comparison=anchor ? compareEvidence(family(c.kind),anchorEvidence,evidence) : null;
    const reference=anchor ? {kind:anchor.kind,f:features(anchor.kind,anchor.genres,anchor.themes,description(anchor),anchor.people)} : null;
    const near=pos.map(l=>{
      const x=overlap(p,l,freq,N);
      if(same(l,p)){
        const cmp=compareEvidence(family(c.kind),l.evidence,evidence,{compact:true});
        x.strength=Math.max(0,x.strength+.52*cmp.strength);
        if(cmp.hits.length){
          x.justified=true;
          for(const m of cmp.hits) if(!x.shared.some(a=>norm(a.label)===norm(m.label)))x.shared.push({type:'style',label:m.label});
        }
      }
      return {l,...x};
    }).filter(x=>x.strength>0)
      .sort((a,b)=>b.strength*b.l.w-a.strength*a.l.w||a.l.title.localeCompare(b.l.title,'ru'));
    const direct=near.filter(x=>same(x.l,p)), distant=near.filter(x=>!same(x.l,p));
    const ranked = direct.filter(x=>x.justified && x.l.w>=.35);
    const best=ranked[0] || direct.find(x=>x.justified && x.l.w>=.14 && x.strength>=.10) || distant.find(x=>x.justified && x.l.w>=.5);
    if(!anchor&&best&&same(best.l,p))references.set(keyOf(c),{left:best.l.evidence,right:evidence,title:best.l.title});
    const positive=(direct[0] ? direct[0].strength*Math.min(1,direct[0].l.w):0)
      + (ranked[1] ? .16*ranked[1].strength*Math.min(1,ranked[1].l.w):0)
      + (distant[0]?.justified ? .16*distant[0].strength*Math.min(1,distant[0].l.w):0);
    const anti=neg.filter(l=>same(l,p)).map(l=>{
      const x=overlap(p,l,freq,N);
      const cmp=l.evidence ? compareEvidence(family(c.kind),l.evidence,evidence,{compact:true}) : null;
      if(cmp?.hits.length){x.justified=true;x.strength=Math.min(1.25,x.strength+Math.max(0,cmp.strength)*.50);}
      return {l,...x};
    })
      .sort((a,b)=>b.strength*Math.abs(b.l.w)-a.strength*Math.abs(a.l.w))[0];
    const antiWeight=anti?.justified ? .67*anti.strength*Math.min(1.6,Math.abs(anti.l.w)) : 0;
    const prefGenres=new Set((settings.tasteGenres||[]).map(norm)), prefThemes=new Set((settings.tasteThemes||[]).map(norm));
    const prefG=(c.genres||[]).filter(g=>prefGenres.has(norm(g)) && !weak.has(norm(g)));
    const prefT=Object.keys(c.themes||{}).filter(t=>prefThemes.has(norm(t)) && !weak.has(norm(t)));
    if(comparison){
      if(comparison.hits.length)reasons.push('Как в «'+title(anchor)+'»: '+comparison.hits.slice(0,3).map(x=>x.label).join(', ')+'.');
      reasons.push(comparison.known?'Удалось сопоставить '+comparison.known+' из 40 критериев.':'Пока недостаточно данных для сравнения по 40 критериям.');
    } else if(best) {
      const labels=best.shared.slice(0,3).map(x=>x.label);
      const note=best.l.rating ? ' ('+String(best.l.rating).replace('.',',')+'/10)' : '';
      const prefix=!same(best.l,p)?'По темам напоминает ':
        best.l.rating!=null||best.l.fav||best.l.done?'Как в ':best.l.status==='progress'?'Похоже на то, что сейчас смотришь или проходишь: ':'Из планов напоминает ';
      reasons.push(prefix+'«'+best.l.title+'»'+note+': '+labels.join(', ')+'.');
      matchThemes.push(...best.shared.filter(x=>x.type==='theme').map(x=>x.label));
    }
    if(!anchor&&(prefT.length||prefG.length)) reasons.push('Из теста вкуса: '+[...prefT,...prefG].slice(0,3).join(', ')+'.');
    if(c.likeOf && pos.some(l=>l.title===c.likeOf && l.w>=.5 && same(c,l))) {
      reasons.push((c.likeSrc || 'Каталог')+': похожее на «'+c.likeOf+'».');
    }
    const play = c.ruLocalization;
    if (c.kind==='game' && ['full','text','partial'].includes(play?.level) && play.label) reasons.push(play.label);
    if(c.qualityLabel) reasons.push(c.qualityLabel);
    if(!reasons.length) reasons.push('Из каталога. Пока мало совпадений, чтобы объяснить подбор.');
    const quality = (Number.isFinite(c.quality) ? Math.min(.95,Math.max(-1,c.quality)) : 0) * .19;
    const affinity = positive + Math.min(.36,prefT.length*.18+prefG.length*.07) - antiWeight;
    const score = anchor ? 1.5*comparison.strength+.34*overlap(p,reference,freq,N).strength+quality*.35 : affinity + quality + (reasons.some(r=>r.includes(': похожее на «')) ? .10 : 0)
      + (c.kind==='game' && ['full','text','partial'].includes(play?.level) ? .06 : 0);
    const themes=unique([...matchThemes,...Object.keys(c.themes||{})]).slice(0,5);
    const {tagids,...rest}=c; void tagids;
    return {...rest,genres:c.genres||[],score,comparison:comparison?{anchor:title(anchor),...comparison}:undefined,match:!anchor&&(best||prefT.length||prefG.length) && affinity>=.14 ? Math.round(Math.min(1,affinity)*100) : null,
      reasons:reasons.slice(0,4),similar:(anchor?[]:ranked.slice(0,2)).map(x=>({title:x.l.title,rating:x.l.rating,fav:x.l.fav,done:x.l.done,shared:x.shared.slice(0,4).map(y=>y.label)})),
      themes,themesHit:unique(matchThemes).slice(0,5) };
  }).sort((a,b)=>b.score-a.score || keyOf(a).localeCompare(keyOf(b)));
  const queues={}, used=new Set();
  for(const k of KINDS){
    const sameKind=ordered.filter(c=>c.kind===k), over=[], out=[], count=new Map();
    for(const c of sameKind){
      // Soft cap: keep a niche available, but not seven cloned cards at the top.
      const t=c.themesHit[0]||c.themes.find(t=>!weak.has(norm(t)));
      const n=count.get(t)||0;
      if(t && n>=3) over.push(c); else {out.push(c); if(t) count.set(t,n+1);}
    }
    queues[k]=[...out,...over];
  }
  const out=[], sizes={ movie:0,series:0,game:0 };
  // No format starves the others in the combined feed; its own order is preserved.
  while(KINDS.some(k=>queues[k].length && sizes[k]<CAPS[k])){
    for(const k of KINDS) {
      if(sizes[k]>=CAPS[k]) continue;
      while(queues[k].length) {
        const c=queues[k].shift(), a=aliases(c.kind,c);
        if(a.some(x=>used.has(x))) continue;
        for(const x of a) used.add(x);
        const ref=references.get(keyOf(c));
        if(ref){
          const cmp=compareEvidence(family(c.kind),ref.left,ref.right);
          if(cmp.known)c.comparison={anchor:ref.title,...cmp};
        }
        out.push(c); sizes[k]++; break;
      }
    }
  }
  return out;
}
export {rank,signal};
