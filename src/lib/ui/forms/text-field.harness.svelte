<script lang="ts">
  // Тестовый хост TextField: держит связанное значение, как настоящий консьюмер, чтобы dom-тест
  // проверял bind:value, а не снимок пропов, и мог поменять значение снаружи без события input.
  import { onMount, untrack } from 'svelte';
  import TextField from './TextField.svelte';

  let {
    initial = '',
    read,
    write,
    ...fieldProps
  }: {
    initial?: string;
    /** Отдаёт геттер, чтобы тест читал текущее связанное значение. */
    read?: (get: () => string) => void;
    /** Отдаёт сеттер, чтобы тест менял значение как родитель (подписка, сброс формы). */
    write?: (set: (v: string) => void) => void;
    [key: string]: unknown;
  } = $props();

  // initial — только стартовое значение, дальше поле живёт своим состоянием.
  let value = $state(untrack(() => initial));

  onMount(() => {
    read?.(() => value);
    write?.((v) => { value = v; });
  });
</script>

<TextField bind:value {...fieldProps} />
