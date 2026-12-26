import { useMemo, useState } from 'react';
import { CATEGORIES } from '../shared/categories.ts';
import { SOURCES, type Episode, type Journey } from '../shared/types.ts';
import { count, EPISODES } from './api.ts';
import { cat, EpisodeRow, go, left, minutes, Row, Thumb, TrackCard, useTracks, watchHref } from './cards.tsx';
import { Icon } from './icons.tsx';
import { attempt, saveSettings, toast, update, useStore } from './store.ts';
import { Praise, Tick } from './ui.tsx';

export const Empty = ({ title, children }: { title: string; children: React.ReactNode }) => <div className="empty"><h2>{title}</h2><p>{children}</p></div>;
const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/** ترشيح ثابت طول اليوم، من اهتمامات المستخدم */
function pickOfDay(all: Episode[], interests: string[]): Episode | undefined {
  const pool = all.filter(e => !e.watched && e.position < 30 && e.seconds > 600);
  const liked = pool.filter(e => interests.includes(e.category));
  const l = liked.length ? liked : pool;
  const d = new Date();
  return l[(d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) * 7919 % (l.length || 1)];
}

export const releasePage = (v: string) => `https://github.com/jabaliov/ElDaheeh/releases/tag/v${v}`;
export function UpdateButton() {
  const u = useStore().status?.update;
  if (!u) return null;
  if (u.state === 'manual') return <a className="btn main" href={releasePage(u.version)} target="_blank" rel="noreferrer">حمّلها</a>;
  return <button className="btn main" data-nav disabled={u.state === 'installing'} onClick={() => void update()}>{u.state === 'installing' ? 'يحدّث، لحظات' : 'حدّث الآن'}</button>;
}
function Update() {
  const { status, settings } = useStore();
  const u = status?.update;
  if (!u || !settings || (u.state !== 'installing' && settings.dismissed.includes(`update-${u.version}`))) return null;
  return (
    <aside className="tip" role="status"><p><b>نزلت نسخة {u.version}.</b> {u.error || (u.state === 'manual' ? 'هذه تتحمّل كاملة وتنحط مكان القديمة.' : 'تتثبّت بضغطة ويرجع التطبيق لحاله. مفضلتك وملاحظاتك تبقى.')}</p>
      <span className="acts"><UpdateButton />{u.state !== 'installing' && <button className="btn quiet" onClick={() => saveSettings({ dismissed: [...settings.dismissed, `update-${u.version}`] })}>بعدين</button>}</span></aside>
  );
}

export function Home() {
  const { episodes, loaded, settings, journey, status } = useStore();
  const tracks = useTracks();
  const all = useMemo(() => episodes.filter(e => e.kind === 'episode'), [episodes]);
  if (!loaded || !settings) return null;
  if (!all.length) return <Empty title="المكتبة فاضية">افتح الإعدادات واضغط «تحديث» عشان نجيب الحلقات من يوتيوب.</Empty>;
  const resume = all.filter(e => e.position > 30 && !e.watched).sort((a, b) => b.lastWatched - a.lastWatched);
  const fresh = all.find(e => e.isNew);
  const lead = resume[0] ?? fresh ?? pickOfDay(all, settings.interests) ?? all[0];
  const open = resume[0] === lead;
  const order = [...CATEGORIES].filter(c => c.id !== 'misc').sort((a, b) => +settings.interests.includes(b.id) - +settings.interests.includes(a.id));
  const shelf = [...tracks].sort((a, b) => rank(b) - rank(a));
  return (
    <>
      <Update />
      <section className="lead">
        <a className="lead-thumb" href={watchHref(lead)} tabIndex={-1} aria-hidden="true"><Thumb e={lead} big /></a>
        <div className="lead-text">
          <h1>{open ? `باقي ${minutes(left(lead))} وتخلصها` : lead === fresh ? 'نزلت حلقة جديدة' : 'حلقتك اليوم'}</h1>
          <p className="lead-title">{lead.title}</p>
          <p className="sub">{cat(lead.category).name}، من {SOURCES[lead.source]}</p>
          <a className="btn main big" href={watchHref(lead)} data-nav data-autofocus><Icon n="play" fill />{open ? 'كمّلها' : lead.seconds ? `شغّلها، ${minutes(lead.seconds)}` : 'شغّلها'}</a>
        </div>
      </section>
      <div className="band">
        {settings.encourage && journey && <Week j={journey} goal={settings.weeklyGoal} />}
        <HaveTime list={all} interests={settings.interests} />
      </div>
      {!settings.autostart && settings.notifications && (journey?.watched ?? 0) > 0 && !settings.dismissed.includes('autostart') && status && (
        <aside className="tip"><p><b>تبغى تعرف أول ما تنزل حلقة؟</b> خل التطبيق يشتغل مع بداية الجهاز، وينبهك والنافذة مقفلة.</p>
          <span className="acts"><button className="btn" onClick={() => attempt(saveSettings({ autostart: true })).then(() => toast('بننبهك بكل حلقة جديدة.'))}>نبّهني</button>
            <button className="btn quiet" onClick={() => saveSettings({ dismissed: [...settings.dismissed, 'autostart'] })}>لا شكراً</button></span></aside>
      )}
      {resume.length > 1 && <EpisodeRow title="بدأتها وما خلصتها" list={resume.slice(1)} />}
      <Row title="مسارات" href="#/tracks">{shelf.map(t => <TrackCard key={t.id} t={t} />)}</Row>
      <EpisodeRow title="آخر الحلقات" href="#/library" list={all} />
      {order.map(c => <EpisodeRow key={c.id} title={c.name} href={`#/library?cat=${c.id}`} list={all.filter(e => e.category === c.id && !e.watched)} />)}
    </>
  );
}
/** المسار اللي قربت تخلصه أول، والمكتمل آخر */
const rank = (t: { done: number; list: unknown[] }) => (t.done === t.list.length ? -1 : t.done / t.list.length);

