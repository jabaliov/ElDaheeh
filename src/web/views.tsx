import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, normalizeArabic } from '../shared/categories.ts';
import { SOURCES, type Episode, type Hit, type Note, type Settings } from '../shared/types.ts';
import { api, clock, count, EPISODES } from './api.ts';
import { cat, go, Grid } from './cards.tsx';
import { Empty, UpdateButton } from './home.tsx';
import { Icon } from './icons.tsx';
import { Picker, Toggle } from './ui.tsx';
import { GoalPicker } from './welcome.tsx';
import { attempt, getState, refresh, refreshStatus, saveSettings, toast, useStore } from './store.ts';

const full = (l: Episode[]) => l.filter(e => e.kind === 'episode');

const SORTS: Record<string, [string, (a: Episode, b: Episode) => number]> = {
  new: ['الأحدث', () => 0], old: ['الأقدم', (a, b) => a.published.localeCompare(b.published)],
  short: ['الأقصر', (a, b) => (a.seconds || 1e9) - (b.seconds || 1e9)], long: ['الأطول', (a, b) => b.seconds - a.seconds],
};

export function Library({ params, favorites }: { params: URLSearchParams; favorites?: boolean }) {
  const { episodes, loaded } = useStore();
  const get = (k: string) => params.get(k) ?? '';
  const base = favorites ? '/favorites' : '/library';
  const put = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); const s = p.toString(); history.replaceState(null, '', `#${base}${s ? `?${s}` : ''}`); dispatchEvent(new HashChangeEvent('hashchange')); };
  const [q, c, seen, src, kind, tag] = ['q', 'cat', 'seen', 'src', 'kind', 'tag'].map(get);
  const sort = get('sort') || 'new';
  const pool = useMemo(() => episodes.filter(e => (kind === 'short' ? e.kind === 'short' : favorites || e.kind === 'episode') && (!favorites || e.favorite)), [episodes, kind, favorites]);
  const tags = useMemo(() => [...new Set(pool.flatMap(e => e.tags))].sort(), [pool]);
  const list = useMemo(() => {
    const words = normalizeArabic(q).split(' ').filter(Boolean);
    const l = pool.filter(e => (!c || e.category === c) && (!src || e.source === src) && (!tag || e.tags.includes(tag))
      && (!seen || (seen === 'yes' ? e.watched : seen === 'no' ? !e.watched : e.position > 0))
      && (!words.length || words.every(w => normalizeArabic(`${e.title} ${e.tags.join(' ')}`).includes(w))));
    return sort === 'new' ? l : [...l].sort(SORTS[sort]?.[1] ?? SORTS.new[1]);
  }, [pool, q, c, src, seen, tag, sort]);
  const sizes = useMemo(() => { const m = new Map<string, number>(); for (const e of pool) m.set(e.category, (m.get(e.category) ?? 0) + 1); return m; }, [pool]);
  if (!loaded) return null;
  if (favorites && !pool.length) return <><h1 className="page">المفضلة</h1><Empty title="ما أضفت شي للمفضلة">اضغط النجمة تحت أي حلقة وتلقاها هنا.</Empty></>;
  return (
    <>
      <h1 className="page">{favorites ? 'المفضلة' : c ? cat(c)?.name : 'كل الحلقات'} <small>{count(list.length, EPISODES)}</small></h1>
      <div className="filters">
        <div className="chips scroll" role="group" aria-label="التصنيف">
          <button className={c ? 'chip' : 'chip on'} onClick={() => put('cat', '')}>الكل</button>
          {CATEGORIES.filter(x => sizes.get(x.id)).map(x => <button key={x.id} className={c === x.id ? 'chip on' : 'chip'} onClick={() => put('cat', c === x.id ? '' : x.id)}>{x.name} <i>{sizes.get(x.id)}</i></button>)}
        </div>
        <div className="selects">
          <Picker label="المشاهدة" value={seen} onChange={v => put('seen', v)} options={[['', 'كل الحالات'], ['no', 'ما شفتها'], ['part', 'بدأتها وما كملت'], ['yes', 'شفتها']]} />
          <Picker label="القناة" value={src} onChange={v => put('src', v)} options={[['', 'كل القنوات'], ...Object.entries(SOURCES) as [string, string][]]} />
          <Picker label="النوع" value={kind} onChange={v => put('kind', v)} options={[['', favorites ? 'كل الأنواع' : 'حلقات كاملة'], ['short', 'مقاطع قصيرة']]} />
          {tags.length > 0 && <Picker label="تصنيفاتي" value={tag} onChange={v => put('tag', v)} options={[['', 'كل تصنيفاتي'], ...tags.map(t => [t, t] as [string, string])]} />}
          <Picker label="الترتيب" value={sort} onChange={v => put('sort', v === 'new' ? '' : v)} options={Object.entries(SORTS).map(([k, [n]]) => [k, n])} />
        </div>
      </div>
      {q && <p className="hint">تبحث في العناوين عن «{q}». <a href={`#/speech?q=${encodeURIComponent(q)}`}>ابحث في كلام الحلقات</a></p>}
      {list.length ? <Grid key={params.toString()} list={list} /> : <Empty title="ما لقينا حلقات">غيّر الفلاتر، أو <a href={`#/speech?q=${encodeURIComponent(q)}`}>ابحث في كلام الحلقات</a>.</Empty>}
    </>
  );
}

