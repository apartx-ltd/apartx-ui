<script>
  import { cn } from '../utils/cn';
  import { autoHeight } from './auto-height';

  let {
    value = $bindable(''),
    label = '',
    placeholder = '',
    error = '',
    type = 'text',
    disabled = false,
    required = false,
    // Многострочное поле: <textarea> вместо <input>, растёт с текстом от rows строк до maxRows,
    // выше — внутренняя прокрутка. type при этом игнорируется. Все три пропа разобраны здесь,
    // чтобы в однострочном режиме не утечь атрибутами на <input> через restProps.
    multiline = false,
    rows = 3,
    maxRows = 12,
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

  /** @type {HTMLTextAreaElement | null} */
  let textarea = $state(null);

  // Высота по содержимому: сброс в auto, замер scrollHeight, границы — из auto-height.ts.
  function measure() {
    if (!textarea) return;
    const style = getComputedStyle(textarea);
    // line-height: normal не парсится в число; браузеры рисуют normal примерно в 1.2 размера
    // шрифта. 24 — line-height text-body-lg, если не вычислился и шрифт.
    const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2 || 24;
    const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    textarea.style.height = 'auto';
    const next = autoHeight({ scrollHeight: textarea.scrollHeight, lineHeight, padding, rows, maxRows });
    textarea.style.height = `${next.height}px`;
    textarea.style.overflowY = next.overflow;
  }

  // Эффект зависит от value, а не от события input: значение, выставленное родителем после
  // монтирования (подписка, сброс формы), тоже пересчитывает высоту.
  $effect(() => {
    value;
    rows;
    maxRows;
    measure();
  });

  // Смена ширины (поворот, ресайз окна, перекладка карточки) переносит текст в другое число строк,
  // а показ скрытого поля — это ширина из 0 в не-0: там scrollHeight был 0, и без пересчёта текст
  // обрезался бы при overflow: hidden. Реагируем только на ширину — высоту меняем мы сами, и
  // отклик на неё зациклил бы наблюдатель. Без ResizeObserver (SSR, старые тестовые среды) — молча.
  $effect(() => {
    if (!textarea || typeof ResizeObserver === 'undefined') return;
    let width = -1;
    const observer = new ResizeObserver((entries) => {
      const next = entries[entries.length - 1].contentRect.width;
      if (next === width) return;
      width = next;
      measure();
    });
    observer.observe(textarea);
    return () => observer.disconnect();
  });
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

  <!-- Многострочной рамке нужна высота по содержимому: min-h-12 py-2 items-start вместо
       h-12 items-center. Однострочная строка классов та же, что и была. -->
  <div
    class={cn(
      multiline
        ? 'flex items-start gap-2 px-3 py-2 min-h-12 rounded-xs border transition-colors'
        : 'flex items-center gap-2 px-3 h-12 rounded-xs border transition-colors',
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

    {#if multiline}
      <textarea
        bind:this={textarea}
        id={inputId}
        {rows}
        {value}
        {placeholder}
        {disabled}
        {required}
        class="flex-1 bg-transparent border-none outline-none text-body-lg text-on-surface placeholder:text-on-surface-variant/60 min-w-0 resize-none"
        oninput={handleInput}
        onfocus={handleFocus}
        onblur={handleBlur}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
        {...restProps}
      ></textarea>
    {:else}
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
    {/if}

    {#if end}
      <div class="flex-shrink-0 text-on-surface-variant">{@render end()}</div>
    {/if}
  </div>

  {#if error}
    <span id={errorId} class="text-label-sm text-error">{error}</span>
  {/if}
</div>
