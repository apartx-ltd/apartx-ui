// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import Harness, { type HarnessApi } from './tree.harness.svelte';
import type { TreeNode } from './tree';

type HarnessProps = ComponentProps<typeof Harness>;

let comp: Record<string, unknown> | null = null;
let root: HTMLElement;
let host: HarnessApi;
let log: string[] = [];

afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  root?.remove();
});

const leaf = (id: string, extra: Partial<TreeNode> = {}): TreeNode => ({ id, label: id.toUpperCase(), ...extra });
const lazyA = (extra: Partial<TreeNode> = {}): TreeNode[] => [leaf('a', { expandable: true, ...extra }), leaf('b')];
const fullA = () => lazyA({ children: [leaf('a1'), leaf('a2')] });

function mountTree(initial: Partial<HarnessProps['initial']> = {}, extra: Partial<HarnessProps> = {}) {
  log = [];
  root = document.createElement('div');
  document.body.appendChild(root);
  comp = mount(Harness, {
    target: root,
    props: {
      initial: {
        nodes: lazyA(),
        onSelect: (n: TreeNode) => log.push(`select:${n.id}`),
        onActivate: (n: TreeNode) => log.push(`activate:${n.id}`),
        onLoad: (n: TreeNode) => log.push(`load:${n.id}`),
        ...initial,
      },
      ready: (api: HarnessApi) => {
        host = api;
      },
      ...extra,
    },
  });
  flushSync();
}

const rows = () => [...root.querySelectorAll<HTMLElement>('[role=treeitem]')];
const rowIds = () => rows().map((r) => r.dataset.nodeId);
const row = (id: string) => rows().find((r) => r.dataset.nodeId === id)!;
const chevron = (id: string) => row(id).querySelector<HTMLElement>('[data-tree-toggle]')!;
const action = (id: string) => root.querySelector<HTMLElement>(`[data-testid="action-${id}"]`)!;
const retry = () => [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Retry')!;
const tabbable = () => rows().filter((r) => r.tabIndex === 0).map((r) => r.dataset.nodeId);
const focused = () => (document.activeElement as HTMLElement | null)?.dataset.nodeId;

function mouse(el: Element, type: string, detail: number) {
  el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, detail }));
  flushSync();
}
const click = (el: Element, detail = 1) => mouse(el, 'click', detail);
function dblclick(el: Element) {
  click(el, 1);
  click(el, 2);
  mouse(el, 'dblclick', 2);
}
function press(el: Element, key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  el.dispatchEvent(event);
  flushSync();
  return event;
}
function focus(el: HTMLElement) {
  el.focus();
  flushSync();
}
function setNodes(nodes: TreeNode[]) {
  host.setNodes(nodes);
  flushSync();
}
function setExpanded(ids: string[]) {
  host.setExpanded(ids);
  flushSync();
}

