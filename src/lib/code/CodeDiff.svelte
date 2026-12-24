<script lang="ts">
  /**
   * Разница двух текстов, только для чтения: в два столбца (`split`) или в один (`unified`).
   *
   * Занимает всю высоту родителя и прокручивается внутри; у родителя без высоты растёт по
   * содержимому. Переводы строк не сравниваются: `\r\n` и `\n` — одно и то же.
   *
   * Любая смена пропов строит показ заново: терять здесь нечего, кроме прокрутки и раскрытых
   * неизменных кусков.
   */
  import { MergeView, unifiedMergeView } from '@codemirror/merge';
  import { EditorState, type Extension, type Text } from '@codemirror/state';
  import { EditorView, lineNumbers } from '@codemirror/view';
  import { cn } from '../ui/utils/cn';
  import { baseExtensions, countGiantLines, languageExtension, softWrap, toDoc, type CodeLanguage } from './setup';

  interface CodeDiffProps {
    /** Прежний текст. `null` и `undefined` — пустой. */
    original: string | null | undefined;
    /** Новый текст. `null` и `undefined` — пустой. */
    value: string | null | undefined;
    language?: CodeLanguage;
    /** `auto` — один столбец на экране не шире 768px, иначе два. */
    layout?: 'auto' | 'split' | 'unified';
    originalLabel?: string;
    valueLabel?: string;
    /** Показывается вместо редактора, когда тексты равны. */
    emptyText?: string;
    /** Перевод строк CodeMirror: `$ unchanged lines`, `$ more lines`. */
    phrases?: Record<string, string>;
    class?: string;
  }

  let {
    original,
    value,
    language = 'text',
    layout = 'auto',
    originalLabel = 'Before',
    valueLabel = 'After',
    emptyText = 'No changes',
    phrases = {},
    class: className,
  }: CodeDiffProps = $props();

  const MERGE = {
    collapseUnchanged: { margin: 3, minSize: 4 },
    // Чтобы два больших непохожих текста не вешали страницу: дальше предела разница грубая. Меньше
    // нельзя: при 500 (умолчание библиотеки) уже четыре правки, разбросанные по тремстам строкам,
    // сливаются в один изменённый кусок.
    diffConfig: { scanLimit: 10_000, timeout: 500 },
  };

  let host = $state<HTMLDivElement | null>(null);
  let narrow = $state(false);

  const unified = $derived(layout === 'unified' || (layout === 'auto' && narrow));
  const originalDoc = $derived(toDoc(original));
  const valueDoc = $derived(toDoc(value));
  const same = $derived(originalDoc.eq(valueDoc));

  // Стоит до создания редактора: на узком экране два столбца не строятся зря.
  $effect(() => {
    if (layout !== 'auto') return;
    const query = window.matchMedia('(max-width: 768px)');
    narrow = query.matches;
    const onChange = (event: { matches: boolean }) => (narrow = event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  });

  /** Не editable, но с tabindex: выделение, копирование и прокрутка с клавиатуры работают. */
  function paneExtensions(label: string, wrap: Extension): Extension[] {
    return [
      lineNumbers(),
      languageExtension(language),
      baseExtensions,
      wrap,
      EditorState.phrases.of(phrases),
      EditorState.readOnly.of(true),
      EditorView.editable.of(false),
      EditorView.contentAttributes.of({ tabindex: '0', 'aria-label': label }),
    ];
  }

  function createSplit(parent: HTMLElement, a: Text, b: Text): MergeView {
    let merge: MergeView | undefined;
    // MergeView пропускает смену высоты, если она пришла, пока он ждёт кадра после своей же правки:
    // показ, построенный за краем экрана, так и остаётся со сдвинутыми столбцами. Пустой reconfigure
    // просит выровнять их ещё раз. Только после замера, а не после транзакции: сразу за ней высоты
    // ещё оценочные, и столбцы двигались бы по кругу каждый кадр.
    const realign = EditorView.updateListener.of((update) => {
      if (update.transactions.length === 0 && update.heightChanged) merge?.reconfigure({});
    });
    merge = new MergeView({
      parent,
      a: { doc: a, extensions: [paneExtensions(originalLabel, softWrap(a)), realign] },
      b: { doc: b, extensions: [paneExtensions(valueLabel, softWrap(b)), realign] },
      ...MERGE,
    });
    return merge;
  }

  function createUnified(parent: HTMLElement, a: Text, b: Text): EditorView {
    // Удалённые строки рисуются в этом же редакторе, но в его документ не входят — softWrap
    // гигантскую строку среди них не увидит.
    const wrap = countGiantLines(a) > 0 ? [] : softWrap(b);
    return new EditorView({
      parent,
      state: EditorState.create({
        doc: b,
        extensions: [
          paneExtensions(`${originalLabel} / ${valueLabel}`, wrap),
          unifiedMergeView({ original: a, mergeControls: false, ...MERGE }),
        ],
      }),
    });
  }

  $effect(() => {
    if (!host) return;
    const view = (unified ? createUnified : createSplit)(host, originalDoc, valueDoc);
    return () => view.destroy();
  });
</script>

{#snippet label(sign: string, signClass: string, text: string)}
  <span class={cn('min-w-0 truncate px-3 py-1.5', !unified && 'flex-1')}>
    <span aria-hidden="true" class={cn('font-mono', signClass)}>{sign}</span>
    {text}
  </span>
{/snippet}

<div class={cn('k-code-diff flex h-full min-h-0 min-w-0 flex-col', className)}>
  {#if same}
    <p class="flex flex-1 items-center justify-center p-4 text-body-md text-on-surface-variant">{emptyText}</p>
  {:else}
    <div class="flex shrink-0 border-b border-outline-variant text-label-md text-on-surface-variant">
      {@render label('−', 'text-error', originalLabel)}
      {@render label('+', 'text-on-surface', valueLabel)}
    </div>
    <!-- У пустого документа CodeMirror всё равно одна строка: в один столбец она рисуется удалённой,
         хотя её никогда не было. -->
    <div
      bind:this={host}
      class={cn('k-code min-h-0 flex-1', originalDoc.length === 0 && 'k-code-diff-created')}
    ></div>
  {/if}
</div>
