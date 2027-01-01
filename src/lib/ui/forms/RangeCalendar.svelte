<script lang="ts">
  import { RangeCalendar as BitsRangeCalendar } from 'bits-ui';
  import { untrack } from 'svelte';
  import { isSameMonth, parseDate, type DateValue } from '@internationalized/date';
  import { cn } from '../utils/cn';
  import Icon from '../display/Icon.svelte';
  import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
  import { getLocale } from '../../i18n/context';

  // Always-visible (inline) range calendar — same grid/day styling as
  // DateRangePicker's popover calendar, but without the field/trigger. Use it
  // inside a modal/sheet where the calendar should be shown directly.

  type RangeStr = { start: string; end: string };
  type DateRange = { start: DateValue | undefined; end: DateValue | undefined };

  let {
    value = $bindable({ start: '', end: '' }),
    minValue,
    maxValue,
    numberOfMonths = 1,
    locale,
    isDateDisabled,
    dayLabel,
    onStartChange,
    class: className,
  }: {
    value?: RangeStr;
    minValue?: string;
    maxValue?: string;
    numberOfMonths?: number;
    /** BCP-47 tag for month/weekday names (passed to bits-ui). Defaults to the
     *  host locale from the setLocale context, then 'en-US'. */
    locale?: string;
    /** Days (YYYY-MM-DD) that cannot be picked. Disabled days inside a range do
     *  not break it. The selected start and end never look disabled; clicking
     *  one the host disables clears the selection. */
    isDateDisabled?: (date: string) => boolean;
    /** Caption under the day number. Makes every cell taller. */
    dayLabel?: (date: string) => string | undefined;
    /** The pending start changed: the day while only the start is picked,
     *  `undefined` once the range is complete or cleared. */
    onStartChange?: (start: string | undefined) => void;
    class?: string;
  } = $props();

  // Any of the day props opts in to the extended behaviour; without them the
  // markup and the selection rules stay exactly as before.
  let extended = $derived(Boolean(isDateDisabled || dayLabel || onStartChange));

  const hostLocale = getLocale();
  let effectiveLocale = $derived(locale ?? hostLocale?.() ?? 'en-US');

  function safeParse(v: string | undefined): DateValue | undefined {
    if (!v) return undefined;
    try { return parseDate(v); } catch { return undefined; }
  }

  let range = $state<DateRange>({ start: safeParse(value.start), end: safeParse(value.end) });

  $effect(() => {
    const next = { start: range.start ? range.start.toString() : '', end: range.end ? range.end.toString() : '' };
    if (next.start !== value.start || next.end !== value.end) value = next;
  });

  $effect(() => {
    const cur = { start: range.start ? range.start.toString() : '', end: range.end ? range.end.toString() : '' };
    if (cur.start !== value.start || cur.end !== value.end) {
      range = { start: safeParse(value.start), end: safeParse(value.end) };
    }
  });

  let minDV = $derived(safeParse(minValue));
  let maxDV = $derived(safeParse(maxValue));

  const pendingStart = (r: DateRange) => (r.start && !r.end ? r.start.toString() : undefined);

  // Pending start before the current click. bits-ui writes start and end one by
  // one within a click, so `range` alone cannot tell where the click began;
  // the effect below refreshes this only after the click has settled.
  let settledStart = pendingStart(untrack(() => range));

  function resolveRange(next: DateRange): DateRange {
    const start = next.start?.toString();
    const end = next.end?.toString();
    if (!extended || !start) return next;
    // Picked a day before the pending start: bits-ui closes the range backwards,
    // here the selection restarts from the picked day.
    if (end && end === settledStart && start < end) return { start: next.start, end: undefined };
    // Selected days stay clickable for bits-ui (see isDayDisabled), so a click on
    // one the host disables ends up here: clear instead of picking it again.
    if ((!end || end === start) && isDateDisabled?.(start)) return { start: undefined, end: undefined };
    return next;
  }

  // Selected days are never reported as disabled: they keep their look and
  // their keyboard focus while the host narrows down the other days.
  function isDayDisabled(date: DateValue): boolean {
    const day = date.toString();
    if (day === range.start?.toString() || day === range.end?.toString()) return false;
    return Boolean(isDateDisabled?.(day));
  }

  $effect(() => {
    const start = pendingStart(range);
    if (start === settledStart) return;
    settledStart = start;
    untrack(() => onStartChange?.(start));
  });
