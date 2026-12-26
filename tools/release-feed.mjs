// يجهّز ملفات التحديث: node tools/release-feed.mjs [ملف APK]
// update.gz فيه الواجهة والخدمة لكل الأنظمة، وlatest.json يقول وش آخر نسخة وبصمة ملفاتها
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const files = {};
for (const f of fs.readdirSync('dist', { recursive: true, withFileTypes: true }).filter(f => f.isFile())) {
  const p = path.join(f.parentPath, f.name);
  files[path.relative('dist', p).split(path.sep).join('/')] = fs.readFileSync(p).toString('base64');
}
const describe = (file, data) => ({ file, size: data.length, sha256: createHash('sha256').update(data).digest('hex') });
fs.mkdirSync('release', { recursive: true });
const name = `ElDaheeh-${version}-update.gz`, data = gzipSync(JSON.stringify({ version, files }), { level: 9 });
fs.writeFileSync(path.join('release', name), data);
const apk = process.argv[2];
const feed = { version, node: 24, app: describe(name, data), ...(apk ? { tv: describe(path.basename(apk), fs.readFileSync(apk)) } : {}) };
fs.writeFileSync('release/latest.json', JSON.stringify(feed, null, 1) + '\n');
console.log('جاهز:', name, data.length);
