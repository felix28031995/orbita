import {privateShelf} from '../sections.js';
// Веб-версия Орбиты: запускает «сервер» прямо в браузере и подменяет /api/* на локальные вызовы.
// Коллекция хранится в IndexedDB этого браузера (на айфоне друга — у него на телефоне).
window.ORBITA_WEB = true;

// IndexedDB: простое хранилище ключ → значение
const idb = (() => {
  let dbp = null;
  const open = () => dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(privateShelf?'orbita-books':'orbita',1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction('kv', mode); const st = t.objectStore('kv'); const q = fn(st); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); };
  return {
    get: k => tx('readonly', s => s.get(k)),
    set: (k, v) => tx('readwrite', s => s.put(v, k)),
    del: k => tx('readwrite', s => s.delete(k)),
    keys: () => tx('readonly', s => s.getAllKeys()),
  };
})();
globalThis.__orbitaIDB = idb;
// Просим браузер не удалять данные при нехватке места (Safari иначе может чистить через 7 дней без визитов)
try { navigator.storage?.persist?.(); } catch {}

// События «сервера» → страница (вместо EventSource /api/events)
const listeners = new Set();
globalThis.__orbitaEmit = (type, data) => { for (const l of listeners) l(type, data); };
const NativeES = window.EventSource;
class LocalEvents extends EventTarget {
  constructor(url) {
    if (!String(url).includes('/api/events')) return new NativeES(url);
    super(); this.readyState = 1;
    const fn = (type, data) => this.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data) }));
    listeners.add(fn); this.close = () => listeners.delete(fn);
    setTimeout(() => this.onopen?.(new Event('open')), 0);
  }
}
window.EventSource = LocalEvents;

const { default: server } = await import('./backend.js');

// fetch('/api/…') обрабатываем на месте
const nativeFetch = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input?.url || '';
  const path = url.startsWith('/api/') ? url : (() => { try { const u = new URL(url, location.href); return u.origin === location.origin && u.pathname.includes('/api/') ? u.pathname.slice(u.pathname.indexOf('/api/')) + u.search : null; } catch { return null; } })();
  if (!path) return nativeFetch(input, init);
  const method = (init.method || 'GET').toUpperCase();
  let body = init.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch {} }
  try {
    const out = await server.handle(method, path, body);
    return new Response(JSON.stringify(out ?? {}), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message || String(e) }), { status: e.code || 500, headers: { 'Content-Type': 'application/json' } });
  }
};

// Ссылки «Экспорт» скачивают файл, собранный в браузере
document.addEventListener('click', async e => {
  const a = e.target.closest?.('a[href*="/api/export"]');
  if (!a) return;
  e.preventDefault();
  const data = await server.handle('GET', '/api/export', null);
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = `orbita-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link); link.click(); setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 2000);
}, true);

await server.start();
document.body.classList.add('web');
await import('../app.js');

// Айфон: подсказка добавить Орбиту на экран «Домой» — так она открывается без панелей Safari и данные не стираются
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
if (ios && !standalone && !localStorage.getItem('orbita.a2hs')) setTimeout(() => {
  const el = document.createElement('div'); el.id = 'a2hs';
  el.innerHTML = '<p><b>Установите Орбиту как приложение.</b> Нажмите «Поделиться» внизу Safari, затем «На экран „Домой“».</p><button type="button" aria-label="Закрыть">✕</button>';
  el.querySelector('button').onclick = () => { localStorage.setItem('orbita.a2hs', '1'); el.remove(); };
  document.body.append(el);
  // Не загораживаем кнопки надолго: подсказка сама уходит через 12 секунд и вернётся при следующем запуске.
  setTimeout(() => el.remove(), 12000);
}, 2500);
