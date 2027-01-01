// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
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

describe('RangeCalendar: value снаружи после монтирования', () => {
  const empty = { start: '', end: '' };
  const may = { start: '2027-05-10', end: '2027-05-12' };
  const set = (next: { start: string; end: string }) => {
    comp.set(next);
    flushSync();
  };
  const turn = (to: 'next' | 'prev') => {
    (host.querySelector(`[data-range-calendar-${to}-button]`) as HTMLElement).click();
    flushSync();
  };
  const selected = () =>
    [...host.querySelectorAll('[data-bits-day][data-selected]:not([data-outside-month])')].map((el) => el.getAttribute('data-value'));

  it('хост ставит диапазон эффектом при монтировании: дни выбраны, показан месяц заезда', () => {
    const onWrite = vi.fn();
    render(Harness, { value: empty, seed: may, onWrite });
    expect(value()).toEqual(may);
    expect(selected()).toEqual(['2027-05-10', '2027-05-11', '2027-05-12']);
    expect(onWrite).not.toHaveBeenCalled();
  });

  it('смена диапазона переводит на его месяц, сброс снимает выбор', () => {
    const onWrite = vi.fn();
    render(Harness, { value: { start: '2027-03-10', end: '2027-03-12' }, onWrite });
    set(may);
    expect(selected()).toEqual(['2027-05-10', '2027-05-11', '2027-05-12']);
    set(empty);
    expect(selected()).toEqual([]);
    expect(value()).toEqual(empty);
    expect(day('2027-05-10')).not.toBeNull();
    expect(onWrite).not.toHaveBeenCalled();
  });

  it('выбор после внешней установки пишется наружу — по одной записи на нажатие', () => {
    const onWrite = vi.fn();
    render(Harness, { value: empty, seed: may, onWrite });
    click('2027-05-20');
    click('2027-05-23');
    expect(onWrite.mock.calls).toEqual([
      [{ start: '2027-05-20', end: '' }],
      [{ start: '2027-05-20', end: '2027-05-23' }],
    ]);
    expect(value()).toEqual({ start: '2027-05-20', end: '2027-05-23' });
    set(may);
    expect(selected()).toEqual(['2027-05-10', '2027-05-11', '2027-05-12']);
  });

  it('неразборчивое значение сводится к пустому и не зацикливает', () => {
    const onWrite = vi.fn();
    render(Harness, { value: march, onWrite });
    set({ start: 'завтра', end: '' });
    expect(onWrite.mock.calls).toEqual([[empty]]);
    expect(selected()).toEqual([]);
  });

  it('выезд, выбранный в следующем месяце, не возвращает на месяц заезда', () => {
    render(Harness, { value: { start: '2027-03-28', end: '' } });
    turn('next');
    click('2027-04-03');
    expect(value()).toEqual({ start: '2027-03-28', end: '2027-04-03' });
    expect(day('2027-04-15')).not.toBeNull();
    const tabStops = [...host.querySelectorAll('[data-bits-day][tabindex="0"]')];
    expect(tabStops.map((el) => el.getAttribute('data-value'))).toEqual(['2027-04-03']);
    turn('prev');
    expect(day('2027-03-28')).not.toBeNull();
  });

  it('onStartChange: полный диапазон поверх выбранного пользователем заезда — undefined', () => {
    const onStartChange = vi.fn();
    render(Harness, { value: { start: '2027-03-20', end: '2027-03-22' }, onStartChange });
    click('2027-03-10');
    set(may);
    expect(onStartChange.mock.calls).toEqual([['2027-03-10'], [undefined]]);
    expect(selected()).toEqual(['2027-05-10', '2027-05-11', '2027-05-12']);
  });

  it('onStartChange: полный диапазон — молчит, один заезд — сообщает', () => {
    const onStartChange = vi.fn();
    render(Harness, { value: empty, onStartChange });
    set(may);
    expect(onStartChange).not.toHaveBeenCalled();
    set(march);
    expect(onStartChange.mock.calls).toEqual([['2027-03-10']]);
    click('2027-03-05');
    expect(value()).toEqual({ start: '2027-03-05', end: '' });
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

describe('RangeCalendar: вход в сетку с клавиатуры', () => {
  const tabStops = () =>
    [...host.querySelectorAll('[data-bits-day][tabindex="0"]')].map((el) => el.getAttribute('data-value'));
  const disable = (fn: (date: string) => boolean) => {
    comp.disable(fn);
    flushSync();
  };

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2027-03-15T12:00:00Z'), toFake: ['Date'] });
    render(Harness, { value: { start: '', end: '' } });
    expect(tabStops()).toEqual(['2027-03-15']);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('сегодня погашено после монтирования — остановка на первом доступном дне месяца', () => {
    disable((d) => d < '2027-03-04' || d === '2027-03-15');
    expect(tabStops()).toEqual(['2027-03-04']);
    press('2027-03-04');
    expect(value()).toEqual({ start: '2027-03-04', end: '' });
  });

  it('погашен весь месяц — календарь остаётся на нём, в следующем остановка есть', () => {
    disable((d) => d < '2027-04-20');
    expect(tabStops()).toEqual([]);
    expect(day('2027-03-15')).not.toBeNull();
    (host.querySelector('[data-range-calendar-next-button]') as HTMLElement).click();
    flushSync();
    expect(tabStops()).toEqual(['2027-04-20']);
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
    // aria-label дня перекрывает его содержимое — скринридер читает подпись через aria-describedby.
    expect(label('2027-03-15')?.id).toBeTruthy();
    expect(day('2027-03-15').getAttribute('aria-describedby')).toBe(label('2027-03-15')?.id);
    expect(day('2027-03-16').hasAttribute('aria-describedby')).toBe(false);
    expect(label('2027-03-16')).toBeNull();
    expect(day('2027-03-16').classList).toContain('h-12');
    expect(day('2027-03-16').classList).not.toContain('h-9');
    expect(host.querySelectorAll('[data-date="2027-04-01"]')).toHaveLength(1);
    expect(day('2027-04-01').getAttribute('data-date')).toBe('2027-04-01');
  });
});
