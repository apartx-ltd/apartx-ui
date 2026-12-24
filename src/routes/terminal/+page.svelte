<script lang="ts">
  import { onMount } from 'svelte';
  import { Terminal } from '$lib/terminal';
  import { toggleDarkMode } from '$lib/theme';
  import { Button } from '$lib/ui/display';
  import { Segment } from '$lib/ui/structure';
  import { createFakeShell } from './fake-shell';

  type KeyRow = 'auto' | 'on' | 'off';

  let terminal: Terminal;
  let shell: ReturnType<typeof createFakeShell> | undefined;

  let keyRow = $state<KeyRow>('auto');
  let ended = $state(false);
  let size = $state<{ cols: number; rows: number } | null>(null);

  onMount(() => {
    shell = createFakeShell(terminal, () => (ended = true));
    void shell.start();
  });

  function restart() {
    ended = false;
    terminal.clear();
    void shell?.start();
    terminal.focus();
  }
</script>

<div class="mx-auto flex max-w-4xl flex-col gap-6">
  <header class="flex flex-col gap-1">
    <h1 class="text-headline-sm">Terminal</h1>
    <p class="text-body-md text-on-surface-variant">
      Terminal on xterm.js 6. The shell here is an imitation inside the page: try help, colors, size, flood.
    </p>
  </header>

  <div class="flex flex-wrap items-center gap-4">
    <Segment
      bind:value={keyRow}
      items={[
        { value: 'auto', label: 'Keys: auto' },
        { value: 'on', label: 'On' },
        { value: 'off', label: 'Off' },
      ]}
    />
    <Button variant="tonal" class="" onclick={() => toggleDarkMode()}>Toggle theme</Button>
    <Button variant="tonal" class="" disabled={!ended} onclick={restart}>New session</Button>
    <span class="text-body-sm text-on-surface-variant" data-testid="terminal-size">
      {size ? `${size.cols} x ${size.rows}` : 'not measured'}
    </span>
  </div>

  <div class="h-96 overflow-hidden rounded-sm border border-outline-variant" data-testid="terminal">
    <Terminal
      bind:this={terminal}
      label="Demo shell"
      keyRow={keyRow === 'auto' ? 'auto' : keyRow === 'on'}
      disabled={ended}
      onData={(data) => shell?.input(data)}
      onResize={(next) => (size = next)}
    />
  </div>
</div>
