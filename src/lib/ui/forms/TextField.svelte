<script>
  import { cn } from '../utils/cn';

  let {
    value = $bindable(''),
    label = '',
    placeholder = '',
    error = '',
    type = 'text',
    disabled = false,
    required = false,
    start,
    end,
    class: className,
    oninput,
    onfocus,
    onblur,
    id,
    ...restProps
  } = $props();

  let focused = $state(false);

  // Stable id so the <label> can associate with the <input>; a consumer-passed
  // `id` wins.
  const fallbackId = $props.id();
  const inputId = $derived(id ?? fallbackId);
  // The error text gets an id so the input can point at it (aria-describedby):
  // screen readers then read the error with the field. Consumer aria-* in
  // restProps still win.
  const errorId = $derived(`${inputId}-error`);

  function handleInput(e) {
    value = e.target.value;
    oninput?.(e);
  }

  // Consumer onfocus/onblur must not override the internal focused state:
  // they used to arrive via restProps AFTER the internal handlers and win the
  // spread — compose both instead.
  function handleFocus(e) {
    focused = true;
    onfocus?.(e);
  }

  function handleBlur(e) {
    focused = false;
    onblur?.(e);
  }
</script>

<!-- min-w-0: без него flex-элемент не ужимается ниже min-content своего содержимого, а его задаёт
     <input> дефолтной шириной в ~20 символов. На старых WebView эта ширина заметно больше (218px
     против 167px на Chrome 92 против современного), и строка с двумя полями вылезает за экран.
     min-w-0 на самом <input> ниже уже стоит и не помогает: ужиматься должна колонка. -->
<div class={cn('flex flex-col gap-1 min-w-0', className)}>
  {#if label}
    <label for={inputId} class={cn('text-label-md', error ? 'text-error' : 'text-on-surface-variant')}>
      {label}{required ? ' *' : ''}
    </label>
  {/if}

  <div
    class={cn(
      'flex items-center gap-2 px-3 h-12 rounded-xs border transition-colors',
      error
        ? 'border-error'
        : focused
          ? 'border-primary border-2'
          : 'border-outline hover:border-on-surface',
      disabled && 'opacity-38 pointer-events-none'
    )}
  >
    {#if start}
      <div class="flex-shrink-0 text-on-surface-variant">{@render start()}</div>
    {/if}

    <input
      id={inputId}
      {type}
      {value}
      {placeholder}
      {disabled}
      {required}
      class="flex-1 bg-transparent border-none outline-none text-body-lg text-on-surface placeholder:text-on-surface-variant/60 min-w-0"
      oninput={handleInput}
      onfocus={handleFocus}
      onblur={handleBlur}
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={error ? errorId : undefined}
      {...restProps}
    />

    {#if end}
      <div class="flex-shrink-0 text-on-surface-variant">{@render end()}</div>
    {/if}
  </div>

  {#if error}
    <span id={errorId} class="text-label-sm text-error">{error}</span>
  {/if}
</div>
