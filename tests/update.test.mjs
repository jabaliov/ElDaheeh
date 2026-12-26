import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { newer, readRelease, unpack } from '../src/server/update.ts';

const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const wait = ms => new Promise(r => setTimeout(r, ms));

test('مقارنة النسخ', () => {
  assert.deepEqual([newer('1.10.0', '1.9.9'), newer('1.2.0', '1.2.0'), newer('1.2.0', '1.3.0'), newer('dev', '1.0.0'), newer('2.0.0', 'dev')], [true, false, false, false, false]);
});
test('بيان الإصدار: يرفض أسماء ملفات تطلع من مكانها', () => {
  const ok = { version: '1.3.0', node: 24, app: { file: 'a.gz', size: 5, sha256: 'a'.repeat(64) } };
  assert.equal(readRelease(ok, 'https://github.com/x/y/releases/latest/download/latest.json').app.url, 'https://github.com/x/y/releases/download/v1.3.0/a.gz');
  assert.equal(readRelease({ ...ok, app: { ...ok.app, file: '../a' } }), null);
  assert.equal(readRelease({ ...ok, version: '1.3' }), null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eldaheeh-up-'));
  const files = { 'eldaheeh.mjs': 'YQ==', 'catalog.json': 'YQ==', 'web/index.html': 'YQ==', '../../out': 'YQ==' };
  assert.throws(() => unpack(dir, '1.3.0', gzipSync(JSON.stringify({ files }))), /مسار/);
});

/** يشغّل التطبيق المبني، ويقدّم له تحديثاً من خادم محلي */
async function scenario(port, change, check) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eldaheeh-e2e-'));
  execFileSync(process.execPath, ['tools/release-feed.mjs']);
  const src = JSON.parse(gunzipSync(fs.readFileSync(`release/ElDaheeh-${version}-update.gz`)));
  src.files['eldaheeh.mjs'] = Buffer.from(change(Buffer.from(src.files['eldaheeh.mjs'], 'base64').toString().replace(`"${version}"`, '"9.9.9"'))).toString('base64');
  const gz = gzipSync(JSON.stringify(src));
  let sha256 = createHash('sha256').update(gz).digest('hex');
  const web = http.createServer((q, r) => q.url === '/latest.json' ? r.end(JSON.stringify({ version: '9.9.9', node: 1, app: { file: 'u.gz', size: gz.length, sha256 } })) : r.end(gz));
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const env = { ...process.env, ELDAHEEH_DATA: dir, ELDAHEEH_PORT: String(port), ELDAHEEH_QUIET: '1', ELDAHEEH_OFFLINE: '1', ELDAHEEH_UPDATE_FEED: `http://127.0.0.1:${web.address().port}/latest.json` };
  const api = (m, p, b) => fetch(`http://localhost:${port}/api/${p}`, { method: m, headers: { 'x-eldaheeh': '1' }, body: b && JSON.stringify(b) }).then(async r => ({ code: r.status, ...await r.json() }), () => null);
  const start = () => spawn(process.execPath, [path.resolve('dist/eldaheeh.mjs'), '--background'], { env, stdio: 'ignore' });
  const until = async f => { for (let i = 0; i < 100; i++) { const x = await f(); if (x) return x; await wait(150); } throw new Error('طال الانتظار'); };
  try {
    start(); await until(() => api('GET', 'ping'));
    await check({ api, until, start, dir, spoil: v => { sha256 = v; }, good: sha256 });
  } finally { await api('POST', 'quit'); await wait(400); web.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

test('التحديث بضغطة: ينزّل ويعيد التشغيل والبيانات تبقى', { timeout: 60000 }, () => scenario(4861, s => s, async ({ api, until, start, spoil, good }) => {
  await api('POST', 'episodes/uDEwPkzOKSg/notes', { text: 'تبقى بعد التحديث', at: 3 });
  spoil('0'.repeat(64));
  assert.equal((await api('POST', 'update', { check: true })).update.version, '9.9.9');
  const bad = await api('POST', 'update');
  assert.equal(bad.code, 502); assert.match(bad.error, /بصمته/);
  assert.equal((await api('GET', 'ping')).version, version);
  spoil(good); await api('POST', 'update', { check: true });
  assert.equal((await api('POST', 'update')).update.state, 'installing');
  await until(async () => (await api('GET', 'ping'))?.version === '9.9.9');
  const st = await api('GET', 'status');
  assert.equal(st.mcp.args[0], path.resolve('dist/eldaheeh.mjs'), 'مسار MCP يبقى للتطبيق المثبّت');
  assert.equal((await fetch('http://localhost:4861/api/notes').then(r => r.json()))[0].text, 'تبقى بعد التحديث');
  // إعادة الفتح تشغّل النسخة المحدّثة
  await api('POST', 'quit'); await until(async () => !(await api('GET', 'ping')));
  start(); assert.equal((await until(() => api('GET', 'ping'))).version, '9.9.9');
}));

for (const [name, port, breakIt] of [
  ['ما يفتح أصلاً', 4871, () => 'throw new Error("خربان")'],
  ['يفشل بعد ما يوقف القديم', 4876, s => { const x = s.replace('await app.listen()', 'await Promise.reject(new Error("خربان"))'); assert.notEqual(x, s); return x; }],
]) test(`تحديث خربان ${name}: نرجع للنسخة الأصلية لحالنا`, { timeout: 60000 }, () => scenario(port, breakIt, async ({ api, until }) => {
  assert.equal((await api('POST', 'update', { check: true })).update.state, 'ready');
  assert.equal((await api('POST', 'update')).code, 200);
  await until(async () => { const s = await api('GET', 'status'); return s && s.update?.state !== 'installing'; });
  await until(async () => (await api('POST', 'update', { check: true }))?.update?.state === 'manual');
  assert.equal((await api('GET', 'ping')).version, version);
}));
