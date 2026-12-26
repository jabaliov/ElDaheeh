export async function api<T>(method: string, path: string, data?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/${path}`, { method, headers: { 'x-eldaheeh': '1', ...(data ? { 'content-type': 'application/json' } : {}) }, body: data ? JSON.stringify(data) : undefined });
  } catch { throw new Error('خدمة التطبيق متوقفة. أعد فتح التطبيق.'); }
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? 'حدث خطأ غير متوقع.');
  return j;
}
export const clock = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(Math.floor(s % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
};
const plural = new Intl.PluralRules('ar');
export function count(n: number, [one, two, few, many]: [string, string, string, string]) {
  const k = plural.select(n);
  return n === 0 ? `0 ${many}` : k === 'one' ? one : k === 'two' ? two : k === 'few' ? `${n} ${few}` : `${n} ${many}`;
}
export const EPISODES: [string, string, string, string] = ['حلقة واحدة', 'حلقتان', 'حلقات', 'حلقة'];
export const dateText = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('ar-u-nu-latn-ca-gregory', { year: 'numeric', month: 'long' });
