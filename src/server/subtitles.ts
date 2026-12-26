import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Segment, SubtitleTrack } from '../shared/types.ts';

/** الترجمة تجي عن طريق yt-dlp، أداة مستقلة يختار المستخدم تثبيتها. */
const ASSET = process.platform === 'darwin' ? 'yt-dlp_macos' : process.platform === 'win32' ? 'yt-dlp.exe'
  : process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';

export class SubtitleTool {
  private own: string;
  constructor(dir: string) { this.own = path.join(dir, 'bin', ASSET); }

  find(): string | null {
    const exe = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
    const dirs = [...(process.env.PATH ?? '').split(path.delimiter), '/opt/homebrew/bin', '/usr/local/bin', path.join(os.homedir(), '.local/bin')];
    return [this.own, ...dirs.filter(Boolean).map(d => path.join(d, exe))].find(f => fs.existsSync(f)) ?? null;
  }

  /** يحمّل الإصدار الرسمي ويتأكد من بصمته قبل ما يشغّله */
  async install() {
    const base = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/';
    const get = async (n: string) => {
      const r = await fetch(base + n, { signal: AbortSignal.timeout(180000) });
      if (!r.ok) throw new Error(`تعذّر تحميل ${n} (HTTP ${r.status}).`);
      return Buffer.from(await r.arrayBuffer());
    };
    const [sums, bin] = await Promise.all([get('SHA2-256SUMS'), get(ASSET)]);
    const want = sums.toString().split('\n').map(l => l.trim().split(/\s+/)).find(([, n]) => n === ASSET)?.[0];
    if (!want || createHash('sha256').update(bin).digest('hex') !== want) throw new Error('بصمة ملف yt-dlp غير مطابقة، فلم يُثبَّت.');
    fs.mkdirSync(path.dirname(this.own), { recursive: true });
    fs.writeFileSync(this.own, bin, { mode: 0o755 });
  }

  private run(args: string[]): Promise<string> {
    const bin = this.find();
    if (!bin) return Promise.reject(new Error('أداة الترجمة غير مثبتة. ثبّتها من الإعدادات.'));
    return new Promise((ok, no) => execFile(bin, ['--no-warnings', '--ignore-config', ...args], { maxBuffer: 64e6, timeout: 120000 },
      (e, out, err) => e ? no(new Error(friendly(String(err || e.message)))) : ok(out)));
  }

  async tracks(id: string): Promise<SubtitleTrack[]> {
    const info = JSON.parse(await this.run(['--skip-download', '--dump-json', '--ignore-no-formats-error', watchUrl(id)]));
    const manual = Object.keys(info.subtitles ?? {}).filter(l => l !== 'live_chat').map(l => ({ lang: l, auto: false }));
    const auto = Object.keys(info.automatic_captions ?? {});
    const orig = auto.filter(l => l.endsWith('-orig'));
    const picked = (orig.length ? orig : auto.filter(l => /^ar/.test(l))).concat(auto.filter(l => l === 'en'));
    return [...manual, ...picked.map(l => ({ lang: l, auto: true }))]
      .map(t => ({ ...t, name: langName(t.lang), saved: false }));
  }

  async download(id: string, lang: string, auto: boolean): Promise<Segment[]> {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eldaheeh-'));
    try {
      await this.run(['--skip-download', '--ignore-no-formats-error', auto ? '--write-auto-subs' : '--write-subs',
        '--sub-langs', lang, '--sub-format', 'json3', '-o', path.join(tmp, 'sub'), watchUrl(id)]);
      const f = fs.readdirSync(tmp).find(n => n.endsWith('.json3'));
      if (!f) throw new Error('لا توجد ترجمة بهذه اللغة لهذه الحلقة.');
      return fromJson3(JSON.parse(fs.readFileSync(path.join(tmp, f), 'utf8')));
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
}

const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const friendly = (e: string) => /429|Too Many/.test(e) ? 'يوتيوب أوقف الطلبات مؤقتاً لكثرتها. جرّب بعد ساعة.'
  : /not a bot|Sign in/.test(e) ? 'يوتيوب رفض الطلب وطلب تسجيل دخول. جرّب لاحقاً أو استورد ملف ترجمة.'
  : (e.match(/ERROR: (.*)/)?.[1] ?? e).slice(0, 200);

export function langName(l: string): string {
  const code = l.replace(/-orig$/, '');
  try { return new Intl.DisplayNames('ar', { type: 'language' }).of(code) ?? code; } catch { return code; }
}

export function fromJson3(j: any): Segment[] {
  return (j.events ?? []).filter((e: any) => e.segs).map((e: any) => ({
    start: Math.round(e.tStartMs / 100) / 10,
    text: e.segs.map((s: any) => s.utf8).join('').replace(/\s+/g, ' ').trim(),
  })).filter((s: Segment) => s.text);
}

/** يقرأ ملفات SRT و VTT اللي يستوردها المستخدم */
export function parseCaptions(raw: string): Segment[] {
  const out: Segment[] = [];
  for (const block of raw.replace(/\r/g, '').split(/\n\n+/)) {
    const lines = block.split('\n');
    const i = lines.findIndex(l => l.includes('-->'));
    const m = i >= 0 && lines[i].match(/(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/);
    if (!m) continue;
    const text = lines.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (text && text !== out[out.length - 1]?.text) out.push({ start: +(m[1] ?? 0) * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, '0') / 1000, text });
  }
  return out;
}

const stamp = (s: number, sep: string) => {
  const ms = Math.round(s * 1000), p = (n: number, l = 2) => String(n).padStart(l, '0');
  return `${p(Math.floor(ms / 36e5))}:${p(Math.floor(ms / 6e4) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`;
};
export function toFormat(segs: Segment[], fmt: 'srt' | 'vtt' | 'txt'): string {
  if (fmt === 'txt') return segs.map(s => s.text).join('\n') + '\n';
  const sep = fmt === 'srt' ? ',' : '.';
  const body = segs.map((s, i) => {
    const end = Math.max(s.start + 0.5, Math.min(segs[i + 1]?.start ?? s.start + 4, s.start + 8));
    return `${i + 1}\n${stamp(s.start, sep)} --> ${stamp(end, sep)}\n${s.text}\n`;
  }).join('\n');
  return fmt === 'vtt' ? `WEBVTT\n\n${body}` : body;
}
