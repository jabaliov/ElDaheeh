import type { ReactNode } from 'react';
import { Button, ListBox, ListBoxItem, Popover, Select, SelectValue, Switch } from 'react-aria-components';
import { Icon } from './icons.tsx';

/** قائمة اختيار بشكل التطبيق وسلوك React Aria. المفتاح الفاضي يعني «الكل». */
export function Picker({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <Select aria-label={label} selectedKey={`k:${value}`} onSelectionChange={k => onChange(String(k).slice(2))} className="picker">
      <Button className={value !== options[0]?.[0] ? 'field picked' : 'field'}><SelectValue /><Icon n="chevron" /></Button>
      <Popover className="pop" offset={6}>
        <ListBox className="options">{options.map(([k, n]) => <ListBoxItem key={k} id={`k:${k}`} textValue={n} className="option">{n}<Icon n="check" /></ListBoxItem>)}</ListBox>
      </Popover>
    </Select>
  );
}

export function Toggle({ title, on, set, children }: { title: string; on: boolean; set: (v: boolean) => void; children?: ReactNode }) {
  return (
    <Switch className="set" isSelected={on} onChange={set}>
      <span className="set-text"><b>{title}</b>{children && <small>{children}</small>}</span>
      <span className="track" aria-hidden="true" />
    </Switch>
  );
}

/** صح الأستاذ بالقلم الأحمر. ينرسم لحظة الإنجاز فقط. */
export const Tick = ({ draw, size = '1.5rem' }: { draw?: boolean; size?: string }) => (
  <svg className={draw ? 'tick draw' : 'tick'} viewBox="0 0 40 32" width={size} height={size} aria-hidden="true"><path pathLength={1} d="M4 17c3 2 6 6 8 11C17 17 25 8 37 3" /></svg>
);
export const Praise = ({ children, draw }: { children: ReactNode; draw?: boolean }) => (
  <span className={draw ? 'praise draw' : 'praise'}>{children}<svg viewBox="0 0 120 12" aria-hidden="true"><path pathLength={1} d="M116 5C84 2 40 3 5 8c30-3 62-3 92 0" /></svg></span>
);
