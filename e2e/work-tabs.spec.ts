import { test, expect, type Page } from '@playwright/test';

// Рабочие вкладки настоящей мышью: средняя кнопка и прокрутка полосы.

const strip = (page: Page) => page.getByRole('tablist', { name: 'Open files' });
const tab = (page: Page, name: string) => strip(page).getByRole('tab', { name, exact: true });
/** Новые события — сверху. */
const events = (page: Page) => page.getByTestId('work-tabs-log').getByRole('listitem');

const scrollLeft = (page: Page) => strip(page).evaluate((el) => el.scrollLeft);

/** Вкладка видна в полосе целиком. */
const isShown = (page: Page, name: string) =>
  tab(page, name).evaluate((el) => {
    const item = el.parentElement!.getBoundingClientRect();
    const box = el.closest('[role=tablist]')!.getBoundingClientRect();
    return item.left >= box.left - 1 && item.right <= box.right + 1;
  });

test.beforeEach(async ({ page }) => {
  await page.goto('/work-tabs');
  // До гидратации нажатие теряется — повторяем, пока вкладки не появятся.
  await expect(async () => {
    await page.getByRole('button', { name: 'Open 20 files' }).click();
    await expect(strip(page).getByRole('tab')).toHaveCount(20, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await expect(tab(page, 'Draft 16')).toHaveAttribute('aria-selected', 'true');
});

test('20 вкладок прокручиваются, активная видна', async ({ page }) => {
  expect(await strip(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(0);
  await expect.poll(() => isShown(page, 'Draft 16')).toBe(true);
  expect(await isShown(page, 'notes.md')).toBe(false);

  await strip(page).hover();
  await page.mouse.wheel(0, -5_000);
  await expect.poll(() => scrollLeft(page)).toBe(0);
  expect(await isShown(page, 'notes.md')).toBe(true);
  expect(await isShown(page, 'Draft 16')).toBe(false);

  // Активная сменилась снаружи полосы — полоса сама прокручивается к ней.
  await page.getByTestId('work-tabs-files').getByRole('button', { name: 'Draft 15', exact: true }).click();
  await expect(tab(page, 'Draft 15')).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => isShown(page, 'Draft 15')).toBe(true);
});

test('средняя кнопка закрывает вкладку и не активирует её', async ({ page }) => {
  await strip(page).hover();
  await page.mouse.wheel(0, -5_000);
  await expect.poll(() => scrollLeft(page)).toBe(0);

  await tab(page, 'report.csv').click({ button: 'middle' });
  await expect(tab(page, 'report.csv')).toHaveCount(0);
  await expect(strip(page).getByRole('tab')).toHaveCount(19);
  await expect(tab(page, 'Draft 16')).toHaveAttribute('aria-selected', 'true');
  await expect(events(page)).toHaveText(['close report']);
});
