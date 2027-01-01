<script lang="ts">
  import RangeCalendar from './RangeCalendar.svelte';

  // Хост с bind:value, как у потребителя. minNights — гашение, зависящее от выбранного заезда.
  let {
    value: initial,
    isDateDisabled,
    onStartChange,
    minNights,
  }: {
    value: { start: string; end: string };
    isDateDisabled?: (date: string) => boolean;
    onStartChange?: (start: string | undefined) => void;
    minNights?: number;
  } = $props();

  // svelte-ignore state_referenced_locally
  let value = $state(initial);
  let start = $state<string | undefined>();

  const nights = (date: string) => (Date.parse(date) - Date.parse(start!)) / 86_400_000;
  const tooShort = (date: string) => Boolean(start) && date >= start! && nights(date) < minNights!;

  export const current = () => $state.snapshot(value);
</script>

<RangeCalendar
  bind:value
  isDateDisabled={minNights ? tooShort : isDateDisabled}
  onStartChange={minNights ? (next) => (start = next) : onStartChange}
/>
