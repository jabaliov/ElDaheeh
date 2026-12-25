import { useState } from 'react';
import { CATEGORIES } from '../shared/categories.ts';
import type { Episode } from '../shared/types.ts';
import { clock, dateText } from './api.ts';
import { Icon } from './icons.tsx';
import { patch, useStore } from './store.ts';

export const cat = (id: string) => CATEGORIES.find(c => c.id === id)!;
export const go = (h: string) => { location.hash = h; };
export const watchHref = (e: Episode, t = e.position) => `#/watch/${e.id}${t ? `?t=${Math.floor(t)}` : ''}`;

export function Thumb({ e, big }: { e: Episode; big?: boolean }) {
  const { settings } = useStore();
  const [bad, setBad] = useState(false);
  const text = !settings || settings.hideThumbnails || bad;
  return (
    <div className={text ? 'thumb cover' : 'thumb'} style={{ '--c': cat(e.category).color } as React.CSSProperties}>
      {text ? <span className={e.title.length > 42 ? 'cover-title long' : 'cover-title'}>{e.title}</span>
        : <img loading="lazy" alt="" src={`https://i.ytimg.com/vi/${e.id}/${big ? 'hqdefault' : 'mqdefault'}.jpg`} onError={() => setBad(true)} />}
      {e.seconds > 0 && <span className="len">{clock(e.seconds)}</span>}
      {e.position > 0 && e.seconds > 0 && <span className="bar"><i style={{ width: `${Math.min(100, (e.position / e.seconds) * 100)}%` }} /></span>}
    </div>
  );
}

export function Card({ e }: { e: Episode }) {
  return (
    <article className={e.watched ? 'card seen' : 'card'}>
      <a className="card-link" href={watchHref(e)} data-nav>
        <Thumb e={e} />
        <h3>{e.title}</h3>
      </a>
      <div className="card-meta">
        <span>{e.isNew ? <b className="new">جديدة</b> : dateText(e.published)}</span>
        <span className="card-act">
          <button className={e.watched ? 'ic on' : 'ic'} aria-pressed={e.watched} title={e.watched ? 'شفتها' : 'علّمها كمشاهَدة'} aria-label={`شفتها: ${e.title}`} onClick={() => patch(e.id, { watched: !e.watched })}><Icon n="check" /></button>
          <button className={e.favorite ? 'ic fav' : 'ic'} aria-pressed={e.favorite} title={e.favorite ? 'في المفضلة' : 'أضف للمفضلة'} aria-label={`المفضلة: ${e.title}`} onClick={() => patch(e.id, { favorite: !e.favorite })}><Icon n="star" fill={e.favorite} /></button>
        </span>
      </div>
    </article>
  );
}

export function Row({ title, href, list }: { title: string; href?: string; list: Episode[] }) {
  if (!list.length) return null;
  return (
    <section className="row">
      <header><h2>{title}</h2>{href && <a href={href} data-nav>عرض الكل</a>}</header>
      <div className="strip">{list.slice(0, 14).map(e => <Card key={e.id} e={e} />)}</div>
    </section>
  );
}

export function Grid({ list }: { list: Episode[] }) {
  const [n, setN] = useState(60);
  return (
    <>
      <div className="grid">{list.slice(0, n).map(e => <Card key={e.id} e={e} />)}</div>
      {list.length > n && <button className="btn more" onClick={() => setN(n + 120)}>اعرض المزيد ({list.length - n})</button>}
    </>
  );
}
