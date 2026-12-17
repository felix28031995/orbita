import {privateShelf} from '../sections.js';
import {readingTarget,advancedReadingTarget} from '../reading-url.js';
import {certifiedPart,namedPart} from '../media-series.js';
import {normalizeMark,screen} from '../watch-model.js';
function bookCoverUrl(url) {
  return typeof url==='string' && /^(?:https:\/\/cdn\.eksmo\.ru\/v2\/ITD\d+\/COVER\/cover1__w220\.jpg|https:\/\/cm\.author\.today\/content\/20\d\d\/\d\d\/\d\d\/[0-9a-f]{32}\.jpg|https:\/\/is\d+-ssl\.mzstatic\.com\/image\/thumb\/[a-zA-Z0-9._%/-]+\/\d+x\d+bb\.jpg|\.\/covers\/[a-z0-9-]+\.(?:jpg|webp)|https:\/\/covers\.openlibrary\.org\/b\/id\/[1-9]\d*-M\.jpg\?default=false)$/.test(url)
    ? {url,file:null,cors:true,upload:false} : null;
}
// Собрано tools/build-web.js — не править вручную
const __defs = {};
const __cache = {};
function __req(n) { n = n.replace(/^\.\//, '').replace(/^\.\.\/lib\//, '').replace(/\.js$/, ''); if (__cache[n]) return __cache[n].exports; const m = { exports: {} }; __cache[n] = m; if (!__defs[n]) throw new Error('module ' + n); __defs[n](m, m.exports, __req); return m.exports; }
__defs["net"] = function (module, exports, require) {
'use strict';
// Браузерная версия сетевого слоя (веб-версия Орбиты): тот же интерфейс, что у lib/net.js.
// Браузер не даёт менять User-Agent и не пускает к сайтам без CORS (Steam, HowLongToBeat) —
// такие запросы идут через прокси из настроек (settings.proxyUrl), а без него сразу отказ.
const UA = 'browser';
const errors = [];
const memo = new Map();
const MEMO_TTL = 10 * 60 * 1000;
const NO_CORS = /(^|\.)(store\.steampowered\.com|api\.steampowered\.com|steamcommunity\.com|howlongtobeat\.com|api\.rawg\.io|kinopoiskapiunofficial\.tech)$/;
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
const hostQueues = new Map();
async function withHostSlot(host, fn, limit = 4) {
  let q = hostQueues.get(host);
  if (!q) { q = { active: 0, waiters: [] }; hostQueues.set(host, q); }
  if (q.active >= limit) await new Promise(r => q.waiters.push(r));
  q.active++;
  try { return await fn(); } finally { q.active--; const n = q.waiters.shift(); if (n) n(); }
}
const proxyUrl = () => { try { return (globalThis.__orbitaSettings?.() || {}).proxyUrl || ''; } catch { return ''; } };
// Заголовки, которые браузер запрещает или которые ломают CORS-запрос
const DROP = /^(user-agent|referer|cookie|origin|accept-language)$/i;

async function request(url, opts = {}) {
  const { timeout = 15000, retries = 1, headers = {}, method = 'GET', body, raw = false, cache = true } = opts;
  const key = method === 'GET' && cache ? url + JSON.stringify(headers) : null;
  if (key && memo.has(key)) { const m = memo.get(key); if (Date.now() - m.t < MEMO_TTL) return m.v; memo.delete(key); }
  // MediaWiki API (Wikidata/Википедия) отдаёт CORS только с параметром origin=*
  if (/\/w\/api\.php/.test(url) && !/[?&]origin=/.test(url)) url += (url.includes('?') ? '&' : '?') + 'origin=*';
  let host = new URL(url).host, target = url;
  const h = {}; for (const [k, v] of Object.entries(headers)) if (!DROP.test(k)) h[k] = v;
  if (/wikidata\.org|wikipedia\.org|wikimedia\.org/.test(host)) { h['Api-User-Agent'] = 'OrbitaMediateka/1.0 (personal media library web app)'; }
  if (NO_CORS.test(host)) {
    const px = proxyUrl();
    if (!px) { const e = new Error('Источник недоступен из браузера без прокси: ' + host); e.fatal = true; throw e; }
    target = px.includes('{url}') ? px.replace('{url}', encodeURIComponent(url)) : px + encodeURIComponent(url);
  }
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await withHostSlot(host, async () => {
        const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), timeout);
        try { return await fetch(target, { method, body, signal: ctl.signal, redirect: 'follow', headers: h, credentials: 'omit' }); }
        finally { clearTimeout(timer); }
      }, /wikidata|wikipedia/.test(host) ? 2 : 4);
      if (res.status === 429 || res.status >= 500) throw Object.assign(new Error('HTTP ' + res.status), { status: res.status });
      if (!res.ok) { const e = new Error('HTTP ' + res.status + ' ' + url); e.status = res.status; e.fatal = true; throw e; }
      let v;
      if (raw) { v = new Uint8Array(await res.arrayBuffer()); const b = v; v.toString = () => new TextDecoder().decode(b); }
      else {
        const text = await res.text();
        try { v = text ? JSON.parse(text) : null; }
        catch { if (opts.text) v = text; else { const e = new Error('not JSON: ' + text.slice(0, 120).replace(/\s+/g, ' ')); e.fatal = true; throw e; } }
      }
      if (key && !raw) memo.set(key, { t: Date.now(), v });
      return raw ? { buf: v, type: res.headers.get('content-type') || '' } : v;
    } catch (e) {
      lastErr = e;
      if (e.fatal || e.name === 'TypeError') break; // TypeError — CORS/сеть, повтор не поможет
      if (attempt < retries) await sleep((e.status === 429 ? 2500 : 600) * (attempt + 1));
    }
  }
  errors.unshift({ at: new Date().toISOString(), url: url.slice(0, 200), msg: String(lastErr?.message || lastErr) });
  if (errors.length > 60) errors.length = 60;
  throw lastErr;
}
const getJSON = (url, opts) => request(url, opts);
const getRaw = (url, opts) => request(url, { ...opts, raw: true, cache: false });
async function safe(p, fallback = null) { try { return await p; } catch { return fallback; } }
module.exports = { errors, UA, request, getJSON, getRaw, safe, sleep };

};
__defs["store"] = function (module, exports, require) {
'use strict';
// Хранилище веб-версии: та же модель данных, что на ПК, но в IndexedDB браузера (у каждого — своя коллекция).
const SCHEMA = 2;
let db = null, saveTimer = null;
const listeners = new Set();
const IDB = globalThis.__orbitaIDB; // { get(key), set(key, val), del(key), keys() }
function empty() {
  return { schema: SCHEMA, createdAt: new Date().toISOString(), items: [], settings: { tmdbKey: '', kpKey: '', rawgKey: '', sound: true, soundVol: 70, soundPack: 'revolver', quality: 'high', autoRefresh: true, proxyUrl: '' }, activity: [], recsCache: null, seeded: true };
}
function migrate(d) {
  let v = d.schema || 1;
  if (v < 2) { for (const it of d.items || []) { it.user = it.user || {}; it.user.history = it.user.history || []; it.user.watched = it.user.watched || []; it.images = it.images || {}; } v = 2; }
  // Коллекции из версии 16.12: аниме было отдельным видом — в этой версии это фильм или сериал с пометкой «аниме»
  for (const it of d.items || []) if (it.kind === 'anime') { it.kind = it.meta?.format === 'Фильм' ? 'movie' : 'series'; it.meta = { ...(it.meta || {}), animation: 'anime' }; }
  d.schema = v; return d;
}
async function init() {
  let data = await IDB.get('library').catch(() => null);
  if (!data || !Array.isArray(data.items)) data = empty();
  if (data.items.some(it => it.kind === 'anime')) await putBk(`before-update-${stamp()}.json`, JSON.parse(JSON.stringify(data))).catch(() => {});
  data = migrate(data);
  data.settings = { ...empty().settings, ...(data.settings || {}) };
  data.activity = data.activity || [];
  db = data;
  await dailyBackup();
}
function stamp() { return new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-'); }
async function saveNow() { clearTimeout(saveTimer); saveTimer = null; await IDB.set('library', JSON.parse(JSON.stringify(db))); }
if (typeof addEventListener === 'function') { const flush = () => { if (saveTimer) saveNow().catch(() => {}); }; addEventListener('pagehide', flush); addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); }); }
function save() { if (!saveTimer) saveTimer = setTimeout(() => { saveNow().catch(e => console.error('Ошибка сохранения', e)); }, 250); for (const l of listeners) l(); }
let BK = [];
async function loadBk() { BK = (await IDB.get('backups').catch(() => null)) || []; return BK; }
async function putBk(name, data) { await loadBk(); BK.unshift({ name, size: JSON.stringify(data).length, mtime: Date.now() }); await IDB.set('bk:' + name, data); for (const b of BK.slice(12)) await IDB.del('bk:' + b.name); BK = BK.slice(0, 12); await IDB.set('backups', BK); }
async function dailyBackup() { await loadBk(); const name = `library-${new Date().toISOString().slice(0, 10)}.json`; if (db.items.length && !BK.some(b => b.name === name)) await putBk(name, db); }
function listBackups() { return BK.slice(); }
async function readBackup(name) { return IDB.get('bk:' + name); }
function snapshot(label = 'manual') { const f = `${label}-${stamp()}.json`; putBk(f, JSON.parse(JSON.stringify(db))); return f; }
function newId(kind) { const a = new Uint8Array(5); crypto.getRandomValues(a); return kind[0] + '_' + [...a].map(x => x.toString(16).padStart(2, '0')).join(''); }
function logActivity(type, item, extra = {}) {
  db.activity.unshift({ at: new Date().toISOString(), type, id: item.id, kind: item.kind, title: item.meta?.titleRu || item.meta?.titleOrig, ...extra });
  if (db.activity.length > 3000) db.activity.length = 3000;
}
module.exports = {
  init, dailyBackup, get db() { return db; }, save, saveNow, snapshot, listBackups, readBackup, newId, logActivity, SCHEMA,
  dataDir: () => 'браузер (IndexedDB)', replace(d) { db = migrate({ ...empty(), ...d }); db.settings = { ...empty().settings, ...(d.settings || {}) }; save(); return saveNow(); },
  onChange(fn) { listeners.add(fn); },
};

};
__defs["images"] = function (module, exports, require) {
'use strict';
// Изображения в веб-версии: не скачиваем на диск, а проверяем, что картинка грузится в браузере
// (и по возможности разрешает CORS — иначе её нельзя положить в 3D-текстуру). Храним ссылку.
const inflight = new Map();
function probe(u, cors) {
  return new Promise(res => {
    const im = new Image(); if (cors) im.crossOrigin = 'anonymous';
    const t = setTimeout(() => res(null), 20000);
    im.onload = () => { clearTimeout(t); res({ w: im.naturalWidth, h: im.naturalHeight }); };
    im.onerror = () => { clearTimeout(t); res(null); };
    im.referrerPolicy = 'no-referrer'; im.src = u;
  });
}
async function cache(u, { minW = 80 } = {}) {
  if (!u || !/^https:\/\//.test(u)) return null;
  if (inflight.has(u)) return inflight.get(u);
  const p = (async () => {
    let r = await probe(u, true), cors = true;
    if (!r) { r = await probe(u, false); cors = false; }
    if (!r || (r.w && r.w < minW)) return null;
    return { url: u, file: null, w: r.w, h: r.h, cors };
  })().finally(() => inflight.delete(u));
  inflight.set(u, p);
  return p;
}
// Первое подходящее из кандидатов; картинки с CORS в приоритете (они работают и в 3D)
async function cacheFirst(urls, opts) {
  let fallback = null;
  for (const u of urls.filter(Boolean)) { const r = await cache(u, opts); if (r?.cors) return r; if (r && !fallback) fallback = r; }
  return fallback;
}
function saveDataUrl(dataUrl) { return typeof dataUrl==='string' && dataUrl.length<4500000 && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/i.test(dataUrl) ? { url: dataUrl, file: null, w: 0, h: 0, cors: true, upload: true } : null; }
function fileToDataUrl() { return null; }
function mimeOf() { return 'image/jpeg'; }
function allowedUrl(u) { return /^https:\/\//.test(u || ''); }
function hashOf(u) { let h = 0; for (const c of String(u)) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(16); }
module.exports = { init() {}, dir: () => '', cache, cacheFirst, sniff: () => null, saveDataUrl, fileToDataUrl, mimeOf, allowedUrl, hashOf };

};
__defs["providers"] = function (module, exports, require) {
'use strict';
// Источники данных: IMDb (подсказки), Cinemeta, Wikidata, Википедия, TVMaze, Steam, HowLongToBeat,
// а также TMDB, Кинопоиск (неофициальный API) и RAWG при наличии ключей.

const { getJSON, request, safe, UA } = require('./net');
const G = require('./genres');

const enc = encodeURIComponent;
const isCyr = s => /[а-яё]/i.test(s || '');
const normName = s => String(s || '').toLowerCase().replace(/[’'`´]/g, '').replace(/[^a-zа-яё0-9]+/gi, ' ').trim();

/* ───────────── IMDb suggestion ───────────── */
const IMDB_KIND = { movie: 'movie', tvMovie: 'movie', feature: 'movie', video: null, tvSeries: 'series', tvMiniSeries: 'series', videoGame: 'game', short: 'movie', tvSpecial: 'movie' };
function imdbImg(u, w = 900) { return u ? u.replace(/\._V1_.*?\.(jpg|png)$/i, `._V1_QL90_UX${w}_.$1`) : null; }

async function imdbSuggest(q) {
  const s = String(q).trim().toLowerCase();
  if (!s) return [];
  const first = /^[a-z0-9]/.test(s[0]) ? s[0] : 'x';
  const d = await getJSON(`https://v3.sg.media-imdb.com/suggestion/${first}/${enc(s)}.json`, { timeout: 10000 });
  return (d?.d || []).filter(x => /^tt\d+/.test(x.id) && IMDB_KIND[x.qid]).map(x => ({
    source: 'imdb', id: x.id, kind: IMDB_KIND[x.qid], title: x.l, year: x.y || null, yearRange: x.yr || null,
    sub: x.s || '', typeLabel: x.q || '', rank: x.rank || 99999,
    thumb: imdbImg(x.i?.imageUrl, 300), poster: x.i?.imageUrl ? imdbImg(x.i.imageUrl, 1000) : null,
  }));
}
async function imdbById(tt) {
  const d = await safe(getJSON(`https://v3.sg.media-imdb.com/suggestion/t/${tt}.json`, { timeout: 10000 }));
  const x = (d?.d || []).find(e => e.id === tt);
  return x ? { title: x.l, year: x.y, kind: IMDB_KIND[x.qid], poster: x.i?.imageUrl ? imdbImg(x.i.imageUrl, 1000) : null, sub: x.s } : null;
}

/* ───────────── Wikidata / Wikipedia ───────────── */
const WD = 'https://www.wikidata.org/w/api.php';
const wdHeaders = { 'User-Agent': 'OrbitaMediateka/1.0 (personal media library; node)' };

async function wdEntities(ids, props = 'labels|claims|sitelinks|descriptions', langs = 'ru|en|mul') {
  if (!ids.length) return {};
  const out = {};
  for (let i = 0; i < ids.length; i += 45) {
    const chunk = ids.slice(i, i + 45);
    const d = await getJSON(`${WD}?action=wbgetentities&ids=${chunk.join('|')}&props=${props}&languages=${langs}&format=json`, { headers: wdHeaders });
    Object.assign(out, d?.entities || {});
  }
  return out;
}
async function wdByProp(prop, value) {
  const d = await safe(getJSON(`${WD}?action=query&list=search&srsearch=haswbstatement:${prop}=${enc(value)}&format=json&srlimit=3`, { headers: wdHeaders }));
  const q = d?.query?.search?.[0]?.title;
  if (!q) return null;
  const e = await wdEntities([q]);
  return e[q] || null;
}
const claims = (e, p) => (e?.claims?.[p] || []).filter(c => c.rank !== 'deprecated').map(c => c.mainsnak?.datavalue?.value).filter(v => v != null);
const claimStr = (e, p) => claims(e, p).find(v => typeof v === 'string') || null;
const claimItems = (e, p) => claims(e, p).map(v => v.id).filter(Boolean);
function claimTime(e, p) {
  const ts = claims(e, p).map(v => v.time).filter(Boolean).sort();
  if (!ts.length) return null;
  const m = /^\+?(\d{4})-(\d{2})-(\d{2})/.exec(ts[0]);
  if (!m) return null;
  return `${m[1]}-${m[2] === '00' ? '01' : m[2]}-${m[3] === '00' ? '01' : m[3]}`;
}
function claimQty(e, p) { const v = claims(e, p)[0]; return v?.amount ? Math.round(parseFloat(v.amount)) : null; }
const label = (e, lang = 'ru') => e?.labels?.[lang]?.value || (lang === 'en' ? e?.labels?.mul?.value : null) || null;

async function labelsFor(qids, lang = 'ru') {
  const ents = await safe(wdEntities([...new Set(qids)], 'labels', 'ru|en|mul'), {});
  const res = {};
  for (const q of qids) res[q] = label(ents[q], lang) || label(ents[q], 'en') || null;
  return res;
}

async function wikiIntro(lang, title) {
  if (!title) return null;
  const d = await safe(getJSON(`https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&format=json&titles=${enc(title)}`, { headers: wdHeaders }));
  const p = d && Object.values(d.query?.pages || {})[0];
  let t = p?.extract?.trim();
  if (!t) return null;
  t = t.replace(/\s*\([^()]*(англ\.|англ\s|произносится|МФА)[^()]*\)/g, '').replace(/\n+/g, '\n');
  // Только первый абзац или 3 предложения — без спойлеров
  const para = t.split('\n')[0];
  const sents = para.match(/[^.!?]+[.!?]+(\s|$)/g) || [para];
  let out = '';
  for (const s of sents) { if ((out + s).length > 620 && out) break; out += s; }
  return out.trim();
}

const WD_KIND = {
  Q11424: 'movie', Q24869: 'movie', Q202866: 'movie', Q506240: 'movie', Q1054574: 'movie', Q130232: 'movie', Q229390: 'movie',
  Q5398426: 'series', Q1259759: 'series', Q63952888: 'series', Q526877: 'series', Q15416: 'series', Q117467246: 'series', Q21191270: 'series', Q581714: 'series',
  Q7889: 'game', Q4393107: 'game', Q65963104: 'game', Q64170203: 'game',
};
function wdKind(e) {
  if (claimStr(e, 'P1733')) return 'game';
  for (const q of claimItems(e, 'P31')) if (WD_KIND[q]) return WD_KIND[q];
  return null;
}

async function wikidataSearch(q, lang = 'ru') {
  const d = await safe(getJSON(`${WD}?action=wbsearchentities&search=${enc(q)}&language=${lang}&uselang=${lang}&type=item&limit=12&format=json`, { headers: wdHeaders }));
  const ids = (d?.search || []).map(s => s.id);
  if (!ids.length) return [];
  const ents = await safe(wdEntities(ids), {});
  const out = [];
  for (const id of ids) {
    const e = ents[id];
    if (!e) continue;
    const kind = wdKind(e);
    const imdb = claimStr(e, 'P345');
    const steam = claimStr(e, 'P1733');
    if (!kind || (!imdb && !steam)) continue;
    const date = claimTime(e, 'P577');
    const base = { kind, title: label(e, 'en') || label(e, 'ru'), titleRu: label(e, 'ru'), year: date ? +date.slice(0, 4) : null, sub: e.descriptions?.ru?.value || e.descriptions?.en?.value || '', wikidata: id };
    if (kind === 'game' && steam) out.push({ ...base, source: 'steam', id: steam, imdb, thumb: steamAsset(steam, 'library_600x900.jpg') });
    else if (imdb && /^tt\d+$/.test(imdb)) out.push({ ...base, source: 'imdb', id: imdb, thumb: `https://images.metahub.space/poster/small/${imdb}/img` });
  }
  return out;
}

/* ───────────── Steam ───────────── */
const STEAM_CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/';
const steamAsset = (appid, file) => `${STEAM_CDN}steam/apps/${appid}/${file}`;
const JUNK = /(soundtrack|саундтрек|\bost\b|\bdlc\b|season pass|artbook|art book|\bdemo\b|демо|\bpack\b|набор|bundle|upgrade|улучшение|costume|костюм|outfit|expansion pass|token|skin)/i;

async function steamSearch(q) {
  const d = await safe(getJSON(`https://store.steampowered.com/api/storesearch/?term=${enc(q)}&l=russian&cc=US`, { timeout: 10000 }));
  const items = (d?.items || []).filter(i => i.type === 'app' && !JUNK.test(i.name)).slice(0, 8);
  const assets = await safe(steamItems(items.map(i => i.id)), {});
  return items.map(i => {
    const a = assets[i.id];
    return {
      source: 'steam', id: String(i.id), kind: 'game', title: i.name, year: a?.release ? new Date(a.release * 1000).getFullYear() : null,
      sub: a?.reviews ? `Steam · ${a.reviews.pct}% положительных` : 'Steam', thumb: a?.capsule || i.tiny_image,
    };
  });
}

// IStoreBrowseService: вертикальные обложки, отзывы, дата релиза (без ключа)
async function steamItems(ids) {
  if (!ids.length) return {};
  const input = { ids: ids.map(appid => ({ appid: +appid })), context: { language: 'russian', country_code: 'US' }, data_request: { include_assets: true, include_release: true, include_reviews: true, include_basic_info: true, include_tag_count: 12 } };
  const d = await getJSON(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${enc(JSON.stringify(input))}`, { timeout: 12000 });
  const out = {};
  for (const it of d?.response?.store_items || []) {
    if (!it.success) continue;
    const a = it.assets || {};
    const fmt = a.asset_url_format || `steam/apps/${it.appid}/\${FILENAME}`;
    const url = f => f ? STEAM_CDN + fmt.replace('${FILENAME}', f) : null;
    const rv = it.reviews?.summary_filtered;
    out[it.appid] = {
      name: it.name,
      capsule: url(a.library_capsule_2x) || url(a.library_capsule),
      capsule1x: url(a.library_capsule),
      hero: url(a.library_hero_2x) || url(a.library_hero) || url(a.page_background),
      header: url(a.header_2x) || url(a.header),
      release: it.release?.steam_release_date || it.release?.original_release_date || null,
      comingSoon: !!it.release?.is_coming_soon,
      reviews: rv ? { pct: rv.percent_positive, label: rv.review_score_label, count: rv.review_count } : null,
      tagids: (it.tagids || it.tags?.map(t => t.tagid) || []),
      desc: it.basic_info?.short_description || null,
      developers: (it.basic_info?.developers || []).map(d => d.name).filter(Boolean),
    };
  }
  return out;
}

async function steamAppDetails(appid, lang = 'russian') {
  const d = await getJSON(`https://store.steampowered.com/api/appdetails?appids=${appid}&l=${lang}&cc=US`, { timeout: 15000 });
  return d?.[appid]?.success ? d[appid].data : null;
}

function parseRuLoc(langs) {
  if (!langs) return null;
  const parts = String(langs).replace(/<br>.*$/s, '').split(',').map(s => s.trim());
  const ru = parts.find(p => /^русск|^russian/i.test(p.replace(/<[^>]+>/g, '')));
  if (!ru) return { level: 'none', label: 'Нет русской локализации' };
  if (/<strong>\*<\/strong>|\*/.test(ru)) return { level: 'full', label: 'Полная: озвучка, интерфейс и субтитры' };
  return { level: 'text', label: 'Интерфейс и субтитры на русском' };
}

function parseSteamDate(s) {
  if (!s) return null;
  const M = { 'янв': 1, 'фев': 2, 'мар': 3, 'апр': 4, 'мая': 5, 'май': 5, 'июн': 6, 'июл': 7, 'авг': 8, 'сен': 9, 'окт': 10, 'ноя': 11, 'дек': 12 };
  const m = /(\d{1,2})\s+([а-я]{3})[а-я.]*\s+(\d{4})/i.exec(s);
  if (m && M[m[2].toLowerCase()]) return `${m[3]}-${String(M[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const y = /(\d{4})/.exec(s);
  return y ? `${y[1]}-12-31` : null;
}

// Рекомендации: топ продаж Steam по тегу
async function steamByTag(tagId, count = 40) {
  const d = await safe(getJSON(`https://store.steampowered.com/search/results/?json=1&tags=${tagId}&category1=998&count=${count}&filter=topsellers&cc=US&l=russian`, { timeout: 12000 }));
  const out = [];
  for (const it of d?.items || []) {
    const m = /\/apps\/(\d+)\//.exec(it.logo || '');
    if (m && !JUNK.test(it.name)) out.push({ appid: m[1], name: it.name });
  }
  return out;
}

// Список игр Steam: лидеры продаж или лучшие по отзывам за всё время (для «Оцените известное»)
async function steamList({ sort = 'top', start = 0, count = 50 } = {}) {
  const q = sort === 'best' ? 'sort_by=Reviews_DESC&supportedlang=russian' : 'filter=topsellers';
  const d = await safe(getJSON(`https://store.steampowered.com/search/results/?json=1&category1=998&${q}&start=${start}&count=${count}&cc=US&l=russian`, { timeout: 12000 }));
  const out = [];
  for (const it of d?.items || []) { const m = /\/apps\/(\d+)\//.exec(it.logo || ''); if (m && !JUNK.test(it.name)) out.push({ appid: m[1], name: it.name }); }
  return out;
}
// Культовое: самые известные фильмы/сериалы/игры по числу статей в Википедии (Wikidata), с русскими названиями
async function famousList(kind) {
  const cls = { movie: 'wd:Q11424', series: 'wd:Q5398426', game: 'wd:Q7889' }[kind];
  const idp = kind === 'game' ? 'wdt:P1733' : 'wdt:P345';
  const min = { movie: 75, series: 45, game: 40 }[kind];
  const q = `SELECT ?item (SAMPLE(?xid) AS ?id) (MAX(?l) AS ?links) (SAMPLE(?ru) AS ?ru) (SAMPLE(?en) AS ?en) (MIN(?d) AS ?date) WHERE {
    ?item wdt:P31 ${cls}; ${idp} ?xid; wikibase:sitelinks ?l. FILTER(?l > ${min})
    OPTIONAL { ?item rdfs:label ?ru FILTER(LANG(?ru) = "ru") }
    OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en) = "en") }
    OPTIONAL { ?item wdt:P577|wdt:P580 ?d }
  } GROUP BY ?item ORDER BY DESC(?links) LIMIT 600`;
  const d = await getJSON(`https://query.wikidata.org/sparql?format=json&query=${enc(q)}`, { timeout: 55000, headers: { Accept: 'application/sparql-results+json' } });
  const seen = new Set(), out = [];
  for (const b of d?.results?.bindings || []) {
    const id = b.id?.value; if (!id || seen.has(id)) continue; seen.add(id);
    if (kind !== 'game' && !/^tt\d+$/.test(id)) continue;
    if (kind === 'game' && !/^\d+$/.test(id)) continue;
    out.push({ id, ru: b.ru?.value || null, en: b.en?.value || null, year: b.date?.value ? +b.date.value.slice(0, 4) || null : null, links: +b.links?.value || 0 });
  }
  return out;
}
// Русские названия пачкой по IMDb/Steam ID через Wikidata (кеш в памяти)
const ruCache = new Map(), ruArt = new Map(), ruExtract = new Map();
async function ruTitles(refs) {
  const need = refs.filter(r => !ruCache.has(r.source + ':' + r.id));
  for (let i = 0; i < need.length; i += 120) {
    const part = need.slice(i, i + 120);
    for (const [src, prop] of [['imdb', 'P345'], ['steam', 'P1733'], ['anilist', 'P8729']]) {
      const ids = part.filter(r => r.source === src); if (!ids.length) continue;
      const q = `SELECT ?x ?ru ?art WHERE { VALUES ?x { ${ids.map(r => `"${r.id}"`).join(' ')} } ?item wdt:${prop} ?x . OPTIONAL { ?item rdfs:label ?ru . FILTER(LANG(?ru) = "ru") } OPTIONAL { ?a schema:about ?item ; schema:isPartOf <https://ru.wikipedia.org/> ; schema:name ?art } }`;
      const d = await safe(getJSON(`https://query.wikidata.org/sparql?format=json&query=${enc(q)}`, { timeout: 20000, headers: { Accept: 'application/sparql-results+json' } }));
      if (!d) continue;
      for (const r of ids) ruCache.set(src + ':' + r.id, null);
      for (const b of d?.results?.bindings || []) { const ru = b.ru?.value; if (ru && /[а-яё]/i.test(ru)) ruCache.set(src + ':' + b.x.value, ru); if (b.art?.value) ruArt.set(src + ':' + b.x.value, b.art.value); }
    }
  }
  const out = {}; for (const r of refs) { const v = ruCache.get(r.source + ':' + r.id); if (v) out[r.source + ':' + r.id] = v; } return out;
}
// Русские описания: вступление статьи русской Википедии (пачками по 20)
async function ruDescriptions(refs) {
  const arts = [...new Set(refs.map(r => ruArt.get(r.source + ':' + r.id)).filter(a => a && !ruExtract.has(a)))];
  for (let i = 0; i < arts.length; i += 20) {
    const part = arts.slice(i, i + 20);
    const d = await safe(getJSON(`https://ru.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exsentences=4&exlimit=20&redirects=1&format=json&titles=${enc(part.join('|'))}`, { timeout: 15000 }));
    if (!d) continue;
    const norm = new Map(); for (const n of [...(d.query?.normalized || []), ...(d.query?.redirects || [])]) norm.set(n.to, n.from);
    for (const pg of Object.values(d.query?.pages || {})) { const t = norm.get(pg.title) || pg.title; const ex = (pg.extract || '').replace(/\s*\([^()]*\)/, '').replace(/\s+/g, ' ').trim(); ruExtract.set(t, ex || null); }
    for (const a of part) if (!ruExtract.has(a)) ruExtract.set(a, null);
  }
  const out = {}; for (const r of refs) { const a = ruArt.get(r.source + ':' + r.id); const e = a && ruExtract.get(a); if (e) out[r.source + ':' + r.id] = e; } return out;
}
async function cinemetaList(type, catalog = 'top', skip = 0) {
  const d = await safe(getJSON(`https://v3-cinemeta.strem.io/catalog/${type}/${catalog}${skip ? `/skip=${skip}` : ''}.json`, { timeout: 12000 }));
  return d?.metas || [];
}

/* ───────────── HowLongToBeat (best effort) ───────────── */
let hltbInfo = null; // {path, t}
let hltbErr = null;
let hltbBlockedUntil = 0;
async function hltbDiscover() {
  if (hltbInfo && Date.now() - hltbInfo.t < 3600e3) return hltbInfo;
  if (Date.now() < hltbBlockedUntil) throw new Error('HLTB: защита от ботов, повтор позже');
  const html = await request('https://howlongtobeat.com/', { raw: true, timeout: 15000, headers: { Referer: 'https://howlongtobeat.com/' } }).then(r => r.buf.toString('utf8'));
  const scripts = [...html.matchAll(/src="([^"]*\/_next\/static\/chunks\/[^"]+\.js)"/g)].map(m => new URL(m[1], 'https://howlongtobeat.com/').href);
  if (!scripts.length) { hltbBlockedUntil = Date.now() + 6 * 3600e3; throw new Error('HLTB: сайт отдал страницу проверки от ботов'); }
  let path = null;
  for (const s of scripts.reverse()) {
    const js = await safe(request(s, { raw: true, timeout: 15000 }).then(r => r.buf.toString('utf8')));
    if (!js) continue;
    const m = /fetch\s*\(\s*["'`]\/api\/([a-zA-Z0-9_/]+)[^"'`]*["'`]\s*,\s*{[^}]*method:\s*["'`]POST["'`]/s.exec(js);
    if (m) { path = '/api/' + m[1].replace(/\/$/, ''); break; }
  }
  hltbInfo = { path: path || '/api/s', t: Date.now() };
  return hltbInfo;
}
async function hltb(name) {
  try {
    const info = await hltbDiscover();
    const base = 'https://howlongtobeat.com';
    const hdr = { 'Content-Type': 'application/json', Accept: '*/*', Origin: base, Referer: base + '/' };
    const auth = await safe(getJSON(`${base}${info.path}/init?t=${Date.now()}`, { headers: hdr, cache: false }));
    if (auth?.token) hdr['x-auth-token'] = String(auth.token);
    let key = null, val = null;
    for (const [k, v] of Object.entries(auth || {})) { if (/key/i.test(k)) key = v; else if (/val/i.test(k)) val = v; }
    if (key) { hdr['x-hp-key'] = String(key); hdr['x-hp-val'] = String(val); }
    const payload = {
      searchType: 'games', searchTerms: String(name).replace(/[™®:]/g, ' ').split(/\s+/).filter(Boolean), searchPage: 1, size: 20,
      searchOptions: { games: { userId: 0, platform: '', sortCategory: 'popular', rangeCategory: 'main', rangeTime: { min: 0, max: 0 }, gameplay: { perspective: '', flow: '', genre: '', difficulty: '' }, rangeYear: { max: '', min: '' }, modifier: 'hide_dlc' }, users: { sortCategory: 'postcount' }, lists: { sortCategory: 'follows' }, filter: '', sort: 0, randomizer: 0 },
      useCache: true,
    };
    if (key) payload[key] = val;
    const d = await getJSON(base + info.path, { method: 'POST', body: JSON.stringify(payload), headers: hdr, cache: false, timeout: 15000 });
    const list = d?.data || [];
    if (!list.length) { hltbErr = 'empty: ' + JSON.stringify(d).slice(0, 200); return null; }
    const target = normName(name);
    const best = list.find(g => normName(g.game_name) === target) || list.find(g => normName(g.game_name).includes(target) || target.includes(normName(g.game_name))) || list[0];
    const h = s => s ? Math.round(s / 360) / 10 : null;
    return { id: best.game_id, name: best.game_name, main: h(best.comp_main), extra: h(best.comp_plus), complete: h(best.comp_100), url: `https://howlongtobeat.com/game/${best.game_id}` };
  } catch (e) { hltbErr = String(e && e.message || e); hltbInfo = null; return null; }
}

/* ───────────── TMDB (ключ) ───────────── */
function tmdbReq(path, key, params = '') {
  const isBearer = key && key.length > 40;
  const url = `https://api.themoviedb.org/3${path}${path.includes('?') ? '&' : '?'}${isBearer ? '' : 'api_key=' + enc(key) + '&'}${params}`;
  return getJSON(url, { headers: isBearer ? { Authorization: 'Bearer ' + key } : {}, timeout: 12000 });
}
async function tmdbFor(imdb, kind, key) {
  if (!key) return null;
  const f = await safe(tmdbReq(`/find/${imdb}`, key, 'external_source=imdb_id'));
  const hit = kind === 'series' ? f?.tv_results?.[0] : f?.movie_results?.[0];
  if (!hit) return null;
  const type = kind === 'series' ? 'tv' : 'movie';
  const ru = await safe(tmdbReq(`/${type}/${hit.id}`, key, 'language=ru-RU&append_to_response=images,videos&include_image_language=ru,en,null&include_video_language=ru,en'));
  if (!ru) return null;
  const IMG = 'https://image.tmdb.org/t/p/';
  return {
    id: hit.id,
    collection: kind==='movie'&&ru.id===hit.id&&ru.imdb_id===imdb&&f.movie_results.length===1 ? ru.belongs_to_collection : null,
    titleRu: ru.title || ru.name,
    descRu: ru.overview || null,
    rating: ru.vote_average ? Math.round(ru.vote_average * 10) / 10 : null,
    genres: (ru.genres || []).map(g => g.name),
    poster: ru.poster_path ? IMG + 'w780' + ru.poster_path : null,
    backdrop: ru.backdrop_path ? IMG + 'w1280' + ru.backdrop_path : null,
    screenshots: (ru.images?.backdrops || []).slice(0, 10).map(b => IMG + 'w1280' + b.file_path),
    trailers: (ru.videos?.results || []).filter(v => v.site === 'YouTube' && /Trailer|Teaser/.test(v.type)).slice(0, 4).map(v => ({ type: 'youtube', id: v.key, title: v.name })),
    seasons: ru.number_of_seasons || null, episodes: ru.number_of_episodes || null,
    runtime: ru.runtime || ru.episode_run_time?.[0] || null,
  };
}

/* ───────────── Кинопоиск (kinopoiskapiunofficial.tech, ключ) ───────────── */
async function kinopoiskFor({ kpId, title, year }, key) {
  if (!key) return null;
  const h = { 'X-API-KEY': key, 'Content-Type': 'application/json' };
  let id = kpId;
  if (!id && title) {
    const s = await safe(getJSON(`https://kinopoiskapiunofficial.tech/api/v2.1/films/search-by-keyword?keyword=${enc(title)}&page=1`, { headers: h }));
    const f = (s?.films || []).find(x => !year || Math.abs((+x.year || 0) - year) <= 1) || s?.films?.[0];
    id = f?.filmId;
  }
  if (!id) return null;
  const d = await safe(getJSON(`https://kinopoiskapiunofficial.tech/api/v2.2/films/${id}`, { headers: h }));
  if (!d) return null;
  return { id: d.kinopoiskId, rating: d.ratingKinopoisk || null, titleRu: d.nameRu, descRu: d.shortDescription || d.description || null, poster: d.posterUrl || null, url: d.webUrl };
}

/* ───────────── RAWG (ключ) ───────────── */
async function rawgFor(name, key) {
  if (!key) return null;
  const s = await safe(getJSON(`https://api.rawg.io/api/games?key=${enc(key)}&search=${enc(name)}&page_size=5&search_precise=true`));
  const hit = (s?.results || []).find(r => normName(r.name) === normName(name)) || s?.results?.[0];
  if (!hit) return null;
  const d = await safe(getJSON(`https://api.rawg.io/api/games/${hit.id}?key=${enc(key)}`));
  return {
    id: hit.id, playtime: d?.playtime || hit.playtime || null, metacritic: d?.metacritic || null, rating: d?.rating || null,
    platforms: (d?.platforms || hit.platforms || []).map(p => p.platform?.name).filter(Boolean),
    poster: d?.background_image || null, genres: (d?.genres || []).map(g => g.name),
  };
}

/* ───────────── Сборка карточки фильма / сериала ───────────── */
function parseRuntime(s) { const m = /(\d+)\s*h(?:our)?s?\s*(\d+)?/i.exec(s || ''); if (m) return (+m[1]) * 60 + (+(m[2] || 0)); const n = /(\d+)/.exec(s || ''); return n ? +n[1] : null; }

async function cinemeta(type, imdb) {
  const d = await safe(getJSON(`https://v3-cinemeta.strem.io/meta/${type}/${imdb}.json`, { timeout: 12000 }));
  return d?.meta && d.meta.name ? d.meta : null;
}

async function buildScreen(imdb, kindHint, settings = {}, hint = {}) {
  let kind = kindHint || hint.kind || null;
  const sugg = await imdbById(imdb);
  if (!kind) kind = sugg?.kind || 'movie';
  let cm = await cinemeta(kind === 'series' ? 'series' : 'movie', imdb);
  if (!cm) { cm = await cinemeta(kind === 'series' ? 'movie' : 'series', imdb); if (cm) kind = cm.type === 'series' ? 'series' : 'movie'; }

  const wd = await safe(wdByProp('P345', imdb));
  const ruTitleWiki = wd?.sitelinks?.ruwiki?.title;
  const enTitleWiki = wd?.sitelinks?.enwiki?.title;
  const filmPart=certifiedPart(kind,imdb,wd);
  const [genreLabels, introRu, tvm, filmNames] = await Promise.all([
    wd ? labelsFor(claimItems(wd, 'P136').slice(0, 8), 'ru') : {},
    wikiIntro('ru', ruTitleWiki),
    kind === 'series' ? tvmazeFor(imdb) : null,
    filmPart ? labelsFor([filmPart.id]) : {},
  ]);
  const year = +(cm?.year || '').slice(0, 4) || sugg?.year || null;
  const titleOrig = cm?.name || sugg?.title || label(wd, 'en');
  const [tmdb, kp] = await Promise.all([
    tmdbFor(imdb, kind, settings.tmdbKey),
    kinopoiskFor({ kpId: claimStr(wd, 'P2603'), title: titleOrig, year }, settings.kpKey),
  ]);

  const genresRaw = [...(cm?.genres || cm?.genre || []), ...Object.values(genreLabels), ...(tmdb?.genres || [])];
  let released = cm?.released ? cm.released.slice(0, 10) : (claimTime(wd, 'P577') || null);
  if (kind === 'series' && tvm?.premiered) released = tvm.premiered;

  // Серии
  let episodeList = [];
  if (Array.isArray(cm?.videos) && cm.videos.length) {
    episodeList = cm.videos.filter(v => v.season > 0 && v.episode > 0).map(v => ({ s: v.season, e: v.episode, t: v.name || v.title || '', d: v.released ? v.released.slice(0, 10) : null }));
  }
  if (tvm?.episodes?.length && tvm.episodes.length >= episodeList.length) {
    episodeList = tvm.episodes.filter(e => e.season > 0 && e.number).map(e => ({ s: e.season, e: e.number, t: e.name || '', d: e.airdate || null, rt: e.runtime || null }));
  }
  episodeList.sort((a, b) => a.s - b.s || a.e - b.e);
  const seasons = episodeList.length ? new Set(episodeList.map(e => e.s)).size : (tmdb?.seasons || claimQty(wd, 'P2437'));
  const episodes = episodeList.length || tmdb?.episodes || claimQty(wd, 'P1113') || null;

  const trailers = [];
  for (const t of cm?.trailerStreams || []) if (t.ytId) trailers.push({ type: 'youtube', id: t.ytId, title: t.title || 'Трейлер' });
  for (const t of cm?.trailers || []) if (t.source && !trailers.some(x => x.id === t.source)) trailers.push({ type: 'youtube', id: t.source, title: t.type || 'Трейлер' });
  for (const t of tmdb?.trailers || []) if (!trailers.some(x => x.id === t.id)) trailers.push(t);

  const runtime = kind === 'series'
    ? (tvm?.averageRuntime || tmdb?.runtime || parseRuntime(cm?.runtime) || claimQty(wd, 'P2047'))
    : (parseRuntime(cm?.runtime) || tmdb?.runtime || claimQty(wd, 'P2047'));

  const posterCandidates = [hint.poster, sugg?.poster, `https://images.metahub.space/poster/large/${imdb}/img`, tmdb?.poster, tvm?.image, kp?.poster].filter(Boolean);
  const backdropCandidates = [tmdb?.backdrop, `https://images.metahub.space/background/large/${imdb}/img`, cm?.background, tvm?.background].filter(Boolean);
  const screenshots = [...(tmdb?.screenshots || []), ...(tvm?.backgrounds || [])];

  const today = new Date().toISOString().slice(0, 10);
  return {
    kind,
    ids: { imdb, wikidata: wd?.id || null, kp: kp?.id || claimStr(wd, 'P2603') || null, tmdb: tmdb?.id || cm?.moviedb_id || null, tvmaze: tvm?.id || null },
    meta: {
      franchise: namedPart(certifiedPart(kind,imdb,wd,tmdb),filmNames),
      titleRu: tmdb?.titleRu || kp?.titleRu || label(wd, 'ru') || (ruTitleWiki ? ruTitleWiki.replace(/\s*\(.*\)$/, '') : null) || null,
      titleOrig, year, released,
      genres: G.normalizeList(genresRaw),
      descRu: tmdb?.descRu || kp?.descRu || introRu || null,
      descEn: cm?.description || tvm?.summary || null,
      runtime: runtime || null,
      seasons: kind === 'series' ? (seasons || null) : null,
      episodes: kind === 'series' ? episodes : null,
      episodeList: kind === 'series' ? episodeList : [],
      seriesStatus: tvm?.status || null,
      nextEpisode: tvm?.next || null,
      network: tvm?.network || null,
      ratings: {
        imdb: cm?.imdbRating ? +cm.imdbRating : null,
        kp: kp?.rating || null,
        tmdb: tmdb?.rating || null,
        tvmaze: tvm?.rating || null,
      },
      trailers: trailers.slice(0, 6),
      directors: cm?.director || [],
      writers: cm?.writer || [],
      cast: cm?.cast || [],
      country: cm?.country || null,
      awards: cm?.awards || null,
      upcoming: released ? released > today : false,
      links: {
        imdb: `https://www.imdb.com/title/${imdb}/`,
        kp: (kp?.url) || (claimStr(wd, 'P2603') ? `https://www.kinopoisk.ru/${kind === 'series' ? 'series' : 'film'}/${claimStr(wd, 'P2603')}/` : `https://www.kinopoisk.ru/index.php?kp_query=${enc(titleOrig || '')}`),
        wiki: ruTitleWiki ? `https://ru.wikipedia.org/wiki/${enc(ruTitleWiki)}` : (enTitleWiki ? `https://en.wikipedia.org/wiki/${enc(enTitleWiki)}` : null),
        tmdb: tmdb?.id ? `https://www.themoviedb.org/${kind === 'series' ? 'tv' : 'movie'}/${tmdb.id}` : null,
      },
    },
    images: { posterCandidates, backdropCandidates, screenshots: screenshots.slice(0, 10) },
  };
}

async function tvmazeFor(imdb) {
  const show = await safe(getJSON(`https://api.tvmaze.com/lookup/shows?imdb=${imdb}`, { timeout: 10000 }));
  if (!show?.id) return null;
  const [eps, imgs] = await Promise.all([
    safe(getJSON(`https://api.tvmaze.com/shows/${show.id}/episodes`), []),
    safe(getJSON(`https://api.tvmaze.com/shows/${show.id}/images`), []),
  ]);
  let next = null;
  if (show._links?.nextepisode?.href) {
    const ne = await safe(getJSON(show._links.nextepisode.href.replace('http:', 'https:')));
    if (ne) next = { s: ne.season, e: ne.number, date: ne.airdate, t: ne.name };
  }
  const bgs = (imgs || []).filter(i => i.type === 'background').map(i => i.resolutions?.original?.url).filter(Boolean);
  const STAT = { Running: 'Выходит', Ended: 'Завершён', 'To Be Determined': 'Судьба решается', 'In Development': 'В разработке' };
  return {
    id: show.id, premiered: show.premiered, status: STAT[show.status] || show.status, averageRuntime: show.averageRuntime || show.runtime,
    rating: show.rating?.average || null, image: show.image?.original || null, background: bgs[0] || null, backgrounds: bgs.slice(0, 8),
    network: show.network?.name || show.webChannel?.name || null, episodes: eps || [], next,
    summary: show.summary ? show.summary.replace(/<[^>]+>/g, '').trim() : null,
  };
}

/* ───────────── Сборка карточки игры ───────────── */
const PLATFORM_SHORT = [
  [/windows|^pc$|microsoft windows/i, 'PC'], [/playstation 5|ps5/i, 'PS5'], [/playstation 4|ps4/i, 'PS4'], [/playstation 3/i, 'PS3'],
  [/xbox series/i, 'Xbox Series X|S'], [/xbox one/i, 'Xbox One'], [/xbox 360/i, 'Xbox 360'], [/switch 2/i, 'Switch 2'], [/nintendo switch/i, 'Switch'],
  [/mac/i, 'macOS'], [/linux/i, 'Linux'], [/ios/i, 'iOS'], [/android/i, 'Android'], [/stadia/i, 'Stadia'], [/geforce now/i, 'GeForce Now'],
];
function shortPlatform(p) { for (const [re, s] of PLATFORM_SHORT) if (re.test(p)) return s; return null; }

async function buildGame({ steam, imdb, wikidata, name }, settings = {}, hint = {}) {
  let sd = null, items = {}, wd = null;
  if (steam) {
    [sd, items] = await Promise.all([safe(steamAppDetails(steam)), safe(steamItems([steam]), {})]);
  }
  const si = items[steam] || null;
  wd = steam ? await safe(wdByProp('P1733', steam)) : null;
  if (!wd && wikidata) wd = (await safe(wdEntities([wikidata]), {}))[wikidata] || null;
  if (!wd && imdb) wd = await safe(wdByProp('P345', imdb));
  if (!wd && (sd?.name || name)) {
    // Поиск по названию среди видеоигр
    const nm = cleanGameName(name || sd.name);
    const hits = await safe(wikidataSearch(nm, 'en'), []);
    const h = hits.find(x => x.kind === 'game' && normName(x.title) === normName(nm)) || hits.find(x => x.kind === 'game' && normName(cleanGameName(sd?.name || '')).startsWith(normName(x.title || '#')));
    if (h?.wikidata) wd = (await safe(wdEntities([h.wikidata]), {}))[h.wikidata] || null;
  }
  imdb = imdb || claimStr(wd, 'P345');
  const sugg = imdb ? await imdbById(imdb) : null;

  const wdEn = label(wd, 'en');
  let titleOrig = sd?.name || name || wdEn || sugg?.title || '';
  if (name && titleOrig.toLowerCase().startsWith(String(name).toLowerCase()) && name.length >= 4) titleOrig = name;
  if (wdEn && wdEn.length >= 4 && titleOrig.toLowerCase().startsWith(wdEn.toLowerCase())) titleOrig = wdEn;
  const gamePart=certifiedPart('game',steam,wd);
  const [genreLabels, platLabels, introRu, hl, rawg, gameNames] = await Promise.all([
    wd ? labelsFor(claimItems(wd, 'P136').slice(0, 8), 'ru') : {},
    wd ? labelsFor(claimItems(wd, 'P400').slice(0, 14), 'en') : {},
    wikiIntro('ru', wd?.sitelinks?.ruwiki?.title),
    hltb(cleanGameName(titleOrig)),
    rawgFor(cleanGameName(titleOrig), settings.rawgKey),
    gamePart ? labelsFor([gamePart.id]) : {},
  ]);

  const platforms = new Set();
  if (sd?.platforms?.windows) platforms.add('PC');
  if (sd?.platforms?.mac) platforms.add('macOS');
  if (sd?.platforms?.linux) platforms.add('Linux');
  for (const p of [...Object.values(platLabels), ...(rawg?.platforms || [])]) { const s = p && shortPlatform(p); if (s) platforms.add(s); }

  let released = si?.release ? new Date(si.release * 1000).toISOString().slice(0, 10) : null;
  if (!released) released = claimTime(wd, 'P577') || parseSteamDate(sd?.release_date?.date) || null;
  const today = new Date().toISOString().slice(0, 10);

  const trailers = [];
  for (const m of sd?.movies || []) {
    const url = m.hls_h264 || m.mp4?.max || m.webm?.max || m.mp4?.['480'];
    if (url) trailers.push({ type: m.hls_h264 ? 'hls' : 'mp4', url, title: m.name, thumb: m.thumbnail });
    if (trailers.length >= 6) break;
  }
  const ytWd = claimStr(wd, 'P1651');
  if (ytWd) trailers.push({ type: 'youtube', id: ytWd, title: 'Трейлер (YouTube)' });

  const genresRaw = [...(sd?.genres || []).map(g => G.STEAM_GENRE[g.id] || g.description), ...Object.values(genreLabels), ...(rawg?.genres || [])];
  const hltbId = claimStr(wd, 'P2816');
  const posterCandidates = [
    si?.capsule, si?.capsule1x,
    steam ? steamAsset(steam, 'library_600x900_2x.jpg') : null, steam ? steamAsset(steam, 'library_600x900.jpg') : null,
    hint.poster, sugg?.poster, rawg?.poster, sd?.header_image,
  ].filter(Boolean);

  return {
    kind: 'game',
    ids: { steam: steam ? String(steam) : null, imdb: imdb || null, wikidata: wd?.id || null, hltb: hl?.id || hltbId || null, rawg: rawg?.id || null },
    meta: {
      franchise: namedPart(gamePart,gameNames),
      titleRu: (/[а-яё]/i.test(label(wd, 'ru') || '') && label(wd, 'ru') !== titleOrig) ? label(wd, 'ru') : null,
      titleOrig, year: released ? +released.slice(0, 4) : (sugg?.year || null), released,
      genres: G.normalizeList(genresRaw),
      descRu: sd?.short_description ? decodeHtml(sd.short_description) : introRu,
      descEn: null,
      aboutRu: introRu && sd?.short_description ? introRu : null,
      platforms: [...platforms],
      ruLocalization: sd ? parseRuLoc(sd.supported_languages) : null,
      developers: sd?.developers || [], publishers: sd?.publishers || [],
      hltb: hl ? { main: hl.main, extra: hl.extra, complete: hl.complete } : (rawg?.playtime ? { main: null, extra: null, complete: null, avg: rawg.playtime } : null),
      ratings: {
        metacritic: sd?.metacritic?.score || rawg?.metacritic || null,
        steam: si?.reviews || null,
        rawg: rawg?.rating || null,
      },
      trailers,
      upcoming: (released ? released > today : false) || !!sd?.release_date?.coming_soon,
      priceLabel: sd?.is_free ? 'Бесплатно' : (sd?.price_overview?.final_formatted || null),
      links: {
        steam: steam ? `https://store.steampowered.com/app/${steam}/` : null,
        hltb: hl?.url || (hltbId ? `https://howlongtobeat.com/game/${hltbId}` : `https://howlongtobeat.com/?q=${enc(titleOrig)}`),
        imdb: imdb ? `https://www.imdb.com/title/${imdb}/` : null,
        wiki: wd?.sitelinks?.ruwiki ? `https://ru.wikipedia.org/wiki/${enc(wd.sitelinks.ruwiki.title)}` : (wd?.sitelinks?.enwiki ? `https://en.wikipedia.org/wiki/${enc(wd.sitelinks.enwiki.title)}` : null),
        website: sd?.website || null,
      },
    },
    images: {
      posterCandidates,
      backdropCandidates: [si?.hero, sd?.background_raw, sd?.screenshots?.[0]?.path_full, steam ? steamAsset(steam, 'library_hero.jpg') : null].filter(Boolean),
      screenshots: (sd?.screenshots || []).slice(0, 10).map(s => s.path_full),
    },
  };
}

function cleanGameName(n) { return String(n || '').replace(/[™®©]/g, '').replace(/\s+(Enhanced|Deluxe Edition|Standard Edition|Game of the Year Edition|GOTY)$/i, '').trim(); }
function decodeHtml(s) { return String(s).replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim(); }

/* ───────────── Поиск (объединённый) ───────────── */
async function search(q, kind = 'auto') {
  const animation=['anime','cartoon'].includes(kind)?kind:null;
  q = String(q || '').trim();
  if (!q) return [];
  const wantGame = kind === 'auto' || kind === 'game';
  const wantScreen = kind !== 'game';
  const tasks = [
    wantScreen || wantGame ? safe(imdbSuggest(q), []) : [],
    safe(wikidataSearch(q, isCyr(q) ? 'ru' : 'en'), []),
    wantGame ? safe(steamSearch(q), []) : [],
  ];
  const [imdbR, wdR, steamR] = await Promise.all(tasks);
  const out = [];
  const seen = new Set();
  const push = c => {
    if(animation?!['movie','series'].includes(c.kind):(kind!=='auto'&&c.kind!==kind))return;
    const k = c.source + ':' + c.id;
    if (seen.has(k)) {
      const ex = out.find(o => o.source + ':' + o.id === k);
      if (ex) for (const f of ['titleRu', 'thumb', 'year', 'rank', 'imdb', 'wikidata', 'subtitle']) if (c[f] != null && ex[f] == null) ex[f] = c[f];
      return;
    }
    seen.add(k); out.push(c);
  };
  // Кириллица: Wikidata первым (даёт русские названия)
  if (isCyr(q)) wdR.forEach(push);
  // Steam-игры вперёд IMDb-игр; дубли IMDb-игр объединяем
  const steamNames = new Map(steamR.flatMap(s => [[normName(s.title), s], [normName(cleanGameName(s.title)), s]]).reverse());
  for (const s of steamR) push(s);
  for (const c of imdbR) {
    if (c.kind === 'game') {
      const s = steamNames.get(normName(c.title));
      if (s) { s.imdb = c.id; if (!s.year) s.year = c.year; continue; }
    }
    push(c);
  }
  if (!isCyr(q)) wdR.forEach(c => {
    // Обогащаем русские названия по id
    const ex = out.find(o => o.source === c.source && o.id === c.id);
    if (ex) { ex.titleRu = c.titleRu; ex.wikidata = c.wikidata; } else push(c);
  });
  // Игры: IMDb/Wikidata-дубли Steam-игр убираем (Steam даёт больше данных)
  const steamOut = new Map();
  for (const o of out) if (o.source === 'steam') for (const t of [o.title, cleanGameName(o.title), o.titleRu]) if (t && !steamOut.has(normName(t))) steamOut.set(normName(t), o);
  for (let i = out.length - 1; i >= 0; i--) {
    const c = out[i];
    if (c.kind !== 'game' || c.source === 'steam') continue;
    const s = steamOut.get(normName(c.title)) || steamOut.get(normName(c.titleRu));
    if (s) { if (!s.titleRu && c.titleRu) s.titleRu = c.titleRu; if (!s.imdb && c.source === 'imdb') s.imdb = c.id; out.splice(i, 1); }
  }
  // Ранжирование: точное совпадение названия выше
  const nq = normName(q);
  const exact = c => normName(c.title) === nq || normName(c.titleRu) === nq;
  const prefix = c => normName(c.title).startsWith(nq) || normName(c.titleRu).startsWith(nq);
  const score = c => (exact(c) ? 0 : prefix(c) ? 5 : 10) + Math.min(4.9, (c.rank || 5000) / 3000) + (out.indexOf(c) * 0.001);
  out.sort((a, b) => score(a) - score(b));
  if(animation){
    const {animationKind}=await import('../media-kind.js');
    const enriched=await Promise.all(out.slice(0,10).map(async c=>{
      const imdb=c.imdb||c.id;
      if(!/^tt\d+$/.test(imdb))return;
      const cm=await cinemeta(c.kind,imdb);
      if(!cm)return;
      const band=animationKind({kind:c.kind,meta:{genres:cm.genres||cm.genre,country:cm.country}});
      if(band===animation)return {...c,animation:band,thumb:c.thumb||cm.poster};
    }));
    return enriched.filter(Boolean);
  }
  return out.slice(0, 16);
}

/* ───────────── Каталоги для рекомендаций ───────────── */
async function cinemetaCatalog(type, genre, catalog = 'top') {
  const d = await safe(getJSON(`https://v3-cinemeta.strem.io/catalog/${type}/${catalog}/genre=${enc(genre)}.json`, { timeout: 12000 }));
  return d?.metas || [];
}

// «Похожие» по мнению самого Steam (страница «Ещё похожее»)
async function steamMoreLike(appid) {
  const r = await safe(request(`https://store.steampowered.com/recommended/morelike/app/${appid}/?cc=US&l=russian`, { raw: true, timeout: 12000 }));
  if (!r?.buf) return [];
  const html = r.buf.toString('utf8'); const ids = [];
  for (const m of html.matchAll(/data-ds-appid="(\d+)"/g)) if (m[1] !== String(appid) && !ids.includes(m[1])) ids.push(m[1]);
  return ids.slice(0, 16);
}
// «Похожие» из TMDB (если в настройках есть ключ): IMDb ID рекомендаций
async function tmdbSimilar(imdb, kind, key) {
  if (!key) return [];
  const f = await safe(tmdbReq(`/find/${imdb}`, key, 'external_source=imdb_id'));
  const hit = kind === 'series' ? f?.tv_results?.[0] : f?.movie_results?.[0]; if (!hit) return [];
  const t = kind === 'series' ? 'tv' : 'movie';
  const rec = await safe(tmdbReq(`/${t}/${hit.id}/recommendations`, key, 'language=ru-RU'));
  const out = [];
  for (const x of (rec?.results || []).slice(0, 10)) { const ex = await safe(tmdbReq(`/${t}/${x.id}/external_ids`, key)); if (ex?.imdb_id) out.push({ id: ex.imdb_id, kind: t === 'tv' ? 'series' : 'movie' }); }
  return out;
}

module.exports = {
  steamMoreLike, tmdbSimilar, cinemeta,
  hltbState: () => ({ hltbInfo, hltbErr, hltbBlockedUntil }),
  search, buildScreen, buildGame, imdbSuggest, steamSearch, steamItems, steamAppDetails, steamByTag, cinemetaCatalog, steamList, cinemetaList, famousList, ruTitles, ruDescriptions,
  wikidataSearch, hltb, imdbById, normName, cleanGameName,
};

};
__defs["genres"] = function (module, exports, require) {
'use strict';
// Нормализация жанров из разных источников к единому русскому словарю.

const MAP = {
  'action': 'Боевик', 'боевик': 'Боевик', 'экшен': 'Экшен', 'экшены': 'Экшен', 'action game': 'Экшен', 'action-adventure game': 'Экшен',
  'adventure': 'Приключения', 'приключения': 'Приключения', 'приключенческие игры': 'Приключения', 'adventure game': 'Приключения', 'action-adventure': 'Приключения',
  'comedy': 'Комедия', 'комедия': 'Комедия', 'комедийный фильм': 'Комедия', 'чёрная комедия': 'Комедия', 'black comedy': 'Комедия',
  'horror': 'Ужасы', 'ужасы': 'Ужасы', 'фильм ужасов': 'Ужасы', 'survival horror': 'Ужасы', 'survival horror game': 'Ужасы', 'хоррор': 'Ужасы', 'horror film': 'Ужасы', 'psychological horror': 'Ужасы', 'психологический хоррор': 'Ужасы', 'хоррор на выживание': 'Ужасы', 'слэшер': 'Ужасы', 'slasher film': 'Ужасы',
  'thriller': 'Триллер', 'триллер': 'Триллер', 'психологический триллер': 'Триллер', 'psychological thriller': 'Триллер',
  'drama': 'Драма', 'драма': 'Драма', 'драматический фильм': 'Драма', 'drama film': 'Драма',
  'sci-fi': 'Фантастика', 'science fiction': 'Фантастика', 'научная фантастика': 'Фантастика', 'фантастика': 'Фантастика', 'научно-фантастический фильм': 'Фантастика',
  'fantasy': 'Фэнтези', 'фэнтези': 'Фэнтези', 'dark fantasy': 'Фэнтези', 'тёмное фэнтези': 'Фэнтези',
  'mystery': 'Детектив', 'детектив': 'Детектив', 'детективный фильм': 'Детектив',
  'romance': 'Мелодрама', 'мелодрама': 'Мелодрама',
  'animation': 'Анимация', 'анимация': 'Анимация', 'мультфильм': 'Анимация', 'anime': 'Аниме', 'аниме': 'Аниме',
  'crime': 'Криминал', 'криминал': 'Криминал', 'криминальный фильм': 'Криминал',
  'documentary': 'Документальный', 'документальный фильм': 'Документальный',
  'family': 'Семейный', 'семейный': 'Семейный', 'семейный фильм': 'Семейный',
  'war': 'Военный', 'военный': 'Военный', 'военный фильм': 'Военный',
  'history': 'История', 'исторический фильм': 'История', 'история': 'История',
  'music': 'Музыка', 'musical': 'Мюзикл', 'мюзикл': 'Мюзикл',
  'western': 'Вестерн', 'вестерн': 'Вестерн',
  'biography': 'Биография', 'биографический фильм': 'Биография',
  'sport': 'Спорт', 'sports': 'Спорт', 'спортивные игры': 'Спорт', 'спорт': 'Спорт',
  'reality-tv': 'Реалити', 'talk-show': 'Ток-шоу', 'game-show': 'Шоу',
  'rpg': 'RPG', 'ролевые игры': 'RPG', 'role-playing video game': 'RPG', 'action role-playing game': 'RPG', 'компьютерная ролевая игра': 'RPG', 'ролевая игра в жанре экшен': 'RPG', 'action rpg': 'RPG', 'jrpg': 'RPG',
  'strategy': 'Стратегия', 'стратегии': 'Стратегия',
  'simulation': 'Симулятор', 'симуляторы': 'Симулятор',
  'indie': 'Инди', 'инди': 'Инди',
  'casual': 'Казуальная', 'казуальные игры': 'Казуальная',
  'racing': 'Гонки', 'гонки': 'Гонки',
  'massively multiplayer': 'MMO', 'массовые многопользовательские': 'MMO',
  'open world': 'Открытый мир', 'открытый мир': 'Открытый мир', 'игра с открытым миром': 'Открытый мир',
  'shooter': 'Шутер', 'шутер': 'Шутер', 'шутер от третьего лица': 'Шутер', 'third-person shooter': 'Шутер', 'first-person shooter': 'Шутер', 'шутер от первого лица': 'Шутер',
  'stealth': 'Стелс', 'стелс-экшен': 'Стелс',
  'soulslike': 'Souls-like', 'souls-like': 'Souls-like',
  'hack and slash': 'Слэшер', 'platformer': 'Платформер', 'платформер': 'Платформер', 'puzzle': 'Головоломка', 'головоломка': 'Головоломка',
  'supernatural': 'Мистика', 'мистика': 'Мистика', 'supernatural horror': 'Ужасы',
};

// Steam genre id → канонический жанр
const STEAM_GENRE = { 1: 'Экшен', 25: 'Приключения', 3: 'RPG', 2: 'Стратегия', 28: 'Симулятор', 23: 'Инди', 4: 'Казуальная', 9: 'Гонки', 18: 'Спорт', 29: 'MMO' };

// Жанр → тег Steam для подбора рекомендаций
const STEAM_TAG = { 'Экшен': 19, 'Боевик': 19, 'Приключения': 21, 'RPG': 122, 'Ужасы': 1667, 'Открытый мир': 1695, 'Стратегия': 9, 'Симулятор': 599, 'Головоломка': 1664, 'Шутер': 1774, 'Инди': 492, 'Гонки': 699, 'Спорт': 701, 'Платформер': 1625, 'Стелс': 1687, 'Фэнтези': 1684, 'Фантастика': 3942, 'Souls-like': 29482, 'Детектив': 5716, 'Триллер': 1667, 'Мистика': 1667, 'Драма': 1742, 'Криминал': 6378, 'Комедия': 1719 };

// Канонический жанр → жанр Cinemeta (англ.)
const CINEMETA = { 'Боевик': 'Action', 'Экшен': 'Action', 'Приключения': 'Adventure', 'Комедия': 'Comedy', 'Ужасы': 'Horror', 'Триллер': 'Thriller', 'Драма': 'Drama', 'Фантастика': 'Sci-Fi', 'Фэнтези': 'Fantasy', 'Детектив': 'Mystery', 'Мелодрама': 'Romance', 'Анимация': 'Animation', 'Криминал': 'Crime', 'Документальный': 'Documentary', 'Семейный': 'Family', 'Военный': 'War', 'История': 'History', 'Вестерн': 'Western', 'Биография': 'Biography', 'Мистика': 'Horror', 'RPG': 'Fantasy', 'Открытый мир': 'Adventure', 'Шутер': 'Action', 'Souls-like': 'Fantasy', 'Стелс': 'Thriller' };

function norm(g) {
  if (!g) return null;
  const k = String(g).trim().toLowerCase();
  if (MAP[k]) return MAP[k];
  // Мягкое сопоставление по вхождению
  for (const [key, v] of Object.entries(MAP)) if (k.length > 4 && (k.includes(key) && key.length > 4)) return v;
  return null;
}

function normalizeList(list) {
  const out = [];
  for (const g of list || []) { const n = norm(g); if (n && !out.includes(n)) out.push(n); }
  return out;
}

module.exports = { norm, normalizeList, STEAM_GENRE, STEAM_TAG, CINEMETA };

};
__defs["themes"] = function (module, exports, require) {
'use strict';
// Темы: сеттинг, сюжет, атмосфера. Единый русский словарь, общий для игр, фильмов и сериалов,
// чтобы любимый постапокалипсис в игре находил и постапокалиптические фильмы.
// Источники: теги Steam (по английским названиям) и Wikidata — жанр/поджанр (P136), основная тема (P921),
// место действия (P840), время действия (P2408).

const { getJSON, safe } = require('./net');
const enc = encodeURIComponent;

// [русское название, регулярка по английской метке]
const THEMES = [
  ['Постапокалипсис', /post-?apocalyp|nuclear (war|holocaust)|wasteland/],
  ['Зомби', /zombie/],
  ['Киберпанк', /cyberpunk/],
  ['Антиутопия', /dystop/],
  ['Космос', /outer space|space opera|^space|space (flight|travel|exploration|western)|spacecraft|spaceship|\bmars\b|planet/],
  ['Пришельцы', /alien|extraterrestrial|first contact/],
  ['ИИ и роботы', /artificial intelligence|\brobot|android|cyborg|\bmechs?\b/],
  ['Путешествия во времени', /time travel|time loop/],
  ['Самураи и ниндзя', /samurai|ninja|feudal japan|sengoku|edo period|shinobi/],
  ['Япония', /\bjapan|tokyo|kyoto|osaka/],
  ['Средневековье', /medieval|middle ages|knight/],
  ['Викинги', /viking|norse/],
  ['Античность и мифы', /ancient (greece|rome|egypt)|roman empire|mytholog|greek myth/],
  ['Альтернативная история', /alternate history|alternative history/],
  ['Эпическое фэнтези', /high fantasy|epic fantasy|sword and sorcery|heroic fantasy/],
  ['Тёмное фэнтези', /dark fantasy|grimdark/],
  ['Драконы', /dragon/],
  ['Магия', /magic|wizard|witch|sorcer/],
  ['Вампиры', /vampire/],
  ['Монстры', /monster|creature|kaiju|werewolf/],
  ['Сверхъестественное', /supernatural|ghost|haunt|paranormal|occult|demon|possession|exorcis/],
  ['Космический ужас', /lovecraft|cosmic horror|cthulhu|eldritch/],
  ['Психологический хоррор', /psychological horror/],
  ['Психологический триллер', /psychological (thriller|drama)|mind-?bend/],
  ['Хоррор на выживание', /survival horror/],
  ['Выживание', /survival/],
  ['Слэшер и маньяки', /slasher|serial killer|psychopath/],
  ['Расчленёнка и жестокость', /\bgore\b|splatter|violent|body horror/],
  ['Нуар', /\bnoir\b|neo-noir/],
  ['Детектив и расследование', /detective|investigation|whodunit|police procedural|mystery/],
  ['Ограбление', /heist|robbery/],
  ['Мафия и гангстеры', /gangster|mafia|organized crime|yakuza|cartel|crime family/],
  ['Месть', /revenge|vengeance|vigilante/],
  ['Шпионы', /spy|espionage|secret agent/],
  ['Заговоры и интриги', /conspiracy|political (thriller|drama|intrigue)|politics/],
  ['Война', /\bwar\b|world war|military|soldier/],
  ['Вторая мировая', /world war ii|second world war/],
  ['Дикий Запад', /western|wild west|cowboy/],
  ['Пираты и море', /pirate|naval|ocean|underwater|\bsea\b|sailing/],
  ['Стимпанк', /steampunk/],
  ['Викторианская эпоха', /victorian|19th century/],
  ['История', /historical|(?<!alternate |alternative )history|ancient/],
  ['Боевые искусства', /martial arts|kung fu|wuxia/],
  ['Супергерои', /superhero|super hero|comic book/],
  ['Тюрьма и побег', /prison|escape/],
  ['Катастрофы и эпидемии', /disaster|pandemic|epidemic|outbreak|virus/],
  ['Культы и религия', /\bcults?\b|religio|sect\b/],
  ['Взросление', /coming[- ]of[- ]age|\bteen/],
  ['Любовная линия', /romance|\blove\b/],
  ['Чёрный юмор и сатира', /black comedy|dark comedy|dark humor|satire|satirical/],
  ['Открытый мир', /open world/],
  ['Сильный сюжет', /story rich|narrative|choices matter|multiple endings/],
  ['Мрачная атмосфера', /^dark$|gothic|\bgrim/],
  ['Атмосферность', /atmospheric/],
  ['Исследование мира', /exploration/],
  ['Аниме', /\banime\b/],
  // Подача и стиль повествования
  ['Нелинейный сюжет', /non-?linear|unreliable narrator|anachronic|multiple timelines|time skip/],
  ['Неожиданные повороты', /plot twist|\btwist|mind ?game|mindfuck/],
  ['Философия', /philosoph|existential|metaphysic|nihilis/],
  ['Неспешная подача', /slow[- ]paced|iyashikei|meditative|contemplative/],
  ['Повседневность', /slice of life|everyday life|domestic fiction/],
  ['Динамичная подача', /fast[- ]paced|action-packed|bullet hell/],
  ['Психологизм', /psycholog|character study|mental illness|trauma/],
  ['Ансамбль героев', /ensemble cast|multiple protagonists/],
  ['Антигерой', /anti-?hero|villain protagonist|morally grey|morally gray/],
  ['Трагедия', /tragedy|tragic/],
];
const SKIP = /^(film|television series|drama( film)?|action film|comedy film|horror film|thriller film|fiction|video game|singleplayer|multiplayer)$/;

function canon(label) {
  const l = String(label || '').toLowerCase().trim();
  if (!l || SKIP.test(l)) return [];
  const out = [];
  for (const [ru, re] of THEMES) if (re.test(l)) out.push(ru);
  // «Хоррор на выживание» ≠ просто «Выживание»: оставляем более точное
  if (out.includes('Хоррор на выживание')) return out.filter(t => t !== 'Выживание');
  if (out.includes('Вторая мировая') && !out.includes('Война')) out.push('Война');
  if (out.includes('Космический ужас')) return out.filter(t => t !== 'Космос');
  return out;
}

/* ───── Steam: id тега → английское название (один запрос, кеш на сутки) ───── */
let tagNames = null, tagAt = 0;
async function steamTagNames() {
  if (tagNames && Date.now() - tagAt < 864e5) return tagNames;
  const d = await safe(getJSON('https://api.steampowered.com/IStoreService/GetTagList/v1/?language=english', { timeout: 12000 }));
  const m = new Map();
  for (const t of d?.response?.tags || []) m.set(+t.tagid, t.name);
  if (m.size) { tagNames = m; tagAt = Date.now(); }
  return tagNames || new Map();
}
// Темы игры из её тегов Steam (теги отсортированы по числу голосов: первые весомее)
async function fromSteamTags(tagids) {
  const names = await steamTagNames();
  const out = {};
  (tagids || []).slice(0, 15).forEach((t, i) => {
    const id = +(t?.tagid ?? t); const w = Math.max(0.35, 1 - i * 0.06);
    for (const th of canon(names.get(id))) out[th] = Math.max(out[th] || 0, w);
  });
  return out;
}
// Тег Steam для поиска игр по теме (самый «прямой»: метка целиком совпадает с регуляркой)
async function steamTagFor(theme) {
  const names = await steamTagNames();
  const re = THEMES.find(t => t[0] === theme)?.[1]; if (!re) return null;
  let best = null;
  for (const [id, n] of names) { const l = n.toLowerCase(); if (re.test(l) && canon(n)[0] === theme && (!best || n.length < best.n.length)) best = { id, n }; }
  return best?.id || null;
}

/* ───── Wikidata: темы фильмов, сериалов и игр по IMDb/Steam ID ───── */
const wdCache = new Map(); // 'imdb:tt..' → { themes: {ru: w}, q: {ru: Set(Q…)} }
async function fromWikidata(refs) {
  const need = refs.filter(r => !wdCache.has(r.source + ':' + r.id));
  for (let i = 0; i < need.length; i += 80) {
    const part = need.slice(i, i + 80);
    for (const [src, prop] of [['imdb', 'P345'], ['steam', 'P1733']]) {
      const ids = part.filter(r => r.source === src); if (!ids.length) continue;
      const q = `SELECT ?x ?p ?v ?en WHERE { VALUES ?x { ${ids.map(r => `"${r.id}"`).join(' ')} } ?item wdt:${prop} ?x . VALUES ?p { wdt:P136 wdt:P921 wdt:P840 wdt:P2408 } ?item ?p ?v . ?v rdfs:label ?en . FILTER(LANG(?en) = "en") }`;
      const d = await safe(getJSON(`https://query.wikidata.org/sparql?format=json&query=${enc(q)}`, { timeout: 25000, headers: { Accept: 'application/sparql-results+json' } }));
      if (!d) continue;
      for (const r of ids) wdCache.set(src + ':' + r.id, { themes: {}, q: {} });
      for (const b of d.results?.bindings || []) {
        const e = wdCache.get(src + ':' + b.x.value); if (!e) continue;
        const qid = b.v.value.split('/').pop();
        const w = /P840/.test(b.p.value) ? 0.45 : /P921/.test(b.p.value) ? 0.85 : 1;
        for (const th of canon(b.en.value)) { e.themes[th] = Math.max(e.themes[th] || 0, w); (e.q[th] ||= new Set()).add(qid); }
      }
    }
  }
  const out = {};
  for (const r of refs) { const e = wdCache.get(r.source + ':' + r.id); if (e) out[r.source + ':' + r.id] = e; }
  return out;
}

// Фильмы и сериалы по теме: самые известные (по числу статей в Википедии) с этим поджанром/темой
const byThemeCache = new Map();
async function screenByTheme(qids) {
  const key = [...qids].sort().join(' ');
  const c = byThemeCache.get(key); if (c && Date.now() - c.at < 6 * 3600e3) return c.list;
  const q = `SELECT ?x ?cls (MAX(?l) AS ?links) WHERE { VALUES ?v { ${[...qids].slice(0, 6).map(q => 'wd:' + q).join(' ')} } VALUES ?cls { wd:Q11424 wd:Q5398426 } ?item wdt:P136|wdt:P921 ?v ; wdt:P31 ?cls ; wdt:P345 ?x ; wikibase:sitelinks ?l . FILTER(?l > 12) } GROUP BY ?x ?cls ORDER BY DESC(?links) LIMIT 40`;
  const d = await safe(getJSON(`https://query.wikidata.org/sparql?format=json&query=${enc(q)}`, { timeout: 30000, headers: { Accept: 'application/sparql-results+json' } }));
  const list = (d?.results?.bindings || []).filter(b => /^tt\d+$/.test(b.x.value)).map(b => ({ id: b.x.value, kind: /Q5398426$/.test(b.cls.value) ? 'series' : 'movie' }));
  if (d) byThemeCache.set(key, { at: Date.now(), list });
  return list;
}

module.exports = { THEMES, canon, steamTagNames, fromSteamTags, steamTagFor, fromWikidata, screenByTheme };

};
__defs["anime"] = function (module, exports, require) {
'use strict';
// Аниме через AniList (GraphQL, CORS, без ключа). В v19 аниме — это фильм или сериал с meta.animation='anime',
// поэтому отдельного вида не заводим: формат MOVIE → фильм, остальное → сериал.

const { request, getJSON, safe } = require('./net');
const G = require('./genres');
const T = require('./themes');
const enc = encodeURIComponent;
const WD = 'https://www.wikidata.org/w/api.php';
const strip = s => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\(Source:[^)]*\)/gi, '').replace(/\[Written by[^\]]*\]/gi, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/\n{2,}/g, '\n').trim();

async function anilist(query, variables = {}) {
  const r = await request('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query, variables }), cache: false, timeout: 12000 });
  if (r?.errors?.length) throw new Error(r.errors[0].message);
  return r?.data;
}
const AL_CARD = 'id idMal title{romaji english native} format episodes seasonYear startDate{year} averageScore popularity genres tags{name rank isMediaSpoiler} studios(isMain:true){nodes{name}} coverImage{extraLarge large} description(asHtml:false)';
const alTitle = m => m.title?.english || m.title?.romaji || m.title?.native;
const alKind = f => f === 'MOVIE' ? 'movie' : 'series';
const alFormat = f => ({ TV: 'Сериал', TV_SHORT: 'Короткий сериал', MOVIE: 'Фильм', OVA: 'OVA', ONA: 'ONA', SPECIAL: 'Спецвыпуск' }[f] || '');
const alGenres = m => G.normalizeList(['Anime', 'Animation', ...(m.genres || [])]);
function alThemes(m) {
  const th = {};
  for (const t of m.tags || []) { if (t.isMediaSpoiler || (t.rank || 0) < 55) continue; for (const ru of T.canon(t.name)) th[ru] = Math.max(th[ru] || 0, Math.min(1, (t.rank || 60) / 90)); }
  for (const g of m.genres || []) for (const ru of T.canon(g)) th[ru] = Math.max(th[ru] || 0, 0.6);
  delete th['Аниме'];
  return th;
}
function alCand(m) {
  const sc = m.averageScore;
  return {
    source: 'anilist', id: String(m.id), kind: alKind(m.format), animation: 'anime', title: alTitle(m), titleOrig: m.title?.romaji || alTitle(m), year: m.seasonYear || m.startDate?.year || null,
    genres: alGenres(m), people: (m.studios?.nodes || []).map(s => s.name).slice(0, 2),
    poster: m.coverImage?.extraLarge || m.coverImage?.large, desc: strip(m.description).slice(0, 900),
    rating: sc ? sc / 10 : null, ratingLabel: sc ? `AniList ${sc}%` : null, quality: sc ? (sc - 72) / 14 : 0, qualityLabel: sc >= 84 ? `Высокая оценка зрителей AniList: ${sc}%` : null,
    themes: alThemes(m), sub: alFormat(m.format),
  };
}
async function anilistSearch(q) {
  const d = await anilist(`query($s:String){Page(perPage:8){media(search:$s,type:ANIME,sort:SEARCH_MATCH,isAdult:false){${AL_CARD}}}}`, { s: q });
  return (d?.Page?.media || []).map(m => ({ source: 'anilist', id: String(m.id), kind: alKind(m.format), animation: 'anime', title: alTitle(m), year: m.seasonYear || m.startDate?.year || null, sub: [alFormat(m.format), m.episodes ? m.episodes + ' эп.' : ''].filter(Boolean).join(' · '), thumb: m.coverImage?.large, poster: m.coverImage?.extraLarge }));
}
// Русское название, вступление ruwiki и IMDb ID (для страницы просмотра) — через Wikidata по AniList ID (P8729)
async function wdByAnilist(id) {
  const d = await safe(getJSON(`${WD}?action=query&list=search&srsearch=haswbstatement:P8729=${enc(id)}&format=json&srlimit=1`, { timeout: 9000 }));
  const q = d?.query?.search?.[0]?.title; if (!q) return null;
  const e = (await safe(getJSON(`${WD}?action=wbgetentities&ids=${q}&props=labels|sitelinks|claims&languages=ru|en|mul&format=json`, { timeout: 9000 })))?.entities?.[q];
  if (!e) return null;
  const art = e.sitelinks?.ruwiki?.title || null;
  let intro = null;
  if (art) {
    const w = await safe(getJSON(`https://ru.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exsentences=4&redirects=1&format=json&titles=${enc(art)}`, { timeout: 9000 }));
    const p = w && Object.values(w.query?.pages || {})[0];
    intro = (p?.extract || '').replace(/\s*\([^()]*\)/, '').replace(/\s+/g, ' ').trim() || null;
  }
  const imdb = (e.claims?.P345 || []).map(c => c.mainsnak?.datavalue?.value).find(v => /^tt\d+$/.test(v || '')) || null;
  return { qid: q, ru: e.labels?.ru?.value || (art ? art.replace(/\s*\(.*\)$/, '') : null), intro, art, imdb };
}
async function buildAnime(id) {
  const d = await anilist(`query($id:Int){Media(id:$id,type:ANIME){${AL_CARD} bannerImage duration status trailer{id site} siteUrl staff(perPage:8,sort:RELEVANCE){edges{role node{name{full}}}}}}`, { id: +id });
  const m = d?.Media; if (!m) throw new Error('Аниме не найдено');
  const ru = (await safe(wdByAnilist(String(m.id)), null)) || {};
  // Нет IMDb в Wikidata — ищем точное совпадение названия и года в IMDb: нужен для страницы просмотра и русского названия
  if (!ru.imdb) {
    const P = require('./providers'), nt = t => String(t || '').toLowerCase().replace(/[^a-zа-яё0-9]+/g, '');
    const y = m.seasonYear || m.startDate?.year, names = [m.title?.english, m.title?.romaji].filter(Boolean).map(nt);
    const hits = await safe(P.search(m.title?.english || m.title?.romaji, 'anime'), []);
    const hit = hits.find(c => c.source === 'imdb' && c.kind === alKind(m.format) && names.includes(nt(c.title)) && (!c.year || !y || Math.abs(c.year - y) <= 1));
    if (hit) { ru.imdb = hit.id; if (!ru.ru) { const t = await safe(P.ruTitles([{ source: 'imdb', id: hit.id }]), {}); ru.ru = t['imdb:' + hit.id] || null; } }
  }
  const studios = (m.studios?.nodes || []).map(s => s.name);
  const staff = m.staff?.edges || [];
  const pick = re => staff.filter(e => re.test(e.role || '')).map(e => e.node?.name?.full).filter(Boolean);
  return {
    kind: alKind(m.format),
    ids: { anilist: String(m.id), mal: m.idMal ? String(m.idMal) : null, imdb: ru?.imdb || null, wikidata: ru?.qid || null },
    meta: {
      animation: 'anime',
      titleRu: ru?.ru && /[а-яё]/i.test(ru.ru) ? ru.ru : null, titleOrig: alTitle(m), year: m.seasonYear || m.startDate?.year || null,
      released: m.startDate?.year ? `${m.startDate.year}-01-01` : null,
      genres: alGenres(m), country: ['Япония'], descRu: ru?.intro || null, descEn: strip(m.description) || null,
      episodes: m.episodes || null, runtime: m.duration || null, format: alFormat(m.format),
      seriesStatus: { FINISHED: 'Завершён', RELEASING: 'Выходит', NOT_YET_RELEASED: 'Анонсирован', HIATUS: 'Перерыв' }[m.status] || null,
      studios, directors: [...new Set(pick(/director/i))].slice(0, 3), writers: [...new Set(pick(/original creator|story|series composition/i))].slice(0, 2), cast: [],
      tags: (m.tags || []).filter(t => !t.isMediaSpoiler && t.rank >= 55).map(t => t.name).slice(0, 14),
      themes: alThemes(m),
      ratings: { anilist: m.averageScore ? m.averageScore / 10 : null },
      trailers: m.trailer?.site === 'youtube' ? [{ type: 'youtube', id: m.trailer.id, title: 'Трейлер' }] : [],
      upcoming: m.status === 'NOT_YET_RELEASED', platforms: [], episodeList: [],
      links: { anilist: m.siteUrl, mal: m.idMal ? `https://myanimelist.net/anime/${m.idMal}` : null, shikimori: m.idMal ? `https://shikimori.one/animes/${m.idMal}` : null, wiki: ru?.art ? `https://ru.wikipedia.org/wiki/${enc(ru.art)}` : null, imdb: ru?.imdb ? `https://www.imdb.com/title/${ru.imdb}/` : null },
    },
    images: { posterCandidates: [m.coverImage?.extraLarge, m.coverImage?.large].filter(Boolean), backdropCandidates: [m.bannerImage].filter(Boolean), screenshots: [] },
  };
}
// Кандидаты для «Что дальше»: по жанрам и темам + «если понравилось X — смотри Y» (голоса зрителей AniList)
const AL_GENRES = { 'Боевик': 'Action', 'Экшен': 'Action', 'Приключения': 'Adventure', 'Комедия': 'Comedy', 'Драма': 'Drama', 'Фэнтези': 'Fantasy', 'Ужасы': 'Horror', 'Детектив': 'Mystery', 'Мелодрама': 'Romance', 'Фантастика': 'Sci-Fi', 'Триллер': 'Thriller', 'Мистика': 'Supernatural', 'Спорт': 'Sports', 'Криминал': 'Thriller', 'Психологический': 'Psychological' };
const AL_TAGS = { 'Постапокалипсис': 'Post-Apocalyptic', 'Киберпанк': 'Cyberpunk', 'Антиутопия': 'Dystopian', 'Космос': 'Space', 'Пришельцы': 'Aliens', 'ИИ и роботы': 'Robots', 'Путешествия во времени': 'Time Manipulation', 'Самураи и ниндзя': 'Samurai', 'Средневековье': 'Medieval', 'Тёмное фэнтези': 'Dark Fantasy', 'Драконы': 'Dragons', 'Магия': 'Magic', 'Вампиры': 'Vampire', 'Монстры': 'Monster Boy', 'Психологический хоррор': 'Psychological', 'Психологический триллер': 'Psychological', 'Выживание': 'Survival', 'Детектив и расследование': 'Detective', 'Мафия и гангстеры': 'Yakuza', 'Месть': 'Revenge', 'Война': 'War', 'Стимпанк': 'Steampunk', 'Боевые искусства': 'Martial Arts', 'Супергерои': 'Super Power', 'Взросление': 'Coming of Age', 'Чёрный юмор и сатира': 'Satire', 'Нелинейный сюжет': 'Nonlinear', 'Философия': 'Philosophy', 'Неспешная подача': 'Iyashikei', 'Повседневность': 'Slice of Life', 'Неожиданные повороты': 'Twist', 'Расчленёнка и жестокость': 'Gore', 'Зомби': 'Zombie' };
async function animeCandidates(genres = [], themes = [], likedIds = []) {
  const out = [];
  const g = [...new Set(genres.map(x => AL_GENRES[x]).filter(Boolean))].slice(0, 3);
  const t = [...new Set(themes.map(x => AL_TAGS[x]).filter(Boolean))].slice(0, 3);
  const q = `query($g:[String],$t:[String],$p:Int){Page(page:$p,perPage:40){media(type:ANIME,genre_in:$g,tag_in:$t,sort:[SCORE_DESC],averageScore_greater:70,isAdult:false){${AL_CARD}}}}`;
  const jobs = [];
  if (t.length) jobs.push(anilist(q, { t, p: 1 }));
  if (g.length) jobs.push(anilist(q, { g, p: 1 }));
  if (!g.length && !t.length) jobs.push(anilist(`query{Page(perPage:40){media(type:ANIME,sort:[POPULARITY_DESC],isAdult:false){${AL_CARD}}}}`));
  if (likedIds.length) jobs.push(anilist(`query($ids:[Int]){Page(perPage:10){media(id_in:$ids){id title{english romaji} recommendations(perPage:10,sort:RATING_DESC){nodes{rating mediaRecommendation{${AL_CARD}}}}}}}`, { ids: likedIds.slice(0, 8).map(Number) }).then(d => {
    const r = { Page: { media: [] } };
    for (const src of d?.Page?.media || []) for (const n of src.recommendations?.nodes || []) { const m = n.mediaRecommendation; if (!m || n.rating < 2 || m.isAdult) continue; const c = alCand(m); c.likeOf = alTitle(src); c.likeSrc = 'Сообщество AniList'; c.votes = n.rating; out.push(c); }
    return r;
  }));
  const res = await Promise.all(jobs.map(j => safe(j, null)));
  for (const d of res) for (const m of d?.Page?.media || []) out.push(alCand(m));
  return out;
}
async function popularAnime(page = 0) {
  const d = await anilist(`query($p:Int){Page(page:$p,perPage:40){media(type:ANIME,sort:[POPULARITY_DESC],isAdult:false){${AL_CARD}}}}`, { p: page + 1 });
  return (d?.Page?.media || []).map(m => ({ source: 'anilist', id: String(m.id), kind: alKind(m.format), animation: 'anime', title: alTitle(m), year: m.seasonYear || null, poster: m.coverImage?.extraLarge || m.coverImage?.large, rating: m.averageScore ? `AniList ${m.averageScore}%` : null }));
}

module.exports = { anilistSearch, buildAnime, animeCandidates, popularAnime, alCand };

};
__defs["games"] = function (module, exports, require) {
'use strict';
// Подбор игр без Steam API: Wikidata (серия, разработчик, жанр, сюжет, сеттинг, Metacritic),
// «похожие статьи» Википедии, оценки Steam и Metacritic через CheapShark, раздачи бесплатных игр (GamerPower).
// Все источники бесплатные, без ключей и отвечают браузеру (CORS).

const { getJSON, safe } = require('./net');
const G = require('./genres');
const enc = encodeURIComponent;
const SPARQL = q => getJSON(`https://query.wikidata.org/sparql?format=json&query=${enc(q)}`, { timeout: 30000, headers: { Accept: 'application/sparql-results+json' } });
const NOW = new Date().getFullYear();
const cover = id => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900.jpg`;
const nt = t => String(t || '').toLowerCase().replace(/\b(the|a)\b/g, '').replace(/[^a-zа-яё0-9]+/g, '');
const qid = u => String(u || '').split('/').pop();
const v = (b, k) => b[k]?.value;

// Свои игры в Wikidata: серия, разработчики, жанры, статья enwiki
async function libraryGames(steamIds) {
  if (!steamIds.length) return [];
  const d = await SPARQL(`SELECT ?sid ?g ?p ?x ?art WHERE { VALUES ?sid { ${steamIds.map(s => `"${s}"`).join(' ')} } ?g wdt:P1733 ?sid . OPTIONAL { VALUES ?p { wdt:P179 wdt:P178 wdt:P136 } ?g ?p ?x . } OPTIONAL { ?art schema:about ?g ; schema:isPartOf <https://en.wikipedia.org/> } }`);
  const m = new Map();
  for (const b of d?.results?.bindings || []) {
    const s = v(b, 'sid'); const e = m.get(s) || { steam: s, q: qid(v(b, 'g')), series: new Set(), devs: new Set(), genres: new Set(), art: null }; m.set(s, e);
    const p = v(b, 'p') || ''; const x = qid(v(b, 'x'));
    if (/P179$/.test(p)) e.series.add(x); else if (/P178$/.test(p)) e.devs.add(x); else if (/P136$/.test(p)) e.genres.add(x);
    if (v(b, 'art')) e.art = decodeURIComponent(v(b, 'art').split('/wiki/').pop()).replace(/_/g, ' ');
  }
  return [...m.values()];
}

// Карточки игр по списку QID: название (рус/англ), год, жанры, разработчики, серия, Metacritic, описание
async function details(qids) {
  const out = new Map();
  for (let i = 0; i < qids.length; i += 70) {
    const part = qids.slice(i, i + 70);
    const d = await safe(SPARQL(`SELECT ?g ?sid ?en ?ru ?date ?links ?genre ?dev ?mc ?desc WHERE { VALUES ?g { ${part.map(q => 'wd:' + q).join(' ')} } ?g wdt:P1733 ?sid ; wikibase:sitelinks ?links . OPTIONAL { ?g rdfs:label ?en FILTER(LANG(?en)="en") } OPTIONAL { ?g rdfs:label ?ru FILTER(LANG(?ru)="ru") } OPTIONAL { ?g wdt:P577 ?date } OPTIONAL { ?g wdt:P136 ?gq . ?gq rdfs:label ?genre FILTER(LANG(?genre)="en") } OPTIONAL { ?g wdt:P178 ?dq . ?dq rdfs:label ?dev FILTER(LANG(?dev)="en") } OPTIONAL { ?g p:P444 ?st . ?st ps:P444 ?mc ; pq:P447 wd:Q150248 . } OPTIONAL { ?g schema:description ?desc FILTER(LANG(?desc)="en") } }`), null);
    for (const b of d?.results?.bindings || []) {
      const q = qid(v(b, 'g')); const e = out.get(q) || { q, steam: v(b, 'sid'), title: null, titleRu: null, year: null, links: +v(b, 'links') || 0, genres: new Set(), devs: new Set(), mc: null, desc: '' }; out.set(q, e);
      if (v(b, 'en')) e.title = v(b, 'en'); if (v(b, 'ru') && /[а-яё]/i.test(v(b, 'ru'))) e.titleRu = v(b, 'ru');
      const y = parseInt(v(b, 'date')); if (y && (!e.year || y < e.year)) e.year = y;
      if (v(b, 'genre')) e.genres.add(v(b, 'genre')); if (v(b, 'dev')) e.devs.add(v(b, 'dev'));
      const mc = parseInt(v(b, 'mc')); if (mc > 0 && mc <= 100) e.mc = Math.max(e.mc || 0, mc);
      if (v(b, 'desc')) e.desc = v(b, 'desc');
    }
  }
  return out;
}

function toCand(e, extra = {}) {
  const genres = G.normalizeList([...e.genres]);
  return {
    source: 'steam', id: String(e.steam), kind: 'game', title: e.titleRu || e.title, titleOrig: e.titleRu && e.title !== e.titleRu ? e.title : undefined, year: e.year,
    genres: genres.length ? genres : ['Игра'], people: [...e.devs].slice(0, 2), poster: cover(e.steam), desc: [e.desc, [...e.genres].join(' ')].filter(Boolean).join('. '),
    rating: e.mc, ratingLabel: e.mc ? `Metacritic ${e.mc}` : null, quality: e.mc ? (e.mc - 76) / 10 : Math.min(0.5, Math.log10(1 + e.links) * 0.25) - 0.2,
    qualityLabel: e.mc >= 85 ? `Высокая оценка критиков: Metacritic ${e.mc}` : null, wd: e.q, ...extra,
  };
}

async function candidates({ likedSteam = [], themeQ = [], titles = {} } = {}) {
  const lib = await safe(libraryGames(likedSteam.map(x => x.id)), []);
  const own = new Set(lib.map(e => e.q));
  const via = new Map(); // QID кандидата → объяснение
  const pool = new Set();
  const jobs = [];
  // 1) Та же серия и тот же разработчик
  const series = new Map(), devs = new Map();
  for (const e of lib) { const from = titles[e.steam]; for (const s of e.series) if (!series.has(s)) series.set(s, from); for (const d of e.devs) if (!devs.has(d)) devs.set(d, from); }
  if (series.size || devs.size) jobs.push(safe(SPARQL(`SELECT ?g ?k ?via ?links WHERE { { VALUES ?via { ${[...series.keys()].slice(0, 12).map(q => 'wd:' + q).join(' ') || 'wd:Q0'} } ?g wdt:P179 ?via . BIND("s" AS ?k) } UNION { VALUES ?via { ${[...devs.keys()].slice(0, 12).map(q => 'wd:' + q).join(' ') || 'wd:Q0'} } ?g wdt:P178 ?via . BIND("d" AS ?k) } ?g wdt:P1733 ?sid ; wikibase:sitelinks ?links . FILTER(?links > 8) } ORDER BY DESC(?links) LIMIT 160`), null).then(d => {
    for (const b of d?.results?.bindings || []) {
      const q = qid(v(b, 'g')); if (own.has(q)) continue; const k = v(b, 'k'), from = (k === 's' ? series : devs).get(qid(v(b, 'via')));
      pool.add(q); const prev = via.get(q);
      if (!prev || (k === 's' && prev.src !== 'Та же серия')) via.set(q, { src: k === 's' ? 'Та же серия' : 'Тот же разработчик', of: from });
    }
  }));
  // 2) Жанры любимых игр и темы всей коллекции (сюжет, сеттинг, эпоха — в том числе из фильмов и сериалов)
  const gq = [...new Set(lib.flatMap(e => [...e.genres]))].slice(0, 10), tq = [...new Set(themeQ)].slice(0, 10);
  if (gq.length || tq.length) jobs.push(safe(SPARQL(`SELECT ?g (MAX(?l) AS ?links) (COUNT(DISTINCT ?x) AS ?hits) WHERE { VALUES ?x { ${[...gq, ...tq].map(q => 'wd:' + q).join(' ')} } ?g wdt:P31 wd:Q7889 ; wdt:P136|wdt:P921|wdt:P840|wdt:P2408 ?x ; wdt:P1733 ?sid ; wikibase:sitelinks ?l . FILTER(?l > 14) } GROUP BY ?g ORDER BY DESC(?hits) DESC(?links) LIMIT 150`), null).then(d => {
    for (const b of d?.results?.bindings || []) { const q = qid(v(b, 'g')); if (!own.has(q)) pool.add(q); }
  }));
  // 3) «Похожие статьи» Википедии (поиск morelike) для самых любимых игр
  for (const e of lib.filter(e => e.art).slice(0, 3)) jobs.push((async () => {
    const s = await safe(getJSON(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${enc('morelike:' + e.art)}&srnamespace=0&srlimit=20&format=json`, { timeout: 12000 }), null);
    const ts = (s?.query?.search || []).map(x => x.title); if (!ts.length) return;
    const pp = await safe(getJSON(`https://en.wikipedia.org/w/api.php?action=query&prop=pageprops&ppprop=wikibase_item&redirects=1&titles=${enc(ts.join('|'))}&format=json`, { timeout: 12000 }), null);
    for (const p of Object.values(pp?.query?.pages || {})) { const q = p.pageprops?.wikibase_item; if (!q || own.has(q)) continue; pool.add(q); if (!via.has(q)) via.set(q, { src: 'Википедия', of: titles[e.steam] }); }
  })());
  await Promise.all(jobs);
  const det = await details([...pool]);
  const out = [];
  for (const e of det.values()) {
    if (!e.title || (e.year && e.year > NOW) || likedSteam.some(x => String(x.id) === String(e.steam))) continue;
    const w = via.get(e.q);
    out.push(toCand(e, w ? { likeOf: w.of, likeSrc: w.src, likeWhy: w.src === 'Та же серия' ? `Та же серия, что «${w.of}»` : w.src === 'Тот же разработчик' ? `Тот же разработчик, что у «${w.of}»: ${[...e.devs][0] || ''}`.replace(/: $/, '') : `Википедия относит её к статьям, похожим на «${w.of}»` } : {}));
  }
  return out;
}

// Оценка игроков Steam (через CheapShark) для лучших кандидатов: без Steam API и прокси
async function steamScores(cands, limit = 45) {
  const list = cands.filter(c => c.kind === 'game' && c.source === 'steam').slice(0, limit);
  await Promise.all(list.map(async c => {
    const d = await safe(getJSON(`https://www.cheapshark.com/api/1.0/deals?steamAppID=${enc(c.id)}&pageSize=3&sortBy=Price`, { timeout: 10000 }), null);
    const x = Array.isArray(d) && d.find(z => +z.steamRatingCount > 0) || (Array.isArray(d) && d[0]);
    if (!x) return;
    const pct = +x.steamRatingPercent || null, cnt = +x.steamRatingCount || 0, mc = +x.metacriticScore || null;
    if (pct && cnt >= 50) { c.rating = pct; const mcAll = mc || (/^Metacritic/.test(c.ratingLabel || '') ? c.rating : null); c.ratingLabel = `Steam ${pct}%` + (mcAll ? ` · Metacritic ${mcAll}` : ''); c.quality = (pct - 78) / 18 + Math.min(0.3, Math.log10(cnt) * 0.06); c.qualityLabel = pct >= 90 ? `${pct}% положительных отзывов в Steam (${cnt.toLocaleString('ru-RU')})` : c.qualityLabel; }
    else if (mc && !c.rating) { c.rating = mc; c.ratingLabel = `Metacritic ${mc}`; c.quality = (mc - 76) / 10; }
    if (+x.salePrice === 0) c.freeNow = 'Сейчас бесплатно в магазине из CheapShark';
  }));
}

// Раздачи бесплатных игр (Epic, GOG, Steam…): отмечаем совпадения среди рекомендаций
async function giveaways(cands) {
  const d = await safe(getJSON('https://www.gamerpower.com/api/giveaways?platform=pc&type=game', { timeout: 12000 }), null);
  if (!Array.isArray(d)) return;
  const map = new Map();
  for (const g of d) { const t = nt(String(g.title).replace(/\(.*?\)|giveaway|free|key/gi, '')); if (t) map.set(t, g); }
  for (const c of cands) {
    if (c.kind !== 'game') continue;
    const g = map.get(nt(c.titleOrig || c.title)) || map.get(nt(c.title)); if (!g) continue;
    const till = g.end_date && g.end_date !== 'N/A' ? ' до ' + new Date(g.end_date.replace(' ', 'T')).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : '';
    c.freeNow = `Сейчас раздают бесплатно: ${g.platforms || 'PC'}${till}`; c.giveaway = g.open_giveaway_url || g.gamerpower_url;
  }
}

module.exports = { candidates, steamScores, giveaways, libraryGames };

};
__defs["recs"] = function (module, exports, require) {
'use strict';
// Персональные рекомендации: профиль вкуса из оценок, статусов и избранного + объяснения.

const P = require('./providers');
const G = require('./genres');
const { safe } = require('./net');
const T = require('./themes');
const TS = require('./textsim');
const A = require('./anime');
const GM = require('./games');
// Аниме и мультфильмы в v19 — это фильмы/сериалы с пометкой анимации (как media-kind.js)
const animOf = it => { if (it.kind !== 'movie' && it.kind !== 'series') return null; const m = it.meta || it; if (m.animation === 'anime' || m.animation === 'cartoon') return m.animation; const g = (m.genres || []).map(x => String(x).toLowerCase()); return g.includes('аниме') || g.includes('anime') ? 'anime' : g.includes('анимация') || g.includes('animation') ? 'cartoon' : null; };

const TAG_GENRE = { 19: 'Экшен', 21: 'Приключения', 122: 'RPG', 1667: 'Ужасы', 3978: 'Ужасы', 1695: 'Открытый мир', 9: 'Стратегия', 599: 'Симулятор', 1664: 'Головоломка', 1774: 'Шутер', 1663: 'Шутер', 492: 'Инди', 699: 'Гонки', 701: 'Спорт', 1625: 'Платформер', 1687: 'Стелс', 1684: 'Фэнтези', 3942: 'Фантастика', 29482: 'Souls-like', 5716: 'Детектив', 1742: 'Драма', 6378: 'Криминал', 1719: 'Комедия', 4085: 'Аниме', 4231: 'Экшен', 1697: 'Экшен', 3834: 'Приключения' };

let TRAILER_SEEN = new Set(); // произведения, трейлеры которых вы смотрели — признак интереса
function weightOf(it) {
  const u = it.user || {};
  let w = TRAILER_SEEN.has(it.id) && it.status !== 'dropped' ? 0.25 : 0;
  const r = u.rating?.overall;
  if (it.status === 'done') w += r != null ? (r - 5.5) / 2.2 : 0.7;
  else if (it.status === 'progress') w += 0.5;
  else if (it.status === 'dropped') w += -1.3 + (r != null ? (r - 5) / 5 : 0);
  else w += 0.22;
  if (it.favorite) w += 1.2;
  return w;
}

function buildProfile(items, themesOf = new Map()) {
  const genre = {}, people = {}, kind = { movie: 0, series: 0, game: 0, anime: 0, cartoon: 0 };
  const evidence = {}; // жанр → лучший пример
  const theme = {}, themeEv = {}, themeQ = {};
  for (const it of items) {
    const w = weightOf(it);
    const m = it.meta || {};
    const th = themesOf.get(it.id);
    if (th) for (const [t, tw] of Object.entries(th.themes)) {
      theme[t] = (theme[t] || 0) + w * tw;
      const r = it.user?.rating?.overall; const strength = w * tw + (r || 0) / 10;
      if (w > 0 && (!themeEv[t] || themeEv[t].strength < strength)) themeEv[t] = { strength, title: m.titleRu || m.titleOrig, rating: r, status: it.status, fav: it.favorite };
      if (w > 0 && th.q?.[t]) for (const q of th.q[t]) (themeQ[t] ||= new Set()).add(q);
    }
    for (const g of m.genres || []) {
      genre[g] = (genre[g] || 0) + w;
      const r = it.user?.rating?.overall;
      const strength = w + (r || 0) / 10;
      if (w > 0 && (!evidence[g] || evidence[g].strength < strength)) evidence[g] = { strength, title: m.titleRu || m.titleOrig, rating: r, status: it.status, fav: it.favorite };
    }
    // Люди: режиссёры и сценаристы, студии аниме, разработчики игр, главные актёры (актёры — слабее)
    const ppl = [...new Set([...(m.directors || []).slice(0, 3), ...(m.writers || []).slice(0, 2), ...(m.studios || []).slice(0, 2), ...(m.developers || []).slice(0, 2)])].map(p => [p, 1]).concat((m.cast || []).slice(0, 3).map(p => [p, 0.45]));
    for (const [p, k] of ppl) { if (!people[p]) people[p] = { w: 0, from: [], role: m.studios?.includes(p) ? 'studio' : it.kind === 'game' ? 'dev' : (m.cast || []).includes(p) ? 'cast' : 'director' }; people[p].w += w * k; people[p].from.push(m.titleRu || m.titleOrig); }
    kind[it.kind] = (kind[it.kind] || 0) + Math.max(0, w) + 0.2;
    const an = animOf(it); if (an) kind[an] += Math.max(0, w) + 0.2;
  }
  const liked = items.map(it => ({ it, w: weightOf(it) })).filter(x => x.w > 0.3 && (x.it.meta?.genres || []).length)
    .map(({ it, w }) => ({ title: it.meta.titleRu || it.meta.titleOrig, kind: it.kind, sec: animOf(it) || it.kind, genres: new Set(it.meta.genres), themes: new Set(Object.keys(themesOf.get(it.id)?.themes || {})), rating: it.user?.rating?.overall ?? null, fav: !!it.favorite, done: it.status === 'done', w, text: [it.meta?.descRu, it.meta?.descEn, (it.meta?.genres || []).join(' ')].filter(Boolean).join(' ') }));
  // Что не понравилось (низкая оценка или брошено) — для штрафа за похожее
  const disliked = items.map(it => ({ it, w: weightOf(it) })).filter(x => x.w < -0.3)
    .map(({ it, w }) => ({ title: it.meta?.titleRu || it.meta?.titleOrig, kind: it.kind, genres: new Set(it.meta?.genres || []), themes: new Set(Object.keys(themesOf.get(it.id)?.themes || {})), w }));
  return { genre, people, kind, evidence, liked, theme, themeEv, themeQ, disliked };
}

function topThemes(profile, n = 4) {
  return Object.entries(profile.theme || {}).filter(([t, w]) => w > 0.4 && t !== 'Атмосферность' && t !== 'Сильный сюжет').sort((a, b) => b[1] - a[1]).slice(0, n).map(([t]) => t);
}
function topGenres(profile, n = 4) {
  return Object.entries(profile.genre).filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).slice(0, n).map(([g]) => g);
}

function scoreCandidate(c, profile, idf = {}) {
  let s = 0;
  const reasons = [];
  const matched = [];
  // Сеттинг, сюжет, атмосфера: совпадения тем (редкие темы весомее частых)
  const ct = c.themes || {}; const tkeys = Object.keys(ct);
  const tm = [];
  const tmax = Math.max(1, ...Object.values(profile.theme || {}));
  for (const t of tkeys) { const w = profile.theme?.[t] || 0; const v = Math.min(1.6, 2.2 * w / tmax) * ct[t] * (idf[t] ?? 1); s += 0.75 * v / Math.sqrt(Math.max(2, tkeys.length) / 2); if (w > 0.35) tm.push([t, v]); else if (w < -0.6) s -= 0.3; }
  tm.sort((a, b) => b[1] - a[1]);
  if (tm.length) {
    const ts = tm.slice(0, 3).map(m => m[0]);
    const ev = profile.themeEv?.[ts[0]];
    let why = `Сеттинг и сюжет: ${ts.map(t => lc(t)).join(', ')}`;
    if (ev) why += ev.rating != null ? ` — как в «${ev.title}» (${fmt(ev.rating)}/10)` : ev.fav ? ` — как в избранном «${ev.title}»` : ` — как в «${ev.title}»`;
    reasons.push(why);
  }
  for (const g of c.genres) {
    const w = profile.genre[g] || 0;
    s += w / Math.sqrt(c.genres.length || 1);
    if (w > 0.3) matched.push([g, w]);
  }
  matched.sort((a, b) => b[1] - a[1]);
  if (matched.length) {
    const gs = matched.slice(0, 2).map(m => m[0]);
    const ev = profile.evidence[gs[0]];
    let why = `${gs.length > 1 ? 'Жанры' : 'Жанр'} ${gs.map(g => '«' + g + '»').join(' и ')}`;
    if (ev) why += ev.rating != null ? ` — вы поставили «${ev.title}» ${fmt(ev.rating)}/10` : ev.fav ? ` — «${ev.title}» у вас в избранном` : ev.status === 'done' ? ` — как «${ev.title}», который вы завершили` : ` — как «${ev.title}» из ваших планов`;
    reasons.push(why);
  }
  const negative = c.genres.filter(g => (profile.genre[g] || 0) < -0.5);
  if (negative.length) { s -= 0.4 * negative.length; }
  for (const p of c.people || []) {
    const pp = profile.people[p];
    if (pp && pp.w > 0.3) { s += (pp.role === 'cast' ? 0.5 : 1.1) * Math.min(3, pp.w); reasons.unshift(`${{ studio: 'Та же студия', dev: 'Тот же разработчик', cast: 'В ролях', director: 'Тот же режиссёр или сценарист' }[pp.role] || 'Создатели'}: ${p} — как в «${pp.from[0]}»`); break; }
    if (pp && pp.w < -0.6) s -= 0.6;
  }
  if (c.quality != null) { s += c.quality; if (c.qualityLabel) reasons.push(c.qualityLabel); }
  const kw = profile.kind[c.animation||c.kind] || 0;
  if(c.animation&&kw>0){
    s+=Math.min(1,kw);
    reasons.push(c.animation==='anime'?'Вам нравится аниме':'Вам нравятся мультфильмы');
  }
  s += Math.min(1, kw / 4) * 0.6;
  const avoided = Object.entries(profile.genre).filter(([, w]) => w < -0.5).map(([g]) => g).filter(g => !c.genres.includes(g));
  if (avoided.length && negative.length === 0) reasons.push(`Без жанров, которые вы обычно бросаете: ${avoided.slice(0, 2).join(', ')}`);
  // На что из вашего похоже: общие жанры × сила сигнала
  const cg = new Set(c.genres), cth = new Set(tkeys);
  const similar = (profile.liked || []).map(l => {
    const sharedT = [...(l.themes || [])].filter(t => cth.has(t) && t !== 'Атмосферность');
    const sharedG = [...l.genres].filter(g => cg.has(g));
    const j = (sharedG.length + 1.6 * sharedT.length) / ((new Set([...l.genres, ...cg]).size + (new Set([...(l.themes || []), ...cth]).size)) || 1);
    return { l, shared: [...sharedT.map(t => lc(t)), ...sharedG], nT: sharedT.length, nG: sharedG.length, sc: j * l.w + (l.kind === c.kind ? 0.4 : 0) + 0.3 * sharedT.length };
  })
    .filter(x => x.nT >= 2 || (x.nT >= 1 && x.nG >= 1) || x.nG >= Math.min(2, cg.size)).sort((a, b) => b.sc - a.sc).slice(0, 2)
    .map(x => ({ title: x.l.title, rating: x.l.rating, fav: x.l.fav, done: x.l.done, shared: x.shared.slice(0, 4) }));
  if (similar.length) s += 0.25 * similar.length;
  // Мостики фильм ↔ игра: тот же сеттинг и сюжет, но другой формат
  const IN = { movie: 'фильме', series: 'сериале', game: 'игре', anime: 'аниме', cartoon: 'мультфильме' }, TO = { movie: 'кино', series: 'сериалы', game: 'игры', anime: 'аниме', cartoon: 'мультфильмы' };
  const ck = c.animation || c.kind, live = k => k === 'movie' || k === 'series';
  const cross = (profile.liked || []).filter(l => l.sec !== ck && !(live(l.sec) && live(ck))).map(l => ({ l, sh: [...(l.themes || [])].filter(t => cth.has(t) && !['Атмосферность', 'Сильный сюжет', 'Открытый мир', 'Исследование мира', 'История', 'Аниме'].includes(t)) })).filter(x => x.sh.length >= 1 && x.l.w > 0.5).sort((a, b) => b.sh.length * b.l.w - a.sh.length * a.l.w)[0];
  if (cross) { s += 0.25 + 0.15 * Math.min(3, cross.sh.length); reasons.push(`Мостик в ${TO[ck]}: тот же дух, что в ${IN[cross.l.sec]} «${cross.l.title}» — ${cross.sh.slice(0, 3).map(t => lc(t)).join(', ')}`); }
  // Штраф: очень похоже на то, что вам не понравилось
  let anti = 0, antiT = null;
  for (const dl of profile.disliked || []) {
    const sg = [...dl.genres].filter(g => cg.has(g)).length, st = [...dl.themes].filter(t => cth.has(t) && t !== 'Атмосферность' && t !== 'Сильный сюжет').length;
    const j = (sg + 1.6 * st) / ((new Set([...dl.genres, ...cg]).size + new Set([...dl.themes, ...cth]).size) || 1) + (dl.kind === c.kind ? 0.1 : 0);
    if (j > anti) { anti = j; antiT = dl.title; }
  }
  if (anti > 0.35) s -= 2.2 * (anti - 0.25);
  // «Похожие» по данным Steam/TMDB для того, что вам понравилось
  if (c.freeNow) { s += 0.4; reasons.push(c.freeNow); }
  if (c.likeOf && c.likeWhy) { s += c.likeSrc === 'Та же серия' ? 1.3 : c.likeSrc === 'Тот же разработчик' ? 0.9 : 0.7; reasons.unshift(c.likeWhy); }
  else if (c.likeOf) {
    s += 0.9 + Math.min(0.6, (c.votes || 0) / 60);
    reasons.unshift(c.likeSrc === 'Сообщество AniList' ? `Зрители, которым понравилось «${c.likeOf}», советуют это${c.votes ? ` (${c.votes} голосов на AniList)` : ''}` : `${c.likeSrc} советует тем, кому понравилось «${c.likeOf}»`);
  }
  return { score: s, reasons: reasons.slice(0, 4), similar, matchedThemes: tm.map(m => m[0]) };
}
const lc = t => /^ИИ/.test(t) ? t : t.toLowerCase();
const fmt = n => (Math.round(n * 10) / 10).toString().replace('.', ',');

// Темы своих произведений: теги Steam для игр + Wikidata для всего (кешируется)
const libSteam = new Map();
async function libraryThemes(items) {
  const out = new Map();
  const sids = items.filter(it => it.ids?.steam && !libSteam.has(String(it.ids.steam))).map(it => String(it.ids.steam));
  for (let i = 0; i < sids.length; i += 50) { const info = await safe(P.steamItems(sids.slice(i, i + 50)), {}); for (const id of sids.slice(i, i + 50)) libSteam.set(id, info[id]?.tagids || []); }
  const refs = items.flatMap(it => it.ids?.imdb ? [{ source: 'imdb', id: it.ids.imdb }] : it.ids?.steam ? [{ source: 'steam', id: String(it.ids.steam) }] : []);
  const wd = await safe(T.fromWikidata(refs), {});
  for (const it of items) {
    const th = {}, q = {};
    const w = wd[it.ids?.imdb ? 'imdb:' + it.ids.imdb : 'steam:' + it.ids?.steam];
    if (w) { Object.assign(th, w.themes); Object.assign(q, w.q); }
    for (const [t, v] of Object.entries(it.meta?.themes || {})) th[t] = Math.max(th[t] || 0, v);
    if (it.ids?.steam) for (const [t, v] of Object.entries(await T.fromSteamTags(libSteam.get(String(it.ids.steam))))) th[t] = Math.max(th[t] || 0, v);
    out.set(it.id, { themes: th, q });
  }
  return out;
}

async function compute(items, { hidden = [], fresh = false, settings = {}, trailers = [] } = {}) {
  TRAILER_SEEN = new Set(trailers);
  const themesOf = await safe(libraryThemes(items), new Map());
  const profile = buildProfile(items, themesOf);
  // Тест вкуса при первом запуске: выбранные жанры, темы и типы — стартовый сигнал, пока оценок мало
  const seedW = Math.max(0.4, 1.6 - items.length * 0.06);
  for (const g of settings.tasteGenres || []) profile.genre[g] = (profile.genre[g] || 0) + seedW;
  for (const t of settings.tasteThemes || []) profile.theme[t] = (profile.theme[t] || 0) + seedW;
  for (const k of settings.tasteKinds || []) if(['movie','series','game','anime','cartoon'].includes(k))profile.kind[k] = (profile.kind[k] || 0) + seedW;
  const owned = new Set();
  for (const it of items) { if (it.ids?.imdb) owned.add('imdb:' + it.ids.imdb); if (it.ids?.steam) owned.add('steam:' + it.ids.steam); if (it.ids?.anilist) owned.add('anilist:' + it.ids.anilist); if (animOf(it) === 'anime') owned.add('title:' + normT(it.meta?.titleOrig)); }
  for (const h of hidden) owned.add(h);
  let genres = topGenres(profile, 4);
  if (!genres.length) genres = ['Ужасы', 'Фантастика', 'Приключения'];
  // Пул кандидатов кешируется по набору любимых жанров: новая оценка лишь пересчитывает баллы — мгновенно
  const themes = topThemes(profile, 4);
  if((profile.kind.anime||profile.kind.cartoon)&&!genres.includes('Анимация'))genres.push('Анимация');
  // Аниме: любимые тайтлы для «советов сообщества» AniList (ID ищем по названию, если аниме добавлено через IMDb)
  const animeW = (profile.kind.anime || 0) + Math.max(0, profile.genre['Аниме'] || 0);
  const likedAnime = animeW > 0 ? await safe(likedAnilist(items), []) : [];
  const pkey = genres.join('|') + '#' + themes.join('|') + '#' + (animeW > 0 ? 'a' + likedAnime.join(',') : '');
  const cached = POOL.get(pkey);
  let cands;
  if (cached && !fresh && Date.now() - cached.at < 6 * 3600e3) cands = cached.cands;
  else {
    // Игры без Steam API: любимые игры (по Steam ID) и QID любимых тем — для Wikidata/Википедии
    const likedGames = items.map(it => ({ it, w: weightOf(it) })).filter(x => x.w > 0.5 && x.it.kind === 'game' && x.it.ids?.steam).sort((a, b) => b.w - a.w).slice(0, 8);
    const games = { likedSteam: likedGames.map(x => ({ id: String(x.it.ids.steam) })), titles: Object.fromEntries(likedGames.map(x => [String(x.it.ids.steam), x.it.meta?.titleRu || x.it.meta?.titleOrig])), themeQ: themes.flatMap(t => [...(profile.themeQ?.[t] || [])]).slice(0, 10) };
    cands = await gather(genres, themes, profile, { anime: animeW > 0, likedAnime, games }); if (cands.size) POOL.set(pkey, { at: Date.now(), cands }); if (POOL.size > 8) POOL.delete(POOL.keys().next().value); }
  // Учимся на «Не интересно»: жанры и темы скрытых рекомендаций теряют вес
  for (const h of hidden) { const c = cands.get(h); if (!c) continue; for (const g of c.genres || []) profile.genre[g] = (profile.genre[g] || 0) - 0.3; for (const [t, v] of Object.entries(c.themes || {})) profile.theme[t] = (profile.theme[t] || 0) - 0.3 * v; }
  // «Похожие» от Steam и TMDB для самого любимого (кешируются вместе с пулом)
  await safe(addLikeOf(cands, profile, items, settings, themesOf), null);
  const {animationKind}=await import('../media-kind.js');
  for(const candidate of cands.values()){
    const animation=animationKind({kind:candidate.kind,meta:candidate});
    if(animation)candidate.animation=animation;
  }
  for (const c of cands.values()) if (c.source === 'anilist' && owned.has('title:' + normT(c.titleOrig || c.title))) owned.add('anilist:' + c.id);
  const res = finish(cands, profile, owned, items);
  // Русские названия (оригинал остаётся подзаголовком)
  const ru = await safe(P.ruTitles(res.list.map(c => ({ source: c.source, id: c.id }))), {});
  for (const c of res.list) { const t = ru[c.source + ':' + c.id]; if (t && t !== c.title) { c.titleOrig = c.title; c.title = t; } }
  const ex = await safe(P.ruDescriptions(res.list.map(c => ({ source: c.source, id: c.id }))), {});
  for (const c of res.list) { const e = ex[c.source + ':' + c.id]; if (e) c.descRu = e; else if (c.source === 'steam' && c.desc) c.descRu = c.desc; }
  return res;
}

const LIKE = new Map(); // ключ источника → список похожих
async function addLikeOf(cands, profile, items, settings, themesOf) {
  const top = items.map(it => ({ it, w: weightOf(it) })).filter(x => x.w > 0.8).sort((a, b) => b.w - a.w);
  const games = top.filter(x => x.it.ids?.steam).slice(0, 4), screens = top.filter(x => x.it.ids?.imdb && x.it.kind !== 'game').slice(0, 3);
  const add = [];
  await Promise.all(games.map(async ({ it }) => {
    const k = 'steam:' + it.ids.steam; if (!LIKE.has(k)) LIKE.set(k, await safe(P.steamMoreLike(it.ids.steam), []));
    for (const id of LIKE.get(k).slice(0, 8)) add.push({ src: 'steam', id, of: it.meta?.titleRu || it.meta?.titleOrig, by: 'Steam' });
  }));
  if (settings.tmdbKey) await Promise.all(screens.map(async ({ it }) => {
    const k = 'imdb:' + it.ids.imdb; if (!LIKE.has(k)) LIKE.set(k, await safe(P.tmdbSimilar(it.ids.imdb, it.kind, settings.tmdbKey), []));
    for (const x of LIKE.get(k).slice(0, 6)) add.push({ src: 'imdb', id: x.id, kind: x.kind, of: it.meta?.titleRu || it.meta?.titleOrig, by: 'TMDB' });
  }));
  // уже в пуле — просто отмечаем; новых догружаем
  const needSteam = [], needScreen = [];
  for (const a of add) { const c = cands.get(a.src + ':' + a.id); if (c) { c.likeOf ||= a.of; c.likeSrc ||= a.by; } else if (a.src === 'steam') needSteam.push(a); else needScreen.push(a); }
  const sids = [...new Set(needSteam.map(a => a.id))].slice(0, 30);
  const info = sids.length ? await safe(P.steamItems(sids), {}) : {};
  for (const a of needSteam) {
    const i = info[a.id]; if (!i || !i.capsule || cands.has('steam:' + a.id)) continue;
    const tg = [...new Set((i.tagids || []).map(t => TAG_GENRE[t?.tagid ?? t]).filter(Boolean))]; const pct = i.reviews?.pct;
    cands.set('steam:' + a.id, { source: 'steam', id: String(a.id), kind: 'game', title: i.name, year: i.release ? new Date(i.release * 1000).getFullYear() : null, genres: tg, people: i.developers || [], poster: i.capsule1x || i.capsule, desc: i.desc || '', rating: pct ?? null, ratingLabel: pct != null ? `Steam ${pct}%` : null, quality: pct != null ? (pct - 78) / 18 : 0, qualityLabel: pct >= 90 ? `${pct}% положительных отзывов в Steam` : null, themes: await T.fromSteamTags(i.tagids || []), likeOf: a.of, likeSrc: a.by });
  }
  await Promise.all(needScreen.slice(0, 18).map(async a => {
    if (cands.has('imdb:' + a.id)) return; const m = await safe(P.cinemeta(a.kind, a.id), null); if (!m) return;
    const r = m.imdbRating ? +m.imdbRating : null;
    cands.set('imdb:' + a.id, { source: 'imdb', id: a.id, kind: a.kind, title: m.name, year: +(String(m.releaseInfo || m.year || '').slice(0, 4)) || null, country:m.country, genres: G.normalizeList(m.genres || []), people: [...(m.director || []), ...(m.cast || []).slice(0, 3)], poster: m.poster || `https://images.metahub.space/poster/medium/${a.id}/img`, desc: m.description || '', rating: r, ratingLabel: r ? `IMDb ${r}` : null, quality: r ? (r - 6.6) * 0.45 : 0, qualityLabel: r && r >= 7.5 ? `Высокий рейтинг IMDb: ${r}` : null, themes: {}, likeOf: a.of, likeSrc: a.by });
  }));
  const fresh = [...cands.values()].filter(c => c.source === 'imdb' && c.likeOf && !Object.keys(c.themes || {}).length);
  if (fresh.length) { const wd = await safe(T.fromWikidata(fresh.map(c => ({ source: 'imdb', id: c.id }))), {}); for (const c of fresh) c.themes = { ...(wd['imdb:' + c.id]?.themes || {}) }; }
  void profile; void themesOf;
}

const normT = t => String(t || '').toLowerCase().replace(/[^a-zа-яё0-9]+/g, '');
const AL_IDS = new Map(); // название → id AniList
async function likedAnilist(items) {
  const top = items.map(it => ({ it, w: weightOf(it) })).filter(x => x.w > 0.6 && animOf(x.it) === 'anime').sort((a, b) => b.w - a.w).slice(0, 6);
  const out = [];
  for (const { it } of top) {
    if (it.ids?.anilist) { out.push(+it.ids.anilist); continue; }
    const t = it.meta?.titleOrig || it.meta?.titleRu; if (!t) continue;
    if (!AL_IDS.has(t)) { const r = await safe(A.anilistSearch(t), []); const hit = r.find(x => normT(x.title) === normT(t) || (x.year && x.year === it.meta?.year)) || null; AL_IDS.set(t, hit ? +hit.id : null); }
    if (AL_IDS.get(t)) out.push(AL_IDS.get(t));
  }
  return [...new Set(out)];
}

const POOL = new Map();
async function gather(genres, themes = [], profile = {}, { anime = false, likedAnime = [], games = null } = {}) {
  const cands = new Map();
  const owned = { has: () => false };
  const tasks = [];
  // Игры через Wikidata и Википедию (без Steam API): та же серия, тот же разработчик, жанры, темы, «похожие статьи»
  if (games) tasks.push(safe(GM.candidates(games), []).then(list => {
    for (const c of list) { const k = 'steam:' + c.id, ex = cands.get(k); if (ex) { if (c.likeOf && !ex.likeOf) Object.assign(ex, { likeOf: c.likeOf, likeSrc: c.likeSrc, likeWhy: c.likeWhy }); if (!ex.rating && c.rating) Object.assign(ex, { rating: c.rating, ratingLabel: c.ratingLabel, quality: c.quality }); } else cands.set(k, c); }
  }));
  // Аниме: AniList по жанрам и тегам (сюжет, сеттинг, подача) + «советы сообщества» для любимых тайтлов
  if (anime) tasks.push(safe(A.animeCandidates(genres, themes, likedAnime), []).then(list => {
    for (const c of list) {
      const k = 'anilist:' + c.id, ex = cands.get(k);
      if (ex) { if (c.likeOf && !ex.likeOf) { ex.likeOf = c.likeOf; ex.likeSrc = c.likeSrc; ex.votes = c.votes; } continue; }
      // то же аниме уже пришло из IMDb/Cinemeta — оставляем одну карточку
      const dup = [...cands.values()].find(x => x.source === 'imdb' && normT(x.title) === normT(c.titleOrig || c.title) && (!x.year || !c.year || Math.abs(x.year - c.year) <= 1));
      if (dup) { if (c.likeOf && !dup.likeOf) { dup.likeOf = c.likeOf; dup.likeSrc = c.likeSrc; dup.votes = c.votes; } continue; }
      cands.set(k, c);
    }
  }));

  // Фильмы и сериалы — каталоги Cinemeta по любимым жанрам
  for (const type of ['movie', 'series']) {
    const seenG = new Set();
    for (const g of genres) {
      const cg = G.CINEMETA[g];
      if (!cg || seenG.has(cg)) continue;
      seenG.add(cg);
      tasks.push(safe(P.cinemetaCatalog(type, cg, 'top'), []).then(list => list.slice(0, 30).forEach(m => addScreen(m, type))));
      tasks.push(safe(P.cinemetaCatalog(type, cg, 'imdbRating'), []).then(list => list.slice(0, 20).forEach(m => addScreen(m, type))));
    }
  }
  function addScreen(m, type) {
    const id = m.imdb_id || m.id;
    if (!/^tt/.test(id) || owned.has('imdb:' + id) || cands.has('imdb:' + id)) return;
    const r = m.imdbRating ? +m.imdbRating : null;
    cands.set('imdb:' + id, {
      source: 'imdb', id, kind: type === 'series' ? 'series' : 'movie', title: m.name, year: +(String(m.releaseInfo || m.year || '').slice(0, 4)) || null,
      country:m.country, genres: G.normalizeList(m.genres || m.genre || []), people: [...(m.director || []), ...(m.cast || []).slice(0, 3)],
      poster: m.poster ? m.poster.replace('/poster/small/', '/poster/medium/') : `https://images.metahub.space/poster/medium/${id}/img`,
      desc: m.description || '', rating: r, ratingLabel: r ? `IMDb ${r}` : null,
      quality: r ? (r - 6.6) * 0.45 : 0, qualityLabel: r && r >= 7.5 ? `Высокий рейтинг IMDb: ${r}` : null,
    });
  }

  // Игры — топ Steam по тегам любимых жанров
  const themeTags = (await Promise.all(themes.slice(0, 3).map(t => safe(T.steamTagFor(t), null)))).filter(Boolean);
  const tagSet = [...new Set([...themeTags, ...genres.map(g => G.STEAM_TAG[g]).filter(Boolean)])].slice(0, 6);
  // Фильмы и сериалы по любимым темам (постапокалипсис, самураи, нуар…) — через Wikidata
  tasks.push((async () => {
    const lists = await Promise.all(themes.slice(0, 3).map(t => profile.themeQ?.[t]?.size ? safe(T.screenByTheme(profile.themeQ[t]), []) : []));
    const ids = []; for (const l of lists) for (const x of l.slice(0, 18)) if (!cands.has('imdb:' + x.id) && !ids.some(y => y.id === x.id)) ids.push(x);
    await Promise.all(ids.slice(0, 45).map(async x => { const m = await safe(P.cinemeta(x.kind, x.id), null); if (m) addScreen({ ...m, imdb_id: x.id }, x.kind); }));
  })().catch(() => {}));
  const gameIds = [];
  tasks.push((async () => {
    const lists = await Promise.all(tagSet.map(t => P.steamByTag(t, 50)));
    for (const l of lists) for (const g of l.slice(0, 26)) if (!owned.has('steam:' + g.appid) && !gameIds.includes(g.appid)) gameIds.push(g.appid);
    const ids = gameIds.slice(0, 140), info = {};
    for (let i = 0; i < ids.length; i += 50) Object.assign(info, await safe(P.steamItems(ids.slice(i, i + 50)), {}));
    for (const id of gameIds) {
      const i = info[id];
      if (!i || !i.capsule) continue;
      const tg = [...new Set((i.tagids || []).map(t => TAG_GENRE[t?.tagid ?? t]).filter(Boolean))];
      const pct = i.reviews?.pct;
      cands.set('steam:' + id, {
        source: 'steam', id: String(id), kind: 'game', title: i.name, year: i.release ? new Date(i.release * 1000).getFullYear() : null,
        genres: tg, tagids: i.tagids || [], people: i.developers || [], poster: i.capsule1x || i.capsule, desc: i.desc || '', rating: pct ?? null, ratingLabel: pct != null ? `Steam ${pct}%` : null,
        quality: pct != null ? (pct - 78) / 18 : 0, qualityLabel: pct >= 90 ? `${pct}% положительных отзывов в Steam` : null,
      });
    }
  })().catch(() => {}));

  await Promise.all(tasks);
  // Темы кандидатов: игры — по тегам Steam, фильмы и сериалы — по Wikidata
  const wd = await safe(T.fromWikidata([...cands.values()].filter(c => c.source === 'imdb' || c.source === 'steam').map(c => ({ source: c.source, id: c.id }))), {});
  for (const c of cands.values()) {
    const th = { ...(c.themes || {}), ...(wd[c.source + ':' + c.id]?.themes || {}) };
    if (c.tagids) for (const [t, v] of Object.entries(await T.fromSteamTags(c.tagids))) th[t] = Math.max(th[t] || 0, v);
    c.themes = th;
  }
  // Оценки игроков Steam (CheapShark) для игр без отзывов Steam и раздачи бесплатных игр (GamerPower)
  const gamesNoSteam = [...cands.values()].filter(c => c.kind === 'game' && !/^Steam/.test(c.ratingLabel || '')).sort((a, b) => (b.likeOf ? 1 : 0) - (a.likeOf ? 1 : 0) || (b.quality || 0) - (a.quality || 0));
  await Promise.all([safe(GM.steamScores(gamesNoSteam, 45), null), safe(GM.giveaways([...cands.values()]), null)]);
  return cands;
}

function finish(cands, profile, owned, items) {
  const all = [...cands.values()], freq = {};
  for (const c of all) for (const t of Object.keys(c.themes || {})) freq[t] = (freq[t] || 0) + 1;
  const idf = {}; for (const [t, n] of Object.entries(freq)) idf[t] = Math.min(1.4, Math.max(0.35, Math.log(1 + all.length / n) / Math.log(1 + 8)));
  // Смысловое сходство описаний (TF-IDF): сюжет кандидата против описаний того, что вам понравилось
  const liked = (profile.liked || []).filter(l => l.text);
  const vecs = TS.build([...liked.map((l, i) => ({ key: 'L' + i, text: l.text })), ...all.map(c => ({ key: c.source + ':' + c.id, text: [c.desc, c.descRu, (c.genres || []).join(' ')].filter(Boolean).join(' ') }))]);
  const sem = new Map();
  for (const c of all) { const v = vecs.get(c.source + ':' + c.id); let best = 0, bl = null; liked.forEach((l, i) => { const x = TS.cos(v, vecs.get('L' + i)) * Math.min(1.3, 0.6 + l.w * 0.25); if (x > best) { best = x; bl = l; } }); sem.set(c, { best, bl }); }
  const scored = all.filter(c => !owned.has(c.source + ':' + c.id)).map(c => {
    const s = scoreCandidate(c, profile, idf);
    const sm = sem.get(c);
    if (sm?.best > 0.06) { s.score += Math.min(1.2, sm.best * 6); if (sm.best > 0.12) s.reasons.push(`Сюжет перекликается с «${sm.bl.title}»`); }
    const th = Object.entries(c.themes || {}).sort((a, b) => b[1] - a[1]).map(([t]) => t);
    const themes = [...s.matchedThemes, ...th.filter(t => !s.matchedThemes.includes(t))].slice(0, 5);
    const { tagids, ...rest } = c; void tagids;
    return { ...rest, themes, themesHit: s.matchedThemes.slice(0, 5), score: s.score, reasons: s.reasons, similar: s.similar };
  })
    .filter(c => c.reasons.length && c.genres.length);
  scored.sort((a, b) => b.score - a.score);
  // Баланс по видам
  const out = [], per = { movie: 0, series: 0, game: 0, anime: 0, cartoon: 0 };
  const CAP = { movie: 14, series: 12, game: 24, anime: 12, cartoon: 10 };
  const perTheme = {};
  // Сюрпризы: сильные вещи вне привычных жанров, но с близким сеттингом — чтобы подборка не была однообразной
  const habitual = new Set(topGenres(profile, 3));
  const surprises = scored.filter(c => (c.rating != null) && (c.source === 'steam' ? c.rating >= 88 : c.rating >= 7.6) && !c.genres.some(g => habitual.has(g)) && (c.themesHit?.length || 0) >= 1).slice(0, 4);
  for (const c of surprises) { c.surprise = true; c.reasons.unshift(`Сюрприз: не ваш привычный жанр, но тот же дух — ${c.themesHit.slice(0, 2).map(t => lc(t)).join(', ')}`); }
  for (const c of scored) { const sk = c.animation || animOf(c) || c.kind; if (per[sk] >= CAP[sk] && !c.surprise) continue; const t0 = c.themesHit?.[0]; if (t0 && (perTheme[t0] || 0) >= 7) continue; if (t0) perTheme[t0] = (perTheme[t0] || 0) + 1; per[sk]++; out.push(c); if (out.length >= 60) break; }
  surprises.filter(c => !out.includes(c)).forEach((c, i) => out.splice(Math.min(out.length, [4, 11, 19, 28][i]), 0, c));
  const max = Math.max(...out.map(c => c.score), 1), min = Math.min(...out.map(c => c.score), 0);
  for (const c of out) c.match = Math.round(62 + 36 * ((c.score - min) / ((max - min) || 1)));
  return {
    at: new Date().toISOString(), list: out,
    profile: {
      topGenres: Object.entries(profile.genre).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([g, w]) => ({ g, w: Math.round(w * 100) / 100 })),
      avoid: Object.entries(profile.genre).filter(([, w]) => w < -0.5).map(([g]) => g),
      topThemes: Object.entries(profile.theme || {}).filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, w]) => ({ t, w: Math.round(w * 100) / 100 })),
      signals: items.filter(i => i.user?.rating?.overall != null || i.status === 'done' || i.status === 'dropped' || i.favorite).length,
    },
  };
}

module.exports = { compute, buildProfile, libraryThemes };

};
__defs["textsim"] = function (module, exports, require) {
'use strict';
// Смысловое сходство описаний без ИИ и ключей: TF-IDF по основам слов (русский + английский) и косинус.
const STOP = new Set(('и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь этом один почти мой тем чтобы нее сейчас были куда зачем всех никогда можно при наконец два об другой хоть после над больше тот через эти нас про всего них какая много разве три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между это фильм сериал игра игры игре фильма сериала году года который которая которые также свой своей своих the a an of and or to in on at for with by from as is are was were be been his her their its it this that these those who whom which what when where while into about after before over under than then them they he she you your we our not no but if so can will would one two new life world film series game story player players'.split(' ')));
const stem = w => w.length > 6 ? w.slice(0, 6) : w;
function tokens(text) {
  return String(text || '').toLowerCase().replace(/ё/g, 'е').match(/[a-zа-я]{3,}/g)?.filter(w => !STOP.has(w)).map(stem) || [];
}
// docs: [{key, text}] → { vec(key) → Map(term → weight, нормированный) }
function build(docs) {
  const tf = new Map(), df = new Map();
  for (const d of docs) { const m = new Map(); for (const t of tokens(d.text)) m.set(t, (m.get(t) || 0) + 1); tf.set(d.key, m); for (const t of m.keys()) df.set(t, (df.get(t) || 0) + 1); }
  const N = docs.length || 1, vecs = new Map();
  for (const [k, m] of tf) {
    const v = new Map(); let n = 0;
    for (const [t, c] of m) { const dfn = df.get(t); if (dfn < 2 && N > 20) continue; const w = (1 + Math.log(c)) * Math.log(1 + N / dfn); v.set(t, w); n += w * w; }
    n = Math.sqrt(n) || 1; for (const [t, w] of v) v.set(t, w / n); vecs.set(k, v);
  }
  return vecs;
}
function cos(a, b) { if (!a || !b) return 0; if (a.size > b.size) [a, b] = [b, a]; let s = 0; for (const [t, w] of a) { const x = b.get(t); if (x) s += w * x; } return s; }
module.exports = { build, cos, tokens };

};
__defs["server"] = function (module, exports, require) {
'use strict';
const store = require('./store'), images = require('./images'), P = require('./providers'), recs = require('./recs'), A = require('./anime');
const { safe } = require('./net');
const VERSION = "1.0.0-web";
const DATA_DIR = 'браузер (IndexedDB)';
const fs = { existsSync: () => true }, path = { join: (...a) => a.join('/') };
const readBody = async (req) => req.body || {};
/* ───────────── События для клиента (SSE) ───────────── */
const clients = new Set();
function emit(type, data) {
  const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  globalThis.__orbitaEmit?.(type, data);
}

/* ───────────── Работа с произведениями ───────────── */
const db = () => store.db;
const findItem = id => db().items.find(i => i.id === id);
const pendingJobs = new Map(); // tempId -> info

function findDuplicate(ids) {
  return db().items.find(i => (ids.imdb && i.ids?.imdb === ids.imdb) || (ids.steam && i.ids?.steam === ids.steam) || (ids.anilist && String(i.ids?.anilist) === String(ids.anilist)));
}

async function fetchMeta({ source, id, kind, hint = {} }) {
  const s = db().settings;
  if (source === 'anilist') return A.buildAnime(id);
  if (source === 'steam') return P.buildGame({ steam: id, imdb: hint.imdb, wikidata: hint.wikidata, name: hint.title }, s, hint);
  if (source === 'imdb') {
    if (kind === 'game') return P.buildGame({ steam: null, imdb: id, wikidata: hint.wikidata, name: hint.title }, s, hint);
    return P.buildScreen(id, kind, s, hint);
  }
  throw new Error('Неизвестный источник');
}

// Если игра с IMDb, но есть в Steam — переключаемся на Steam
async function resolveSource(c) {
  if (c.source === 'imdb' && c.kind === 'game') {
    const res = await safe(P.steamSearch(c.title), []);
    const hit = res.find(r => P.normName(P.cleanGameName(r.title)) === P.normName(c.title));
    if (hit) return { ...c, source: 'steam', id: hit.id, hint: { ...(c.hint || {}), imdb: c.id } };
  }
  return c;
}

async function cacheImages(built, prev = {}) {
  const imgs = built.images || {};
  const poster = await images.cacheFirst(imgs.posterCandidates || [], { minW: 150, minBytes: 4000 }) || prev.poster || null;
  const backdrop = await images.cacheFirst(imgs.backdropCandidates || [], { minW: 300, minBytes: 4000 }) || prev.backdrop || null;
  return { poster, backdrop, screens: prev.screens || [], screenUrls: imgs.screenshots || [] };
}

async function cacheScreens(item) {
  const urls = item.images?.screenUrls || [];
  const out = [];
  for (const u of urls.slice(0, 10)) { const r = await images.cache(u, { minW: 300, minBytes: 4000 }); if (r) out.push(r); }
  if (out.length) { item.images.screens = out; store.save(); emit('item', item); }
}

function mergeMeta(oldM = {}, newM = {}) {
  const m = { ...oldM };
  for (const [k, v] of Object.entries(newM)) {
    if (v == null) continue;
    if (Array.isArray(v) && !v.length && Array.isArray(oldM[k]) && oldM[k].length) continue;
    if (k === 'ratings' || k === 'links') { m[k] = { ...(oldM[k] || {}) }; for (const [rk, rv] of Object.entries(v)) if (rv != null) m[k][rk] = rv; continue; }
    m[k] = v;
  }
  return m;
}

async function addItem(c) {
  c = await resolveSource(c);
  const built = await fetchMeta(c);
  const dup = findDuplicate(built.ids);
  if (dup) return { duplicate: true, item: dup };
  const imgs = await cacheImages(built);
  const now = new Date().toISOString();
  const status = c.status || 'planned';
  const item = {
    id: store.newId(built.kind), kind: built.kind, status, favorite: !!c.favorite,
    addedAt: now, updatedAt: now, metaUpdatedAt: now,
    ids: built.ids, meta: built.meta, images: imgs,
    user: { rating: null, comment: '', notes: '', watched: [], progress: 0, hours: null, completedAt: null, startedAt: status === 'progress' ? now : null, history: [{ at: now, type: 'added', status }], ratingsLog: [] },
  };
  if(['anime','cartoon'].includes(c.hint?.animation))item.meta.animation=c.hint.animation;
  if (c.hint?.titleRu && !item.meta.titleRu) item.meta.titleRu = c.hint.titleRu;
  db().items.push(item);
  store.logActivity('added', item, { status });
  store.save();
  emit('item', item);
  cacheScreens(item).catch(() => {});
  return { item };
}

async function refreshItem(item) {
  if(item.kind==='book') return item;
  const src = item.ids.steam ? { source: 'steam', id: item.ids.steam } : item.ids.anilist ? { source: 'anilist', id: item.ids.anilist } : { source: 'imdb', id: item.ids.imdb };
  const built = await fetchMeta({ ...src, kind: item.kind, hint: { imdb: item.ids.imdb, wikidata: item.ids.wikidata } });
  item.meta = mergeMeta(item.meta, built.meta);
  if (built.meta.titleOrig) item.meta.titleOrig = built.meta.titleOrig;
  if (item.meta.titleRu && !/[а-яё]/i.test(item.meta.titleRu)) item.meta.titleRu = null;
  item.ids = { ...item.ids, ...Object.fromEntries(Object.entries(built.ids).filter(([, v]) => v != null)) };
  const imgs = await cacheImages(built, item.images);
  item.images = { ...item.images, poster: item.images.posterLocked ? item.images.poster : imgs.poster, backdrop: imgs.backdrop, screenUrls: imgs.screenUrls };
  item.metaUpdatedAt = new Date().toISOString();
  store.save();
  emit('item', item);
  cacheScreens(item).catch(() => {});
  return item;
}

const STATUS_RU = { planned: 'В планах', progress: 'В процессе', done: 'Завершено', dropped: 'Заброшено' };

function patchItem(item, body) {
  const now = new Date().toISOString();
  const u = item.user;
  if (screen(item) && body.user && Object.hasOwn(body.user,'watch')) {
    u.watch = body.user.watch === null ? null : normalizeMark(item,body.user.watch);
  }
  if(item.kind==='book'&&body.user) {
    const patch=body.user, old=readingTarget(u.readingUrl);
    const link='readingUrl' in patch ? readingTarget(patch.readingUrl) : old;
    const mark='readingBookmark' in patch ? readingTarget(patch.readingBookmark) : null;
    if(('readingUrl' in patch && !link) || ('readingBookmark' in patch && (!mark?.explicitPage||!link||mark.id!==link.id)) || (old&&link&&old.id!==link.id))
      throw Object.assign(new Error('Ссылка не соответствует этой книге'),{code:400});
    if(link)u.readingUrl=link.url;
    if(mark){u.readingBookmark=mark.url;u.readingBookmarkAt=now;}
  }
  if (body.status && body.status !== item.status && STATUS_RU[body.status]) {
    const from = item.status;
    item.status = body.status;
    u.history.push({ at: now, type: 'status', from, to: body.status });
    if (body.status === 'progress' && !u.startedAt) u.startedAt = now;
    if (body.status === 'done') u.completedAt = body.completedAt || u.completedAt || now;
    if (from === 'done' && body.status !== 'done') u.history.push({ at: now, type: 'restored' });
    store.logActivity(body.status === 'done' ? 'completed' : (from === 'done' ? 'restored' : 'status'), item, { from, to: body.status });
  }
  if (typeof body.favorite === 'boolean' && body.favorite !== item.favorite) { item.favorite = body.favorite; store.logActivity(body.favorite ? 'favorite' : 'unfavorite', item); }
  if (body.user) {
    const b = body.user;
    if ('rating' in b) {
      const prev = u.rating;
      u.rating = b.rating;
      if (b.rating && (!prev || prev.overall !== b.rating.overall)) {
        u.ratingsLog.push({ at: now, overall: b.rating.overall });
        u.history.push({ at: now, type: 'rated', value: b.rating.overall, prev: prev?.overall ?? null });
        store.logActivity('rated', item, { value: b.rating.overall });
      }
    }
    for (const k of ['comment', 'notes', 'progress', 'hours', 'completedAt', 'startedAt', 'checkpoints']) if (k in b) u[k] = b[k];
    if ('watched' in b && Array.isArray(b.watched)) {
      const before = u.watched.length;
      u.watched = [...new Set(b.watched)];
      if (item.kind==='series' && u.watch && u.watched.includes(u.watch.s+'x'+u.watch.e)) u.watch=null;
      if (u.watched.length > before) store.logActivity('episodes', item, { count: u.watched.length - before });
    }
    if ('progress' in b) store.logActivity('progress', item, { value: b.progress });
  }
  if (body.posterFile) { item.images.poster = body.posterFile; item.images.posterLocked = true; }
  item.updatedAt = now;
  return item;
}

/* ───────────── Стартовая коллекция ───────────── */
const SEED = [];
let seeding = false;
async function seed() {
  if (db().seeded || seeding) return;
  seeding = true;
  emit('seed', { state: 'start', total: SEED.length });
  let n = 0;
  for (const s of SEED) {
    try { const r = await addItem({ ...s, status: 'planned' }); if (r.item && s.hint.titleRu) { r.item.meta.titleRu = s.hint.titleRu; store.save(); emit('item', r.item); } }
    catch (e) { console.error('Не удалось добавить', s.id, e.message); }
    emit('seed', { state: 'progress', done: ++n, total: SEED.length });
  }
  db().seeded = db().items.length >= SEED.length - 1;
  store.save();
  seeding = false;
  emit('seed', { state: 'done' });
}

/* ───────────── Автообновление метаданных ───────────── */
let refreshing = false;
async function autoRefresh(force = false) {
  if (refreshing || (!db().settings.autoRefresh && !force)) return;
  refreshing = true;
  try {
    const now = Date.now();
    const stale = db().items.filter(i => {
      const age = now - new Date(i.metaUpdatedAt || 0).getTime();
      const limit = (i.meta?.upcoming || i.meta?.nextEpisode || (i.kind === 'series' && i.meta?.seriesStatus === 'Выходит')) ? 20 * 3600e3 : 3 * 86400e3;
      return force || age > limit;
    }).slice(0, force ? 999 : 12);
    for (const it of stale) { await safe(refreshItem(it)); await new Promise(r => setTimeout(r, 800)); }
    if (stale.length) emit('refreshed', { count: stale.length });
  } finally { refreshing = false; }
}

function publicState() {
  const d = db();
  return { version: VERSION, schema: d.schema, dataDir: DATA_DIR, items: d.items, settings: d.settings, activity: d.activity.slice(0, 1500), seeded: d.seeded, seeding };
}

const routes = [];
const on = (method, re, fn) => routes.push({ method, re, fn });

on('GET', /^\/api\/state$/, async () => publicState());
on('GET', /^\/api\/events$/, async (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.write('retry: 3000\n\n');
  clients.add(res);
  const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 25000);
  req.on('close', () => { clearInterval(ping); clients.delete(res); });
  return null;
});
on('POST', /^\/api\/search$/, async (req) => {
  const b = await readBody(req); const k = b.kind || 'auto';
  if (k !== 'anime') return { results: await P.search(b.q, k) };
  // Аниме: IMDb/Cinemeta (есть страницы просмотра) + AniList (полный каталог аниме); дубли по названию убираем
  const [main, al] = await Promise.all([safe(P.search(b.q, k), []), safe(A.anilistSearch(b.q), [])]);
  const nt = t => String(t || '').toLowerCase().replace(/[^a-zа-яё0-9]+/g, '');
  const seen = new Set(main.map(c => nt(c.title) + (c.year || '')));
  return { results: [...main, ...al.filter(c => !seen.has(nt(c.title) + (c.year || '')))].slice(0, 22) };
});
on('POST', /^\/api\/items$/, async (req) => {
  if(privateShelf)throw new Error('Только книги');
  const b = await readBody(req);
  const r = await addItem({ source: b.source, id: b.id, kind: b.kind, status: b.status, favorite: b.favorite, hint: b.hint || {} });
  return r;
});
on('POST', /^\/api\/items\/manual$/, async (req) => {
  const b = await readBody(req, 30 * 1024 * 1024);
  if(privateShelf&&b.kind!=='book')throw new Error('Только книги');
  const poster=(b.poster?images.saveDataUrl(b.poster):null)||(b.kind==='book'?bookCoverUrl(b.posterUrl):null);
  const now = new Date().toISOString();
  const kind = ['movie','series','game','book'].includes(b.kind) ? b.kind : 'movie';
  const item = {
    id: store.newId(kind), kind, status: b.status || 'planned', favorite: false, addedAt: now, updatedAt: now, metaUpdatedAt: now, manual: true,
    ids: {}, meta: { titleRu: b.titleRu || null, titleOrig: b.title || b.titleRu, year: +b.year || null, released: b.year ? `${b.year}-01-01` : null, genres: [], descRu: b.desc || null, ratings: {}, trailers: [], links: {}, platforms: [], episodeList: [] },
    images: { poster, backdrop: null, screens: [] },
    user: { rating: null, comment: '', notes: '', watched: [], progress: 0, hours: null, completedAt: null, startedAt: null, history: [{ at: now, type: 'added', status: b.status || 'planned' }], ratingsLog: [] },
  };
  if(kind==='book'){
  item.meta.author=String(b.author||'').trim().slice(0,160);
  item.meta.genres=typeof b.genre==='string'&&b.genre ? [b.genre.slice(0,70)] : [];
  item.meta.bookThemes=Array.isArray(b.themes)?b.themes.filter(t=>typeof t==='string').map(t=>t.slice(0,80)).slice(0,12):[];
  item.meta.bookSetting=String(b.setting||'').slice(0,160);
  item.meta.bookVoice=String(b.voice||'').slice(0,160);
  item.meta.bookPlaces=Array.isArray(b.places)?b.places.filter(t=>typeof t==='string').map(t=>t.slice(0,80)).slice(0,10):[];
  const reading=readingTarget(b.readingUrl);
  item.user.readingUrl=reading?.url||null;
  if(advancedReadingTarget(reading)){
    item.user.readingBookmark=reading.url;item.user.readingBookmarkAt=now;
    if(item.status==='planned'){item.status='progress';item.user.startedAt=now;item.user.history[0].status='progress';}
  }
  } else if(['anime','cartoon'].includes(b.animation))item.meta.animation=b.animation;
  db().items.push(item); store.logActivity('added', item); await store.saveNow(); emit('item', item);
  return { item };
});
on('PATCH', /^\/api\/items\/([\w-]+)$/, async (req, res, m) => {
  const it = findItem(m[1]); if (!it) throw Object.assign(new Error('Не найдено'), { code: 404 });
  const b = await readBody(req, 30 * 1024 * 1024);
  delete b.posterFile;if(it.kind==='book'&&bookCoverUrl(b.posterUrl)) b.posterFile=bookCoverUrl(b.posterUrl);
  if (b.posterUpload) { const p = images.saveDataUrl(b.posterUpload); if (p) b.posterFile = p; delete b.posterUpload; }
  const item=patchItem(it,b);await store.saveNow();emit('item',item);return {item};
});
on('DELETE', /^\/api\/items\/([\w-]+)$/, async (req, res, m) => {
  const d = db(); const i = d.items.findIndex(x => x.id === m[1]);
  if (i < 0) throw Object.assign(new Error('Не найдено'), { code: 404 });
  const [it] = d.items.splice(i, 1);
  d.trash = (d.trash || []).concat([{ at: new Date().toISOString(), item: it }]).slice(-50);
  store.logActivity('removed', it); store.save(); emit('removed', { id: it.id });
  return { ok: true };
});
on('POST', /^\/api\/items\/([\w-]+)\/undelete$/, async (req, res, m) => {
  const d = db(); const t = (d.trash || []).findIndex(x => x.item.id === m[1]);
  if (t < 0) throw Object.assign(new Error('Не найдено'), { code: 404 });
  const [{ item }] = d.trash.splice(t, 1); d.items.push(item); store.save(); emit('item', item);
  return { item };
});
on('POST', /^\/api\/items\/([\w-]+)\/refresh$/, async (req, res, m) => {
  const it = findItem(m[1]); if (!it) throw Object.assign(new Error('Не найдено'), { code: 404 });
  if (it.manual) return { item: it };
  return { item: await refreshItem(it) };
});
on('POST', /^\/api\/refresh-all$/, async () => { autoRefresh(true); return { ok: true }; });
on('GET', /^\/api\/recs$/, async (req) => {
  const url = new URL(req.url, 'http://x');
  const d = db();
  const sig = 'th4|' + JSON.stringify([d.settings.tasteGenres, d.settings.tasteThemes, d.settings.tasteKinds]) + '|' + (d.settings.trailerSeen || []).join(',') + '|' + d.items.map(i => i.id + i.status + (i.user?.rating?.overall ?? '') + (i.favorite ? 1 : 0)).join('|') + JSON.stringify(d.settings.recsHidden || []);
  if (!url.searchParams.get('refresh') && d.recsCache && d.recsCache.sig === sig && Date.now() - new Date(d.recsCache.at).getTime() < 12 * 3600e3) return d.recsCache;
  const r = await recs.compute(d.items.filter(it=>it.kind!=='book'), { hidden: d.settings.recsHidden || [], fresh: !!url.searchParams.get('refresh'), settings: d.settings, trailers: d.settings.trailerSeen || [] });
  d.recsCache = { ...r, sig }; store.save();
  return d.recsCache;
});
// «Оцените известное»: популярное и лучшее, чего ещё нет в коллекции
const popCache = new Map(), famousCache = new Map();
// Прогрев «Культового» в фоне, чтобы окно быстрой оценки открывалось мгновенно
if(!privateShelf)setTimeout(async () => { for (const k of ['movie', 'series', 'game']) { const l = await P.famousList(k).catch(() => []); if (l.length) famousCache.set(k, { at: Date.now(), list: l }); } }, 8000).unref?.();
on('GET', /^\/api\/popular$/, async (req) => {
  const url = new URL(req.url, 'http://x');
  const kind = ['movie', 'series', 'game', 'anime', 'cartoon'].includes(url.searchParams.get('kind')) ? url.searchParams.get('kind') : 'movie';
  const sort = ['best', 'famous'].includes(url.searchParams.get('sort')) ? url.searchParams.get('sort') : 'top';
  const page = Math.max(0, Math.min(20, +url.searchParams.get('page') || 0));
  const key = kind + sort + page;
  let list = popCache.get(key);
  if (!list || Date.now() - list.at > 6 * 3600e3) {
    let items = [];
    if(kind==='anime'&&(items=await safe(A.popularAnime(page),[])).length){ /* AniList: полный каталог аниме */ }
    else if(kind==='cartoon'||kind==='anime'){
      const {popularAnimation}=await import('../media-kind.js');
      items=await popularAnimation(P,kind,sort,page);
    } else if (sort === 'famous') {
      const all = famousCache.get(kind) && Date.now() - famousCache.get(kind).at < 24 * 3600e3 ? famousCache.get(kind).list : await P.famousList(kind).catch(() => []);
      if (all.length) famousCache.set(kind, { at: Date.now(), list: all });
      const slice = all.slice(page * 40, page * 40 + 40);
      if (kind === 'game') {
        const info = await safe(P.steamItems(slice.map(g => g.id)), {});
        items = slice.map(g => { const i = info[g.id] || {}; return { source: 'steam', id: g.id, kind, title: g.ru && /[а-яё]/i.test(g.ru) ? g.ru : (i.name || g.en || g.ru), year: g.year, poster: i.capsule1x || i.capsule || `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${g.id}/library_600x900.jpg`, rating: i.reviews?.pct != null ? `Steam ${i.reviews.pct}%` : null }; }).filter(x => x.poster);
      } else items = slice.map(g => ({ source: 'imdb', id: g.id, kind, title: g.ru || g.en, year: g.year, poster: `https://images.metahub.space/poster/medium/${g.id}/img`, rating: null }));
    } else if (kind === 'game') {
      const games = await P.steamList({ sort, start: page * 40, count: 40 });
      const info = await safe(P.steamItems(games.map(g => g.appid)), {});
      items = games.map(g => { const i = info[g.appid] || {}; return { source: 'steam', id: String(g.appid), kind: 'game', title: i.name || g.name, year: i.release ? new Date(i.release * 1000).getFullYear() : null, poster: i.capsule1x || i.capsule || null, rating: i.reviews?.pct != null ? `Steam ${i.reviews.pct}%` : null }; }).filter(x => x.poster);
    } else {
      const metas = await P.cinemetaList(kind, sort === 'best' ? 'imdbRating' : 'top', page * 50);
      items = metas.filter(m => /^tt/.test(m.imdb_id || m.id)).map(m => { const id = m.imdb_id || m.id; return { source: 'imdb', id, kind, title: m.name, year: +(String(m.releaseInfo || m.year || '').slice(0, 4)) || null, poster: m.poster ? m.poster.replace('/poster/small/', '/poster/medium/') : `https://images.metahub.space/poster/medium/${id}/img`, rating: m.imdbRating ? `IMDb ${m.imdbRating}` : null }; });
    }
    if (sort !== 'famous' && items.length) { const ru = await safe(P.ruTitles(items.map(c => ({ source: c.source, id: c.id }))), {}); for (const c of items) { const t = ru[c.source + ':' + c.id]; if (t) c.title = t; } }
    list = { at: Date.now(), items }; if (items.length) popCache.set(key, list);
  }
  const d = db(); const owned = new Set();
  for (const it of d.items) { if (it.ids?.imdb) owned.add('imdb:' + it.ids.imdb); if (it.ids?.steam) owned.add('steam:' + it.ids.steam); if (it.ids?.anilist) owned.add('anilist:' + it.ids.anilist); }
  return { items: list.items.filter(c => !owned.has(c.source + ':' + c.id)), more: list.items.length >= 20 && page < 14 };
});
on('POST', /^\/api\/trailer-seen$/, async (req) => { const b = await readBody(req); const s = db().settings; if (b?.id && db().items.some(i => i.id === b.id)) { s.trailerSeen = [...new Set([...(s.trailerSeen || []), b.id])].slice(-200); store.save(); } return { ok: true }; });
on('POST', /^\/api\/recs\/hide$/, async (req) => { const b = await readBody(req); const s = db().settings; s.recsHidden = [...new Set([...(s.recsHidden || []), b.key])]; if (db().recsCache) db().recsCache.list = db().recsCache.list.filter(c => c.source + ':' + c.id !== b.key); store.save(); return { ok: true }; });
on('PUT', /^\/api\/settings$/, async (req) => { const b = await readBody(req); delete b.lanAccess; delete b.lanToken; Object.assign(db().settings, b); store.save(); if(b.tasteDone)await store.saveNow(); return { settings: db().settings }; });
on('GET', /^\/api\/export$/, async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const d = db();
  const out = { app: 'orbita-mediateka', version: VERSION, schema: d.schema, exportedAt: new Date().toISOString(), data: { ...d, recsCache: null } };
  if (url.searchParams.get('images') === '1') {
    out.images = {};
    for (const it of d.items) for (const im of [it.images?.poster, it.images?.backdrop, ...(it.images?.screens || [])]) if (im?.file && !out.images[im.file]) out.images[im.file] = images.fileToDataUrl(im.file);
  }
  const name = `orbita-backup-${new Date().toISOString().slice(0, 10)}${out.images ? '-full' : ''}.json`;
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"` });
  res.end(JSON.stringify(out));
  return null;
});
on('POST', /^\/api\/import$/, async (req) => {
  const b = await readBody(req);
  const payload = b.payload || b;
  const data = payload.data || payload;
  if (!data || !Array.isArray(data.items)) throw Object.assign(new Error('Файл не похож на резервную копию Орбиты'), { code: 400 });
  if(privateShelf&&data.items.some(it=>it.kind!=='book'))throw new Error('Только книги');
  store.snapshot('before-import');
  if (payload.images) for (const [file, url] of Object.entries(payload.images)) { if (url && /^[\w]+\.(jpg|png|webp|gif)$/.test(file)) { const r = images.saveDataUrl(url); if (r && r.file !== file) { /* имя по хешу содержимого */ for (const it of data.items) for (const k of ['poster', 'backdrop']) if (it.images?.[k]?.file === file) it.images[k].file = r.file; } } }
  let added = 0, updated = 0;
  if (b.mode === 'replace') { await store.replace(data); added = data.items.length; }
  else {
    const d = db();
    for (const it of data.items) {
      const ex = d.items.find(x => x.id === it.id) || findDuplicate(it.ids || {});
      if (!ex) { d.items.push(it); added++; }
      else if (new Date(it.updatedAt || 0) > new Date(ex.updatedAt || 0)) { Object.assign(ex, { ...it, id: ex.id }); updated++; }
    }
    d.activity = [...(data.activity || []), ...d.activity].sort((a, b) => b.at.localeCompare(a.at)).filter((a, i, arr) => i === 0 || a.at + a.type + a.id !== arr[i - 1].at + arr[i - 1].type + arr[i - 1].id).slice(0, 3000);
    store.save();
  }
  emit('reload', {});
  // Догружаем недостающие изображения
  setTimeout(() => { for (const it of db().items) if (!it.images?.poster?.file || !fs.existsSync(path.join(images.dir(), it.images.poster.file))) safe(refreshItem(it)); }, 500);
  return { ok: true, added, updated };
});
on('GET', /^\/api\/backups$/, async () => ({ backups: store.listBackups(), dir: path.join(DATA_DIR, 'backups') }));
on('POST', /^\/api\/backups\/restore$/, async (req) => { const b = await readBody(req); const d = store.readBackup(b.name); if (!d) throw new Error('Нет такой копии'); store.snapshot('before-restore'); store.replace(d); emit('reload', {}); return { ok: true }; });
on('POST', /^\/api\/backups\/create$/, async () => ({ name: store.snapshot('manual') }));
on('GET', /^\/api\/debug\/hltb$/, async (req) => ({ r: await P.hltb(new URL(req.url, 'http://x').searchParams.get('q')), info: P.hltbState?.() }));
on('GET', /^\/api\/debug\/themes$/, async () => { const m = await recs.libraryThemes(db().items); return db().items.map(i => ({ t: i.meta?.titleRu || i.meta?.titleOrig, th: m.get(i.id)?.themes })); });
const PERF = [];
on('POST', /^\/api\/debug\/perf$/, async (req) => { const b = await readBody(req); for (const f of b?.frames || []) PERF.push({ ...f, ua: b.ua, vw: b.vw, dpr: b.dpr }); PERF.splice(0, Math.max(0, PERF.length - 400)); return { ok: true }; });
on('GET', /^\/api\/debug\/perf$/, async () => ({ n: PERF.length, frames: PERF.slice(-150) }));
on('GET', /^\/api\/debug\/errors$/, async () => ({ errors: require('./lib/net').errors }));

// Веб: события в странице, экспорт — объектом
routes.unshift({ method: 'GET', re: /^\/api\/export$/, fn: async () => { const d = db(); return { app: 'orbita-mediateka', version: VERSION, schema: d.schema, exportedAt: new Date().toISOString(), data: { ...d, recsCache: null } }; } });
routes.unshift({ method: 'GET', re: /^\/api\/lan$/, fn: async () => null });
routes.unshift({ method: 'GET', re: /^\/api\/debug\/errors$/, fn: async () => ({ errors: require('./net').errors }) });
async function handle(method, url, reqBody) {
  const u = new URL(url, 'http://x');
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = r.re.exec(decodeURIComponent(u.pathname));
    if (!m) continue;
    return r.fn({ url: u.pathname + u.search, body: reqBody, headers: {} }, null, m);
  }
  throw Object.assign(new Error('not found'), { code: 404 });
}
async function start() {
  await store.init();
  globalThis.__orbitaSettings = () => db().settings;
  setTimeout(() => autoRefresh(), 60 * 1000);
  setInterval(() => autoRefresh(), 6 * 3600e3);
}
module.exports = { handle, start, seed, db };

};
export default __req('server');
