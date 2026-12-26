import { useSyncExternalStore } from 'react';
import type { Episode, Journey, Settings, Status } from '../shared/types.ts';
import { api } from './api.ts';

interface State { episodes: Episode[]; byId: Map<string, Episode>; settings: Settings | null; status: Status | null; journey: Journey | null; toast: string; loaded: boolean }
let state: State = { episodes: [], byId: new Map(), settings: null, status: null, journey: null, toast: '', loaded: false };
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach(f => f()); };
export const useStore = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => state);
export const getState = () => state;

const put = (episodes: Episode[]) => set({ episodes, byId: new Map(episodes.map(e => [e.id, e])), loaded: true });
const swap = (e: Episode) => put(state.episodes.map(x => (x.id === e.id ? e : x)));

let timer = 0;
export function toast(msg: string) { set({ toast: msg }); clearTimeout(timer); timer = window.setTimeout(() => set({ toast: '' }), 5000); }
export const attempt = async <T,>(p: Promise<T>): Promise<T | undefined> => { try { return await p; } catch (e) { toast((e as Error).message); } };

export const refresh = async () => put(await api<Episode[]>('GET', 'episodes'));
export const refreshStatus = async () => set({ status: await api<Status>('GET', 'status') });
export const refreshJourney = async () => set({ journey: await api<Journey>('GET', 'journey') });
type Patch = Partial<Pick<Episode, 'favorite' | 'watched' | 'tags' | 'category' | 'position' | 'seconds'>> & { spent?: number; finished?: boolean };
export async function patch(id: string, { spent, finished, ...p }: Patch) {
  const e = state.byId.get(id);
  if (e) swap({ ...e, ...p, ...(p.watched !== undefined ? { position: 0, isNew: e.isNew && !p.watched } : {}) });
  try { swap(await api<Episode>('PATCH', `episodes/${id}`, { ...p, spent, finished })); if (spent || finished || p.watched !== undefined) void refreshJourney(); } catch (err) { if (e) swap(e); toast((err as Error).message); }
}
export async function saveSettings(p: Partial<Settings>) { if (state.settings) set({ settings: { ...state.settings, ...p } }); const s = await attempt(api<Settings>('PATCH', 'settings', p)); if (s) set({ settings: s }); void refreshStatus(); }

/** يثبّت التحديث، وينتظر النسخة الجديدة تشتغل، ويحدّث الصفحة */
export async function update() {
  const want = state.status?.update?.version;
  if (!want || state.status?.update?.state !== 'ready') return;
  set({ status: { ...state.status, update: { version: want, state: 'installing', error: '' } } });
  if (!await attempt(api('POST', 'update'))) return void refreshStatus().catch(() => {});
}
/** أي نافذة مفتوحة تنتقل للنسخة الجديدة لحالها بعد التحديث */
async function followUpdate() {
  const was = state.status?.version;
  const now = await api<{ version: string }>('GET', 'ping').catch(() => null);
  if (now && was && now.version !== was) location.reload();
}

export async function boot(onOpen: (id: string, at: number) => void) {
  set({ settings: await api<Settings>('GET', 'settings') });
  await Promise.all([refresh(), refreshStatus(), refreshJourney()]);
  const handle = async (raw: string, leader: boolean) => {
    const { type, data } = JSON.parse(raw);
    if (type === 'episode') { swap(await api<Episode>('GET', `episodes/${data.id}`)); void refreshStatus(); }
    else if (type === 'synced') { await refresh(); void refreshStatus(); }
    else if (type === 'status') void refreshStatus();
    else if (type === 'back') void followUpdate();
    else if (type === 'open' && leader) onOpen(data.id, data.at);
  };
  // المتصفح يسمح بستة اتصالات للموقع الواحد. نافذة وحدة تستقبل الأحداث وتوزّعها على الباقي، وإذا انقفلت تستلم غيرها.
  const bus = new BroadcastChannel('eldaheeh');
  bus.onmessage = m => void handle(m.data, false);
  void navigator.locks.request('eldaheeh-events', () => new Promise<never>(() => {
    const es = new EventSource('/api/events');
    let lost = false;
    es.onopen = () => { if (lost) { lost = false; bus.postMessage('{"type":"back"}'); void followUpdate(); void refresh(); } };
    es.onerror = () => { lost = true; };
    es.onmessage = m => { bus.postMessage(m.data); void handle(m.data, true); };
  }));
}
