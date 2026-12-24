<script lang="ts" module>
  import type { ComponentProps } from 'svelte';
  import type CodeDiffComponent from './CodeDiff.svelte';

  type DiffProps = ComponentProps<typeof CodeDiffComponent>;

  export interface HarnessApi {
    set(next: Partial<DiffProps>): void;
  }
</script>

<script lang="ts">
  // Тестовый хост CodeDiff: меняет пропы снаружи, как это делает консьюмер.
  import { onMount, untrack } from 'svelte';
  import CodeDiff from './CodeDiff.svelte';

  let { initial, ready }: { initial: DiffProps; ready: (api: HarnessApi) => void } = $props();

  let current = $state.raw<DiffProps>(untrack(() => initial));

  onMount(() =>
    ready({
      set: (next) => {
        current = { ...current, ...next };
      },
    }),
  );
</script>

<CodeDiff {...current} />
