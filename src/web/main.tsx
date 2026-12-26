import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/alexandria/wght.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/aref-ruqaa/arabic-700.css';
import './tokens.css';
import './style.css';
import { I18nProvider } from 'react-aria-components';
import { go } from './cards.tsx';
import { Icon } from './icons.tsx';
import { arrowNav } from './nav.ts';
import { Player, player, toggleFullscreen } from './player.tsx';
import { boot, useStore } from './store.ts';
import { Empty, Home, Tracks, TrackView } from './home.tsx';
import { Library, Notes, SettingsView, Speech } from './views.tsx';
import { Welcome } from './welcome.tsx';
import { Watch } from './watch.tsx';

function useRoute() {
  const read = () => { const [p, q = ''] = location.hash.replace(/^#/, '').split('?'); return { path: p.split('/').filter(Boolean), params: new URLSearchParams(q) }; };
  const [r, set] = useState(read);
  useEffect(() => { const f = () => set(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}
const NAV = [['', 'home', 'الرئيسية'], ['library', 'grid', 'كل الحلقات'], ['tracks', 'book', 'مسارات'], ['favorites', 'star', 'المفضلة'], ['notes', 'note', 'ملاحظاتي'], ['speech', 'speech', 'ابحث في الكلام'], ['settings', 'gear', 'الإعدادات']];

function App() {
  const { path, params } = useRoute();
  const { byId, toast, settings, loaded } = useStore();
  const [fail, setFail] = useState('');
  const [play, setPlay] = useState<{ id: string; at: number; n: number } | null>(null);
  const [ended, setEnded] = useState('');
  const page = path[0] ?? '';
  const watching = page === 'watch' ? path[1] : undefined;

  useEffect(() => { boot((id, at) => go(`/watch/${id}?t=${Math.floor(at)}&k=${Date.now()}`)).catch(e => setFail(e.message)); }, []);
  const t = params.get('t'), k = params.get('k');
  useEffect(() => { if (watching) setPlay(p => (p?.id === watching && t === null ? p : { id: watching, at: Number(t) || 0, n: (p?.n ?? 0) + 1 })); }, [watching, t, k]);
  useEffect(() => { scrollTo(0, 0); }, [page, watching]);
  useEffect(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const f = () => { const t = settings?.theme ?? 'auto'; document.documentElement.dataset.theme = t === 'auto' ? (dark.matches ? 'board' : 'paper') : t; };
    f(); dark.addEventListener('change', f); return () => dark.removeEventListener('change', f);
  }, [settings?.theme]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      // القوائم المفتوحة تدير أسهمها بنفسها
      if (el.closest('[role=listbox],[role=dialog]')) return;
      if (el.matches('[aria-haspopup=listbox]') && e.key.startsWith('Arrow')) { e.stopPropagation(); return arrowNav(e); }
      if (e.defaultPrevented) return;
      if ((e.target as HTMLElement).matches('input,textarea,select')) { if (e.key === 'Escape') (e.target as HTMLElement).blur(); else arrowNav(e); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'KeyN' && document.getElementById('note')) { e.preventDefault(); document.getElementById('note')!.focus(); }
      else if (e.code === 'KeyF') toggleFullscreen();
      else if (e.code === 'KeyK') player.toggle();
      else if (e.key === '/') { e.preventDefault(); document.getElementById('q')?.focus(); }
      else if (e.key === 'Escape' && !document.fullscreenElement && location.hash.length > 2) history.back();
      else arrowNav(e);
    };
    addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true);
  }, []);

  const ep = play && byId.get(play.id);
  const mini = !!ep && watching !== ep.id;
  useEffect(() => { document.documentElement.classList.toggle('has-video', mini); }, [mini]);
  const shown = watching ? byId.get(watching) : undefined;
  if (settings && !settings.onboarded && loaded && page === '') return <Welcome />;
  return (
    <>
      <nav className="side" aria-label="القائمة">
        <a className="brand" href="#/"><img src="/icon.svg" alt="" width="40" height="40" /><b>الدحيح<small>مكتبة غير رسمية</small></b></a>
        {NAV.map(([p, i, n]) => <a key={p} href={`#/${p}`} data-nav aria-current={page === p || (p === 'tracks' && page === 'track') ? 'page' : undefined}><Icon n={i} /><span>{n}</span></a>)}
      </nav>
      <main>
        <form className="top" role="search" onSubmit={e => { e.preventDefault(); const v = new FormData(e.currentTarget).get('q') as string; go(v.trim() ? `/library?q=${encodeURIComponent(v.trim())}` : '/library'); }}>
          <Icon n="search" /><input id="q" name="q" key={page === 'library' ? params.get('q') : page} defaultValue={page === 'library' ? params.get('q') ?? '' : ''} placeholder="ابحث عن حلقة" aria-label="ابحث عن حلقة" autoComplete="off" />
        </form>
        {fail ? <Empty title="ما قدرنا نفتح المكتبة">{fail}</Empty>
          : page === '' ? <Home /> : page === 'library' ? <Library params={params} /> : page === 'favorites' ? <Library params={params} favorites />
          : page === 'tracks' ? <Tracks /> : page === 'track' ? <TrackView id={path[1]} /> : page === 'notes' ? <Notes /> : page === 'speech' ? <Speech params={params} /> : page === 'settings' ? <SettingsView />
          : shown ? <Watch ep={shown} trackId={params.get('track')} ended={ended === shown.id} /> : loaded && <Empty title="الحلقة غير موجودة">يمكن انحذفت من يوتيوب. <a href="#/library">ارجع لكل الحلقات</a></Empty>}
      </main>
      {ep && play && <Player key="player" ep={ep} start={play.at} nonce={play.n} docked={watching === ep.id} onExpand={() => go(`/watch/${ep.id}`)} onClose={() => setPlay(null)} onEnd={setEnded} />}
      <div className={toast ? 'toast show' : 'toast'} role="status">{toast}</div>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<I18nProvider locale="ar-SA-u-nu-latn"><App /></I18nProvider>);
