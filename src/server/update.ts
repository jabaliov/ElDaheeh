import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

/** ملف صغير مع كل إصدار يقول وش آخر نسخة وبصمة ملفاتها. ينرفع آخر شي، بعد ما تكتمل الملفات. */
const FEED = process.env.ELDAHEEH_UPDATE_FEED ?? 'https://github.com/jabaliov/ElDaheeh/releases/latest/download/latest.json';
const MAX = 40e6;

export interface Release { version: string; node: number; app: { url: string; size: number; sha256: string } }

const nums = (v: string) => /^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : null;
/** هل a أحدث من b؟ أي رقم غير مفهوم، مثل dev، ما نعتبره أحدث ولا أقدم */
export function newer(a: string, b: string): boolean {
  const x = nums(a), y = nums(b);
  if (!x || !y) return false;
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
}

export function readRelease(j: any, feed = FEED): Release | null {
  const a = j?.app;
  if (!nums(String(j?.version)) || !/^[\w.-]+$/.test(a?.file ?? '') || !/^[0-9a-f]{64}$/.test(a?.sha256 ?? '') || !(a.size > 0 && a.size < MAX)) return null;
  // ملفات الإصدار نفسه، مو latest: عشان ما يتبدل الملف بين الفحص والتحميل
  const base = feed.replace(/latest\/download\/[^/]*$/, `download/v${j.version}/`).replace(/[^/]*$/, '');
  return { version: j.version, node: Number(j.node) || 0, app: { url: base + a.file, size: a.size, sha256: a.sha256 } };
}

export async function latest(): Promise<Release | null> {
  const r = await fetch(FEED, { signal: AbortSignal.timeout(15000), cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return readRelease(await r.json());
}

const root = (dir: string) => path.join(dir, 'app');
const marker = (dir: string) => path.join(root(dir), 'current.json');
interface Marker { version: string; tries: number }
const readMarker = (dir: string): Marker | null => { try { const m = JSON.parse(fs.readFileSync(marker(dir), 'utf8')); return nums(m.version) ? { version: m.version, tries: Number(m.tries) || 0 } : null; } catch { return null; } };
const writeMarker = (dir: string, m: Marker) => { fs.writeFileSync(`${marker(dir)}.tmp`, JSON.stringify(m)); fs.renameSync(`${marker(dir)}.tmp`, marker(dir)); };

/** ينزّل النسخة، ويتأكد من بصمتها، ويحطها في مجلد البيانات. التطبيق الأصلي ما ينلمس. */
export async function install(dir: string, rel: Release) {
  const r = await fetch(rel.app.url, { signal: AbortSignal.timeout(300000) });
  if (!r.ok) throw new Error('ما قدرنا ننزّل التحديث. جرّب بعد شوي.');
  const data = Buffer.from(await r.arrayBuffer());
  if (data.length !== rel.app.size || createHash('sha256').update(data).digest('hex') !== rel.app.sha256) throw new Error('ملف التحديث ما طابق بصمته، فما ثبّتناه. جرّب مرة ثانية.');
  unpack(dir, rel.version, data);
}

export function unpack(dir: string, version: string, data: Buffer) {
  const files = JSON.parse(gunzipSync(data, { maxOutputLength: MAX * 3 }).toString('utf8')).files as Record<string, string>;
  for (const need of ['eldaheeh.mjs', 'catalog.json', 'web/index.html']) if (!files[need]) throw new Error('ملف التحديث ناقص.');
  const to = path.join(root(dir), version), tmp = `${to}.tmp`;
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const [name, b64] of Object.entries(files)) {
    const f = path.join(tmp, name);
    if (!f.startsWith(tmp + path.sep) || name.includes('\\')) throw new Error('ملف التحديث فيه مسار غير مقبول.');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, Buffer.from(b64, 'base64'));
  }
  fs.rmSync(to, { recursive: true, force: true });
  fs.renameSync(tmp, to);
  writeMarker(dir, { version, tries: 0 });
}

/** النسخة المحدّثة إذا كانت أحدث من الأصلية. اللي تفشل مرتين نتركها ونرجع للأصلية. */
export function active(dir: string, own: string): { version: string; script: string } | null {
  const m = readMarker(dir);
  if (!m || !newer(m.version, own) || m.tries >= 2) return null;
  const script = path.join(root(dir), m.version, 'eldaheeh.mjs');
  return fs.existsSync(script) ? { version: m.version, script } : null;
}
export function starting(dir: string) { const m = readMarker(dir); if (m) writeMarker(dir, { ...m, tries: m.tries + 1 }); }
/** اشتغلت بسلام: نصفّر العداد ونمسح النسخ القديمة */
export function started(dir: string, version: string) {
  const m = readMarker(dir);
  if (m?.version === version) writeMarker(dir, { version, tries: 0 });
  for (const f of fs.existsSync(root(dir)) ? fs.readdirSync(root(dir)) : [])
    if (f !== 'current.json' && f !== m?.version && f !== version) fs.rmSync(path.join(root(dir), f), { recursive: true, force: true });
}
export const failed = (dir: string, version: string) => { const m = readMarker(dir); return m?.version === version && m.tries >= 2; };