describe('Tree: выбор и открытие', () => {
  it('одно нажатие — один onSelect', () => {
    mountTree();
    click(row('b'));
    expect(log).toEqual(['select:b']);
    expect(host.selected).toBe('b');
    expect(row('b').getAttribute('aria-selected')).toBe('true');
    expect(row('a').getAttribute('aria-selected')).toBe('false');
  });

  it('двойное нажатие: один onSelect и один onActivate', () => {
    mountTree({ nodes: fullA(), expanded: ['a'] });
    dblclick(row('a1'));
    expect(log).toEqual(['select:a1', 'activate:a1']);
  });

  it('четыре быстрых нажатия: один onSelect и один onActivate', () => {
    mountTree();
    dblclick(row('b'));
    click(row('b'), 3);
    click(row('b'), 4);
    mouse(row('b'), 'dblclick', 4);
    expect(log).toEqual(['select:b', 'activate:b']);
  });

  it('стрелка только раскрывает, двойное нажатие на неё не открывает узел', () => {
    const changes: string[][] = [];
    mountTree({ nodes: fullA(), onExpandedChange: (ids: string[]) => changes.push(ids) });
    dblclick(chevron('a'));
    expect(log).toEqual([]);
    expect(changes).toEqual([['a']]);
    expect(rowIds()).toEqual(['a', 'a1', 'a2', 'b']);
    click(chevron('a'));
    expect(changes).toEqual([['a'], []]);
  });

  it('второе нажатие пришлось на другую строку — её не открывает', () => {
    mountTree();
    click(row('a'), 1);
    click(row('b'), 2);
    mouse(row('b'), 'dblclick', 2);
    expect(log).toEqual(['select:a']);
  });

  it('действие узла не выбирает узел и не открывает', () => {
    mountTree();
    dblclick(action('a'));
    expect(log).toEqual([]);
  });

  it('selectable: false — нажатие раскрывает, открытия нет', () => {
    mountTree({ nodes: [leaf('group', { selectable: false, children: [leaf('x')] })] });
    click(row('group'));
    expect(host.expanded).toEqual(['group']);
    expect(log).toEqual([]);
    expect(row('group').hasAttribute('aria-selected')).toBe(false);
    press(row('group'), 'Enter');
    expect(host.expanded).toEqual([]);
    press(row('group'), ' ');
    expect(host.expanded).toEqual(['group']);
    dblclick(row('group'));
    expect(host.expanded).toEqual([]);
    expect(log).toEqual([]);
  });

  it('смена выбранного хостом не зовёт onSelect', () => {
    mountTree();
    host.setSelected('b');
    flushSync();
    expect(row('b').getAttribute('aria-selected')).toBe('true');
    expect(tabbable()).toEqual(['b']);
    expect(log).toEqual([]);
  });
});

