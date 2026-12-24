<script lang="ts" module>
  import type { ComponentProps } from 'svelte';
  import type CodeEditorComponent from './CodeEditor.svelte';

  type EditorProps = ComponentProps<typeof CodeEditorComponent>;

  export interface HarnessApi {
    readonly value: EditorProps['value'];
    setValue(v: EditorProps['value']): void;
    /** Меняет любые пропы, кроме value. */
    set(next: Partial<EditorProps>): void;
    setReadonly(v: boolean): void;
    setLanguage(v: NonNullable<EditorProps['language']>): void;
    focus(): void;
  }
</script>

<script lang="ts">
  // Тестовый хост CodeEditor: держит связанное значение, как настоящий консьюмер, и меняет пропы
  // снаружи — так dom-тест отличает правку пользователя от документа, который подставил родитель.
  import { onMount, untrack } from 'svelte';
  import CodeEditor from './CodeEditor.svelte';

  let { initial, ready }: { initial: EditorProps; ready: (api: HarnessApi) => void } = $props();

  // Пустое значение хоста не подменяется: `value: undefined` в initial — это связанный undefined.
  let value = $state(untrack(() => ('value' in initial ? initial.value : '')));
  let rest = $state.raw<Partial<EditorProps>>(
    untrack(() => {
      const { value: _value, ...others } = initial;
      return others;
    }),
  );
  let editor = $state<ReturnType<typeof CodeEditor> | null>(null);

  const set = (next: Partial<EditorProps>) => {
    rest = { ...rest, ...next };
  };

  onMount(() =>
    ready({
      get value() {
        return value;
      },
      setValue: (v) => {
        value = v;
      },
      set,
      setReadonly: (v) => set({ readonly: v }),
      setLanguage: (v) => set({ language: v }),
      focus: () => editor?.focus(),
    }),
  );
</script>

<CodeEditor bind:this={editor} bind:value {...rest} />
