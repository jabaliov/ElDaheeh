import { useState } from 'react';
import { CATEGORIES } from '../shared/categories.ts';
import { Icon } from './icons.tsx';
import { saveSettings } from './store.ts';

/** أول صفحة في الدفتر. كل سؤال له أثر واضح، والتخطي بنفس وضوح الاختيار */
export function Welcome() {
  const [likes, setLikes] = useState<string[]>([]);
  const [goal, setGoal] = useState(3);
  const flip = (id: string) => setLikes(l => (l.includes(id) ? l.filter(x => x !== id) : [...l, id]));
  return (
    <div className="welcome">
      <div className="welcome-sheet">
        <a className="brand" href="#/"><img src="/icon.svg" alt="" /><b>الدحيح<small>مكتبة غير رسمية</small></b></a>
        <h1>وش يشدّك أكثر؟</h1>
        <p className="hint">نرتّب لك الرئيسية عليها. تقدر تغيّرها بعدين من الإعدادات.</p>
        <div className="likes">{CATEGORIES.filter(c => c.id !== 'misc').map(c => <button key={c.id} className={likes.includes(c.id) ? 'chip on' : 'chip'} aria-pressed={likes.includes(c.id)} onClick={() => flip(c.id)}>{c.name}</button>)}</div>
        <h2>كم حلقة تناسبك في الأسبوع؟</h2>
        <GoalPicker value={goal} onChange={setGoal} />
        <p className="note-line"><b>عندك YouTube Premium؟</b> التطبيق يستخدم حسابك في هذا المتصفح. <a href="https://www.youtube.com/" target="_blank" rel="noreferrer">افتح يوتيوب وتأكد أنك داخل</a></p>
        <div className="acts"><button className="btn main big" onClick={() => saveSettings({ interests: likes, weeklyGoal: goal, onboarded: true })}>افتح دفتري<Icon n="next" /></button>
          <button className="btn quiet" onClick={() => saveSettings({ weeklyGoal: 0, onboarded: true })}>تخطَّ وادخل</button></div>
      </div>
    </div>
  );
}
export const GoalPicker = ({ value, onChange }: { value: number; onChange: (n: number) => void }) => (
  <div className="goal" role="group" aria-label="هدف الأسبوع">{([[1, 'حلقة'], [3, '3 حلقات'], [5, '5 حلقات'], [7, 'كل يوم'], [0, 'بدون هدف']] as const).map(([n, t]) => <button key={n} className={value === n ? 'chip on' : 'chip'} aria-pressed={value === n} onClick={() => onChange(n)}>{t}</button>)}</div>
);
