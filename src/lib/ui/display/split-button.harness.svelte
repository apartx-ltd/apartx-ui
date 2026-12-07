<script lang="ts">
  // Тестовый хост для split-button.dom.test.ts: bind:value и родитель с обработчиком click.
  import SplitButton from './SplitButton.svelte';

  let {
    value = $bindable(undefined),
    onclick,
    onparentclick,
    ...rest
  }: { value?: string; onclick?: (e: MouseEvent, v: string) => void; onparentclick?: () => void; [k: string]: any } = $props();

  const options = [
    { value: 'approve', label: 'Approve' },
    { value: 'approve_remember', label: 'Approve and remember' },
  ];
</script>

<div data-testid="parent" onclick={() => onparentclick?.()} role="presentation">
  <SplitButton {options} bind:value {onclick} data-testid="sb" menuLabel="More" {...rest} />
</div>
<span data-testid="outer-value">{value}</span>
<button type="button" data-testid="set-outer" onclick={() => (value = 'approve_remember')}>set</button>
