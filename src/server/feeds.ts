import type { CatalogEpisode, Store } from './db.ts';
import type { SourceId } from '../shared/types.ts';

/** خلاصات RSS العامة من يوتيوب: آخر 15 فيديو من كل مصدر */
export const FEEDS: { source: SourceId; playlist: string; only?: RegExp }[] = [
  { source: 'kibreet', playlist: 'PLRCzrSHS5u_HQuXr15gOMCIK-E-57A5vd' },
  { source: 'nma', playlist: 'UUtJmfVv0a52Bu7BnJJtZXKw', only: /دح\u0651?يح/ },
  { source: 'da7ee7', playlist: 'UUqW7G8SmyeEeQYzLOk5tdSg' },
];

const REMOTE_CATALOG = 'https://raw.githubusercontent.com/jabaliov/ElDaheeh/main/data/catalog.json';

const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, e) =>
  ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'" })[e as string]!);

export function cleanTitle(t: string): string {
  return t.replace(/\s+/g, ' ')
    .replace(/^\s*الدح\u0651?يح\s*[|\-–:]+\s*/, '')
    .replace(/\s*[|\-–]+\s*الدح\u0651?يح\s*$/, '')
    .trim();
}

export function parseFeed(xml: string, source: SourceId, only?: RegExp): CatalogEpisode[] {
  const out: CatalogEpisode[] = [];
  for (const [, e] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const id = e.match(/<yt:videoId>([\w-]{11})</)?.[1];
    const title = unescape(e.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '');
    const published = e.match(/<published>(\d{4}-\d\d-\d\d)/)?.[1];
    if (!id || !title || !published || (only && !only.test(title))) continue;
    const short = /youtube\.com\/shorts\//.test(e) || /#shorts?\b/i.test(title);
    out.push({ id, title: cleanTitle(title), source, seconds: 0, published, kind: short ? 'short' : 'episode' });
  }
  return out;
}

export function readCatalog(json: any): CatalogEpisode[] {
  return (json?.episodes ?? []).filter((e: any) => /^[\w-]{11}$/.test(e?.id) && typeof e.title === 'string');
}

export async function sync(store: Store): Promise<CatalogEpisode[]> {
  const added: CatalogEpisode[] = [];
  const errors: string[] = [];
  // الفهرس الكامل من المستودع مرة في اليوم: يعوّض أي حلقات فاتت الخلاصات
  if (Date.now() - Number(store.kv('catalogSync') ?? 0) > 864e5) {
    try {
      const r = await fetch(REMOTE_CATALOG, { signal: AbortSignal.timeout(15000) });
      if (r.ok) { added.push(...store.upsert(readCatalog(await r.json()), true)); store.setKv('catalogSync', String(Date.now())); }
    } catch { /* الخلاصات تكفي */ }
  }
  await Promise.all(FEEDS.map(async f => {
    try {
      const r = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${f.playlist}`, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      added.push(...store.upsert(parseFeed(await r.text(), f.source, f.only), true));
    } catch (e) { errors.push((e as Error).message); }
  }));
  store.setKv('syncError', errors.length === FEEDS.length ? 'تعذّر الوصول إلى يوتيوب. تحقق من اتصال الإنترنت.' : '');
  if (errors.length < FEEDS.length) store.setKv('lastSync', String(Date.now()));
  return added;
}
