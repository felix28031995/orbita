// Прокси для веб-версии Орбиты: источники, которые не пускают запросы из браузера (Steam, HowLongToBeat, RAWG, КП).
// Только разрешённые сайты, только https. Ответ кешируется на CDN Vercel.
const ALLOW = /^(store\.steampowered\.com|api\.steampowered\.com|steamcommunity\.com|howlongtobeat\.com|api\.rawg\.io|kinopoiskapiunofficial\.tech)$/;
const PASS = ['content-type', 'accept', 'x-api-key', 'referer'];
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  let u;
  try { u = new URL(String(req.query?.url || new URL(req.url, 'http://x').searchParams.get('url') || '')); } catch { res.statusCode = 400; return res.end('bad url'); }
  if (u.protocol !== 'https:' || !ALLOW.test(u.hostname)) { res.statusCode = 403; return res.end('host not allowed'); }
  const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8' };
  for (const h of PASS) if (req.headers[h]) headers[h] = req.headers[h];
  let body;
  if (req.method === 'POST') body = typeof req.body === 'string' ? req.body : req.body ? JSON.stringify(req.body) : undefined;
  try {
    const r = await fetch(u, { method: req.method, headers, body, redirect: 'follow' });
    const buf = Buffer.from(await r.arrayBuffer());
    res.statusCode = r.status;
    res.setHeader('Content-Type', r.headers.get('content-type') || 'application/octet-stream');
    if (req.method === 'GET' && r.ok) res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400');
    res.end(buf);
  } catch (e) { res.statusCode = 502; res.end('upstream error: ' + e.message); }
};
