// يشغّل النسخة المبنية فعلياً ويكلّمها كعميل MCP
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eldaheeh-test-'));
const PORT = '4891', B = `http://localhost:${PORT}/api/`;
const env = { ...process.env, ELDAHEEH_DATA: dir, ELDAHEEH_PORT: PORT, ELDAHEEH_QUIET: '1', ELDAHEEH_OFFLINE: '1' };
const headers = { 'x-eldaheeh': '1' };

test('MCP يشغّل الخدمة ويبحث ويكتب', async t => {
  const c = new Client({ name: 'test', version: '1' });
  await c.connect(new StdioClientTransport({ command: process.execPath, args: ['dist/eldaheeh.mjs', 'mcp'], env, stderr: 'ignore' }));
  t.after(async () => { await c.close(); await fetch(B + 'quit', { method: 'POST', headers }); });
  const call = async (name, args) => { const r = await c.callTool({ name, arguments: args }); assert.ok(!r.isError, r.content[0].text); return r.content[0].text; };

  assert.equal((await c.listTools()).tools.length, 6);
  const found = JSON.parse(await call('search_episodes', { query: 'المماليك' }));
  assert.ok(found.episodes.some(e => e.title.includes('المماليك')));
  const id = found.episodes[0].id;
  const up = await fetch(`${B}episodes/${id}/subtitles`, { method: 'POST', headers, body: JSON.stringify({ lang: 'ar', file: '1\n00:10:00,000 --> 00:10:04,000\nكلام عن القلعة\n' }) });
  assert.equal(up.status, 200);
  const hit = JSON.parse(await call('search_transcripts', { query: 'قلعة' })).matches[0];
  assert.deepEqual([hit.episode_id, hit.start_seconds], [id, 600]);
  assert.match(await call('get_transcript', { episode_id: id }), /\[600s 10:00\]/);
  await call('add_note', { episode_id: id, text: 'من المساعد', at_seconds: 600 });
  await call('update_episode', { episode_id: id, favorite: true });
  const e = await (await fetch(`${B}episodes/${id}`)).json();
  assert.deepEqual([e.noteCount, e.favorite], [1, true]);
  assert.ok((await c.callTool({ name: 'open_episode', arguments: { episode_id: 'zzzzzzzzzzz' } })).isError);
});
test('الربط مع التلفزيون يحتاج الرمز', async () => {
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'eldaheeh-test-'));
  const { spawn } = await import('node:child_process');
  const p = spawn(process.execPath, ['dist/eldaheeh.mjs', '--background'], { env: { ...env, ELDAHEEH_DATA: dir2, ELDAHEEH_PORT: '4893' }, stdio: 'ignore' });
  const b = 'http://localhost:4893/api/', tv = 'http://localhost:4894/tv/library';
  try {
    for (let i = 0; i < 50 && !(await fetch(b + 'ping').then(() => 1, () => 0)); i++) await new Promise(r => setTimeout(r, 100));
    await assert.rejects(fetch(tv));
    await fetch(b + 'settings', { method: 'PATCH', headers, body: '{"tvSharing":true}' });
    await new Promise(r => setTimeout(r, 200));
    const { tv: info } = await (await fetch(b + 'status')).json();
    assert.equal((await fetch(tv)).status, 401);
    const ok = await fetch(tv, { headers: { authorization: `Bearer ${info.code}` } });
    assert.ok((await ok.json()).episodes.length > 1000);
    for (let i = 0; i < 6; i++) await fetch(tv);
    assert.equal((await fetch(tv, { headers: { authorization: `Bearer ${info.code}` } })).status, 429);
  } finally { p.kill(); }
});
