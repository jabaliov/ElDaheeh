import { useEffect, useRef, useState } from 'react';
import { CATEGORIES } from '../shared/categories.ts';
import { SOURCES, type Episode, type Note, type Segment, type SubtitleTrack } from '../shared/types.ts';
import { api, clock, dateText } from './api.ts';
import { Row } from './cards.tsx';
import { Icon } from './icons.tsx';
import { player, toggleFullscreen } from './player.tsx';
import { attempt, patch, toast, useStore } from './store.ts';
import { Empty, Mark } from './views.tsx';
import { normalizeArabic } from '../shared/categories.ts';

export function Watch({ ep }: { ep: Episode }) {
  const { episodes } = useStore();
  const [tab, setTab] = useState<'notes' | 'speech' | 'subs'>('notes');
  const more = episodes.filter(e => e.kind === 'episode' && e.id !== ep.id && !e.watched)
    .map(e => ({ e, n: (e.category === ep.category ? 2 : 0) + e.tags.filter(t => ep.tags.includes(t)).length * 3 + shared(e.title, ep.title) * 4 }))
    .filter(x => x.n).sort((a, b) => b.n - a.n).map(x => x.e);
  return (
    <div className="watch">
      <div className="watch-main">
        <div id="slot" />
        <h1>{ep.title}</h1>
        <p className="sub">{SOURCES[ep.source]}، {dateText(ep.published)}</p>
        <div className="acts">
          <button className={ep.favorite ? 'btn fav' : 'btn'} aria-pressed={ep.favorite} onClick={() => patch(ep.id, { favorite: !ep.favorite })}><Icon n="star" fill={ep.favorite} />{ep.favorite ? 'في المفضلة' : 'أضف للمفضلة'}</button>
          <button className={ep.watched ? 'btn on' : 'btn'} aria-pressed={ep.watched} onClick={() => patch(ep.id, { watched: !ep.watched })}><Icon n="check" />{ep.watched ? 'شفتها' : 'ما شفتها'}</button>
          <button className="btn" onClick={toggleFullscreen}><Icon n="full" />ملء الشاشة</button>
          <a className="btn" href={`https://www.youtube.com/watch?v=${ep.id}`} target="_blank" rel="noreferrer">افتح في يوتيوب</a>
        </div>
        <Tags ep={ep} />
      </div>
      <aside className="margin">
        <div className="tabs" role="tablist">{([['notes', 'ملاحظاتي'], ['speech', 'نص الحلقة'], ['subs', 'ملفات الترجمة']] as const).map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div>
        {tab === 'notes' ? <NoteList key={ep.id} ep={ep} /> : tab === 'speech' ? <Transcript key={ep.id} ep={ep} /> : <Subs key={ep.id} ep={ep} />}
      </aside>
      <div className="watch-more"><Row title="حلقات قريبة منها" list={more} /></div>
    </div>
  );
}
const STOP = new Set(['كيف', 'لماذا', 'هل', 'من', 'في', 'عن', 'الذي', 'التي', 'علي', 'الي', 'ما', 'هو', 'جزء']);
const shared = (a: string, b: string) => { const w = new Set(normalizeArabic(a).split(' ').filter(x => x.length > 2 && !STOP.has(x))); return normalizeArabic(b).split(' ').filter(x => w.has(x)).length; };

function Tags({ ep }: { ep: Episode }) {
  const [v, setV] = useState('');
  return (
    <div className="tags">
      <select aria-label="تصنيف الحلقة" value={ep.category} onChange={e => patch(ep.id, { category: e.target.value as Episode['category'] })}>{CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      {ep.tags.map(t => <button key={t} className="chip on" title="اضغط للإزالة" aria-label={`أزل ${t}`} onClick={() => patch(ep.id, { tags: ep.tags.filter(x => x !== t) })}>{t} <Icon n="x" /></button>)}
      <form onSubmit={e => { e.preventDefault(); const t = v.trim(); if (t && !ep.tags.includes(t)) void patch(ep.id, { tags: [...ep.tags, t] }); setV(''); }}><input value={v} onChange={e => setV(e.target.value)} placeholder="أضف تصنيفك" aria-label="أضف تصنيفك" maxLength={40} /></form>
    </div>
  );
}

function NoteList({ ep }: { ep: Episode }) {
  const [list, setList] = useState<Note[]>([]);
  const [text, setText] = useState('');
  const [at, setAt] = useState<number | null>(null);
  const load = () => attempt(api<Note[]>('GET', `episodes/${ep.id}/notes`)).then(n => n && setList(n));
  useEffect(() => { void load(); }, [ep.noteCount]);
  const save = async () => { if (!text.trim()) return; const r = await attempt(api('POST', `episodes/${ep.id}/notes`, { text, at: at ?? Math.floor(player.time()) })); if (r) { setText(''); setAt(null); void load(); } };
  return (
    <div className="pane ruled">
      {list.map(n => <div className="line" key={n.id}><time>{n.at !== null && <button onClick={() => player.seek(n.at!)}>{clock(n.at)}</button>}</time><span>{n.text}</span><button className="ic" aria-label="احذف الملاحظة" onClick={() => attempt(api('DELETE', `notes/${n.id}`)).then(load)}><Icon n="trash" /></button></div>)}
      <div className="line write"><time>{at !== null ? clock(at) : ''}</time>
        <textarea value={text} rows={2} placeholder="اكتب ملاحظة عند هذه الدقيقة" aria-label="ملاحظة جديدة"
          onChange={e => { if (at === null && e.target.value) setAt(Math.floor(player.time())); if (!e.target.value) setAt(null); setText(e.target.value); }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void save(); } }} /></div>
      <button className="btn main" disabled={!text.trim()} onClick={save}>احفظ الملاحظة</button>
    </div>
  );
}

