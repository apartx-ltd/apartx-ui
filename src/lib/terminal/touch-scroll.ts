// Прокрутка одним пальцем: в xterm.js 6 её нет, и страница уезжала бы вместо терминала.

/** Меньше этого пути (в пикселях) палец ещё не движется, а дрожит при нажатии. */
const SLOP = 5;

export interface TouchScrollTarget {
  /** Есть ли куда прокручивать; −1 — к прежним строкам, 1 — к новым. Спрашивается в начале жеста. */
  canScroll(direction: -1 | 1): boolean;
  /** Прокрутить на строку; палец сейчас в `point`. */
  scrollLine(direction: -1 | 1, point: { clientX: number; clientY: number }): void;
  lineHeight(): number;
  /** Нажатие с дрожанием пальца: ни одной строки не прокручено. */
  tap(): void;
}

/**
 * Вертикальное движение одного пальца отдаёт терминалу построчно и не пускает его странице.
 * Нажатие, горизонтальное движение, два пальца и край прокрутки остаются браузеру. Возвращает
 * отписку.
 */
export function touchScroll(element: HTMLElement, target: TouchScrollTarget): () => void {
  // `y` сдвигается на каждую прокрученную строку; остаток пути ждёт следующего движения.
  // `held` — движение отменено хоть раз, `taken` — жест наш, `scrolled` — прокручена хоть строка.
  let gesture: { x: number; y: number; held: boolean; taken: boolean; scrolled: boolean } | null = null;

  function start(event: TouchEvent) {
    const [touch] = event.touches;
    // Полосу прокрутки xterm тянет сам.
    const onScrollbar = (event.target as Element).closest('.scrollbar');
    gesture =
      event.touches.length === 1 && !onScrollbar
        ? { x: touch.clientX, y: touch.clientY, held: false, taken: false, scrolled: false }
        : null;
  }

  function move(event: TouchEvent) {
    // Второй палец мог лечь вне терминала: его touchstart сюда не приходит.
    if (event.touches.length !== 1) gesture = null;
    if (!gesture) return;
    const touch = event.touches[0];
    const dx = touch.clientX - gesture.x;
    const dy = touch.clientY - gesture.y;

    if (!gesture.taken) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP) {
        // Решать рано, но и отпускать нельзя: после первого же неотменённого движения браузер
        // начинает прокручивать страницу и больше не спрашивает.
        if (dy !== 0 && event.cancelable && target.canScroll(dy > 0 ? -1 : 1)) {
          event.preventDefault();
          gesture.held = true;
        }
        return;
      }
      // Уже не отменить — браузер начал прокручивать страницу.
      if (!event.cancelable || Math.abs(dx) >= Math.abs(dy) || !target.canScroll(dy > 0 ? -1 : 1)) {
        gesture = null;
        return;
      }
      gesture.taken = true;
    }

    event.preventDefault();
    gesture.held = true;
    const height = target.lineHeight();
    if (!(height > 0)) return;
    // Палец вниз тянет к себе прежние строки.
    const direction = dy > 0 ? -1 : 1;
    for (let left = Math.abs(dy); left >= height; left -= height) {
      gesture.y -= direction * height;
      gesture.scrolled = true;
      target.scrollLine(direction, touch);
    }
  }

  function end(event: TouchEvent) {
    // Движение отменено — браузер может не прислать нажатие, которое ставит фокус.
    if (event.type === 'touchend' && gesture?.held && !gesture.scrolled) target.tap();
    gesture = null;
  }

  const active = { passive: false };
  element.addEventListener('touchstart', start, active);
  element.addEventListener('touchmove', move, active);
  element.addEventListener('touchend', end);
  element.addEventListener('touchcancel', end);
  return () => {
    element.removeEventListener('touchstart', start);
    element.removeEventListener('touchmove', move);
    element.removeEventListener('touchend', end);
    element.removeEventListener('touchcancel', end);
  };
}
