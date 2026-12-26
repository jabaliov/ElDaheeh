import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** الاسم السابق للتطبيق (حتى 1.1.0). يبقى هنا فقط، عشان بيانات المستخدمين تنتقل للاسم الجديد. */
export const OLD = 'hamish';
const OLD_TITLE = 'Hamish';

export async function stopOld(origin: string, name = OLD) {
  await fetch(`${origin}/api/quit`, { method: 'POST', headers: { [`x-${name}`]: '1' } }).catch(() => {});
  for (let i = 0; i < 40; i++) {
    if (!(await fetch(`${origin}/api/ping`, { signal: AbortSignal.timeout(500) }).then(() => true, () => false))) return;
    await new Promise(r => setTimeout(r, 150));
  }
}

/** ينقل مجلد البيانات القديم كاملاً. ما يلمس شي إذا كان للاسم الجديد بيانات. */
export function moveOldData(dir: string): boolean {
  const base = path.basename(dir);
  const from = path.join(path.dirname(dir), base === base.toLowerCase() ? OLD : OLD_TITLE);
  if (!fs.existsSync(path.join(from, `${OLD}.db`)) || fs.existsSync(path.join(dir, 'eldaheeh.db'))) return false;
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(from)) fs.renameSync(path.join(from, f), path.join(dir, f.replace(new RegExp(`^${OLD}\\.db`), 'eldaheeh.db')));
  fs.rmdirSync(from);
  return true;
}

/** يشيل التشغيل التلقائي بالاسم القديم، ويرجّع هل كان مفعّلاً */
export function removeOldAutostart(home = os.homedir()): boolean {
  const file = process.platform === 'darwin' ? path.join(home, `Library/LaunchAgents/io.github.jabaliov.${OLD}.plist`)
    : process.platform === 'win32' ? path.join(process.env.APPDATA ?? home, `Microsoft\\Windows\\Start Menu\\Programs\\Startup\\${OLD_TITLE}.vbs`)
    : path.join(home, `.config/autostart/${OLD}.desktop`);
  if (!fs.existsSync(file)) return false;
  fs.rmSync(file);
  return true;
}
