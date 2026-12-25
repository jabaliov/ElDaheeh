import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Episode } from '../shared/types.ts';
import { getState, patch } from './store.ts';
import { Icon } from './icons.tsx';

declare global { interface Window { YT: any; onYouTubeIframeAPIReady?: () => void } }
let ready: Promise<void> | null = null;
const loadApi = () => ready ??= new Promise((ok, no) => {
  window.onYouTubeIframeAPIReady = () => ok();
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  s.onerror = () => { ready = null; s.remove(); no(new Error('تعذّر الوصول إلى يوتيوب. تحقق من اتصال الإنترنت.')); };
  document.head.append(s);
});

let yt: any = null;
export const player = {
  time: (): number => yt?.getCurrentTime?.() ?? 0,
  seek: (t: number) => { yt?.seekTo?.(t, true); yt?.playVideo?.(); },
  toggle: () => (yt?.getPlayerState?.() === 1 ? yt.pauseVideo() : yt?.playVideo?.()),
};
export function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.getElementById('stage')?.requestFullscreen();
}

/** المشغّل يبقى في مكان واحد من الصفحة ولا ينتقل، فما ينقطع الفيديو لما تتصفح. */
export function Player({ ep, start, nonce, docked, onExpand, onClose, onEnd }: { ep: Episode; start: number; nonce: number; docked: boolean; onExpand: () => void; onClose: () => void; onEnd: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const cur = useRef(ep.id);
  const [error, setError] = useState('');
  const [box2, setBox] = useState<{ top: number; left: number; width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    if (!docked) { setBox(null); return; }
    const place = () => {
      const r = document.getElementById('slot')?.getBoundingClientRect();
      if (r) setBox({ top: r.top + scrollY, left: r.left + scrollX, width: r.width, height: r.height });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(document.documentElement);
    const slot = document.getElementById('slot');
    if (slot) ro.observe(slot);
    addEventListener('resize', place);
    return () => { ro.disconnect(); removeEventListener('resize', place); };
  }, [docked, ep.id]);

  useEffect(() => {
    let dead = false;
    const el = document.createElement('div');
    host.current!.append(el);
    loadApi().then(() => {
      if (dead) return;
      yt = new window.YT.Player(el, {
        videoId: cur.current, width: '100%', height: '100%',
        playerVars: { autoplay: 1, start: Math.floor(start), rel: 0, hl: 'ar', playsinline: 1, origin: location.origin },
        events: {
          onStateChange: (e: any) => { if (e.data === 0) finish(); if (e.data === 2) save(); },
          onError: (e: any) => setError([101, 150].includes(e.data) ? 'صاحب الفيديو لا يسمح بتشغيله خارج يوتيوب.' : 'تعذّر تشغيل الفيديو. قد يكون محذوفاً أو غير متاح في بلدك.'),
        },
      });
    }, e => setError(e.message));
    let last = 0;
    const done = new Set<string>();
    const finish = () => {
      if (done.has(cur.current)) return;
      done.add(cur.current);
      void patch(cur.current, { watched: true, finished: true });
      onEnd(cur.current);
    };
    const save = () => {
      const t = player.time(), d = yt?.getDuration?.() ?? 0, e = getState().byId.get(cur.current);
      if (!e || !t || Math.abs(t - last) < 3) return;
      // الوقت المحسوب هو وقت المشاهدة الفعلي، مو القفز بين الدقائق
      const step = t - last, spent = step > 0 && step < 20 ? step : 0;
      last = t;
      // آخر 5% من الحلقة عادةً ختام ومصادر
      if (d && t > d * 0.95) finish();
      else void patch(e.id, { position: t, spent, ...(e.seconds ? {} : { seconds: d }) });
    };
    const iv = setInterval(save, 8000);
    addEventListener('pagehide', save);
    return () => { dead = true; clearInterval(iv); removeEventListener('pagehide', save); save(); yt?.destroy?.(); yt = null; };
  }, []);

  useEffect(() => {
    if (cur.current === ep.id) { if (yt?.seekTo && start) player.seek(start); return; }
    cur.current = ep.id; setError('');
    yt?.loadVideoById?.({ videoId: ep.id, startSeconds: start });
  }, [ep.id, start, nonce]);

  return (
    <div id="stage" ref={box} className={docked ? 'stage docked' : 'stage mini'} style={docked && box2 ? box2 : undefined}>
      <div className="frame" ref={host} />
      {error && <div className="frame-error"><p>{error}</p><a className="btn" href={`https://www.youtube.com/watch?v=${ep.id}`} target="_blank" rel="noreferrer">افتح في يوتيوب</a></div>}
      {!docked && (
        <div className="mini-bar">
          <button className="mini-title" onClick={onExpand} title="ارجع للحلقة">{ep.title}</button>
          <button className="ic" onClick={onExpand} aria-label="كبّر المشغّل"><Icon n="expand" /></button>
          <button className="ic" onClick={onClose} aria-label="أغلق المشغّل"><Icon n="x" /></button>
        </div>
      )}
    </div>
  );
}
