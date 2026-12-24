/** Столько же CodeMirror держит режим «Tab уводит фокус» после Escape. */
const TAB_LEAVES_MS = 2000;

const MODIFIERS = ['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock'];

/**
 * Не выпускает из редактора Tab и Escape, которые он обработал сам: диалог слушает их выше и на
 * `preventDefault` не смотрит — увёл бы фокус или закрылся вместе с несохранённой правкой.
 *
 * `keepEscape` — редактор, в котором Tab делает отступ: первый Escape тоже остаётся в нём, он
 * включает режим «Tab уводит фокус». Второй, пока режим включён, идёт хосту.
 *
 * Слушатель стоит на блоке вокруг редактора, то есть после обработчиков CodeMirror. Возвращает
 * отписку.
 */
export function containKeys(box: HTMLElement, { keepEscape }: { keepEscape: boolean }): () => void {
  // Режим CodeMirror наружу не виден — считаем его здесь по тем же правилам.
  let tabLeavesUntil = 0;

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Tab' && event.key !== 'Escape') {
      if (!MODIFIERS.includes(event.key)) tabLeavesUntil = 0;
      return;
    }
    if (event.defaultPrevented) {
      event.stopPropagation();
      return;
    }
    if (event.key === 'Tab' || !keepEscape) return;
    const now = Date.now();
    if (now > tabLeavesUntil) event.stopPropagation();
    tabLeavesUntil = now + TAB_LEAVES_MS;
  }

  box.addEventListener('keydown', onKeydown);
  return () => box.removeEventListener('keydown', onKeydown);
}