describe('Tree: загрузка', () => {
  it('раскрыт заранее без детей — onLoad один раз', () => {
    mountTree({ expanded: ['a'] });
    setNodes(lazyA());
    setNodes(lazyA());
    setExpanded(['a']);
    expect(log).toEqual(['load:a']);
    expect(root.textContent).toContain('Loading…');
  });

  it('ход загрузки: loading, дети, снова пусто', () => {
    mountTree();
    click(chevron('a'));
    setNodes(lazyA({ state: 'loading' }));
    expect(row('a').getAttribute('aria-busy')).toBe('true');
    setNodes(fullA());
    expect(rowIds()).toEqual(['a', 'a1', 'a2', 'b']);
    expect(root.textContent).not.toContain('Loading…');
    expect(log).toEqual(['load:a']);
    setNodes(lazyA());
    expect(log).toEqual(['load:a', 'load:a']);
  });

  it.each<[string, boolean, Partial<TreeNode>, string[]]>([
    ['новые объекты, loading', false, { state: 'loading' }, ['a', 'b']],
    ['новые объекты, сразу дети', false, { children: [leaf('a1')] }, ['a', 'a1', 'b']],
    ['глубокий $state, loading', true, { state: 'loading' }, ['a', 'b']],
    ['глубокий $state, сразу дети', true, { children: [leaf('a1')] }, ['a', 'a1', 'b']],
  ])('хост меняет узел прямо в onLoad при монтировании (%s) — запрос один', (_name, deep, patch, visible) => {
    mountTree({ expanded: ['a'] }, { sync: { deep, patch } });
    expect(log).toEqual(['load:a']);
    expect(rowIds()).toEqual(visible);
    flushSync();
    expect(log).toEqual(['load:a']);
  });

  it('строка состояния — внутри своего узла, нажатие на неё узел не выбирает', () => {
    mountTree({ expanded: ['a'] });
    setNodes(lazyA({ state: 'error' }));
    expect(row('a').contains(retry())).toBe(true);
    expect(retry().getAttribute('aria-label')).toBe('Retry: A');
    expect([...root.querySelector('[role=tree]')!.children].map((el) => el.getAttribute('role'))).toEqual([
      'treeitem',
      'treeitem',
    ]);
    dblclick(root.querySelector('[data-tree-status]')!);
    dblclick(retry());
    expect(log).toEqual(['load:a', 'load:a']);
    expect(host.selected).toBeUndefined();
  });

  it('состояние объявляется вместе с подписью узла, при монтировании — тишина', () => {
    mountTree({ expanded: ['a'] });
    const live = root.querySelector('[role=status]')!;
    expect(live.closest('[role=tree]')).toBeNull();
    expect(live.textContent).toBe('');
    setNodes(lazyA({ state: 'error' }));
    expect(live.textContent).toBe('A: Failed to load');
    setNodes(lazyA({ state: 'loading' }));
    expect(live.textContent).toBe('A: Loading…');
    setNodes(lazyA({ state: 'loading' }));
    expect(live.textContent).toBe('A: Loading…');
    setNodes(lazyA({ children: [] }));
    expect(live.textContent).toBe('A: Empty');
    setNodes(fullA());
    expect(live.textContent).toBe('');
  });

  it('объявление снимается с закрытием узла и звучит снова при открытии', () => {
    mountTree({ nodes: lazyA({ children: [] }) });
    const live = root.querySelector('[role=status]')!;
    click(chevron('a'));
    expect(live.textContent).toBe('A: Empty');
    click(chevron('a'));
    expect(live.textContent).toBe('');
    click(chevron('a'));
    expect(live.textContent).toBe('A: Empty');
  });

  it('ошибка: сам не повторяет, Retry повторяет', () => {
    mountTree({ expanded: ['a'] });
    setNodes(lazyA({ state: 'error' }));
    setNodes(lazyA({ state: 'error' }));
    expect(log).toEqual(['load:a']);
    expect(root.textContent).toContain('Failed to load');
    dblclick(retry());
    expect(log).toEqual(['load:a', 'load:a']);
    setNodes(lazyA({ state: 'error' }));
    expect(log).toEqual(['load:a', 'load:a']);
  });

  it('фокус с Retry возвращается на строку узла', () => {
    mountTree({ expanded: ['a'] });
    setNodes(lazyA({ state: 'error' }));
    retry().focus();
    flushSync();
    setNodes(lazyA({ state: 'loading' }));
    expect(focused()).toBe('a');
  });

  it('закрыли и открыли после ошибки — новый запрос', () => {
    mountTree({ expanded: ['a'] });
    setNodes(lazyA({ state: 'error' }));
    click(chevron('a'));
    click(chevron('a'));
    expect(log).toEqual(['load:a', 'load:a']);
  });

  it('загружен и пуст — Empty, без запроса; пустое дерево — тоже Empty', () => {
    mountTree({ nodes: lazyA({ children: [] }), expanded: ['a'] });
    expect(root.textContent).toContain('Empty');
    expect(log).toEqual([]);
    setNodes([]);
    expect(rows()).toEqual([]);
    expect(root.textContent).toContain('Empty');
  });

  it('expanded не задан — дерево раскрывается', () => {
    mountTree({ nodes: fullA(), expanded: undefined });
    click(chevron('a'));
    expect(host.expanded).toEqual(['a']);
  });
});

