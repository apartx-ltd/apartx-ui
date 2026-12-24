import { test, expect, type Page } from '@playwright/test';

// Дерево настоящими мышью и клавиатурой: загрузка по раскрытию, фокус, двойное нажатие.
// Нажатия — по подписи: в открытом узле под строкой лежит ещё и строка состояния.

const node = (page: Page, name: string) => page.getByTestId('tree').getByRole('treeitem', { name });
const label = (page: Page, text: string) => page.getByTestId('tree').getByText(text, { exact: true });
const events = (page: Page) => page.getByTestId('tree-log').getByRole('listitem');

test.beforeEach(async ({ page }) => {
  await page.goto('/tree');
  // Узел раскрыт с самого начала, дети запрошены один раз. Они пришли — страница уже живая.
  await expect(label(page, 'readme.txt')).toBeVisible();
  await expect(events(page)).toHaveText(['load documents']);
});

test('раскрытие загружает детей: загрузка, дети, пустой узел', async ({ page }) => {
  // Часы страницы стоят: «Loading…» живёт столько, сколько таймер демо (700 мс), и под нагрузкой
  // проверка могла бы её не застать.
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  const reports = node(page, 'Reports 3');
  await reports.locator('[data-tree-toggle]').click();
  await expect(reports).toHaveAttribute('aria-expanded', 'true');
  await expect(reports.getByText('Loading…')).toBeVisible();
  await expect(label(page, 'January.csv')).toBeHidden();
  await page.clock.runFor(700);
  await expect(label(page, 'January.csv')).toBeVisible();
  await expect(reports.getByText('Loading…')).toBeHidden();
  await page.clock.resume();

  const drafts = node(page, 'Drafts 0');
  await drafts.locator('[data-tree-toggle]').click();
  await expect(drafts.getByText('Empty', { exact: true })).toBeVisible();

  // Стрелка только раскрывает; запрос — по одному на раскрытие.
  await expect(events(page)).toHaveText(['load documents', 'load documents/reports', 'load documents/drafts']);
});

test('ошибка загрузки: повтор запрашивает ещё раз', async ({ page }) => {
  const archive = node(page, 'Archive');
  await archive.locator('[data-tree-toggle]').click();
  await expect(archive.getByText('Failed to load')).toBeVisible();
  await archive.getByRole('button', { name: 'Retry' }).click();
  await expect(label(page, '2025.zip')).toBeVisible();
  await expect(events(page)).toHaveText(['load documents', 'load archive', 'load archive']);
});

test('проход клавишами: одна остановка Tab, стрелки, Home, End, Space, Enter', async ({ page }) => {
  await label(page, 'Documents').click();
  await expect(node(page, 'Documents')).toBeFocused();
  await expect(node(page, 'Documents')).toHaveAttribute('aria-selected', 'true');

  await page.keyboard.press('ArrowRight'); // раскрыт — к первому ребёнку
  await expect(node(page, 'Reports 3')).toBeFocused();
  await page.keyboard.press('ArrowRight'); // закрыт — раскрыть
  await expect(label(page, 'January.csv')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(node(page, 'January.csv')).toBeFocused();
  await page.keyboard.press('ArrowLeft'); // лист — к родителю
  await expect(node(page, 'Reports 3')).toBeFocused();
  await page.keyboard.press('ArrowLeft'); // раскрыт — закрыть
  await expect(node(page, 'Reports 3')).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Home');
  await expect(node(page, 'Shared')).toBeFocused();
  await page.keyboard.press('End');
  await expect(node(page, 'notes.md')).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');

  await expect(page.getByTestId('tree').locator('[role=treeitem][tabindex="0"]')).toHaveCount(1);
  await expect(events(page)).toHaveText([
    'load documents',
    'select documents',
    'load documents/reports',
    'select notes',
    'activate notes',
  ]);
});

test('двойное нажатие мышью — один выбор и одно открытие', async ({ page }) => {
  await label(page, 'notes.md').dblclick();
  await expect(events(page)).toHaveText(['load documents', 'select notes', 'activate notes']);
  await expect(node(page, 'notes.md')).toHaveAttribute('aria-selected', 'true');
});
