<script lang="ts">
  import RangeCalendar from './RangeCalendar.svelte';

  // Хост с bind:value, как у потребителя. minNights — гашение, зависящее от выбранного заезда.
  let {
    value: initial,
    isDateDisabled,
    onStartChange,
    minNights,
    seed,
    onWrite,
  }: {
    value: { start: string; end: string };
    isDateDisabled?: (date: string) => boolean;
    onStartChange?: (start: string | undefined) => void;
    minNights?: number;
    /** Значение, которое хост ставит эффектом при монтировании, — как модалка при открытии. */
    seed?: { start: string; end: string };
    /** Каждая запись value из календаря. */
    onWrite?: (value: { start: string; end: string }) => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let value = $state(initial);
  let start = $state<string | undefined>();

  const nights = (date: string) => (Date.parse(date) - Date.parse(start!)) / 86_400_000;
  const tooShort = (date: string) => Boolean(start) && date >= start! && nights(date) < minNights!;

  $effect(() => {
    if (seed) value = seed;
  });

  export const current = () => $state.snapshot(value);
  /** Гашение, пришедшее после монтирования, — как ответ сервера. */
  export const disable = (next: (date: string) => boolean) => { isDateDisabled = next; };
  export const set =(next: { start: string; end: string }) => { value = next; };
</script>

<RangeCalendar
  bind:value={() => value, (next) => { value = next; onWrite?.(next); }}
  isDateDisabled={minNights ? tooShort : isDateDisabled}
  onStartChange={minNights ? (next) => (start = next) : onStartChange}
/>
