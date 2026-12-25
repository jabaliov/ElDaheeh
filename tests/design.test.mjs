// يحرس نظام التصميم: لا ألوان ولا مقاسات خارج tokens.css، والتباين يحقق WCAG AA
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATEGORIES } from '../src/shared/categories.ts';
import tracks from '../data/tracks.json' with { type: 'json' };

const tokens = fs.readFileSync('src/web/tokens.css', 'utf8');
const css = fs.readFileSync('src/web/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const read = block => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map(m => [m[1], m[2]]));
const [light, dark] = tokens.split("[data-theme='board']").map(read);
const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [.2126, .7152, .0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

test('لا ألوان مباشرة في style.css', () => assert.deepEqual(css.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? [], []));
test('المسافات والخطوط والزوايا من السلّم', () => {
  const bad = [...css.matchAll(/(?:^|[;{\s])(font-size|gap|padding(?:-[\w-]+)?|margin(?:-[\w-]+)?|border-radius):\s*([^;}]+)/g)]
    .filter(([, , v]) => /(?<![\w-])\d*\.?\d+(?:rem|px)/.test(v.replace(/calc\([^)]*\)|clamp\([^)]*\)/g, ''))).map(m => `${m[1]}: ${m[2]}`)
    .filter(x => !['padding-bottom: 20rem'].includes(x));
  assert.deepEqual(bad, []);
});
for (const [name, t] of [['ورقة', light], ['سبورة', { ...light, ...dark }]])
  test(`تباين ${name}`, () => {
    for (const [fg, bg, min] of [['ink', 'paper', 4.5], ['ink', 'sheet', 4.5], ['ink', 'press', 4.5], ['soft', 'paper', 4.5], ['soft', 'sheet', 4.5], ['soft', 'press', 4.5],
      ['red', 'paper', 4.5], ['red', 'sheet', 4.5], ['on-hl', 'hl', 4.5], ['on-action', 'action', 4.5], ['on-action', 'action-hover', 4.5], ['on-label', 'label', 4.5], ['label-soft', 'label', 4.5], ['edge', 'paper', 3], ['edge', 'sheet', 3]])
      assert.ok(ratio(t[fg], t[bg]) >= min, `${fg} على ${bg}: ${ratio(t[fg], t[bg]).toFixed(2)}`);
  });
test('أبيض على كل ألوان التصنيفات', () => { for (const c of CATEGORIES) assert.ok(ratio('#ffffff', c.color) >= 4.5, `${c.name}: ${ratio('#ffffff', c.color).toFixed(2)}`); });
test('حلقات المسارات موجودة في الفهرس', () => {
  const ids = new Set(JSON.parse(fs.readFileSync('data/catalog.json', 'utf8')).episodes.map(e => e.id));
  for (const t of tracks) for (const id of t.episodes) assert.ok(ids.has(id), `${t.name}: ${id}`);
});
