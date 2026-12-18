import { describe, it, expect } from 'vitest';
import { autoHeight } from './auto-height';

// Строка 20px, поля 8px сверху и снизу (padding = 16): rows=3 → 76px, maxRows=5 → 116px.
const base = { lineHeight: 20, padding: 16, rows: 3, maxRows: 5 };

describe('autoHeight', () => {
  it('пустое поле — высота rows строк, без прокрутки', () => {
    expect(autoHeight({ ...base, scrollHeight: 0 })).toEqual({ height: 76, overflow: 'hidden' });
    expect(autoHeight({ ...base, scrollHeight: 36 })).toEqual({ height: 76, overflow: 'hidden' });
  });

  it('содержимое между rows и maxRows — высота по содержимому', () => {
    expect(autoHeight({ ...base, scrollHeight: 96 })).toEqual({ height: 96, overflow: 'hidden' });
  });

  it('ровно maxRows строк — ещё без прокрутки', () => {
    expect(autoHeight({ ...base, scrollHeight: 116 })).toEqual({ height: 116, overflow: 'hidden' });
  });

  it('выше потолка — maxRows строк и внутренняя прокрутка', () => {
    expect(autoHeight({ ...base, scrollHeight: 400 })).toEqual({ height: 116, overflow: 'auto' });
  });

  it('maxRows меньше rows не опускает высоту ниже rows', () => {
    expect(autoHeight({ ...base, rows: 4, maxRows: 2, scrollHeight: 400 })).toEqual({ height: 96, overflow: 'auto' });
  });
});
