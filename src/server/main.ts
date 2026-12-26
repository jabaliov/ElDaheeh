import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createApp, ORIGIN, PORT, VERSION } from './app.ts';
import { dataDir } from './db.ts';
import { moveOldData, OLD, removeOldAutostart, stopOld } from './migrate.ts';
import { openWindow, setAutostart } from './system.ts';
import { active, newer, started, starting } from './update.ts';

const self = fileURLToPath(import.meta.url);
const here = path.dirname(self);
const args = process.argv.slice(2);
// مسار التطبيق المثبّت. يبقى ثابت بعد التحديث، عشان إعداد MCP والتشغيل التلقائي ما ينكسرون
const shared = globalThis as { __eldaheeh?: string; __eldaheehTrying?: boolean };
const script = shared.__eldaheeh ?? self;

async function main() {
  const dir = dataDir();
  if (!shared.__eldaheeh) {
    shared.__eldaheeh = self;
    const next = active(dir, VERSION);
    if (next) {
      if (args[0] !== 'mcp') {
        const now = await ping();
        // شغالة أصلاً بنفس النسخة: نفتح نافذة فقط
        if (now?.app === 'eldaheeh' && !newer(next.version, now.version)) return show();
        starting(dir);
        shared.__eldaheehTrying = true;
      }
      return void await import(pathToFileURL(next.script).href);
    }
  }
  if (args[0] === 'mcp') return (await import('./mcp.ts')).runMcp(script);

  const running = await ping();
  if (running?.app === 'eldaheeh') {
    if (!newer(VERSION, running.version)) return show();
    await stopOld(ORIGIN, 'eldaheeh'); // نسخة أقدم باقية شغالة
  } else if (running?.app === OLD) await stopOld(ORIGIN);
  moveOldData(dir);
  if (removeOldAutostart()) setAutostart(true, process.execPath, script);

  const app = createApp({ dir, webRoot: path.join(here, 'web'), catalogFile: path.join(here, 'catalog.json'), node: process.execPath, script });
  await app.listen();
  started(dir, VERSION);
  shared.__eldaheehTrying = false;
  console.log(`الدحيح يعمل على ${ORIGIN}`);
  show();
  const stop = () => { app.close(); process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
}
const ping = () => fetch(`${ORIGIN}/api/ping`, { signal: AbortSignal.timeout(1500) }).then(r => r.json() as any, () => null);
const show = () => { if (!args.includes('--background')) openWindow(ORIGIN); };

main().catch(e => {
  // تحديث ما اشتغل: نعيد المحاولة مرة، وبعدها نرجع للنسخة الأصلية
  if (shared.__eldaheehTrying) { shared.__eldaheehTrying = false; spawn(process.execPath, [script, ...args], { detached: true, stdio: 'ignore' }).unref(); }
  const msg = e?.code === 'EADDRINUSE' ? `المنفذ ${PORT} مستخدم من برنامج آخر. غيّره بالمتغير ELDAHEEH_PORT.` : String(e?.stack ?? e);
  console.error(msg);
  try { fs.appendFileSync(path.join(dataDir(), 'error.log'), `${new Date().toISOString()} ${msg}\n`); } catch { /* لا شيء */ }
  process.exit(1);
});
