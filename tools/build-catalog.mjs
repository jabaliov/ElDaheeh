// يبني data/catalog.json من قوائم التشغيل العامة. يشتغل يدوياً من GitHub Actions أو: node tools/build-catalog.mjs
// الملف الناتج فيه بيانات وصفية فقط: المعرّف والعنوان والمدة والتاريخ والتصنيف.
import fs from 'node:fs';
import { cleanTitle, FEEDS } from '../src/server/feeds.ts';
import { guessCategory } from '../src/shared/categories.ts';

const context = { client: { clientName: 'WEB', clientVersion: '2.20261222.00.00', hl: 'en', gl: 'US' } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function post(endpoint, body) {
  const r = await fetch(`https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ context, ...body }),
  });
  if (!r.ok) throw new Error(`${endpoint}: HTTP ${r.status}`);
  return r.json();
}
const walk = (n, f) => { if (n && typeof n === 'object') for (const k in n) { f(k, n[k]); walk(n[k], f); } };
const seconds = s => (s ? s.split(':').reduce((a, b) => a * 60 + Number(b), 0) : 0);

function ago(text) {
  const m = text.match(/(\d+)\s+(second|minute|hour|day|week|month|year)/);
  if (!m) return '';
  const days = { second: 0, minute: 0, hour: 0, day: 1, week: 7, month: 30.4, year: 365.25 }[m[2]] * Number(m[1]);
  return new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
}

async function playlist(id) {
  const items = [];
  let page = await post('browse', { browseId: `VL${id}` });
  for (let i = 0; i < 80; i++) {
    let token = null, count = 0;
    walk(page, (k, v) => {
      if (k === 'lockupViewModel' && v.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO') {
        count++;
        const meta = v.metadata?.lockupMetadataViewModel;
        items.push({
          id: v.contentId, title: meta?.title?.content ?? '',
          seconds: seconds(JSON.stringify(v.contentImage).match(/"text":"([\d:]+)"/)?.[1]),
          published: ago(JSON.stringify(meta?.metadata ?? '')),
        });
      }
      if (k === 'continuationItemViewModel') walk(v, (a, b) => { if (a === 'continuationCommand' && b?.token) token ??= b.token; });
    });
    if (!token || !count) break;
    await sleep(500);
    page = await post('browse', { continuation: token });
  }
  return items;
}

async function exactDate(id) {
  const s = JSON.stringify(await post('next', { videoId: id }));
  for (const m of s.matchAll(/"(?:dateText|publishDate)":\{"simpleText":"([^"]+)"/g)) {
    const d = new Date(m[1].replace(/^(Premiered|Streamed live on|Published on)\s*/, '') + ' UTC');
    if (!Number.isNaN(+d)) return d.toISOString().slice(0, 10);
  }
  return '';
}

const file = new URL('../data/catalog.json', import.meta.url);
const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).episodes : [];
const known = new Map(old.map(e => [e.id, e]));
const episodes = [];
for (const f of FEEDS) {
  const list = (await playlist(f.playlist)).filter(x => !f.only || f.only.test(x.title));
  console.log(f.source, list.length);
  for (const x of list) {
    const prev = known.get(x.id);
    const title = cleanTitle(x.title);
    const kind = x.seconds >= (f.source === 'nma' ? 240 : 180) || (f.source === 'kibreet' && x.seconds > 0) ? 'episode' : 'short';
    episodes.push({ id: x.id, title, source: f.source, seconds: x.seconds, published: prev?.exact ? prev.published : x.published,
      exact: prev?.exact ?? false, kind, category: prev?.category ?? guessCategory(title) });
  }
}
if (episodes.length < old.length * 0.9) throw new Error(`عدد الحلقات نزل من ${old.length} إلى ${episodes.length}. لم أحفظ شيئاً.`);

const todo = episodes.filter(e => e.kind === 'episode' && !e.exact);
let misses = 0;
await Promise.all([0, 1, 2].map(async () => {
  for (let e; misses < 25 && (e = todo.shift());) {
    try { const d = await exactDate(e.id); if (d) { e.published = d; e.exact = true; } else misses++; } catch { misses++; }
    await sleep(300);
  }
}));
console.log('exact dates:', episodes.filter(e => e.exact).length, 'misses:', misses);
fs.writeFileSync(file, `{"updated":"${new Date().toISOString().slice(0, 10)}","episodes":[\n${episodes.map(e => JSON.stringify(e)).join(',\n')}\n]}\n`);
