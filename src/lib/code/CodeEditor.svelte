<script lang="ts">
  /**
   * Редактор кода на CodeMirror 6: поле формы (`size="field"`) или вся область (`size="fill"`).
   *
   * `value` синхронный: каждая правка сразу меняет его и зовёт `onValueChange`. Пришедшее снаружи
   * другое значение — это новый документ: история отмены начинается заново, иначе «отменить»
   * вернуло бы текст прежнего документа, а сохранение записало бы его поверх нового. Два разных
   * документа с одинаковым текстом по значению не различить — для них хост ставит `{#key id}`.
   *
   * CodeMirror хранит переводы строк как `\n`: `\r\n` хоста остаётся нетронутым до первой правки.
   */
  import { untrack } from 'svelte';
  import { Compartment, EditorState, type Extension } from '@codemirror/state';
  import { EditorView, placeholder as placeholderExtension } from '@codemirror/view';
  import { cn } from '../ui/utils/cn';
  import { containKeys } from './contain-keys';
  import { baseExtensions, fillExtensions, languageExtension, softWrap, toDoc, type CodeLanguage } from './setup';

  interface CodeEditorProps {
    /**
     * Текст, `bindable`. Пока правок не было, остаётся ровно таким, каким его дал хост. Первая же
     * правка превращает **все** `\r\n` и `\r` в `\n`: хост, который сравнивает текст со своим
     * исходным («есть ли изменения»), сначала приводит исходный к `\n`. `null` и `undefined` —
     * пустой текст.
     */
    value?: string | null;
    language?: CodeLanguage;
    readonly?: boolean;
    disabled?: boolean;
    required?: boolean;
    /** `field` — поле формы с рамкой, подписью и ошибкой; `fill` — на всю область, без рамки. */
    size?: 'field' | 'fill';
    /** Минимальная высота в строках, только `field`. */
    minLines?: number;
    /** Потолок высоты в строках, только `field`; выше — прокрутка внутри. */
    maxLines?: number;
    /** В `fill` не рисуется, а становится именем редактора для скринридера. */
    label?: string;
    placeholder?: string;
    /** Только `field`. */
    error?: string;
    id?: string;
    class?: string;
    /** Перевод строк CodeMirror (`EditorState.phrases`): поиск, сворачивание. */
    phrases?: Record<string, string>;
    onValueChange?: (value: string) => void;
  }

  let {
    // Без значения по умолчанию: с ним Svelte бросает ошибку на `bind:value={undefined}`.
    value = $bindable(),
    language = 'text',
    readonly = false,
    disabled = false,
    required = false,
    size = 'field',
    minLines = 5,
    maxLines = 16,
    label = '',
    placeholder = '',
    error = '',
    id,
    class: className,
    phrases = {},
    onValueChange,
  }: CodeEditorProps = $props();

  let host = $state<HTMLDivElement | null>(null);
  let view: EditorView | null = null;
  let focused = $state(false);

  // Последнее значение, известное обеим сторонам: данное хостом или отданное ему. Сырое, до
  // нормализации переводов строк, — иначе открытие текста с \r\n выглядело бы подменой документа.
  let known = untrack(() => value ?? '');

  const fallbackId = $props.id();
  const inputId = $derived(id ?? fallbackId);
  const labelId = $derived(`${inputId}-label`);
  const errorId = $derived(`${inputId}-error`);
  const field = $derived(size === 'field');

  // Всё, что меняется на лету: каждый проп — в своём отсеке, без пересоздания редактора.
  const languageExt = $derived(languageExtension(language));
  // Не editable, но с tabindex: экранная клавиатура не открывается, а выделение, копирование и
  // поиск работают. disabled не полагается на один inert — Chrome 80 его не знает.
  const modeExt = $derived<Extension>(
    readonly || disabled
      ? [
          EditorState.readOnly.of(true),
          EditorView.editable.of(false),
          EditorView.contentAttributes.of(
            disabled ? { tabindex: '-1', 'aria-disabled': 'true' } : { tabindex: '0' },
          ),
        ]
      : [],
  );
  const placeholderExt = $derived<Extension>(placeholder ? placeholderExtension(placeholder) : []);
  const phrasesExt = $derived(EditorState.phrases.of(phrases));
  const attributesExt = $derived.by(() => {
    const attributes: Record<string, string> = { id: inputId };
    if (required) attributes['aria-required'] = 'true';
    if (label && field) attributes['aria-labelledby'] = labelId;
    else if (label) attributes['aria-label'] = label;
    if (error && field) {
      attributes['aria-invalid'] = 'true';
      attributes['aria-describedby'] = errorId;
    }
    return EditorView.contentAttributes.of(attributes);
  });

  const slots: { compartment: Compartment; current: () => Extension }[] = [
    { compartment: new Compartment(), current: () => languageExt },
    { compartment: new Compartment(), current: () => modeExt },
    { compartment: new Compartment(), current: () => placeholderExt },
    { compartment: new Compartment(), current: () => phrasesExt },
    { compartment: new Compartment(), current: () => attributesExt },
  ];

  function createState(text: string) {
    const doc = toDoc(text);
    return EditorState.create({
      doc,
      extensions: [
        // Клавиши «на всю область» (Tab, поиск) — раньше общих.
        field ? [] : fillExtensions,
        ...slots.map(({ compartment, current }) => compartment.of(current())),
        baseExtensions,
        softWrap(doc),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return;
          const next = update.state.doc.toString();
          known = next;
          value = next;
          onValueChange?.(next);
        }),
      ],
    });
  }

  export function focus(): void {
    if (!disabled) view?.focus();
  }

  // Эти эффекты стоят до создания редактора: на первом прогоне view ещё нет, они только подписываются, а
  // начальные значения попадают в редактор через createState.
  $effect(() => {
    const next = value ?? '';
    if (!view || next === known) return;
    known = next;
    untrack(() => view?.setState(createState(next)));
  });

  for (const { compartment, current } of slots) {
    $effect(() => {
      const extension = current();
      view?.dispatch({ effects: compartment.reconfigure(extension) });
    });
  }

  // Создание — после монтирования, на сервере его нет. Эффект, а не onMount: `field` и `fill` —
  // разная разметка, и при смене size редактор переезжает в новый блок.
  $effect(() => {
    const parent = host;
    if (!parent) return;
    untrack(() => {
      known = value ?? '';
      view = new EditorView({ parent, state: createState(known) });
    });
    const releaseKeys = containKeys(parent, { keepEscape: untrack(() => !field) });
    return () => {
      releaseKeys();
      view?.destroy();
      view = null;
      focused = false;
    };
  });
