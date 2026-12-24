import { test, expect, type Page } from '@playwright/test';

// Области с изменяемым размером: перетаскивание, восстановление из хранилища хоста, узкое окно.

const separator = (page: Page, name: string) => page.getByRole('separator', { name: `Resize ${name}` });

/** Ширина самой области, а не то, что говорит о ней разделитель. */
const widthOf = async (page: Page, what: 'files' | 'editor' | 'details') => {
  const inside = {
    files: page.getByTestId('panes').getByRole('list').first(),
    editor: page.getByTestId('panes').locator('.k-code'),
    details: page.getByTestId('panes').getByRole('heading', { name: 'notes.md' }).locator('..'),
  }[what];
  return Math.round((await inside.boundingBox())!.width);
};

async function drag(page: Page, name: string, dx: number) {
  const box = (await separator(page, name).boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 8 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/panes');
  // Редактор появляется при монтировании: страница уже живая.
  await expect(page.getByTestId('panes').locator('.cm-content')).toBeVisible();
  await expect.poll(() => widthOf(page, 'files')).toBe(200);
});

test('перетаскивание меняет ширину, после перезагрузки она та же', async ({ page }) => {
  const editor = await widthOf(page, 'editor');
  await drag(page, 'Files', 60);
  await expect.poll(() => widthOf(page, 'files')).toBe(260);
  expect(await widthOf(page, 'editor')).toBe(editor - 60);
  await expect(separator(page, 'Files')).toHaveAttribute('aria-valuenow', '260');
  // Одно перетаскивание — одно сообщение хосту.
  await expect(page.getByTestId('panes-log').getByRole('listitem')).toHaveText(['columns {"files":260}']);

  await page.reload();
  await expect.poll(() => widthOf(page, 'files')).toBe(260);
});

/** Сколько пикселей вокруг середины разделителя принадлежит ему: поперёк линии. */
const grabZone = (page: Page, name: string, axis: 'x' | 'y') =>
  separator(page, name).evaluate((el, across) => {
    const box = el.getBoundingClientRect();
    // Не середина: там может пройти другой разделитель.
    const [x, y] = [box.x + box.width * (across === 'x' ? 0.5 : 0.3), box.y + box.height * (across === 'x' ? 0.3 : 0.5)];
    const own = (shift: number) =>
      document.elementFromPoint(x + (across === 'x' ? shift : 0), y + (across === 'y' ? shift : 0)) === el;
    let zone = 0;
    for (let shift = -40; shift <= 40; shift++) if (own(shift)) zone++;
    return { zone, line: across === 'x' ? box.width : box.height };
  }, axis);

/** Зона — с точностью до пикселя: край может лечь на его половину. Линия всегда 1px. */
async function expectZone(page: Page, name: string, axis: 'x' | 'y', expected: number) {
  const { zone, line } = await grabZone(page, name, axis);
  expect(line).toBe(1);
  expect(Math.abs(zone - expected), `${name}: ${zone}`).toBeLessThanOrEqual(1);
}

test('мышь: зона захвата узкая', async ({ page }) => {
  await expectZone(page, 'Files', 'x', 9);
  await expectZone(page, 'Events', 'y', 9);
});

test.describe('сенсорный экран', () => {
  test.use({ viewport: { width: 900, height: 900 }, hasTouch: true, isMobile: true });

  test('зона захвата шире, линия та же', async ({ page }) => {
    await expectZone(page, 'Files', 'x', 33);
    await expectZone(page, 'Events', 'y', 25);
  });
});

test('узкое окно оставляет среднюю область видимой, широкое возвращает прежние ширины', async ({ page }) => {
  await drag(page, 'Files', 60);
  await drag(page, 'Details', -40);
  await expect.poll(() => widthOf(page, 'files')).toBe(260);
  await expect.poll(() => widthOf(page, 'details')).toBe(280);
  const editor = await widthOf(page, 'editor');

  await page.setViewportSize({ width: 700, height: 720 });
  await expect.poll(() => widthOf(page, 'files')).toBeLessThan(260);
  await expect.poll(() => widthOf(page, 'details')).toBeLessThan(280);
  expect(await widthOf(page, 'editor')).toBeGreaterThan(100);
  await expect(page.getByTestId('panes').locator('.cm-content')).toBeInViewport();

  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.poll(() => widthOf(page, 'files')).toBe(260);
  await expect.poll(() => widthOf(page, 'details')).toBe(280);
  await expect.poll(() => widthOf(page, 'editor')).toBe(editor);
});
