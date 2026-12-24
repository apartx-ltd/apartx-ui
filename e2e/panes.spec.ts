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
