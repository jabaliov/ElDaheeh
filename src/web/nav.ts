/** تنقل بالأسهم بين العناصر، للريموت ولوحة المفاتيح على شاشة كبيرة */
const FOCUSABLE = 'a[href]:not([tabindex="-1"]),button:not(:disabled),select,input:not([type=hidden]):not([hidden]),textarea';
export function arrowNav(ev: KeyboardEvent) {
  const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[ev.key];
  if (!dir || ev.altKey || ev.metaKey || ev.ctrlKey) return;
  const cur = document.activeElement as HTMLElement | null;
  if (cur?.matches('textarea,select') || (cur?.matches('input') && dir[0])) return;
  const all = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(e => e.offsetParent !== null);
  if (!cur || cur === document.body) { (document.querySelector<HTMLElement>('[data-autofocus]') ?? all[0])?.focus(); ev.preventDefault(); return; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best: HTMLElement | null = null, score = Infinity;
  for (const e of all) {
    if (e === cur) continue;
    const b = e.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
    const along = dx * dir[0] + dy * dir[1];
    const gap = dir[0] ? (dx > 0 ? b.left - a.right : a.left - b.right) : (dy > 0 ? b.top - a.bottom : a.top - b.bottom);
    if (along <= 4 || gap < -8) continue;
    const s = Math.max(0, gap) + Math.abs(dir[0] ? dy : dx) * (dir[0] ? 4 : 0.6);
    if (s < score) { score = s; best = e; }
  }
  if (best) { ev.preventDefault(); best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
}
