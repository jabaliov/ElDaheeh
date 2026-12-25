import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/alexandria/wght.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import './style.css';
import { go } from './cards.tsx';
import { Icon } from './icons.tsx';
import { arrowNav } from './nav.ts';
import { Player, player, toggleFullscreen } from './player.tsx';
import { boot, useStore } from './store.ts';
import { Empty, Home, Library, Notes, SettingsView, Speech } from './views.tsx';
import { Watch } from './watch.tsx';

function useRoute() {
  const read = () => { const [p, q = ''] = location.hash.replace(/^#/, '').split('?'); return { path: p.split('/').filter(Boolean), params: new URLSearchParams(q) }; };
  const [r, set] = useState(read);
  useEffect(() => { const f = () => set(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}
const NAV = [['', 'home', 'الرئيسية'], ['library', 'grid', 'كل الحلقات'], ['favorites', 'star', 'المفضلة'], ['notes', 'note', 'ملاحظاتي'], ['speech', 'speech', 'ابحث في الكلام'], ['settings', 'gear', 'الإعدادات']];

function App() {
  const { path, params } = useRoute();
  const { byId, toast, settings, loaded } = useStore();
  const [fail, setFail] = useState('');
  const [play, setPlay] = useState<{ id: string; at: number; n: number } | null>(null);
  const page = path[0] ?? '';
  const watching = page === 'watch' ? path[1] : undefined;

  useEffect(() => { boot((id, at) => go(`/watch/${id}?t=${Math.floor(at)}&k=${Date.now()}`)).catch(e => setFail(e.message)); }, []);
  const t = params.get('t'), k = params.get('k');
  useEffect(() => { if (watching) setPlay(p => (p?.id === watching && t === null ? p : { id: watching, at: Number(t) || 0, n: (p?.n ?? 0) + 1 })); }, [watching, t, k]);
  useEffect(() => { scrollTo(0, 0); }, [page, watching]);
  useEffect(() => { document.documentElement.dataset.theme = settings?.theme ?? 'auto'; }, [settings?.theme]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches('input,textarea,select')) { if (e.key === 'Escape') (e.target as HTMLElement).blur(); else arrowNav(e); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'KeyF') toggleFullscreen();
      else if (e.code === 'KeyK') player.toggle();
      else if (e.key === '/') { e.preventDefault(); document.getElementById('q')?.focus(); }
      else if (e.key === 'Escape' && !document.fullscreenElement && location.hash.length > 2) history.back();
      else arrowNav(e);
    };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, []);

  const ep = play && byId.get(play.id);
  const shown = watching ? byId.get(watching) : undefined;
  return (
    <>
      <nav className="side" aria-label="القائمة">
        <a className="brand" href="#/"><img src="/icon.svg" alt="" width="40" height="40" /><b>هامش</b></a>
        {NAV.map(([p, i, n]) => <a key={p} href={`#/${p}`} data-nav aria-current={page === p ? 'page' : undefined}><Icon n={i} /><span>{n}</span></a>)}
      </nav>
      <main>
        <form className="top" role="search" onSubmit={e => { e.preventDefault(); const v = new FormData(e.currentTarget).get('q') as string; go(v.trim() ? `/library?q=${encodeURIComponent(v.trim())}` : '/library'); }}>
          <Icon n="search" /><input id="q" name="q" key={page === 'library' ? params.get('q') : page} defaultValue={page === 'library' ? params.get('q') ?? '' : ''} placeholder="ابحث عن حلقة" aria-label="ابحث عن حلقة" autoComplete="off" />
        </form>
        {fail ? <Empty title="ما قدرنا نفتح المكتبة">{fail}</Empty>
          : page === '' ? <Home /> : page === 'library' ? <Library params={params} /> : page === 'favorites' ? <Library params={params} favorites />
          : page === 'notes' ? <Notes /> : page === 'speech' ? <Speech params={params} /> : page === 'settings' ? <SettingsView />
          : shown ? <Watch ep={shown} /> : loaded && <Empty title="الحلقة غير موجودة">يمكن انحذفت من يوتيوب. <a href="#/library">ارجع لكل الحلقات</a></Empty>}
      </main>
      {ep && play && <Player key="player" ep={ep} start={play.at} nonce={play.n} docked={watching === ep.id} onExpand={() => go(`/watch/${ep.id}`)} onClose={() => setPlay(null)} />}
      <div className={toast ? 'toast show' : 'toast'} role="status">{toast}</div>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
