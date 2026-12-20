import { useState } from 'react';
import { MONTHS, uiDate } from './labels.js';
import { getMonthChoice, shiftYear } from './monthChoice.js';

export function ChoiceGrid({ label, options, value, onChange, columns = 2 }) {
  return <div className={'choice-grid cols-' + columns} role="group" aria-label={label}>
    {options.map(([id, text, full]) => (
      <button type="button" key={id} className={value === id ? 'chip on' : 'chip'}
        aria-label={full} aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>
    ))}
  </div>;
}

function YearStep({ delta, year, setYear }) {
  return <button type="button" className="icon-btn" aria-label={delta < 0 ? 'Previous year' : 'Next year'}
    disabled={shiftYear(year, delta) === year} onClick={() => setYear(shiftYear(year, delta))}>
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d={delta < 0 ? 'M10 3 5 8l5 5' : 'M6 3l5 5-5 5'} />
    </svg>
  </button>;
}

export function monthTitle(value) {
  const date = new Date(2000, Number(value.slice(5)) - 1, 1);
  date.setFullYear(Number(value.slice(0, 4)));
  return uiDate(date, { month: 'long', year: 'numeric' });
}

export default function MonthPicker({ value, estimate, onChange }) {
  const today = new Date();
  const [year, setYear] = useState(() => Number((value || estimate || '').slice(0, 4)) || today.getFullYear());
  const months = MONTHS.map((label, i) => {
    const id = getMonthChoice(year, i);
    return [id, label, monthTitle(id)];
  });
  return <div className="month-picker">
    <div className="month-line">
      <span className="label">Month</span>
      <YearStep delta={-1} year={year} setYear={setYear} />
      <b aria-live="polite">{year}</b>
      <YearStep delta={1} year={year} setYear={setYear} />
    </div>
    <ChoiceGrid label="Month" options={months} value={value} onChange={onChange} columns={4} />
    <div className="month-line">
      <button type="button" className={!value ? 'chip on' : 'chip'} aria-pressed={!value} onClick={() => onChange('')}>Auto</button>
      <button type="button" className="text-btn" onClick={() => {
        setYear(today.getFullYear());
        onChange(getMonthChoice(today.getFullYear(), today.getMonth()));
      }}>This month</button>
    </div>
  </div>;
}
