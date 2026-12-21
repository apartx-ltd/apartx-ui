<script lang="ts">
  import { faChevronDown, faCheck } from '@fortawesome/free-solid-svg-icons';
  import { cn } from '../utils/cn';
  import Button from './Button.svelte';
  import Fa from 'svelte-fa';
  import Popover from './Popover.svelte';

  /**
   * Split button: the main part acts with the chosen value, the arrow opens a choice of values.
   * Picking a value only changes the label and the value the main part acts with — it never
   * calls `onclick`. Clicks never bubble (a parent row may open its own menu on tap).
   *
   * @param options - `{value, label}[]`, at least two
   * @param value - chosen value (bindable); defaults to the first option
   * @param onclick - `(event, value)` — fired by the main part only
   * @param variant / color / size - as in `Button`
   * @param loading / disabled - block both parts
   * @param menuLabel - aria-label of the arrow
   * @param data-testid - goes to the main part (`<id>`); `<id>-toggle` and `<id>-option-<value>` derive from it
   *
   * @example
   * <SplitButton options={[{value: 'save', label: 'Save'}, {value: 'save_and_close', label: 'Save and close'}]}
   *   onclick={(e, value) => submit(value)} />
   */
  let {
    options,
    value = $bindable(),
    onclick,
    variant = 'filled',
    color = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    menuLabel,
    'data-testid': testid,
    class: className,
    ...restProps
  }: {
    options: { value: string; label: string }[];
    value?: string;
    onclick?: (event: MouseEvent, value: string) => void;
    variant?: string;
    color?: string;
    size?: string;
    loading?: boolean;
    disabled?: boolean;
    menuLabel?: string;
    'data-testid'?: string;
    class?: string;
    [key: string]: any;
  } = $props();

  let open = $state(false);
  let rootEl = $state<HTMLElement | null>(null);

  const current = $derived(value ?? options[0]?.value);
  const currentLabel = $derived(options.find((o) => o.value === current)?.label ?? current);
  const blocked = $derived(disabled || loading);

  function act(event: MouseEvent) {
    event.stopPropagation();
    onclick?.(event, current);
  }

  function toggle(event: MouseEvent) {
    event.stopPropagation();
    open = !open;
  }

  function pick(event: MouseEvent, next: string) {
    event.stopPropagation();
    value = next;
    open = false;
  }
</script>

<div bind:this={rootEl} class={cn('inline-flex max-w-full gap-px', className)} {...restProps}>
  <Button
    {variant}
    {color}
    {size}
    {loading}
    {disabled}
    class="min-w-0 grow rounded-r-none whitespace-normal text-left"
    data-testid={testid}
    data-value={current}
    onclick={act}
  >
    {currentLabel}
  </Button>
  <Button
    {variant}
    {color}
    {size}
    disabled={blocked}
    class="shrink-0 rounded-l-none !px-3"
    data-testid={testid ? `${testid}-toggle` : undefined}
    aria-haspopup="menu"
    aria-expanded={open}
    aria-label={menuLabel}
    onclick={toggle}
  >
    <Fa icon={faChevronDown} />
  </Button>
  <Popover bind:open modal side="bottom" align="end" customAnchor={rootEl} contentClass="py-1 min-w-48" role="menu">
    {#each options as option (option.value)}
      <button
        type="button"
        role="menuitem"
        class="flex w-full cursor-pointer items-center gap-2 px-4 py-2 text-left text-body-md text-on-surface hover:bg-on-surface/8"
        data-testid={testid ? `${testid}-option-${option.value}` : undefined}
        onclick={(event) => pick(event, option.value)}
      >
        <span class="inline-flex w-4 justify-center">
          {#if option.value === current}<Fa icon={faCheck} />{/if}
        </span>
        {option.label}
      </button>
    {/each}
  </Popover>
</div>