</script>

<BitsRangeCalendar.Root
  bind:value={() => range, (next) => (range = resolveRange(next))}
  isDateDisabled={isDateDisabled ? isDayDisabled : undefined}
  {numberOfMonths}
  locale={effectiveLocale}
  minValue={minDV}
  maxValue={maxDV}
  class={cn('w-full', className)}
>
  {#snippet children({ months, weekdays })}
    <BitsRangeCalendar.Header class="flex items-center justify-between mb-2">
      <BitsRangeCalendar.PrevButton class="w-8 h-8 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-on-surface/8 cursor-pointer">
        <Icon icon={faChevronLeft} />
      </BitsRangeCalendar.PrevButton>
      <BitsRangeCalendar.Heading class="text-title-sm text-on-surface" />
      <BitsRangeCalendar.NextButton class="w-8 h-8 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-on-surface/8 cursor-pointer">
        <Icon icon={faChevronRight} />
      </BitsRangeCalendar.NextButton>
    </BitsRangeCalendar.Header>

    <div class="flex w-full gap-4">
      {#each months as month, i (i)}
        <BitsRangeCalendar.Grid class="border-collapse w-full flex-1">
          <BitsRangeCalendar.GridHead>
            <BitsRangeCalendar.GridRow class="flex w-full">
              {#each weekdays as day, j (j)}
                <BitsRangeCalendar.HeadCell class="flex-1 h-9 flex items-center justify-center text-label-sm text-on-surface-variant font-medium">
                  {day.slice(0, 2)}
                </BitsRangeCalendar.HeadCell>
              {/each}
            </BitsRangeCalendar.GridRow>
          </BitsRangeCalendar.GridHead>
          <BitsRangeCalendar.GridBody>
            {#each month.weeks as weekDates, w (w)}
              <BitsRangeCalendar.GridRow class="flex w-full">
                {#each weekDates as date (date.toString())}
                  <!-- A day outside its month is a dead duplicate: no caption and no data-date, so data-date stays unique. -->
                  {@const day = extended && isSameMonth(date, month.value) ? date.toString() : undefined}
                  {@const label = day && dayLabel?.(day)}
                  <BitsRangeCalendar.Cell {date} month={month.value} class="flex-1 p-0">
                    <BitsRangeCalendar.Day
                      data-date={day}
                      class={cn(
                        'w-full h-9 flex items-center justify-center text-body-md rounded-full cursor-pointer text-on-surface',
                        'hover:bg-on-surface/8 focus:outline-none focus:bg-on-surface/8',
                        'data-[selected]:bg-secondary-container data-[selected]:text-on-secondary-container data-[selected]:rounded-none',
                        'data-[selection-start]:bg-primary data-[selection-start]:text-on-primary data-[selection-start]:rounded-l-full',
                        'data-[selection-end]:bg-primary data-[selection-end]:text-on-primary data-[selection-end]:rounded-r-full',
                        'data-[outside-month]:text-on-surface-variant/40 data-[outside-month]:pointer-events-none',
                        'data-[disabled]:opacity-38 data-[disabled]:pointer-events-none',
                        'data-[unavailable]:line-through data-[unavailable]:text-on-surface-variant/40',
                        // Full rounding would cut the caption's corners on a phone-wide cell.
                        dayLabel && 'h-12 flex-col rounded-md data-[selection-start]:rounded-l-md data-[selection-end]:rounded-r-md',
                      )}
                    >
                      {#snippet children({ selected })}
                        {date.day}
                        {#if label}
                          <span
                            data-testid="calendar-day-label"
                            class={cn('text-label-sm whitespace-nowrap', !selected && 'text-on-surface-variant')}
                          >{label}</span>
                        {/if}
                      {/snippet}
                    </BitsRangeCalendar.Day>
                  </BitsRangeCalendar.Cell>
                {/each}
              </BitsRangeCalendar.GridRow>
            {/each}
          </BitsRangeCalendar.GridBody>
        </BitsRangeCalendar.Grid>
      {/each}
    </div>
  {/snippet}
</BitsRangeCalendar.Root>
