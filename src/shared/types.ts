import type { CategoryId } from './categories.ts';

export type SourceId = 'kibreet' | 'nma' | 'da7ee7';
export type Kind = 'episode' | 'short';

export interface Episode {
  id: string;
  title: string;
  source: SourceId;
  seconds: number;
  /** YYYY-MM-DD، وقد يكون تقريبياً للحلقات القديمة */
  published: string;
  kind: Kind;
  category: CategoryId;
  favorite: boolean;
  watched: boolean;
  position: number;
  lastWatched: number;
  tags: string[];
  noteCount: number;
  hasTranscript: boolean;
  isNew: boolean;
}

export interface Note { id: number; episodeId: string; at: number | null; text: string; created: number }
export interface Segment { start: number; text: string }
export interface Hit { episodeId: string; title: string; start: number; text: string; lang: string }
export interface SubtitleTrack { lang: string; name: string; auto: boolean; saved: boolean }

export interface Settings {
  notifications: boolean;
  autostart: boolean;
  tvSharing: boolean;
  theme: 'auto' | 'paper' | 'board';
  hideThumbnails: boolean;
  /** دفتر الأسبوع وعلامات الإنجاز. المستخدم يقدر يقفلها كلها */
  encourage: boolean;
  /** حلقات في الأسبوع، و0 يعني بدون هدف */
  weeklyGoal: number;
  interests: string[];
  onboarded: boolean;
  dismissed: string[];
}

export interface Journey {
  /** أيام هذا الأسبوع من الأحد إلى السبت */
  week: { day: string; seconds: number; finished: number }[];
  finishedThisWeek: number;
  secondsThisWeek: number;
  watched: number;
  total: number;
}
export interface Track { id: string; name: string; hook: string; episodes: string[] }

export interface Status {
  version: string;
  lastSync: number;
  syncError: string;
  transcriptTool: 'ready' | 'missing' | 'installing';
  transcriptCount: number;
  queue: number;
  queueError: string;
  tv: { url: string; code: string } | null;
  mcp: { command: string; args: string[] };
  update: { version: string; state: 'ready' | 'installing' | 'manual'; error: string } | null;
}

export const SOURCES: Record<SourceId, string> = {
  kibreet: 'AJ+ كبريت',
  nma: 'أكاديمية الإعلام الجديد',
  da7ee7: 'قناة الدحيح الأصلية',
};