</script>

{#if field}
  <div class={cn('flex flex-col gap-1 min-w-0', className)}>
    {#if label}
      <!-- Не <label>: он связывается только с полями ввода, а редактор — contenteditable. С
           клавиатуры к редактору ведёт Tab, нажатие на подпись — удобство для мыши. -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <span
        id={labelId}
        class={cn('text-label-md', error ? 'text-error' : 'text-on-surface-variant')}
        onclick={focus}
      >
        {label}{required ? ' *' : ''}
      </span>
    {/if}

    <!-- Вторая линия рамки при фокусе — внутренняя тень, а не border-2: ширина содержимого не
         меняется, и строки не переносятся заново. -->
    <div
      class={cn(
        'rounded-xs border transition-colors',
        error
          ? 'border-error'
          : focused
            ? 'border-primary shadow-[inset_0_0_0_1px_var(--color-primary)]'
            : 'border-outline hover:border-on-surface',
        disabled && 'opacity-38 pointer-events-none',
      )}
      inert={disabled}
      onfocusin={() => (focused = true)}
      onfocusout={() => (focused = false)}
    >
      <div
        bind:this={host}
        class="k-code k-code-field"
        style:--k-code-min-lines={minLines}
        style:--k-code-max-lines={Math.max(minLines, maxLines)}
      ></div>
    </div>

    {#if error}
      <span id={errorId} class="text-label-sm text-error">{error}</span>
    {/if}
  </div>
{:else}
  <div
    bind:this={host}
    class={cn('k-code k-code-fill h-full min-h-0 min-w-0', disabled && 'opacity-38 pointer-events-none', className)}
    inert={disabled}
  ></div>
{/if}