function Transcript({ ep }: { ep: Episode }) {
  const { status } = useStore();
  const [segs, setSegs] = useState<Segment[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [now, setNow] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const line = useRef(-1);
  // يتبع السطر الحالي، ويوقف إذا كنت تقرأ أو تبحث
  useEffect(() => {
    const b = box.current, el = b?.querySelector<HTMLElement>('.now');
    if (!b || !el || q || el.offsetTop === line.current || b.matches(':hover, :focus-within')) return;
    line.current = el.offsetTop;
    b.scrollTo({ top: el.offsetTop - b.clientHeight / 3 });
  });
  useEffect(() => { void attempt(api<{ segments: Segment[] } | null>('GET', `episodes/${ep.id}/transcript`)).then(t => setSegs(t?.segments ?? [])); }, [ep.id, ep.hasTranscript]);
  useEffect(() => { const i = setInterval(() => setNow(player.time()), 1000); return () => clearInterval(i); }, []);
  if (!segs) return null;
  if (!segs.length) return (
    <Empty title="نص الحلقة غير محمّل">{status?.transcriptTool === 'ready'
      ? <button className="btn main" disabled={busy} onClick={async () => { setBusy(true); await attempt(api('POST', `episodes/${ep.id}/transcript`)); setBusy(false); }}>{busy ? 'ينزّل النص' : 'نزّل النص'}</button>
      : <>ثبّت أداة الترجمة من <a href="#/settings">الإعدادات</a>، أو استورد ملف SRT من «ملفات الترجمة».</>}</Empty>);
  const lines: Segment[] = [];
  for (const s of segs) { const l = lines[lines.length - 1]; if (l && s.start - l.start < 12) l.text += ' ' + s.text; else lines.push({ ...s }); }
  const words = normalizeArabic(q);
  const shown = words ? lines.filter(l => normalizeArabic(l.text).includes(words)) : lines;
  const cur = lines.findLastIndex(l => l.start <= now + 0.5);
  return (
    <div className="pane">
      <input className="find" value={q} onChange={e => setQ(e.target.value)} placeholder="ابحث في هذه الحلقة" aria-label="ابحث في هذه الحلقة" />
      <div className="lines" ref={box}>{shown.map(l => <button key={l.start} className={l === lines[cur] ? 'line now' : 'line'} onClick={() => player.seek(l.start)}><time>{clock(l.start)}</time><span>{q ? <Mark text={l.text} q={q} /> : l.text}</span></button>)}
        {!shown.length && <p className="hint">ما فيه نتيجة لـ«{q}» في هذه الحلقة.</p>}</div>
    </div>
  );
}

function Subs({ ep }: { ep: Episode }) {
  const { status } = useStore();
  const [list, setList] = useState<SubtitleTrack[]>([]);
  const [busy, setBusy] = useState('');
  const [asked, setAsked] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const load = async (remote = false) => { const l = await attempt(api<SubtitleTrack[]>('GET', `episodes/${ep.id}/subtitles${remote ? '?remote' : ''}`)); if (l) { setList(l); if (remote) setAsked(true); } };
  useEffect(() => { void load(); }, [ep.id, ep.hasTranscript]);
  const wrap = async (k: string, p: Promise<unknown>) => { setBusy(k); await p; setBusy(''); };
  return (
    <div className="pane">
      {list.map(t => (
        <div className="track" key={t.lang}><span><b>{t.name}</b><small>{t.auto ? 'تلقائية من يوتيوب' : 'مكتوبة'}</small></span>
          {t.saved ? <span className="acts">{['srt', 'vtt', 'txt'].map(f => <a key={f} className="chip" href={`/api/episodes/${ep.id}/file?format=${f}&lang=${encodeURIComponent(t.lang)}`}>{f.toUpperCase()}</a>)}</span>
            : <button className="btn" disabled={!!busy} onClick={() => wrap(t.lang, attempt(api('POST', `episodes/${ep.id}/subtitles`, { lang: t.lang, auto: t.auto })).then(r => r && load()))}><Icon n="down" />{busy === t.lang ? 'ينزّل' : 'نزّل'}</button>}</div>
      ))}
      {asked && !list.length && <p className="hint">ما فيه ترجمة لهذه الحلقة على يوتيوب.</p>}
      <div className="acts">
        {status?.transcriptTool === 'ready' ? !asked && <button className="btn main" disabled={!!busy} onClick={() => wrap('list', load(true))}>{busy === 'list' ? 'يبحث عن اللغات' : 'اعرض اللغات المتاحة'}</button>
          : <p className="hint">عشان تنزّل من يوتيوب، ثبّت أداة الترجمة من <a href="#/settings">الإعدادات</a>.</p>}
        <button className="btn" onClick={() => file.current?.click()}>استورد ملف SRT أو VTT</button>
        <input ref={file} type="file" accept=".srt,.vtt" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const r = await attempt(f.text().then(t => api<{ count: number }>('POST', `episodes/${ep.id}/subtitles`, { lang: 'ar', auto: false, file: t }))); if (r) { toast('أضفنا الترجمة.'); void load(); } }} />
      </div>
    </div>
  );
}
