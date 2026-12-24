/** Одна область в ряду или столбце `ResizablePanes`. */
export interface PaneSpec {
  id: string;
  /** Подпись для чтения с экрана: входит в название разделителя. */
  label?: string;
  /** Размер, пока человек не задал свой (280). */
  size?: number;
  /** Наименьший размер (120). */
  min?: number;
  /** Наибольший размер (без предела). */
  max?: number;
  /** Забирает всё оставшееся место. Такая область ровно одна. */
  flex?: boolean;
}

/** Размеры, заданные человеком: id области → пиксели. */
export type PaneSizes = Record<string, number>;

const DEFAULT_SIZE = 280;
const DEFAULT_MIN = 120;

const minOf = (pane: PaneSpec) => pane.min ?? DEFAULT_MIN;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Где стоит область `flex`; без пометки её роль играет последняя. */
export function flexIndex(panes: PaneSpec[]): number {
  const index = panes.findIndex((p) => p.flex);
  return index < 0 ? panes.length - 1 : index;
}

function wantedSize(pane: PaneSpec, sizes: PaneSizes): number {
  const saved = sizes[pane.id];
  const size = Number.isFinite(saved) && saved >= 0 ? saved : (pane.size ?? DEFAULT_SIZE);
  return clamp(size, minOf(pane), pane.max ?? Infinity);
}

/**
 * Показанные размеры. `container` — место под сами области, без разделителей.
 * Если области `flex` не хватает её `min`, остальные ужимаются до своих `min`, начиная с последней.
 */
export function fitPanes(panes: PaneSpec[], sizes: PaneSizes, container: number): PaneSizes {
  const flex = flexIndex(panes);
  const shown: PaneSizes = {};
  let taken = 0;
  panes.forEach((pane, i) => {
    if (i === flex) return;
    shown[pane.id] = wantedSize(pane, sizes);
    taken += shown[pane.id];
  });
  for (let i = panes.length - 1; i >= 0; i--) {
    if (i === flex) continue;
    const pane = panes[i];
    const lack = taken + minOf(panes[flex]) - container;
    if (lack <= 0) break;
    const cut = Math.min(lack, shown[pane.id] - minOf(pane));
    shown[pane.id] -= cut;
    taken -= cut;
  }
  if (panes[flex]) shown[panes[flex].id] = Math.max(0, container - taken);
  return shown;
}

/** В каких пределах сейчас меняется область: разницу отдаёт и забирает `flex`, но не ниже своего `min`. */
export function paneBounds(panes: PaneSpec[], sizes: PaneSizes, id: string, container: number): { min: number; max: number } {
  const flex = flexIndex(panes);
  const shown = fitPanes(panes, sizes, container);
  let room = container - minOf(panes[flex]);
  let min = 0;
  let limit = Infinity;
  panes.forEach((pane, i) => {
    if (pane.id === id) {
      min = minOf(pane);
      limit = pane.max ?? Infinity;
    } else if (i !== flex) room -= shown[pane.id];
  });
  return { min, max: Math.max(min, Math.min(limit, room)) };
}

/**
 * Новые желаемые размеры после сдвига разделителя `separator` (он стоит после области с этим
 * номером) на `delta` пикселей. Слева от `flex` меняется область перед разделителем, справа — после.
 * Отсчёт — от показанного размера; если область не сдвинулась, её сохранённый размер остаётся.
 */
export function resizePane(
  panes: PaneSpec[],
  sizes: PaneSizes,
  separator: number,
  delta: number,
  container: number,
): PaneSizes {
  const flex = flexIndex(panes);
  const before = separator < flex;
  const pane = panes[before ? separator : separator + 1];
  const next = { ...sizes };
  if (panes[flex]) delete next[panes[flex].id];
  if (!pane) return next;

  const current = fitPanes(panes, sizes, container)[pane.id];
  const { min, max } = paneBounds(panes, sizes, pane.id, container);
  const size = clamp(current + (before ? delta : -delta), min, max);
  if (Number.isFinite(size) && size !== current) next[pane.id] = size;
  return next;
}
