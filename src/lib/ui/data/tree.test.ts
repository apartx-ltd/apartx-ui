import { describe, expect, it } from 'vitest';
import { createLoadTracker, flattenTree, treeKeyAction, type TreeNode, type TreeRow } from './tree';

const T: TreeNode[] = [
  {
    id: 'a',
    label: 'A',
    children: [
      { id: 'a1', label: 'A1' },
      { id: 'a2', label: 'A2' },
    ],
  },
  { id: 'b', label: 'B' },
];

const pick = ({ node, level, parentId, posInSet, setSize }: TreeRow) => ({
  id: node.id,
  level,
  parentId,
  posInSet,
  setSize,
});
const ids = (nodes: TreeNode[]) => nodes.map((n) => n.id);

describe('flattenTree', () => {
  it('дети закрытого узла не в строках', () => {
    expect(flattenTree(T, new Set()).map((r) => r.node.id)).toEqual(['a', 'b']);
  });

  it('уровни и место среди соседей', () => {
    const rows = flattenTree(T, new Set(['a']));
    expect(rows.map((r) => r.node.id)).toEqual(['a', 'a1', 'a2', 'b']);
    expect(pick(rows[1])).toEqual({ id: 'a1', level: 2, parentId: 'a', posInSet: 1, setSize: 2 });
    expect(pick(rows[3])).toEqual({ id: 'b', level: 1, parentId: null, posInSet: 2, setSize: 2 });
  });

  it('раскрываемость: из детей, если хост не сказал иначе', () => {
    const rows = flattenTree(
      [
        { id: 'leaf', label: '' },
        { id: 'empty', label: '', children: [] },
        { id: 'lazy', label: '', expandable: true },
        { id: 'off', label: '', expandable: false, children: [{ id: 'x', label: '' }] },
      ],
      new Set(['leaf', 'empty', 'lazy', 'off']),
    );
    expect(rows.map((r) => [r.node.id, r.expandable, r.expanded])).toEqual([
      ['leaf', false, false],
      ['empty', true, true],
      ['lazy', true, true],
      ['off', false, false],
    ]);
  });
});

describe('treeKeyAction', () => {
  const closed = flattenTree(T, new Set());
  const open = flattenTree(T, new Set(['a']));

  it.each<[string, TreeRow[], string, string, ReturnType<typeof treeKeyAction>]>([
    ['закрытый узел раскрывается', closed, 'ArrowRight', 'a', { type: 'expand', id: 'a' }],
    ['из раскрытого — к первому ребёнку', open, 'ArrowRight', 'a', { type: 'focus', id: 'a1' }],
    ['лист вправо', open, 'ArrowRight', 'a1', null],
    ['раскрытый узел сворачивается', open, 'ArrowLeft', 'a', { type: 'collapse', id: 'a' }],
    ['от ребёнка к родителю', open, 'ArrowLeft', 'a2', { type: 'focus', id: 'a' }],
    ['закрытый корень влево', closed, 'ArrowLeft', 'a', null],
    ['первая вверх', open, 'ArrowUp', 'a', null],
    ['вверх', open, 'ArrowUp', 'b', { type: 'focus', id: 'a2' }],
    ['вниз', open, 'ArrowDown', 'a', { type: 'focus', id: 'a1' }],
    ['последняя вниз', open, 'ArrowDown', 'b', null],
    ['Home', open, 'Home', 'b', { type: 'focus', id: 'a' }],
    ['End', open, 'End', 'a', { type: 'focus', id: 'b' }],
    ['чужая клавиша', open, 'x', 'a', null],
    ['строки нет', open, 'ArrowDown', 'gone', null],
  ])('%s', (_name, rows, key, id, action) => {
    expect(treeKeyAction(rows, id, key)).toEqual(action);
  });

  it('раскрытый узел без детей: вправо не уходит к соседу', () => {
    const rows = flattenTree(
      [
        { id: 'lazy', label: '', expandable: true },
        { id: 'next', label: '' },
      ],
      new Set(['lazy']),
    );
    expect(treeKeyAction(rows, 'lazy', 'ArrowRight')).toBeNull();
  });
});

describe('createLoadTracker', () => {
  const lazy = (state?: TreeNode['state'], children?: TreeNode[]): TreeNode[] => [
    { id: 'a', label: 'A', expandable: true, state, children },
  ];
  const open = new Set(['a']);
  const closed = new Set<string>();

  it('один запрос, сколько бы раз хост ни пересоздавал узлы', () => {
    const due = createLoadTracker();
    expect(ids(due(lazy(), open))).toEqual(['a']);
    expect(due(lazy(), open)).toEqual([]);
    expect(due(lazy('loading'), open)).toEqual([]);
    expect(due(lazy(), open)).toEqual([]);
    expect(due(lazy('error'), open)).toEqual([]);
    expect(due(lazy(), open)).toEqual([]);
  });

  it('снова — после детей и после закрытия', () => {
    const due = createLoadTracker();
    due(lazy(), open);
    expect(due(lazy(undefined, []), open)).toEqual([]);
    expect(ids(due(lazy(), open))).toEqual(['a']);
    expect(due(lazy(), closed)).toEqual([]);
    expect(ids(due(lazy(), open))).toEqual(['a']);
  });

  it('ошибка: раскрыт с самого начала — молчит, открыт заново — просит', () => {
    const due = createLoadTracker();
    expect(due(lazy('error'), open)).toEqual([]);
    expect(due(lazy('error'), closed)).toEqual([]);
    expect(ids(due(lazy('error'), open))).toEqual(['a']);
    expect(due(lazy('error'), open)).toEqual([]);
  });

  it('хост уже грузит сам: запроса нет ни сейчас, ни после ошибки', () => {
    const due = createLoadTracker();
    expect(due(lazy('loading'), open)).toEqual([]);
    expect(due(lazy('error'), open)).toEqual([]);
  });

  it('на время загрузки хост убирает expandable — запрос не повторяется', () => {
    const due = createLoadTracker();
    expect(ids(due(lazy(), open))).toEqual(['a']);
    for (let round = 0; round < 5; round++) {
      expect(due([{ id: 'a', label: 'A', state: 'loading' }], open)).toEqual([]);
      expect(due(lazy('error'), open)).toEqual([]);
    }
  });

  it('узел под закрытым предком ждёт, пока его станет видно', () => {
    const nodes: TreeNode[] = [{ id: 'p', label: '', children: lazy() }];
    const due = createLoadTracker();
    expect(due(nodes, open)).toEqual([]);
    expect(ids(due(nodes, new Set(['a', 'p'])))).toEqual(['a']);
    // Закрыли и открыли предка, сам узел не закрывали.
    expect(due(nodes, open)).toEqual([]);
    expect(due(nodes, new Set(['a', 'p']))).toEqual([]);
  });

  it('узел исчез из данных и вернулся без детей — новый запрос', () => {
    const due = createLoadTracker();
    due(lazy(), open);
    expect(due([], open)).toEqual([]);
    expect(ids(due(lazy(), open))).toEqual(['a']);
  });
});
