// Высота растущего многострочного поля. Считается скриптом, а не CSS `field-sizing: content`:
// тот есть только с Chrome 123, а компат-слой кита держит Chrome 80.
//
// scrollHeight читается при height: auto и включает вертикальные поля (padding), поэтому границы
// в строках переводятся в пиксели с тем же padding. Выше потолка — maxRows строк и внутренняя
// прокрутка, ниже — прокрутка спрятана, иначе на миг пересчёта мелькает полоса.

export interface AutoHeightInput {
  /** scrollHeight элемента, измеренный при height: auto. */
  scrollHeight: number;
  /** Высота строки в px. */
  lineHeight: number;
  /** Сумма верхнего и нижнего padding в px. */
  padding: number;
  /** Минимальная высота в строках. */
  rows: number;
  /** Потолок в строках; не опускается ниже rows. */
  maxRows: number;
}

export interface AutoHeight {
  height: number;
  overflow: 'hidden' | 'auto';
}

export function autoHeight({ scrollHeight, lineHeight, padding, rows, maxRows }: AutoHeightInput): AutoHeight {
  const min = rows * lineHeight + padding;
  const max = Math.max(rows, maxRows) * lineHeight + padding;
  if (scrollHeight > max) return { height: max, overflow: 'auto' };
  return { height: Math.max(scrollHeight, min), overflow: 'hidden' };
}
