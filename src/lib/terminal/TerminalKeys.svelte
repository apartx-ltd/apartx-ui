<script lang="ts">
  /**
   * Ряд клавиш под терминалом: Esc, Tab, Ctrl и стрелки, которых нет на экранной клавиатуре.
   * Внутренняя часть Terminal, наружу не отдаётся.
   */
  import { cn } from '../ui/utils/cn';
  import type { TerminalKey } from './keys';

  interface TerminalKeysProps {
    /** Имя группы для скринридера. */
    label: string;
    labels?: Partial<Record<TerminalKey | 'ctrl', string>>;
    /** Ctrl залип и ждёт следующего нажатия. */
    ctrl: boolean;
    disabled: boolean;
    onCtrlChange: (ctrl: boolean) => void;
    onKey: (key: TerminalKey) => void;
  }

  let { label, labels = {}, ctrl, disabled, onCtrlChange, onKey }: TerminalKeysProps = $props();

  // У стрелок на кнопке знак, а подпись становится именем.
  const KEYS: { key: TerminalKey | 'ctrl'; name: string; sign?: string }[] = [
    { key: 'esc', name: 'Esc' },
    { key: 'tab', name: 'Tab' },
    { key: 'ctrl', name: 'Ctrl' },
    { key: 'left', name: 'Left', sign: '←' },
    { key: 'up', name: 'Up', sign: '↑' },
    { key: 'down', name: 'Down', sign: '↓' },
    { key: 'right', name: 'Right', sign: '→' },
  ];

  // Фокус остаётся в терминале, и экранная клавиатура не закрывается. Одного pointerdown мало:
  // фокус переносит mousedown.
  const keepFocus = (event: Event) => event.preventDefault();
</script>

<div
  role="group"
  aria-label={label}
  class="flex h-11 shrink-0 overflow-x-auto border-t border-outline-variant bg-surface-container font-sans scrollbar-none"
>
  {#each KEYS as { key, name, sign } (key)}
    {@const text = labels[key] ?? name}
    <button
      type="button"
      data-terminal-key={key}
      {disabled}
      aria-label={sign ? text : undefined}
      aria-pressed={key === 'ctrl' ? ctrl : undefined}
      class={cn(
        'h-full min-w-11 flex-1 shrink-0 cursor-pointer px-3 text-label-lg whitespace-nowrap text-on-surface select-none',
        'hover:bg-on-surface/8 active:bg-on-surface/12',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
        'disabled:pointer-events-none disabled:opacity-38',
        key === 'ctrl' && ctrl && 'bg-primary-container text-on-primary-container hover:bg-primary-container',
      )}
      onpointerdown={keepFocus}
      onmousedown={keepFocus}
      onclick={() => (key === 'ctrl' ? onCtrlChange(!ctrl) : onKey(key))}
    >
      {sign ?? text}
    </button>
  {/each}
</div>
