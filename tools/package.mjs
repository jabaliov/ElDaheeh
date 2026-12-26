// يجهّز نسخة قابلة للتشغيل بدون تثبيت أي شيء: node tools/package.mjs <darwin|win32|linux> <arm64|x64>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [platform = process.platform, arch = process.arch] = process.argv.slice(2);
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const NODE = 'v24.24.0';
const osName = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }[platform];
const chip = platform === 'darwin' ? { arm64: 'AppleSilicon', x64: 'Intel' }[arch] : arch;
const name = `ElDaheeh-${version}-${osName}-${chip}`;
const out = path.resolve('release', name);
const run = (c, a, o) => execFileSync(c, a, { stdio: 'inherit', ...o });

async function nodeBinary() {
  const plat = platform === 'win32' ? 'win' : platform;
  const base = `node-${NODE}-${plat}-${arch}`, file = platform === 'win32' ? `${base}.zip` : `${base}.tar.gz`;
  const cache = path.resolve('release', '.node'); fs.mkdirSync(cache, { recursive: true });
  const get = async f => Buffer.from(await (await fetch(`https://nodejs.org/dist/${NODE}/${f}`)).arrayBuffer());
  const bin = path.join(cache, base, platform === 'win32' ? 'node.exe' : 'bin/node');
  if (!fs.existsSync(bin)) {
    const [data, sums] = await Promise.all([get(file), get('SHASUMS256.txt')]);
    const want = sums.toString().split('\n').find(l => l.endsWith(`  ${file}`))?.split(' ')[0];
    if (createHash('sha256').update(data).digest('hex') !== want) throw new Error('بصمة Node غير مطابقة');
    fs.writeFileSync(path.join(cache, file), data);
    if (platform === 'win32') run('unzip', ['-q', '-o', file, `${base}/node.exe`, `${base}/LICENSE`], { cwd: cache });
    else run('tar', ['xzf', file, `${base}/bin/node`, `${base}/LICENSE`], { cwd: cache });
  }
  return { bin, license: path.join(cache, base, 'LICENSE') };
}

const png = n => fs.readFileSync(`assets/icon-${n}.png`);
function icns() {
  const parts = [['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024], ['ic11', 32], ['ic12', 64]].map(([t, n]) => {
    const d = png(n), h = Buffer.alloc(8); h.write(t, 0, 'latin1'); h.writeUInt32BE(d.length + 8, 4); return Buffer.concat([h, d]);
  });
  const body = Buffer.concat(parts), h = Buffer.alloc(8); h.write('icns', 0, 'latin1'); h.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([h, body]);
}
function ico() {
  const d = png(256), h = Buffer.alloc(22); h.writeUInt16LE(1, 2); h.writeUInt16LE(1, 4); h.writeUInt16LE(1, 10); h.writeUInt16LE(32, 12); h.writeUInt32LE(d.length, 14); h.writeUInt32LE(22, 18);
  return Buffer.concat([h, d]);
}

fs.rmSync(out, { recursive: true, force: true });
const { bin, license } = await nodeBinary();
const payload = dir => {
  fs.mkdirSync(dir, { recursive: true });
  fs.cpSync('dist', path.join(dir, 'app'), { recursive: true });
  fs.copyFileSync(bin, path.join(dir, platform === 'win32' ? 'node.exe' : 'node'));
  fs.chmodSync(path.join(dir, platform === 'win32' ? 'node.exe' : 'node'), 0o755);
  fs.copyFileSync(license, path.join(dir, 'NODE_LICENSE.txt'));
  fs.copyFileSync('LICENSE', path.join(dir, 'LICENSE.txt'));
};
const zip = `${name}.zip`;
fs.rmSync(path.join('release', zip), { force: true });

if (platform === 'darwin') {
  const c = path.join(out, 'ElDaheeh.app', 'Contents');
  payload(path.join(c, 'Resources'));
  fs.writeFileSync(path.join(c, 'Resources', 'icon.icns'), icns());
  fs.mkdirSync(path.join(c, 'MacOS'));
  fs.writeFileSync(path.join(c, 'MacOS', 'ElDaheeh'), `#!/bin/bash
r="$(cd "$(dirname "$0")/../Resources" && pwd)"
nohup "$r/node" "$r/app/eldaheeh.mjs" >/dev/null 2>&1 &
`, { mode: 0o755 });
  const plist = { CFBundleExecutable: 'ElDaheeh', CFBundleIdentifier: 'io.github.jabaliov.eldaheeh', CFBundleName: 'ElDaheeh', CFBundleDisplayName: 'الدحيح', CFBundlePackageType: 'APPL', CFBundleIconFile: 'icon', CFBundleShortVersionString: version, CFBundleVersion: version, LSMinimumSystemVersion: '13.5', LSApplicationCategoryType: 'public.app-category.education' };
  fs.writeFileSync(path.join(c, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>${Object.entries(plist).map(([k, v]) => `<key>${k}</key><string>${v}</string>`).join('')}<key>LSUIElement</key><true/></dict></plist>
`);
  if (process.platform === 'darwin') {
    run('codesign', ['--force', '--sign', '-', path.join(out, 'ElDaheeh.app')]);
    run('ditto', ['-c', '-k', '--keepParent', 'ElDaheeh.app', path.resolve('release', zip)], { cwd: out });
  } else run('zip', ['-qry', path.resolve('release', zip), 'ElDaheeh.app'], { cwd: out });
} else if (platform === 'win32') {
  payload(out);
  fs.writeFileSync(path.join(out, 'eldaheeh.ico'), ico());
  // UTF-16 عشان المسارات العربية تشتغل
  fs.writeFileSync(path.join(out, 'ElDaheeh.vbs'), '\ufeff' + `d = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)\r\nCreateObject("WScript.Shell").Run """" & d & "\\node.exe"" """ & d & "\\app\\eldaheeh.mjs""", 0, False\r\n`, 'utf16le');
  run('zip', ['-qr', path.resolve('release', zip), name], { cwd: 'release' });
} else {
  payload(out);
  fs.copyFileSync('assets/icon-512.png', path.join(out, 'eldaheeh.png'));
  fs.writeFileSync(path.join(out, 'eldaheeh'), `#!/bin/sh\nd="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"\nnohup "$d/node" "$d/app/eldaheeh.mjs" "$@" >/dev/null 2>&1 &\n`, { mode: 0o755 });
  run('tar', ['czf', `${name}.tar.gz`, name], { cwd: 'release' });
}
console.log('جاهز:', name);