export function goalText(done: number, goal: number): string {
  if (!goal) return done ? `خلصت ${count(done, EPISODES)} هذا الأسبوع` : 'صفحة جديدة لهذا الأسبوع';
  if (done >= goal) return done > goal ? `${count(done, EPISODES)}، فوق هدفك` : 'كمّلت هدف الأسبوع';
  return done ? `باقي ${count(goal - done, EPISODES)} على هدفك` : `هدفك ${count(goal, EPISODES)} هذا الأسبوع`;
}

function Week({ j, goal }: { j: Journey; goal: number }) {
  const today = new Date().getDay();
  const met = goal > 0 && j.finishedThisWeek >= goal;
  return (
    <section className="week" aria-label="دفتر الأسبوع">
      <header><h2>{goalText(j.finishedThisWeek, goal)}</h2>{met ? <Praise>ممتاز</Praise> : <span className="sub">{`شفت ${j.watched} من ${j.total}`}</span>}</header>
      <ol>{j.week.map((d, i) => (
        <li key={d.day} className={i === today ? 'today' : i > today ? 'later' : ''}>
          <span className="marks">{d.finished ? Array.from({ length: Math.min(3, d.finished) }, (_, k) => <Tick key={k} />) : d.seconds > 60 ? <small>{Math.round(d.seconds / 60)} د</small> : null}</span>
          <span>{DAYS[i]}</span>
          <span className="vh">{d.finished ? `خلصت ${count(d.finished, EPISODES)}` : 'ما خلصت حلقة'}</span>
        </li>))}</ol>
    </section>
  );
}

function HaveTime({ list, interests }: { list: Episode[]; interests: string[] }) {
  const pick = (max: number) => {
    const fit = list.filter(e => !e.watched && e.seconds > 0 && left(e) <= max * 60 && left(e) > max * 30);
    const liked = fit.filter(e => interests.includes(e.category));
    const l = liked.length ? liked : fit;
    if (!l.length) return toast('ما بقي حلقات ما شفتها بهذه المدة. جرّب مدة ثانية.');
    go(watchHref(l[Math.floor(Math.random() * l.length)]).slice(1));
  };
  return (
    <section className="time"><h2>كم عندك وقت؟</h2><p className="sub">نختار لك حلقة ما شفتها وتكفي وقتك.</p>
      <div className="time-opts">{[10, 20, 30, 60].map(m => <button key={m} data-nav onClick={() => pick(m)}><b>{m}</b><small>{m === 10 ? 'دقائق' : 'دقيقة'}</small></button>)}</div>
    </section>
  );
}

export function Tracks() {
  const tracks = useTracks();
  return <><h1 className="page">مسارات</h1><p className="hint">حلقات مرتبة ورا بعض، كل مسار يحكي موضوعاً واحداً من أوله لآخره.</p><div className="shelf">{tracks.map(t => <TrackCard key={t.id} t={t} />)}</div></>;
}

export function TrackView({ id }: { id: string }) {
  const { loaded } = useStore();
  const t = useTracks().find(x => x.id === id);
  if (!loaded) return null;
  if (!t) return <Empty title="المسار غير موجود"><a href="#/tracks">ارجع للمسارات</a></Empty>;
  const time = t.list.filter(e => !e.watched).reduce((a, e) => a + left(e), 0);
  return (
    <div className="track-page">
      <header><div><h1 className="page">{t.name}</h1><p className="hint">{t.hook}. {t.next ? `باقي لك ${count(t.list.length - t.done, EPISODES)}، ${hours(time)}.` : ''}</p></div>
        {t.next ? <a className="btn main big" href={watchHref(t.next, t.next.position, t.id)} data-nav data-autofocus><Icon n="play" fill />{t.done || t.next.position > 30 ? 'كمّل المسار' : 'ابدأ المسار'}</a> : <Praise>ممتاز</Praise>}</header>
      <ol className="lesson">{t.list.map((e, i) => (
        <li key={e.id} className={e === t.next ? 'next' : ''}>
          <span className="num">{e.watched ? <Tick /> : i + 1}</span>
          <a href={watchHref(e, e.position, t.id)} data-nav><Thumb e={e} /><span><h2>{e.title}</h2><span className="sub">{e.watched ? 'شفتها' : e.position > 30 ? `باقي ${minutes(left(e))}` : minutes(e.seconds)}</span></span></a>
        </li>))}</ol>
    </div>
  );
}
export const hours = (s: number) => { const m = Math.round(s / 60); return m < 60 ? minutes(s) : count(Math.round(m / 60), ['حوالي ساعة', 'حوالي ساعتين', 'ساعات تقريباً', 'ساعة تقريباً']); };
