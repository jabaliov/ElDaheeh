import { useMemo, useState, type CSSProperties } from 'react';
import tracksJson from '../../data/tracks.json';
import { CATEGORIES } from '../shared/categories.ts';
import type { Episode, Track } from '../shared/types.ts';
import { clock, count, dateText } from './api.ts';
import { Icon } from './icons.tsx';
import { patch, useStore } from './store.ts';
import { Tick } from './ui.tsx';

export const cat = (id: string) => CATEGORIES.find(c => c.id === id)!;
export const go = (h: string) => { location.hash = h; };
export const watchHref = (e: Episode, t = e.position, track?: string) => {
  const q = [t ? `t=${Math.floor(t)}` : '', track ? `track=${track}` : ''].filter(Boolean).join('&');
  return `#/watch/${e.id}${q ? `?${q}` : ''}`;
};
export const MINUTES: [string, string, string, string] = ['دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة'];
export const minutes = (s: number) => count(Math.max(1, Math.round(s / 60)), MINUTES);
export const left = (e: Episode) => Math.max(0, e.seconds - e.position);

export interface LiveTrack extends Track { list: Episode[]; done: number; next: Episode | undefined }
export function useTracks(): LiveTrack[] {
  const { byId } = useStore();
  return useMemo(() => (tracksJson as Track[]).map(t => {
    const list = t.episodes.map(id => byId.get(id)).filter((e): e is Episode => !!e);
    return { ...t, list, done: list.filter(e => e.watched).length, next: list.find(e => !e.watched) };
  }).filter(t => t.list.length > 2), [byId]);
}

export function Thumb({ e, big }: { e: Episode; big?: boolean }) {
  const { settings } = useStore();
  const sizes = big ? ['maxresdefault', 'hqdefault'] : ['mqdefault'];
  const [n, setN] = useState(0);
  const text = !settings || settings.hideThumbnails || n >= sizes.length;
  return (
    <div className={text ? 'thumb cover' : 'thumb'} style={{ '--c': cat(e.category).color } as CSSProperties}>
      {text ? <span className={e.title.length > 42 ? 'cover-title long' : 'cover-title'}>{e.title}</span>
        : <img key={n} loading={big ? 'eager' : 'lazy'} alt="" src={`https://i.ytimg.com/vi/${e.id}/${sizes[n]}.jpg`} onError={() => setN(n + 1)}
            onLoad={x => { if (x.currentTarget.naturalWidth <= 120) setN(n + 1); }} />}
      {e.seconds > 0 && !big && <span className="len">{clock(e.seconds)}</span>}
      {e.position > 0 && e.seconds > 0 && <span className="bar"><i style={{ width: `${Math.min(100, (e.position / e.seconds) * 100)}%` }} /></span>}
    </div>
  );
}

export function Card({ e, track }: { e: Episode; track?: string }) {
  return (
    <article className={e.watched ? 'card seen' : 'card'}>
      <a className="card-link" href={watchHref(e, e.position, track)} data-nav><Thumb e={e} /><h3>{e.title}</h3></a>
      <div className="card-meta">
        <span>{e.isNew ? <b className="new">جديدة</b> : e.position > 30 && e.seconds ? `باقي ${minutes(left(e))}` : dateText(e.published)}</span>
        <span className="card-act">
          <button className={e.watched ? 'ic seen-on' : 'ic'} aria-pressed={e.watched} title={e.watched ? 'شفتها' : 'علّمها كمشاهَدة'} aria-label={`شفتها: ${e.title}`} onClick={() => patch(e.id, { watched: !e.watched })}>{e.watched ? <Tick size="1.25rem" /> : <Icon n="check" />}</button>
          <button className={e.favorite ? 'ic fav' : 'ic'} aria-pressed={e.favorite} title={e.favorite ? 'في المفضلة' : 'أضف للمفضلة'} aria-label={`المفضلة: ${e.title}`} onClick={() => patch(e.id, { favorite: !e.favorite })}><Icon n="star" fill={e.favorite} /></button>
        </span>
      </div>
    </article>
  );
}

export function Row({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  return (
    <section className="row">
      <header><h2>{title}</h2>{href && <a href={href} data-nav>عرض الكل</a>}</header>
      <div className="strip">{children}</div>
    </section>
  );
}
export const EpisodeRow = ({ title, href, list }: { title: string; href?: string; list: Episode[] }) =>
  list.length ? <Row title={title} href={href}>{list.slice(0, 14).map(e => <Card key={e.id} e={e} />)}</Row> : null;

/** غلاف كراسة عليه ملصق: المسار مو حلقة، فشكله غير */
export function TrackCard({ t }: { t: LiveTrack }) {
  const lead = t.next ?? t.list[0];
  return (
    <a className="book" href={`#/track/${t.id}`} data-nav style={{ '--c': cat(lead.category).color } as CSSProperties}>
      <span className="label"><b>{t.name}</b><small>{t.hook}</small></span>
      <span className="book-foot"><span>{t.done === t.list.length ? 'مكتمل' : t.done ? `شفت ${t.done} من ${t.list.length}` : count(t.list.length, ['حلقة واحدة', 'حلقتان', 'حلقات', 'حلقة'])}</span><Steps t={t} /></span>
    </a>
  );
}
export const Steps = ({ t }: { t: LiveTrack }) => <span className="steps" aria-hidden="true">{t.list.map(e => <i key={e.id} className={e.watched ? 'on' : ''} />)}</span>;

export function Grid({ list }: { list: Episode[] }) {
  const [n, setN] = useState(60);
  return (
    <>
      <div className="grid">{list.slice(0, n).map(e => <Card key={e.id} e={e} />)}</div>
      {list.length > n && <button className="btn more" onClick={() => setN(n + 120)}>اعرض المزيد ({list.length - n})</button>}
    </>
  );
}
