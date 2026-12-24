<script lang="ts" module>
  import type { WorkTab } from './work-tabs';

  export interface HarnessApi {
    setItems(next: WorkTab[]): void;
    setValue(next: string | null): void;
    /** Правка того же массива на месте, как у хоста с глубоким `$state`. */
    remove(value: string): void;
  }
</script>

<script lang="ts">
  // Тестовый хост WorkTabs: держит список и активную вкладку, как настоящий консьюмер.
  import { onMount, untrack, type ComponentProps } from 'svelte';
  import WorkTabs from './WorkTabs.svelte';

  let {
    initial,
    ready,
    follow = true,
    closing = false,
    withEnd = false,
    closable = true,
  }: {
    initial: Partial<ComponentProps<typeof WorkTabs>> & { items: WorkTab[]; value: string | null };
    ready: (api: HarnessApi) => void;
    /** `false` — хост не принимает смену активной вкладки. */
    follow?: boolean;
    /** Хост сразу убирает закрытую вкладку. */
    closing?: boolean;
    withEnd?: boolean;
    /** `false` — хост не передаёт `onClose`. */
    closable?: boolean;
  } = $props();

  let items = $state(untrack(() => initial.items));
  let value = $state(untrack(() => initial.value));

  const remove = (gone: string) => {
    const index = items.findIndex((t) => t.value === gone);
    if (index >= 0) items.splice(index, 1);
  };

  onMount(() =>
    ready({
      setItems: (next) => {
        items = next;
      },
      setValue: (next) => {
        value = next;
      },
      remove,
    }),
  );
</script>

{#snippet extra()}<button type="button" data-testid="end">more</button>{/snippet}

<input data-testid="outside" />
<WorkTabs
  label="Open files"
  {...initial}
  {items}
  {value}
  end={withEnd ? extra : undefined}
  onValueChange={(next) => {
    initial.onValueChange?.(next);
    if (follow) value = next;
  }}
  onClose={closable
    ? (gone) => {
        initial.onClose?.(gone);
        if (closing) remove(gone);
      }
    : undefined}
/>
