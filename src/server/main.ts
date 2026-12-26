import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp, ORIGIN, PORT } from './app.ts';
import { dataDir } from './db.ts';
import { moveOldData, OLD, removeOldAutostart, stopOld } from './migrate.ts';
import { openWindow, setAutostart } from './system.ts';

const script = fileURLToPath(import.meta.url);
const here = path.dirname(script);
const args = process.argv.slice(2);

async function main() {
  if (args[0] === 'mcp') return (await import('./mcp.ts')).runMcp(script);

  const running = await fetch(`${ORIGIN}/api/ping`, { signal: AbortSignal.timeout(1500) }).then(r => r.json() as any, () => null);
  if (running?.app === 'eldaheeh') { if (!args.includes('--background')) openWindow(ORIGIN); return; }

  if (running?.app === OLD) await stopOld(ORIGIN);
  const dir = dataDir();
  moveOldData(dir);
  if (removeOldAutostart()) setAutostart(true, process.execPath, script);

  const app = createApp({ dir, webRoot: path.join(here, 'web'), catalogFile: path.join(here, 'catalog.json'), node: process.execPath, script });
  await app.listen();
  console.log(`الدحيح يعمل على ${ORIGIN}`);
  if (!args.includes('--background')) openWindow(ORIGIN);
  const stop = () => { app.close(); process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
}

main().catch(e => {
  const msg = e?.code === 'EADDRINUSE' ? `المنفذ ${PORT} مستخدم من برنامج آخر. غيّره بالمتغير ELDAHEEH_PORT.` : String(e?.stack ?? e);
  console.error(msg);
  try { fs.appendFileSync(path.join(dataDir(), 'error.log'), `${new Date().toISOString()} ${msg}\n`); } catch { /* لا شيء */ }
  process.exit(1);
});
