import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { randomInt, timingSafeEqual } from 'node:crypto';
import { CATEGORIES } from '../shared/categories.ts';
import type { Status } from '../shared/types.ts';
import { Store } from './db.ts';
import { readCatalog, sync } from './feeds.ts';
import { parseCaptions, SubtitleTool, toFormat, langName } from './subtitles.ts';
import { lanAddress, notify, openWindow, setAutostart } from './system.ts';
import { failed, install, latest, newer, type Release } from './update.ts';

declare const __VERSION__: string;
export const PORT = Number(process.env.ELDAHEEH_PORT ?? 4747);
export const TV_PORT = PORT + 1;
export const ORIGIN = `http://localhost:${PORT}`;
export const VERSION: string = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev';

class HttpError extends Error { constructor(public code: number, msg: string) { super(msg); } }
const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

const CSP = "default-src 'self'; script-src 'self' https://www.youtube.com; frame-src https://www.youtube.com; img-src 'self' https://i.ytimg.com data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

export function createApp(opts: { dir: string; webRoot: string; catalogFile: string; node: string; script: string }) {
  const store = new Store(path.join(opts.dir, 'eldaheeh.db'));
  const tool = new SubtitleTool(opts.dir);
  const clients = new Set<http.ServerResponse>();
  let installing = false;
  let queue: string[] = [];
  let queueError = '';
  let working = false;
  let tvServer: http.Server | null = null;
  let release: Release | null = null;
  let updating = false;
  let updateError = '';

  const bundled = fs.readFileSync(opts.catalogFile, 'utf8');
  const stamp = String(bundled.length) + VERSION;
  if (store.kv('bundled') !== stamp) { store.upsert(readCatalog(JSON.parse(bundled)), false); store.setKv('bundled', stamp); }

  const emit = (type: string, data: unknown = {}) => {
    for (const c of clients) c.write(`data: ${JSON.stringify({ type, data })}\n\n`);
  };

  function status(): Status {
    return {
      version: VERSION, lastSync: Number(store.kv('lastSync') ?? 0), syncError: store.kv('syncError') ?? '',
      transcriptTool: installing ? 'installing' : tool.find() ? 'ready' : 'missing',
      transcriptCount: store.transcriptCount(), queue: queue.length + +working, queueError,
      tv: tvServer ? { url: `${lanAddress()}:${TV_PORT}`, code: tvCode() } : null,
      mcp: { command: opts.node, args: [opts.script, 'mcp'] },
      update: release && { version: release.version, state: updating ? 'installing' : canInstall(release) ? 'ready' : 'manual', error: updateError },
    };
  }

  // نسخة تحتاج Node أحدث، أو جربناها وما اشتغلت: تتحمّل كاملة من صفحة الإصدار
  const canInstall = (r: Release) => r.node <= Number(process.versions.node.split('.')[0]) && !failed(opts.dir, r.version);

  async function checkUpdate() {
    const r = await latest();
    release = r && newer(r.version, VERSION) ? r : null;
    if (release && store.kv('updateSeen') !== release.version) {
      store.setKv('updateSeen', release.version);
      if (store.settings().notifications) notify('نزلت نسخة جديدة من تطبيق الدحيح', `نسخة ${release.version}. افتح التطبيق واضغط «حدّث الآن».`);
    }
    emit('status');
  }

  async function applyUpdate() {
    if (!release || updating) return;
    if (!canInstall(release)) throw new HttpError(409, 'هذه النسخة تتحمّل كاملة من صفحة الإصدار.');
    updating = true; updateError = ''; emit('status');
    try { await install(opts.dir, release); } catch (e) {
      updating = false; updateError = e instanceof TypeError ? 'انقطع الاتصال أثناء التحميل. جرّب مرة ثانية.' : (e as Error).message;
      emit('status');
      throw new HttpError(502, updateError);
    }
    // النسخة الجديدة توقف هذه وتاخذ مكانها
    spawn(opts.node, [opts.script, '--background'], { detached: true, stdio: 'ignore' }).unref();
    const until = Date.now() + 30000, target = release.version;
    const watch = setInterval(() => {
      if (!failed(opts.dir, target) && Date.now() < until) return;
      clearInterval(watch); updating = false; updateError = 'ما اشتغلت النسخة الجديدة، فبقينا على الحالية.'; emit('status');
    }, 500).unref();
  }

  async function runSync() {
    const added = (await sync(store)).filter(e => e.kind === 'episode');
    if (added.length && store.settings().notifications) {
      if (added.length <= 3) for (const e of added) notify('حلقة جديدة من الدحيح', e.title);
      else notify('حلقات جديدة من الدحيح', `نزلت ${added.length} حلقات من آخر مرة فتحت فيها التطبيق.`);
    }
    emit('synced', { added: added.length });
    return added.length;
  }

  async function fetchTranscript(id: string) {
    const saved = store.segments(id);
    if (saved) return saved;
    const tracks = await tool.tracks(id);
    const pick = tracks.find(t => !t.auto && t.lang.startsWith('ar')) ?? tracks.find(t => t.auto && t.lang.startsWith('ar')) ?? tracks[0];
    if (!pick) throw new HttpError(404, 'لا توجد ترجمة لهذه الحلقة على يوتيوب.');
    store.saveSubtitles(id, pick.lang, pick.auto, await tool.download(id, pick.lang, pick.auto));
    emit('episode', { id });
    return store.segments(id)!;
  }

  async function drain() {
    if (working) return;
    working = true;
    let fails = 0;
    while (queue.length) {
      const id = queue.shift()!;
      try { await fetchTranscript(id); fails = 0; } catch (e) {
        queueError = (e as Error).message;
        if (++fails >= 4 || /مؤقتاً|تسجيل دخول|غير مثبتة/.test(queueError)) queue = [];
      }
      emit('status');
      // مهلة بين الطلبات عشان ما نضغط على يوتيوب
      if (queue.length) await new Promise(r => setTimeout(r, 6000 + Math.random() * 4000));
    }
    working = false;
    emit('status');
  }

  const tvCode = () => {
    let c = store.kv('tvCode');
    if (!c) { c = Array.from({ length: 8 }, () => randomInt(10)).join(''); store.setKv('tvCode', c); }
    return c;
  };

  function applyTv(on: boolean) {
    if (!on) { tvServer?.close(); tvServer = null; return; }
    if (tvServer) return;
    const fails = new Map<string, { n: number; until: number }>();
    tvServer = http.createServer(async (req, res) => {
      const ip = req.socket.remoteAddress ?? '';
      const f = fails.get(ip);
      if (f && f.until > Date.now()) return json(res, 429, { error: 'محاولات كثيرة. انتظر دقيقة.' });
      const given = Buffer.from(String(req.headers.authorization ?? '').replace(/^Bearer /, ''));
      const want = Buffer.from(tvCode());
      if (given.length !== want.length || !timingSafeEqual(given, want)) {
        const n = (f?.n ?? 0) + 1;
        fails.set(ip, { n: n % 5, until: n >= 5 ? Date.now() + 60000 : 0 });
        return json(res, 401, { error: 'رمز الربط غير صحيح.' });
      }
      fails.delete(ip);
      try {
        if (req.url === '/tv/library' && req.method === 'GET')
          return json(res, 200, { categories: CATEGORIES, episodes: store.episodes(), state: store.export().state });
        if (req.url === '/tv/state' && req.method === 'POST') {
          const b = await body(req);
          store.mergeState(Array.isArray(b.state) ? b.state : []);
          emit('synced', { added: 0 });
          return json(res, 200, { state: store.export().state });
        }
        json(res, 404, { error: 'غير موجود' });
      } catch (e) { json(res, 400, { error: (e as Error).message }); }
    });
    tvServer.on('error', () => { tvServer = null; emit('status'); });
    tvServer.listen(TV_PORT, '0.0.0.0', () => emit('status'));
  }

  function openEpisode(id: string, at: number) {
    if (!store.episode(id)) throw new HttpError(404, 'الحلقة غير موجودة في المكتبة.');
    if (clients.size) { emit('open', { id, at }); return 'focused'; }
    openWindow(`${ORIGIN}/#/watch/${id}?t=${Math.floor(at)}`);
    return 'launched';
  }

  async function api(req: http.IncomingMessage, res: http.ServerResponse, url: URL) {
    const m = req.method ?? 'GET';
    const p = url.pathname.slice(5).split('/').map(decodeURIComponent);
    const known = (id: string) => store.episode(id) ?? (() => { throw new HttpError(404, 'الحلقة غير موجودة في المكتبة.'); })();
    const route = `${m} ${p[0]}${p.length > 2 ? '/:id/' + p[2] : p.length > 1 ? '/:id' : ''}`;
    switch (route) {
      case 'GET ping': return json(res, 200, { app: 'eldaheeh', version: VERSION });
      case 'GET events':
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write(': ok\n\n'); clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      case 'GET episodes': return json(res, 200, store.episodes());
      case 'GET episodes/:id': return json(res, 200, known(p[1]));
      case 'PATCH episodes/:id': {
        known(p[1]);
        const b = await body(req);
        if (b.category !== undefined && !CATEGORIES.some(c => c.id === b.category)) throw new HttpError(400, 'تصنيف غير معروف.');
        store.patch(p[1], b);
        const e = known(p[1]);
        if (!('position' in b)) emit('episode', { id: p[1] });
        return json(res, 200, e);
      }
      case 'GET episodes/:id/notes': return json(res, 200, store.notes(p[1]));
      case 'POST episodes/:id/notes': {
        known(p[1]);
        const b = await body(req);
        const text = String(b.text ?? '').trim();
        if (!text) throw new HttpError(400, 'اكتب نص الملاحظة أولاً.');
        const n = store.addNote(p[1], text.slice(0, 5000), typeof b.at === 'number' && b.at >= 0 ? b.at : null);
        emit('episode', { id: p[1] });
        return json(res, 201, n);
      }
      case 'GET notes': return json(res, 200, store.notes());
      case 'DELETE notes/:id': store.deleteNote(Number(p[1])); return json(res, 200, {});
      case 'GET search': return json(res, 200, store.searchSpeech(url.searchParams.get('q') ?? '', 60, url.searchParams.get('id') ?? undefined));
      case 'GET episodes/:id/transcript': known(p[1]); return json(res, 200, store.segments(p[1], url.searchParams.get('lang') ?? undefined));
      case 'POST episodes/:id/transcript': known(p[1]); return json(res, 200, await fetchTranscript(p[1]));
      case 'GET episodes/:id/subtitles': {
        known(p[1]);
        const saved = store.savedSubtitles(p[1]);
        let tracks = saved.map(s => ({ ...s, name: langName(s.lang), saved: true }));
        if (url.searchParams.has('remote')) {
          const remote = await tool.tracks(p[1]);
          tracks = [...tracks, ...remote.filter(r => !saved.some(s => s.lang === r.lang))];
        }
        return json(res, 200, tracks);
      }
      case 'POST episodes/:id/subtitles': {
        known(p[1]);
        const b = await body(req);
        const lang = String(b.lang ?? '');
        if (!/^[\w-]{2,24}$/.test(lang)) throw new HttpError(400, 'لغة غير صالحة.');
        const segs = typeof b.file === 'string' ? parseCaptions(b.file) : await tool.download(p[1], lang, !!b.auto);
        if (!segs.length) throw new HttpError(400, 'لم أجد نصاً في الملف. المقبول ملفات SRT أو VTT.');
        store.saveSubtitles(p[1], lang, !!b.auto, segs);
        emit('episode', { id: p[1] });
        return json(res, 200, { lang, count: segs.length });
      }
      case 'GET episodes/:id/file': {
        const e = known(p[1]);
        const fmt = (['srt', 'vtt', 'txt'] as const).find(f => f === url.searchParams.get('format')) ?? 'srt';
        const s = store.segments(p[1], url.searchParams.get('lang') ?? undefined);
        if (!s) throw new HttpError(404, 'حمّل الترجمة أولاً.');
        const name = `${e.title.replace(/[^\p{L}\p{N} ]+/gu, ' ').trim()}.${s.lang}.${fmt}`;
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` });
        return void res.end(toFormat(s.segments, fmt));
      }
      case 'POST transcripts': {
        if (!tool.find()) throw new HttpError(400, 'أداة الترجمة غير مثبتة. ثبّتها من الإعدادات.');
        const b = await body(req);
        const want = Array.isArray(b.ids) ? new Set(b.ids) : null;
        queue = b.stop ? [] : store.episodes().filter(e => e.kind === 'episode' && !e.hasTranscript && (!want || want.has(e.id))).map(e => e.id);
        queueError = '';
        void drain();
        return json(res, 200, status());
      }
      case 'POST tool': {
        if (!installing && !tool.find()) {
          installing = true; emit('status');
          try { await tool.install(); } finally { installing = false; emit('status'); }
        }
        return json(res, 200, status());
      }
      case 'POST sync': return json(res, 200, { added: await runSync(), error: store.kv('syncError') });
      case 'POST update':
        if ((await body(req)).check) await checkUpdate().catch(() => { throw new HttpError(502, 'ما قدرنا نتحقق من التحديثات. تأكد من الإنترنت.'); });
        else await applyUpdate();
        return json(res, 200, status());
      case 'GET journey': return json(res, 200, store.journey());
      case 'GET status': return json(res, 200, status());
      case 'GET settings': return json(res, 200, store.settings());
      case 'PATCH settings': {
        const before = store.settings();
        const next = store.saveSettings(await body(req));
        if (next.autostart !== before.autostart) setAutostart(next.autostart, opts.node, opts.script);
        if (next.tvSharing !== before.tvSharing) applyTv(next.tvSharing);
        return json(res, 200, next);
      }
      case 'GET export':
        res.writeHead(200, { 'content-type': 'application/json', 'content-disposition': `attachment; filename="eldaheeh-backup.json"` });
        return void res.end(JSON.stringify(store.export(), null, 1));
      case 'POST import': store.import(await body(req)); emit('synced', { added: 0 }); return json(res, 200, {});
      case 'POST open': {
        const b = await body(req);
        return json(res, 200, { result: openEpisode(String(b.id), Math.max(0, Number(b.at) || 0)) });
      }
      case 'POST quit': json(res, 200, {}); return void setTimeout(() => process.emit('SIGTERM'), 100);
      case 'POST window': openWindow(ORIGIN); return json(res, 200, {});
      default: throw new HttpError(404, 'غير موجود');
    }
  }

  const hosts = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
  const server = http.createServer(async (req, res) => {
    // يمنع أي موقع آخر من الوصول للمكتبة: نتحقق من المضيف، وكل تعديل يحتاج ترويسة خاصة
    if (!hosts.has(req.headers.host ?? '')) return json(res, 403, { error: 'مرفوض' });
    const url = new URL(req.url ?? '/', ORIGIN);
    try {
      if (url.pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.headers['x-eldaheeh'] !== '1') throw new HttpError(403, 'مرفوض');
        return await api(req, res, url);
      }
      const rel = path.normalize(decodeURIComponent(url.pathname)).replace(/^[/\\]+/, '') || 'index.html';
      const file = path.join(opts.webRoot, rel);
      if (!file.startsWith(opts.webRoot + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) throw new HttpError(404, 'غير موجود');
      res.writeHead(200, {
        'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', 'content-security-policy': CSP,
        'referrer-policy': 'strict-origin-when-cross-origin', 'x-content-type-options': 'nosniff',
        'cache-control': rel.startsWith('assets/') ? 'max-age=31536000, immutable' : 'no-cache',
      });
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      if (!res.headersSent) json(res, e instanceof HttpError ? e.code : 500, { error: (e as Error).message });
      else res.end();
    }
  });

  return {
    store, server, runSync,
    async listen() {
      await new Promise<void>((ok, no) => server.once('error', no).listen(PORT, '127.0.0.1', ok));
      if (store.settings().tvSharing) applyTv(true);
      if (!process.env.ELDAHEEH_OFFLINE) {
        void runSync();
        setInterval(() => void runSync(), 30 * 60e3).unref();
        const check = () => void checkUpdate().catch(() => { /* نجرب المرة الجاية */ });
        check();
        setInterval(check, 6 * 3600e3).unref();
      }
      setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 25000).unref();
    },
    close() { tvServer?.close(); for (const c of clients) c.end(); server.close(); store.db.close(); },
  };
}

function json(res: http.ServerResponse, code: number, data: unknown) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
}
async function body(req: http.IncomingMessage): Promise<any> {
  const parts: Buffer[] = [];
  let n = 0;
  for await (const c of req) { n += c.length; if (n > 20e6) throw new HttpError(413, 'الملف كبير جداً.'); parts.push(c); }
  if (!n) return {};
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { throw new HttpError(400, 'بيانات غير صالحة.'); }
}
