import { describe, expect, it } from 'vitest';
import { fitPanes, paneBounds, resizePane, type PaneSpec } from './panes';

const P: PaneSpec[] = [
  { id: 'tree', size: 240, min: 160 },
  { id: 'work', flex: true, min: 300 },
  { id: 'object', size: 400, min: 200 },
];

describe('fitPanes', () => {
  it('хватает места', () => {
    expect(fitPanes(P, {}, 1200)).toEqual({ tree: 240, work: 560, object: 400 });
  });

  it('тесно: ужимается с конца', () => {
    expect(fitPanes(P, {}, 800)).toEqual({ tree: 240, work: 300, object: 260 });
  });

  it('последней области мало: ужимается и предыдущая', () => {
    expect(fitPanes(P, {}, 700)).toEqual({ tree: 200, work: 300, object: 200 });
  });

  it('теснее всех min: flex не уходит в минус', () => {
    expect(fitPanes(P, {}, 300)).toEqual({ tree: 160, work: 0, object: 200 });
  });

  it('мусор в хранилище', () => {
    expect(fitPanes(P, { tree: NaN, gone: 5, object: -1 }, 1200)).toEqual({ tree: 240, work: 560, object: 400 });
    const stored = { tree: null, object: '500' } as unknown as Record<string, number>;
    expect(fitPanes(P, stored, 1200)).toEqual({ tree: 240, work: 560, object: 400 });
  });

  it('желаемый размер держится в границах min и max', () => {
    const panes: PaneSpec[] = [{ id: 'a', min: 100, max: 300 }, { id: 'b', flex: true }];
    expect(fitPanes(panes, { a: 900 }, 1000).a).toBe(300);
    expect(fitPanes(panes, { a: 10 }, 1000).a).toBe(100);
  });

  it('по умолчанию size 280, min 120', () => {
    const panes: PaneSpec[] = [{ id: 'a' }, { id: 'b', flex: true }];
    expect(fitPanes(panes, {}, 1000)).toEqual({ a: 280, b: 720 });
    expect(fitPanes(panes, { a: 1 }, 1000).a).toBe(120);
    expect(fitPanes(panes, { a: 5000 }, 1000)).toEqual({ a: 880, b: 120 });
  });

  it('размер для flex в sizes не учитывается', () => {
    expect(fitPanes(P, { work: 10 }, 1200).work).toBe(560);
  });

  it('не меняет переданные размеры', () => {
    const sizes = { object: 400 };
    fitPanes(P, sizes, 800);
    expect(sizes).toEqual({ object: 400 });
  });
});

describe('resizePane', () => {
  it('разделители по обе стороны от flex', () => {
    expect(resizePane(P, {}, 0, 50, 1200).tree).toBe(290);
    expect(resizePane(P, {}, 1, 50, 1200).object).toBe(350);
  });

  it('flex не меньше своего min', () => {
    expect(resizePane(P, {}, 0, 9999, 1200).tree).toBe(500);
    expect(resizePane(P, {}, 1, -9999, 1200).object).toBe(660);
  });

  it('границы самой области', () => {
    expect(resizePane(P, {}, 0, -9999, 1200).tree).toBe(160);
    const panes: PaneSpec[] = [{ id: 'a', max: 300 }, { id: 'b', flex: true }];
    expect(resizePane(panes, {}, 0, 9999, 1000).a).toBe(300);
  });

  it('возвращает прежние размеры и изменённую область, без flex', () => {
    const sizes = { object: 420, hidden: 333, work: 10 };
    expect(resizePane(P, sizes, 0, 50, 1200)).toEqual({ object: 420, hidden: 333, tree: 290 });
    expect(sizes).toEqual({ object: 420, hidden: 333, work: 10 });
  });

  it('начинает с показанного размера, а не с сохранённого', () => {
    expect(resizePane(P, { object: 400 }, 1, 10, 800).object).toBe(250);
  });

  it('ничего не сдвинулось — сохранённый размер остаётся', () => {
    // Показано 260 из 400, расти некуда: 400 не затирается.
    expect(resizePane(P, { object: 400 }, 1, -50, 800)).toEqual({ object: 400 });
    expect(resizePane(P, {}, 0, 0, 1200)).toEqual({});
  });

  it('теснее всех min: область остаётся на своём min', () => {
    expect(resizePane(P, {}, 0, 50, 300)).toEqual({});
  });

  it('две области с одной стороны от flex', () => {
    const panes: PaneSpec[] = [{ id: 'a', size: 200 }, { id: 'b', size: 200 }, { id: 'c', flex: true }];
    expect(resizePane(panes, {}, 0, 30, 1000)).toEqual({ a: 230 });
    expect(resizePane(panes, {}, 1, 30, 1000)).toEqual({ b: 230 });
  });

  it('контейнер не измерен: бесконечность не сохраняется', () => {
    expect(resizePane(P, {}, 0, Infinity, Infinity)).toEqual({});
  });
});

describe('paneBounds', () => {
  it('наибольший размер учитывает min у flex и показанные соседние области', () => {
    expect(paneBounds(P, {}, 'tree', 1200)).toEqual({ min: 160, max: 500 });
    expect(paneBounds(P, {}, 'object', 800)).toEqual({ min: 200, max: 260 });
  });

  it('теснее всех min: max не меньше min', () => {
    expect(paneBounds(P, {}, 'tree', 300)).toEqual({ min: 160, max: 160 });
  });
});