describe('Tree: клавиатура и фокус', () => {
  it('роли и место узла', () => {
    mountTree({ nodes: fullA(), expanded: ['a'] });
    expect(root.querySelector('[role=tree]')!.getAttribute('aria-label')).toBe('Files');
    const attrs = (id: string) =>
      ['level', 'setsize', 'posinset', 'expanded'].map((n) => row(id).getAttribute(`aria-${n}`));
    expect(attrs('a')).toEqual(['1', '2', '1', 'true']);
    expect(attrs('a2')).toEqual(['2', '2', '2', null]);
  });

  it('стрелки водят фокус и раскрывают, выбор не меняется', () => {
    mountTree({ nodes: fullA() });
    focus(row('a'));
    expect(press(row('a'), 'ArrowRight').defaultPrevented).toBe(true);
    expect(host.expanded).toEqual(['a']);
    press(row('a'), 'ArrowRight');
    expect(focused()).toBe('a1');
    press(row('a1'), 'End');
    expect(focused()).toBe('b');
    press(row('b'), 'ArrowUp');
    press(row('a2'), 'ArrowLeft');
    expect(focused()).toBe('a');
    expect(tabbable()).toEqual(['a']);
    press(row('a'), 'ArrowLeft');
    expect(host.expanded).toEqual([]);
    expect(log).toEqual([]);
  });

  it('Space выбирает, Enter открывает; удержание и сочетания не считаются', () => {
    mountTree();
    press(row('b'), ' ');
    press(row('b'), 'Enter');
    press(row('b'), ' ', { repeat: true });
    press(row('b'), 'Enter', { repeat: true });
    press(row('b'), 'Enter', { metaKey: true });
    expect(press(row('a'), 'ArrowRight', { altKey: true }).defaultPrevented).toBe(false);
    expect(log).toEqual(['select:b', 'activate:b']);
    expect(host.expanded).toBeUndefined();
  });

  it('клавиши внутри действий узла дерево не трогают', () => {
    mountTree();
    focus(action('a'));
    for (const key of ['ArrowDown', 'Enter', ' ', 'ArrowRight']) {
      expect(press(action('a'), key).defaultPrevented).toBe(false);
    }
    expect(document.activeElement).toBe(action('a'));
    expect(log).toEqual([]);
    expect(host.expanded).toBeUndefined();
  });

  it('в дереве один tabindex=0, и он переживает исчезновение строки', () => {
    mountTree({ nodes: fullA(), expanded: ['a'] });
    expect(tabbable()).toEqual(['a']);
    focus(row('a1'));
    expect(tabbable()).toEqual(['a1']);
    setExpanded([]);
    expect(tabbable()).toEqual(['a']);
    expect(focused()).toBe('a');
    // Раскрыли снова: фокус остаётся там, куда перешёл.
    setExpanded(['a']);
    expect(tabbable()).toEqual(['a']);
  });

  it('узла больше нет в данных — фокус у предка, иначе у первой строки', () => {
    mountTree({ nodes: fullA(), expanded: ['a'] });
    focus(row('a2'));
    setNodes(lazyA({ children: [leaf('a1')] }));
    expect(focused()).toBe('a');
    setNodes([leaf('b'), leaf('c')]);
    expect(focused()).toBe('b');
  });

  it('фокус вне дерева строка не забирает', () => {
    mountTree({ nodes: fullA(), expanded: ['a'] });
    focus(row('a1'));
    row('a1').blur();
    setExpanded([]);
    expect(document.activeElement).toBe(document.body);
  });

  it('Tab достаёт только действия строки с фокусом', async () => {
    mountTree({ nodes: fullA(), expanded: ['a'] });
    const reachable = () =>
      [...root.querySelectorAll<HTMLElement>('button')].filter((b) => b.tabIndex === 0).map((b) => b.dataset.testid);
    expect(reachable()).toEqual(['action-a']);
    focus(row('a2'));
    expect(reachable()).toEqual(['action-a2']);
    // Кнопка, появившаяся позже, тоже вне порядка Tab.
    const late = document.createElement('button');
    action('b').parentElement!.append(late);
    await Promise.resolve();
    expect(late.tabIndex).toBe(-1);
    focus(row('b'));
    expect(late.tabIndex).toBe(0);
    expect(late.hasAttribute('tabindex')).toBe(false);
  });

  it('действие удалило свой узел — фокус остаётся в дереве', () => {
    mountTree({}, { removable: true });
    action('b').focus();
    click(action('b'));
    expect(rowIds()).toEqual(['a']);
    expect(focused()).toBe('a');
    expect(log).toEqual([]);
  });
});

describe('Tree: вид строки', () => {
  it('полная подпись в title, значок-счётчик 0 виден', () => {
    mountTree({ nodes: [leaf('a', { label: 'A very long label', badge: 0 })] });
    expect(row('a').querySelector('[title]')!.getAttribute('title')).toBe('A very long label');
    expect(row('a').getAttribute('aria-label')).toBe('A very long label 0');
    expect(row('a').textContent).toContain('0');
  });
});
