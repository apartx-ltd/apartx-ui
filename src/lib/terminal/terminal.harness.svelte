<script lang="ts" module>
  import type { ComponentProps } from 'svelte';
  import type TerminalComponent from './Terminal.svelte';

  export type TerminalProps = ComponentProps<typeof TerminalComponent>;

  export interface HarnessApi {
    readonly term: TerminalComponent;
    set(next: Partial<TerminalProps>): void;
  }
</script>

<script lang="ts">
  // Тестовый хост Terminal: меняет пропы снаружи и отдаёт ссылку на компонент, как у консьюмера.
  import { onMount, untrack } from 'svelte';
  import Terminal from './Terminal.svelte';

  let { initial, ready }: { initial: TerminalProps; ready: (api: HarnessApi) => void } = $props();

  let current = $state.raw<TerminalProps>(untrack(() => initial));
  let term = $state.raw<TerminalComponent>();

  onMount(() =>
    ready({
      term: term!,
      set: (next) => {
        current = { ...current, ...next };
      },
    }),
  );
</script>

<Terminal bind:this={term} {...current} />
