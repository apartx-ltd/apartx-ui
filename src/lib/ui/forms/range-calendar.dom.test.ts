// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import RangeCalendar from './RangeCalendar.svelte';
import Harness from './range-calendar.harness.svelte';

let comp: any = null;
let host: HTMLElement;

function render(component: any, props: Record<string, unknown>) {
  host = document.createElement('div');
  document.body.appendChild(host);
  comp = mount(component, { target: host, props });
  flushSync();
}

// data-value ставит bits-ui — по нему день находится и без новых свойств.
const day = (date: string) =>
  host.querySelector(`[data-bits-day][data-value="${date}"]:not([data-outside-month])`) as HTMLElement;
// Настоящая мышь сперва наводится: от этого зависит, каким путём bits-ui обработает нажатие.
const click = (date: string) => {
  day(date).dispatchEvent(new MouseEvent('mouseenter'));
  flushSync();
  day(date).click();
  flushSync();
};
const press = (date: string) => {
  day(date).focus();
  day(date).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  flushSync();
};
const value = () => comp.current() as { start: string; end: string };

afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  host?.remove();
});

const march = { start: '2027-03-10', end: '' };

describe('RangeCalendar без новых свойств', () => {
  it('разметка дня прежняя', () => {
    render(RangeCalendar, { value: { start: '2027-03-10', end: '2027-03-12' }, numberOfMonths: 2 });
    const el = day('2027-03-17');
    expect(el.className).toBe(
      'w-full h-9 flex items-center justify-center text-body-md rounded-full cursor-pointer text-on-surface '
      + 'hover:bg-on-surface/8 focus:outline-none focus:bg-on-surface/8 '
      + 'data-[selected]:bg-secondary-container data-[selected]:text-on-secondary-container data-[selected]:rounded-none '
      + 'data-[selection-start]:bg-primary data-[selection-start]:text-on-primary data-[selection-start]:rounded-l-full '
      + 'data-[selection-end]:bg-primary data-[selection-end]:text-on-primary data-[selection-end]:rounded-r-full '
      + 'data-[outside-month]:text-on-surface-variant/40 data-[outside-month]:pointer-events-none '
      + 'data-[disabled]:opacity-38 data-[disabled]:pointer-events-none '
      + 'data-[unavailable]:line-through data-[unavailable]:text-on-surface-variant/40',
    );
    expect(el.children).toHaveLength(0);
    expect(el.textContent?.trim()).toBe('17');
    expect(host.querySelector('[data-date]')).toBeNull();
  });

  it('нажатие раньше заезда по-прежнему строит диапазон назад', () => {
    render(Harness, { value: march });
    click('2027-03-05');
    expect(value()).toEqual({ start: '2027-03-05', end: '2027-03-10' });
  });
});

describe('RangeCalendar: isDateDisabled', () => {
  it('погашенный день не выбирается ни мышью, ни клавиатурой', () => {
    render(Harness, { isDateDisabled: (d: string) => d === '2027-03-15', value: march });
    expect(day('2027-03-15').hasAttribute('data-disabled')).toBe(true);
    click('2027-03-15');
    press('2027-03-15');
    expect(value()).toEqual(march);
  });

  it('погашенные дни внутри диапазона его не сбрасывают', () => {
    render(Harness, { isDateDisabled: (d: string) => d > '2027-03-10' && d < '2027-03-14', value: march });
    click('2027-03-14');
    expect(value()).toEqual({ start: '2027-03-10', end: '2027-03-14' });
  });

  it('выбранные заезд и выезд не погашены, дни между ними — погашены', () => {
    render(Harness, { isDateDisabled: () => true, value: { start: '2027-03-10', end: '2027-03-12' } });
    expect(day('2027-03-10').hasAttribute('data-disabled')).toBe(false);
    expect(day('2027-03-11').hasAttribute('data-disabled')).toBe(true);
    expect(day('2027-03-12').hasAttribute('data-disabled')).toBe(false);
  });

  it('нажатие на выбранный, но погашенный вызывающим день сбрасывает выбор', () => {
    for (const date of ['2027-03-10', '2027-03-12']) {
      render(Harness, { isDateDisabled: () => true, value: { start: '2027-03-10', end: '2027-03-12' } });
      click(date);
      expect(value()).toEqual({ start: '', end: '' });
      unmount(comp);
      host.remove();
    }
    render(Harness, { isDateDisabled: () => true, value: march });
    click('2027-03-10');
    expect(value()).toEqual({ start: '', end: '' });
  });
});

describe('RangeCalendar: onStartChange', () => {
  for (const [how, pick] of [['мышь', click], ['клавиатура', press]] as const) {
    it(`заезд, заезд раньше, выезд (${how})`, () => {
      const onStartChange = vi.fn();
      render(Harness, { value: { start: '2027-03-20', end: '2027-03-22' }, onStartChange });
      expect(onStartChange).not.toHaveBeenCalled();

      pick('2027-03-10');
      expect(onStartChange.mock.calls).toEqual([['2027-03-10']]);

      pick('2027-03-05');
      expect(value()).toEqual({ start: '2027-03-05', end: '' });
      expect(onStartChange).toHaveBeenLastCalledWith('2027-03-05');

      pick('2027-03-10');
      expect(value()).toEqual({ start: '2027-03-05', end: '2027-03-10' });
      expect(onStartChange.mock.calls).toEqual([['2027-03-10'], ['2027-03-05'], [undefined]]);
    });
  }

  it('сброс выбранного заезда — undefined', () => {
    const onStartChange = vi.fn();
    render(Harness, { value: march, onStartChange, isDateDisabled: (d: string) => d === '2027-03-10' });
    click('2027-03-10');
    expect(value()).toEqual({ start: '', end: '' });
    expect(onStartChange.mock.calls).toEqual([[undefined]]);
  });

  it('вызывающий пересчитывает погашенные дни от заезда', () => {
    // Минимум 3 ночи: дни +1 и +2 погашены как выезд, сам заезд тоже.
    render(Harness, { value: { start: '2027-03-20', end: '2027-03-25' }, minNights: 3 });
    click('2027-03-10');
    expect(day('2027-03-10').hasAttribute('data-disabled')).toBe(false);
    click('2027-03-12');
    expect(value()).toEqual(march);
    click('2027-03-13');
    expect(value()).toEqual({ start: '2027-03-10', end: '2027-03-13' });
    expect(day('2027-03-11').hasAttribute('data-disabled')).toBe(false);
  });
});

describe('RangeCalendar: dayLabel', () => {
  it('подпись под числом, ячейка выше, дубли чужого месяца — без подписи и data-date', () => {
    render(RangeCalendar, {
      value: { start: '2027-03-10', end: '' },
      numberOfMonths: 2,
      dayLabel: (d: string) => (d === '2027-03-16' ? undefined : `L${d}`),
    });
    const label = (date: string) => day(date).querySelector('[data-testid="calendar-day-label"]');
    expect(label('2027-03-15')?.textContent).toBe('L2027-03-15');
    expect(label('2027-03-15')?.className).toContain('text-on-surface-variant');
    expect(label('2027-03-10')?.className).not.toContain('text-on-surface-variant');
    expect(label('2027-03-16')).toBeNull();
    expect(day('2027-03-16').classList).toContain('h-12');
    expect(day('2027-03-16').classList).not.toContain('h-9');
    expect(host.querySelectorAll('[data-date="2027-04-01"]')).toHaveLength(1);
    expect(day('2027-04-01').getAttribute('data-date')).toBe('2027-04-01');
  });
});