export function Mark({ text, q }: { text: string; q: string }) {
  const words = normalizeArabic(q).split(' ').filter(Boolean).map(w => (w.length > 4 ? w.replace(/^ال/, '') : w));
  return <>{text.split(/(\s+)/).map((t, i) => words.some(w => normalizeArabic(t).includes(w)) ? <mark key={i}>{t}</mark> : t)}</>;
}

export function Speech({ params }: { params: URLSearchParams }) {
  const { status } = useStore();
  const q = params.get('q') ?? '';
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [text, setText] = useState(q);
  useEffect(() => { setText(q); if (!q) return setHits(null); void attempt(api<Hit[]>('GET', `search?q=${encodeURIComponent(q)}`)).then(h => setHits(h ?? [])); }, [q]);
  const groups = useMemo(() => { const m = new Map<string, Hit[]>(); for (const h of hits ?? []) m.set(h.episodeId, [...(m.get(h.episodeId) ?? []), h]); return [...m]; }, [hits]);
  return (
    <>
      <h1 className="page">ابحث في كلام الحلقات</h1>
      <form className="speech-form" onSubmit={e => { e.preventDefault(); go(`/speech?q=${encodeURIComponent(text)}`); }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="موضوع أو جملة قالها الدحيح" aria-label="كلمات البحث" />
        <button className="btn main"><Icon n="search" />ابحث</button>
      </form>
      <p className="hint">البحث يشمل {count(status?.transcriptCount ?? 0, EPISODES)} نزّلت نصوصها. <a href="#/settings">نزّل نصوص أكثر</a></p>
      {hits && !groups.length && <Empty title={`ما لقينا «${q}»`}>النصوص التلقائية تغلط في بعض الكلمات. جرّب كلمة ثانية عن نفس الموضوع.</Empty>}
      <div className="hits">
        {groups.map(([id, l]) => (
          <section key={id}><h2><a href={`#/watch/${id}`}>{l[0].title}</a></h2>
            {l.sort((a, b) => a.start - b.start).map(h => <a key={h.start} className="line" data-nav href={`#/watch/${id}?t=${Math.floor(h.start)}`}><time>{clock(h.start)}</time><span><Mark text={h.text} q={q} /></span></a>)}
          </section>
        ))}
      </div>
    </>
  );
}

export function Notes() {
  const { byId } = useStore();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const load = () => attempt(api<Note[]>('GET', 'notes')).then(n => n && setNotes(n));
  useEffect(() => { void load(); }, []);
  if (!notes) return null;
  return (
    <>
      <h1 className="page">ملاحظاتي</h1>
      {!notes.length && <Empty title="ما كتبت ملاحظات">افتح أي حلقة واكتب ملاحظة، وتنحفظ عند الدقيقة اللي أنت فيها.</Empty>}
      <div className="hits">{notes.map(n => (
        <div key={n.id} className="line"><time>{n.at === null ? '' : <a href={`#/watch/${n.episodeId}?t=${Math.floor(n.at)}`}>{clock(n.at)}</a>}</time>
          <span className="note-body"><span>{n.text}</span><a href={`#/watch/${n.episodeId}${n.at ? `?t=${Math.floor(n.at)}` : ''}`}>{byId.get(n.episodeId)?.title}</a></span>
          <button className="ic" aria-label="احذف الملاحظة" onClick={() => attempt(api('DELETE', `notes/${n.id}`)).then(load)}><Icon n="trash" /></button></div>
      ))}</div>
    </>
  );
}


const Flag = ({ k, title, children }: { k: 'notifications' | 'autostart' | 'tvSharing' | 'hideThumbnails' | 'encourage'; title: string; children?: React.ReactNode }) => {
  const { settings } = useStore();
  return <Toggle title={title} on={!!settings?.[k]} set={v => void saveSettings({ [k]: v })}>{children}</Toggle>;
};

export function SettingsView() {
  const { status, settings, episodes } = useStore();
  const [busy, setBusy] = useState('');
  const file = useRef<HTMLInputElement>(null);
  if (!status || !settings) return null;
  const run = async (name: string, fn: () => Promise<unknown>) => { setBusy(name); await attempt(fn()); setBusy(''); void refreshStatus(); };
  const mcp = JSON.stringify({ mcpServers: { eldaheeh: status.mcp } }, null, 2);
  const missing = full(episodes).filter(e => !e.hasTranscript).length;
  return (
    <div className="settings">
      <h1 className="page">الإعدادات</h1>
      <h2>دفترك</h2>
      <Flag k="encourage" title="دفتر الأسبوع">يحسب الحلقات اللي خلصتها ويعلّم عليها. إذا قفلته تختفي الأهداف والعلامات من كل الصفحات.</Flag>
      {settings.encourage && <div className="set stack"><span className="set-text"><b>هدف الأسبوع</b></span><GoalPicker value={settings.weeklyGoal} onChange={n => saveSettings({ weeklyGoal: n })} /></div>}
      <div className="set stack"><span className="set-text"><b>اهتماماتك</b><small>تطلع أول في الرئيسية وفي الترشيحات.</small></span>
        <div className="likes">{CATEGORIES.filter(c => c.id !== 'misc').map(c => { const on = settings.interests.includes(c.id); return <button key={c.id} className={on ? 'chip on' : 'chip'} aria-pressed={on} onClick={() => saveSettings({ interests: on ? settings.interests.filter(x => x !== c.id) : [...settings.interests, c.id] })}>{c.name}</button>; })}</div></div>

      <h2>الحلقات والتنبيهات</h2>
      <div className="set"><span className="set-text"><b>تحديث الحلقات</b><small>{status.syncError || (status.lastSync ? `آخر تحديث ${new Date(status.lastSync).toLocaleString('ar-u-nu-latn-ca-gregory', { dateStyle: 'medium', timeStyle: 'short' })}. يتحدّث كل نصف ساعة.` : 'ما تم التحديث بعد.')}</small></span>
        <button className="btn" disabled={!!busy} onClick={() => run('sync', async () => { const r = await api<{ added: number }>('POST', 'sync'); toast(r.added ? `أضفنا ${count(r.added, EPISODES)}.` : 'ما فيه حلقات جديدة.'); })}>{busy === 'sync' ? 'يحدّث' : 'تحديث'}</button></div>
      <Flag k="notifications" title="نبّهني بالحلقات الجديدة" />
      <Flag k="autostart" title="اشتغل مع بداية الجهاز">يشتغل في الخلفية بدون نافذة، عشان يوصلك التنبيه والتطبيق مقفل.</Flag>

      <h2>نصوص الحلقات</h2>
      {status.transcriptTool !== 'ready' ? (
        <div className="set"><span className="set-text"><b>أداة الترجمة yt-dlp غير مثبتة</b><small>أداة مستقلة مفتوحة المصدر تجيب ملفات الترجمة من يوتيوب. راجع شروط استخدام يوتيوب قبل ما تثبّتها. حجمها حوالي 35 ميجا.</small></span>
          <button className="btn" disabled={status.transcriptTool === 'installing'} onClick={() => run('tool', () => api('POST', 'tool'))}>{status.transcriptTool === 'installing' ? 'يثبّت' : 'ثبّتها'}</button></div>
      ) : (
        <div className="set"><span className="set-text"><b>{status.queue ? `ينزّل النصوص، باقي ${count(status.queue, EPISODES)}` : `عندك نصوص ${count(status.transcriptCount, EPISODES)}`}</b><small>{status.queueError || `ينزّل حلقة كل عدة ثوانٍ عشان ما يوقفك يوتيوب. الباقي بدون نص: ${missing}.`}</small></span>
          {status.queue ? <button className="btn" onClick={() => run('q', () => api('POST', 'transcripts', { stop: true }))}>أوقف</button>
            : <button className="btn" disabled={!missing} onClick={() => run('q', () => api('POST', 'transcripts', {}))}>نزّل كل النصوص</button>}</div>
      )}

      <h2>التلفزيون</h2>
      <Flag k="tvSharing" title="الربط مع تطبيق Android TV">يزامن المفضلة والمشاهدة عبر شبكة البيت. الجهازان لازم يكونون على نفس الشبكة.</Flag>
      {status.tv && <div className="set"><span className="set-text"><b dir="ltr">{status.tv.url}</b><small>اكتب هذا العنوان ورمز الربط في تطبيق التلفزيون.</small></span><code className="code">{status.tv.code}</code></div>}

      <h2>الذكاء الاصطناعي</h2>
      <div className="set stack"><span className="set-text"><b>إعداد MCP</b><small>الصقه في إعدادات أي مساعد يدعم MCP على هذا الجهاز، وبعدها اسأله عن أي موضوع ويفتح لك الدقيقة.</small></span>
        <pre dir="ltr">{mcp}</pre><button className="btn" onClick={() => navigator.clipboard.writeText(mcp).then(() => toast('نسخنا الإعداد.'), () => toast('ما قدرنا ننسخ. حدّد النص وانسخه يدوياً.'))}>انسخ الإعداد</button></div>

      <h2>المظهر</h2>
      <div className="set"><span className="set-text"><b>الشكل</b></span><Picker label="الشكل" value={settings.theme} onChange={v => saveSettings({ theme: v as Settings['theme'] })} options={[['auto', 'حسب الجهاز'], ['paper', 'ورقة'], ['board', 'سبورة']]} /></div>
      <Flag k="hideThumbnails" title="أغلفة نصية بدل الصور">يعرض العنوان بخط كبير، وما يحمّل صور يوتيوب.</Flag>

      <h2>التطبيق</h2>
      <div className="set"><span className="set-text"><b>{status.update ? `نزلت نسخة ${status.update.version}` : `نسختك ${status.version}`}</b><small>{status.update?.error || (status.update ? `نسختك الحالية ${status.version}.` : 'يتأكد من التحديثات لحاله، وما يثبّت شي إلا بموافقتك.')}</small></span>
        {status.update ? <UpdateButton /> : <button className="btn" disabled={!!busy} onClick={() => run('update', async () => { await api('POST', 'update', { check: true }); await refreshStatus(); if (!getState().status?.update) toast('عندك آخر نسخة.'); })}>{busy === 'update' ? 'يتأكد' : 'تأكد الآن'}</button>}</div>

      <h2>النسخ الاحتياطي</h2>
      <div className="set"><span className="set-text"><b>المفضلة والملاحظات والتصنيفات</b><small>ملف واحد تقدر تنقله لجهاز ثاني.</small></span>
        <span className="acts"><a className="btn" href="/api/export">احفظ نسخة</a><button className="btn" onClick={() => file.current?.click()}>استورد نسخة</button></span>
        <input ref={file} type="file" accept=".json" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) await attempt((async () => { let d; try { d = JSON.parse(await f.text()); } catch { throw new Error('الملف تالف أو ليس نسخة احتياطية.'); } await api('POST', 'import', d); await refresh(); toast('استوردنا النسخة.'); })()); }} /></div>
      <div className="set"><span className="set-text"><b>أوقف التطبيق</b><small>يوقف الخدمة في الخلفية، ومعها التنبيهات وMCP. يرجع يشتغل لما تفتح التطبيق.</small></span><button className="btn" onClick={() => attempt(api('POST', 'quit')).then(() => toast('توقف التطبيق. تقدر تقفل النافذة.'))}>أوقف</button></div>
      <p className="hint">تطبيق الدحيح {status.version}. مشروع معجبين غير رسمي، لا يتبع أحمد الغندور ولا برنامج الدحيح ولا يوتيوب ولا القنوات الناشرة.</p>
    </div>
  );
}
