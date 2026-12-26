import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { guessCategory, normalizeArabic, type CategoryId } from '../shared/categories.ts';
import { OLD } from './migrate.ts';
import type { Episode, Hit, Journey, Note, Segment, Settings, SourceId, Kind } from '../shared/types.ts';

export function dataDir(): string {
  const home = os.homedir();
  const dir = process.env.ELDAHEEH_DATA
    ?? (process.platform === 'darwin' ? path.join(home, 'Library', 'Application Support', 'ElDaheeh')
      : process.platform === 'win32' ? path.join(process.env.APPDATA ?? home, 'ElDaheeh')
      : path.join(process.env.XDG_DATA_HOME ?? path.join(home, '.local', 'share'), 'eldaheeh'));
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export interface CatalogEpisode {
  id: string; title: string; source: SourceId; seconds: number; published: string; kind: Kind; category?: CategoryId;
}

export const DEFAULT_SETTINGS: Settings = {
  notifications: true, autostart: false, tvSharing: false, theme: 'auto', hideThumbnails: false,
  encourage: true, weeklyGoal: 3, interests: [], onboarded: false, dismissed: [],
};

/** مدة تعتبر بعدها الحلقة الجديدة «قديمة» */
const NEW_FOR = 14 * 864e5;

export class Store {
  db: DatabaseSync;
  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS episodes(
        id TEXT PRIMARY KEY, title TEXT NOT NULL, source TEXT NOT NULL, seconds INTEGER NOT NULL DEFAULT 0,
        published TEXT NOT NULL, kind TEXT NOT NULL, category TEXT NOT NULL, fresh_until INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS state(
        id TEXT PRIMARY KEY, favorite INTEGER NOT NULL DEFAULT 0, watched INTEGER NOT NULL DEFAULT 0,
        position REAL NOT NULL DEFAULT 0, last_watched INTEGER NOT NULL DEFAULT 0, category TEXT,
        updated INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS tags(id TEXT NOT NULL, tag TEXT NOT NULL, PRIMARY KEY(id, tag));
      CREATE TABLE IF NOT EXISTS notes(
        nid INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, at REAL, text TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS subtitles(
        id TEXT NOT NULL, lang TEXT NOT NULL, auto INTEGER NOT NULL, segments TEXT NOT NULL, PRIMARY KEY(id, lang));
      CREATE VIRTUAL TABLE IF NOT EXISTS speech USING fts5(
        norm, id UNINDEXED, lang UNINDEXED, start UNINDEXED, text UNINDEXED);
      CREATE TABLE IF NOT EXISTS activity(
        day TEXT NOT NULL, id TEXT NOT NULL, seconds REAL NOT NULL DEFAULT 0, finished INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day, id));
      CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT NOT NULL);
    `);
  }

  tx<T>(fn: () => T): T {
    this.db.exec('BEGIN');
    try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  kv(k: string): string | undefined {
    return (this.db.prepare('SELECT v FROM kv WHERE k=?').get(k) as { v: string } | undefined)?.v;
  }
  setKv(k: string, v: string) {
    this.db.prepare('INSERT INTO kv VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, v);
  }

  settings(): Settings { return { ...DEFAULT_SETTINGS, ...JSON.parse(this.kv('settings') ?? '{}') }; }
  saveSettings(patch: Partial<Settings>): Settings {
    const next = this.settings();
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[])
      if (patch[k] !== undefined && typeof patch[k] === typeof DEFAULT_SETTINGS[k] && Array.isArray(patch[k]) === Array.isArray(DEFAULT_SETTINGS[k])) (next as any)[k] = patch[k];
    next.weeklyGoal = Math.min(21, Math.max(0, Math.round(next.weeklyGoal) || 0));
    this.setKv('settings', JSON.stringify(next));
    return next;
  }

  /** يضيف الحلقات ويرجّع الجديد منها فقط */
  upsert(list: CatalogEpisode[], markNew: boolean): CatalogEpisode[] {
    const has = this.db.prepare('SELECT seconds FROM episodes WHERE id=?');
    const ins = this.db.prepare('INSERT INTO episodes VALUES(?,?,?,?,?,?,?,?)');
    const upd = this.db.prepare(`UPDATE episodes SET title=?, seconds=CASE WHEN ?>0 THEN ? ELSE seconds END,
      category=COALESCE(?, category) WHERE id=?`);
    const added: CatalogEpisode[] = [];
    this.tx(() => {
      for (const e of list) {
        if (has.get(e.id)) { upd.run(e.title, e.seconds, e.seconds, e.category ?? null, e.id); continue; }
        ins.run(e.id, e.title, e.source, e.seconds, e.published, e.kind, e.category ?? guessCategory(e.title), markNew ? Date.now() + NEW_FOR : 0);
        added.push(e);
      }
    });
    return added;
  }

  private row(r: any): Episode {
    return {
      id: r.id, title: r.title, source: r.source, seconds: r.seconds, published: r.published, kind: r.kind,
      category: r.user_category ?? r.category, favorite: !!r.favorite, watched: !!r.watched, position: r.position ?? 0,
      lastWatched: r.last_watched ?? 0, tags: r.tags ? JSON.parse(r.tags) : [], noteCount: r.note_count ?? 0,
      hasTranscript: !!r.has_transcript, isNew: r.fresh_until > Date.now() && !r.watched,
    };
  }
  private static SELECT = `SELECT e.*, s.favorite, s.watched, s.position, s.last_watched, s.category AS user_category,
    (SELECT json_group_array(tag) FROM tags t WHERE t.id=e.id) AS tags,
    (SELECT count(*) FROM notes n WHERE n.id=e.id) AS note_count,
    EXISTS(SELECT 1 FROM subtitles b WHERE b.id=e.id) AS has_transcript
    FROM episodes e LEFT JOIN state s ON s.id=e.id`;

  episodes(): Episode[] {
    return (this.db.prepare(`${Store.SELECT} ORDER BY e.published DESC, e.rowid ASC`).all() as any[]).map(r => this.row(r));
  }
  episode(id: string): Episode | undefined {
    const r = this.db.prepare(`${Store.SELECT} WHERE e.id=?`).get(id);
    return r ? this.row(r) : undefined;
  }

  patch(id: string, p: { favorite?: boolean; watched?: boolean; position?: number; category?: string; tags?: string[]; seconds?: number; spent?: number; finished?: boolean }) {
    this.tx(() => {
      const now = Date.now();
      this.db.prepare('INSERT OR IGNORE INTO state(id) VALUES(?)').run(id);
      const set = (col: string, v: number | string) => this.db.prepare(`UPDATE state SET ${col}=?, updated=? WHERE id=?`).run(v, now, id);
      if (typeof p.favorite === 'boolean') set('favorite', +p.favorite);
      if (typeof p.watched === 'boolean') { set('watched', +p.watched); set('position', 0); if (p.watched) set('last_watched', now); }
      if (typeof p.position === 'number' && Number.isFinite(p.position)) { set('position', Math.max(0, p.position)); set('last_watched', now); }
      if (typeof p.category === 'string') set('category', p.category);
      if (typeof p.seconds === 'number' && p.seconds > 0)
        this.db.prepare('UPDATE episodes SET seconds=? WHERE id=? AND seconds=0').run(Math.round(p.seconds), id);
      // النشاط ينحسب من المشغّل فقط، فتعليم الحلقات القديمة كمشاهَدة ما يغيّر دفتر الأسبوع
      const spent = typeof p.spent === 'number' && p.spent > 0 ? Math.min(p.spent, 60) : 0;
      if (spent || p.finished === true)
        this.db.prepare(`INSERT INTO activity VALUES(?,?,?,?) ON CONFLICT(day,id) DO UPDATE SET
          seconds=seconds+excluded.seconds, finished=max(finished, excluded.finished)`).run(localDay(new Date()), id, spent, +(p.finished === true));
      if (Array.isArray(p.tags)) {
        this.db.prepare('DELETE FROM tags WHERE id=?').run(id);
        const add = this.db.prepare('INSERT OR IGNORE INTO tags VALUES(?,?)');
        for (const t of p.tags) { const v = String(t).trim().slice(0, 40); if (v) add.run(id, v); }
      }
    });
  }

  journey(now = new Date()): Journey {
    const week = Array.from({ length: 7 }, (_, i) => localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() + i)));
    const rows = this.db.prepare('SELECT day, sum(seconds) AS seconds, sum(finished) AS finished FROM activity WHERE day BETWEEN ? AND ? GROUP BY day').all(week[0], week[6]) as any[];
    const days = week.map(day => { const r = rows.find(x => x.day === day); return { day, seconds: Math.round(r?.seconds ?? 0), finished: r?.finished ?? 0 }; });
    const n = (q: string) => (this.db.prepare(q).get() as any).n as number;
    return {
      week: days, finishedThisWeek: days.reduce((a, d) => a + d.finished, 0), secondsThisWeek: days.reduce((a, d) => a + d.seconds, 0),
      watched: n("SELECT count(*) AS n FROM state s JOIN episodes e ON e.id=s.id WHERE s.watched=1 AND e.kind='episode'"),
      total: n("SELECT count(*) AS n FROM episodes WHERE kind='episode'"),
    };
  }

  notes(id?: string): Note[] {
    const q = 'SELECT nid AS id, id AS episodeId, at, text, created FROM notes';
    return (id ? this.db.prepare(`${q} WHERE id=? ORDER BY at IS NULL, at, nid`).all(id) : this.db.prepare(`${q} ORDER BY nid DESC`).all()) as unknown as Note[];
  }
  addNote(id: string, text: string, at: number | null): Note {
    const created = Date.now();
    const r = this.db.prepare('INSERT INTO notes(id, at, text, created) VALUES(?,?,?,?)').run(id, at, text, created);
    return { id: Number(r.lastInsertRowid), episodeId: id, at, text, created };
  }
  deleteNote(nid: number) { this.db.prepare('DELETE FROM notes WHERE nid=?').run(nid); }

  saveSubtitles(id: string, lang: string, auto: boolean, segments: Segment[]) {
    this.tx(() => {
      this.db.prepare('INSERT INTO subtitles VALUES(?,?,?,?) ON CONFLICT(id,lang) DO UPDATE SET auto=excluded.auto, segments=excluded.segments')
        .run(id, lang, +auto, JSON.stringify(segments));
      this.db.prepare('DELETE FROM speech WHERE id=? AND lang=?').run(id, lang);
      const ins = this.db.prepare('INSERT INTO speech VALUES(?,?,?,?,?)');
      for (const p of paragraphs(segments)) ins.run(normalizeArabic(p.text), id, lang, p.start, p.text);
    });
  }
  savedSubtitles(id: string): { lang: string; auto: boolean }[] {
    return (this.db.prepare('SELECT lang, auto FROM subtitles WHERE id=?').all(id) as any[]).map(r => ({ lang: r.lang, auto: !!r.auto }));
  }
  segments(id: string, lang?: string): { lang: string; segments: Segment[] } | null {
    const r = (lang ? this.db.prepare('SELECT * FROM subtitles WHERE id=? AND lang=?').get(id, lang)
      : this.db.prepare("SELECT * FROM subtitles WHERE id=? ORDER BY lang LIKE 'ar%' DESC, auto ASC LIMIT 1").get(id)) as any;
    return r ? { lang: r.lang, segments: JSON.parse(r.segments) } : null;
  }
  transcriptCount(): number { return (this.db.prepare('SELECT count(DISTINCT id) AS n FROM subtitles').get() as any).n; }

  searchSpeech(query: string, limit = 60, episodeId?: string): Hit[] {
    const q = ftsQuery(query);
    if (!q) return [];
    return this.db.prepare(`SELECT s.id AS episodeId, e.title, s.start, s.text, s.lang FROM speech s JOIN episodes e ON e.id=s.id
      WHERE speech MATCH ? ${episodeId ? 'AND s.id=?' : ''} ORDER BY rank LIMIT ?`)
      .all(...(episodeId ? [q, episodeId, limit] : [q, limit])) as unknown as Hit[];
  }

  export() {
    return {
      app: 'eldaheeh', version: 1, exported: new Date().toISOString(),
      state: this.db.prepare('SELECT * FROM state').all(),
      tags: this.db.prepare('SELECT * FROM tags').all(),
      notes: this.db.prepare('SELECT id, at, text, created FROM notes').all(),
      activity: this.db.prepare('SELECT * FROM activity').all(),
    };
  }
  import(d: any) {
    if (!['eldaheeh', OLD].includes(d?.app) || !Array.isArray(d.state)) throw new Error('الملف ليس نسخة احتياطية من تطبيق الدحيح.');
    this.tx(() => {
      this.mergeState(d.state);
      const tag = this.db.prepare('INSERT OR IGNORE INTO tags VALUES(?,?)');
      for (const t of d.tags ?? []) tag.run(String(t.id), String(t.tag));
      const act = this.db.prepare('INSERT INTO activity VALUES(?,?,?,?) ON CONFLICT(day,id) DO UPDATE SET seconds=max(seconds, excluded.seconds), finished=max(finished, excluded.finished)');
      for (const a of d.activity ?? []) act.run(String(a.day), String(a.id), Number(a.seconds) || 0, +!!a.finished);
      const dup = this.db.prepare('SELECT 1 FROM notes WHERE id=? AND created=? AND text=?');
      const note = this.db.prepare('INSERT INTO notes(id, at, text, created) VALUES(?,?,?,?)');
      for (const n of d.notes ?? [])
        if (!dup.get(String(n.id), Number(n.created), String(n.text))) note.run(String(n.id), n.at ?? null, String(n.text), Number(n.created));
    });
  }
  /** الأحدث يفوز: تستخدمها المزامنة مع التلفزيون والاستيراد */
  mergeState(rows: any[]) {
    const q = this.db.prepare(`INSERT INTO state(id,favorite,watched,position,last_watched,category,updated) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET favorite=excluded.favorite, watched=excluded.watched, position=excluded.position,
      last_watched=excluded.last_watched, category=COALESCE(excluded.category, state.category), updated=excluded.updated
      WHERE excluded.updated > state.updated`);
    for (const s of rows)
      q.run(String(s.id), +!!s.favorite, +!!s.watched, Number(s.position) || 0, Number(s.last_watched) || 0, s.category ?? null, Number(s.updated) || 0);
  }
}

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** يجمع أسطر الترجمة القصيرة في فقرات تقارب 20 ثانية عشان البحث يلقى الجملة كاملة */
export function paragraphs(segs: Segment[], span = 20): Segment[] {
  const out: Segment[] = [];
  for (const s of segs) {
    const last = out[out.length - 1];
    if (last && s.start - last.start < span) last.text += ' ' + s.text;
    else out.push({ ...s });
  }
  return out;
}

/** كل كلمة تطابق مع «ال» التعريف وحروف العطف والجر وبدونها */
export function ftsQuery(q: string): string {
  const words = normalizeArabic(q).split(' ').filter(Boolean).slice(0, 8);
  return words.map(w => {
    const root = w.length > 4 && w.startsWith('ال') ? w.slice(2) : w;
    const forms = /^[\u0600-\u06ff]/.test(root) ? ['', 'ال', 'و', 'وال', 'بال', 'لل', 'ب', 'ل'].map(p => p + root) : [root];
    return `(${forms.map(f => `"${f}"*`).join(' OR ')})`;
  }).join(' AND ');
}
