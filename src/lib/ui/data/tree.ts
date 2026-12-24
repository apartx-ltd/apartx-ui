import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';

/** Узел дерева. Данные держит хост, `id` уникален во всём дереве. */
export interface TreeNode {
  id: string;
  label: string;
  icon?: IconDefinition;
  badge?: string | number;
  /** `true` при `children === undefined` — дети ещё не загружены. По умолчанию: есть ли `children`. */
  expandable?: boolean;
  /** `[]` — загружены, пусто. */
  children?: TreeNode[];
  state?: 'loading' | 'error';
  /** По умолчанию `true`; `false` — нажатие раскрывает, а не выбирает. */
  selectable?: boolean;
}

/** Видимая строка дерева. */
export interface TreeRow {
  node: TreeNode;
  /** С единицы, как `aria-level`. */
  level: number;
  parentId: string | null;
  expanded: boolean;
  expandable: boolean;
  setSize: number;
  posInSet: number;
}

export type TreeKeyAction = { type: 'focus' | 'expand' | 'collapse'; id: string } | null;

const isExpandable = (node: TreeNode) => node.expandable ?? node.children !== undefined;

/** Видимые строки сверху вниз: дети закрытого узла не входят. */
export function flattenTree(nodes: TreeNode[], expanded: ReadonlySet<string>): TreeRow[] {
  const rows: TreeRow[] = [];
  const visit = (siblings: TreeNode[], level: number, parentId: string | null) => {
    siblings.forEach((node, index) => {
      const expandable = isExpandable(node);
      const open = expandable && expanded.has(node.id);
      rows.push({
        node,
        level,
        parentId,
        expanded: open,
        expandable,
        setSize: siblings.length,
        posInSet: index + 1,
      });
      if (open && node.children) visit(node.children, level + 1, node.id);
    });
  };
  visit(nodes, 1, null);
  return rows;
}

/** Что делает клавиша на строке с фокусом; `null` — ничего. */
export function treeKeyAction(rows: TreeRow[], focusedId: string, key: string): TreeKeyAction {
  const index = rows.findIndex((r) => r.node.id === focusedId);
  if (index < 0) return null;
  const row = rows[index];
  const focus = (target: TreeRow | undefined): TreeKeyAction =>
    target && target !== row ? { type: 'focus', id: target.node.id } : null;

  switch (key) {
    case 'ArrowUp':
      return focus(rows[index - 1]);
    case 'ArrowDown':
      return focus(rows[index + 1]);
    case 'Home':
      return focus(rows[0]);
    case 'End':
      return focus(rows[rows.length - 1]);
    case 'ArrowRight':
      if (row.expandable && !row.expanded) return { type: 'expand', id: focusedId };
      return rows[index + 1]?.parentId === focusedId ? focus(rows[index + 1]) : null;
    case 'ArrowLeft':
      if (row.expanded) return { type: 'collapse', id: focusedId };
      return row.parentId === null ? null : { type: 'focus', id: row.parentId };
    default:
      return null;
  }
}

/**
 * Помнит, у каких узлов дети уже запрошены. Зовётся после каждой смены данных или раскрытых
 * узлов и возвращает те, чьих детей пора просить: узел виден, раскрыт, детей нет.
 *
 * Счёт идёт по `id`, поэтому новые объекты с теми же `id` запрос не повторяют. Снова он возможен,
 * когда дети приходили, узел закрывали или его не было в данных. Ошибка сама запроса не даёт —
 * только если узел открыли заново.
 */
export function createLoadTracker() {
  const asked = new Set<string>();
  /** Узлы прошлого прохода: были ли раскрыты. */
  let before = new Map<string, boolean>();

  return (nodes: TreeNode[], expanded: ReadonlySet<string>): TreeNode[] => {
    const now = new Map<string, boolean>();
    const visit = (node: TreeNode) => {
      // Без `isExpandable`: на время загрузки хост может его убрать, а узел при этом не закрывали.
      const open = expanded.has(node.id);
      now.set(node.id, open);
      if (!open || node.children) asked.delete(node.id);
      else if (node.state === 'error' && before.get(node.id) !== false) asked.add(node.id);
      node.children?.forEach(visit);
    };
    nodes.forEach(visit);
    for (const id of asked) if (!now.has(id)) asked.delete(id);
    before = now;

    const due = flattenTree(nodes, expanded)
      .filter((r) => r.expanded && !r.node.children && r.node.state !== 'loading' && !asked.has(r.node.id))
      .map((r) => r.node);
    for (const node of due) asked.add(node.id);
    return due;
  };
}

/**
 * Svelte-действие: пока `reachable` ложно, всё внутри элемента вне порядка Tab (мышью работает).
 * Кнопки рисует хост, поэтому `tabindex` ставится снаружи; исходный возвращается. `inert` не
 * годится: он гасит и мышь, и его нет в старых браузерах.
 */
export function tabReach(container: HTMLElement, reachable: boolean) {
  /** Что стояло в `tabindex` у хоста; `null` — атрибута не было. */
  const original = new Map<HTMLElement, string | null>();

  const hide = () => {
    for (const el of container.querySelectorAll<HTMLElement>('*')) {
      if (!(el.tabIndex >= 0)) continue;
      original.set(el, el.getAttribute('tabindex'));
      el.tabIndex = -1;
    }
  };
  const restore = () => {
    for (const [el, value] of original) {
      if (value === null) el.removeAttribute('tabindex');
      else el.setAttribute('tabindex', value);
    }
    original.clear();
  };

  // Кнопка появилась позже или хост сам сменил ей tabindex.
  const observer = new MutationObserver(hide);
  const apply = (next: boolean) => {
    observer.disconnect();
    if (next) {
      restore();
      return;
    }
    hide();
    observer.observe(container, { childList: true, subtree: true, attributeFilter: ['tabindex'] });
  };
  apply(reachable);

  return { update: apply, destroy: () => observer.disconnect() };
}
