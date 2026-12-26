import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store, ftsQuery, paragraphs } from '../src/server/db.ts';
import { cleanTitle, parseFeed, readCatalog } from '../src/server/feeds.ts';
import { fromJson3, parseCaptions, toFormat } from '../src/server/subtitles.ts';
import { CATEGORIES, guessCategory, normalizeArabic } from '../src/shared/categories.ts';

const ep = (id, title, extra = {}) => ({ id, title, source: 'nma', seconds: 1200, published: '2024-01-01', kind: 'episode', ...extra });

test('الفهرس المرفق سليم', () => {
  const list = readCatalog(JSON.parse(fs.readFileSync('data/catalog.json', 'utf8')));
  assert.ok(list.length > 1000);
  assert.equal(new Set(list.map(e => e.id)).size, list.length);
  for (const e of list) {
    assert.match(e.published, /^20\d\d-\d\d-\d\d$/);
    assert.ok(CATEGORIES.some(c => c.id === e.category), e.id);
    assert.ok(e.title, e.id);
  }
});
test('تنظيف العناوين', () => {
  assert.equal(cleanTitle('الدحيح | كيف بدأ العد؟'), 'كيف بدأ العد؟');
  assert.equal(cleanTitle('منابع النيل | الدحيح'), 'منابع النيل');
  assert.equal(cleanTitle('الدحيح كوميدي'), 'الدحيح كوميدي');
});
test('توحيد الحروف العربية', () => assert.equal(normalizeArabic('الإِسْراء، وأُمَّة'), 'الاسراء وامه'));
test('تخمين التصنيف', () => { assert.equal(guessCategory('معركة ستالينغراد'), 'war'); assert.equal(guessCategory('عنوان غريب'), 'misc'); });
test('قراءة خلاصة يوتيوب مع التصفية وفصل المقاطع القصيرة', () => {
  const entry = (id, t, link) => `<entry><yt:videoId>${id}</yt:videoId><title>${t}</title><link href="${link}"/><published>2026-12-25T17:00:00+00:00</published></entry>`;
  const xml = entry('aaaaaaaaaaa', 'الدحيح | &quot;الذهب&quot;', 'https://www.youtube.com/watch?v=a') + entry('bbbbbbbbbbb', 'برنامج ثاني', 'x') + entry('ccccccccccc', 'مقطع الدحيح', 'https://www.youtube.com/shorts/c');
  const l = parseFeed(xml, 'nma', /دحيح/);
  assert.deepEqual(l.map(e => [e.id, e.title, e.kind]), [['aaaaaaaaaaa', '"الذهب"', 'episode'], ['ccccccccccc', 'مقطع الدحيح', 'short']]);
});
test('الجديد يرجع مرة واحدة، وتصنيف المستخدم ما يتغير بالتحديث', () => {
  const s = new Store(':memory:');
  assert.equal(s.upsert([ep('aaaaaaaaaaa', 'أ')], true).length, 1);
  s.patch('aaaaaaaaaaa', { category: 'art', favorite: true, tags: [' مهم ', 'مهم'] });
  assert.equal(s.upsert([ep('aaaaaaaaaaa', 'أ', { category: 'war' })], true).length, 0);
  const e = s.episode('aaaaaaaaaaa');
  assert.deepEqual([e.category, e.favorite, e.tags, e.isNew], ['art', true, ['مهم'], true]);
});
test('البحث في الكلام يتجاهل ال التعريف والهمزات', () => {
  const s = new Store(':memory:');
  s.upsert([ep('aaaaaaaaaaa', 'أ')], false);
  s.saveSubtitles('aaaaaaaaaaa', 'ar', true, [{ start: 5, text: 'مقدمة' }, { start: 65, text: 'وبعدين الإمبراطورية وقعت' }]);
  assert.equal(s.searchSpeech('امبراطوريه')[0].start, 65);
  assert.equal(s.searchSpeech('الامبراطورية وقعت').length, 1);
  assert.equal(s.searchSpeech('" OR *').length, 0);
  assert.equal(ftsQuery('   '), '');
});
test('المزامنة: الأحدث يفوز', () => {
  const s = new Store(':memory:');
  s.upsert([ep('aaaaaaaaaaa', 'أ')], false);
  s.patch('aaaaaaaaaaa', { favorite: true });
  s.mergeState([{ id: 'aaaaaaaaaaa', favorite: 0, updated: 1 }]);
  assert.equal(s.episode('aaaaaaaaaaa').favorite, true);
  s.mergeState([{ id: 'aaaaaaaaaaa', favorite: 0, watched: 1, updated: Date.now() + 1000 }]);
  assert.deepEqual([s.episode('aaaaaaaaaaa').favorite, s.episode('aaaaaaaaaaa').watched], [false, true]);
});
test('النسخة الاحتياطية ترجع بدون تكرار', () => {
  const a = new Store(':memory:'), b = new Store(':memory:');
  a.patch('aaaaaaaaaaa', { favorite: true, tags: ['x'] }); a.addNote('aaaaaaaaaaa', 'ملاحظة', 12);
  const dump = JSON.parse(JSON.stringify(a.export()));
  b.import(dump); b.import(dump);
  assert.equal(b.notes().length, 1);
  assert.throws(() => b.import({}), /نسخة احتياطية/);
});
test('ملفات الترجمة: قراءة وكتابة', () => {
  const segs = fromJson3({ events: [{ tStartMs: 1500, segs: [{ utf8: 'أهلاً ' }, { utf8: 'وسهلاً' }] }, { tStartMs: 3000 }, { tStartMs: 3700000, segs: [{ utf8: 'ساعة' }] }] });
  assert.deepEqual(segs, [{ start: 1.5, text: 'أهلاً وسهلاً' }, { start: 3700, text: 'ساعة' }]);
  assert.deepEqual(parseCaptions(toFormat(segs, 'srt')), segs);
  assert.deepEqual(parseCaptions(toFormat(segs, 'vtt')), segs);
  assert.equal(paragraphs([{ start: 0, text: 'أ' }, { start: 5, text: 'ب' }, { start: 30, text: 'ج' }]).length, 2);
});
test('دفتر الأسبوع يحسب من المشغّل فقط', () => {
  const s = new Store(':memory:');
  s.upsert([ep('aaaaaaaaaaa', 'أ'), ep('bbbbbbbbbbb', 'ب')], false);
  s.patch('aaaaaaaaaaa', { watched: true });
  assert.equal(s.journey().finishedThisWeek, 0);
  s.patch('bbbbbbbbbbb', { position: 30, spent: 15 });
  s.patch('bbbbbbbbbbb', { position: 40, spent: 9999 });
  s.patch('bbbbbbbbbbb', { watched: true, finished: true });
  s.patch('bbbbbbbbbbb', { finished: true });
  const j = s.journey();
  assert.deepEqual([j.finishedThisWeek, j.secondsThisWeek, j.watched, j.total, j.week.length], [1, 75, 2, 2, 7]);
});
test('الإعدادات ترفض القيم الغلط', () => {
  const s = new Store(':memory:');
  const x = s.saveSettings({ weeklyGoal: 900, interests: 'history', theme: 5, encourage: false });
  assert.deepEqual([x.weeklyGoal, x.interests, x.theme, x.encourage], [21, [], 'auto', false]);
});
test('الترقية من الاسم القديم تنقل البيانات بدون ما تكتب فوق الجديدة', async () => {
  const { moveOldData } = await import('../src/server/migrate.ts');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'eldaheeh-move-')), old = `${root}/Hamish`, now = `${root}/ElDaheeh`;
  fs.mkdirSync(`${old}/bin`, { recursive: true }); fs.mkdirSync(now);
  const a = new Store(`${old}/hamish.db`); a.addNote('aaaaaaaaaaa', 'ملاحظة قديمة', 5); a.db.close();
  assert.equal(moveOldData(now), true);
  const b = new Store(`${now}/eldaheeh.db`);
  assert.equal(b.notes()[0].text, 'ملاحظة قديمة'); b.db.close();
  assert.deepEqual([fs.existsSync(old), fs.existsSync(`${now}/bin`), moveOldData(now)], [false, true, false]);
  const c = new Store(':memory:'); c.import({ app: 'hamish', state: [], notes: [{ id: 'x', text: 'ن', created: 1 }] });
  assert.equal(c.notes().length, 1);
});
