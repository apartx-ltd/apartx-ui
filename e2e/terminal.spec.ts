import { test, expect, type Page } from '@playwright/test';
import { expectNoSidewaysScroll } from './helpers';

// Терминал в настоящем браузере: ввод, размер в символах, быстрый вывод, тема, сенсорный экран.
// Оболочка в демо — имитация внутри страницы.

const screen = (page: Page) => page.getByTestId('terminal').locator('.xterm-screen');
const input = (page: Page) => page.getByTestId('terminal').locator('.xterm-helper-textarea');

/** Видимые строки без пустых. */
const lines = (page: Page) =>
  screen(page)
    .locator('.xterm-rows > div')
    .evaluateAll((rows) => rows.map((row) => (row.textContent ?? '').replace(/\u00a0/g, ' ').trimEnd()).filter(Boolean));
const lastLine = async (page: Page) => (await lines(page)).at(-1);

async function run(page: Page, command: string) {
  await page.keyboard.type(command);
  await page.keyboard.press('Enter');
}

async function open(page: Page) {
  await page.goto('/terminal');
  await expect.poll(() => lastLine(page)).toBe('demo $');
}

test.describe('настольный экран', () => {
  test.beforeEach(async ({ page }) => {
    await open(page);
    await screen(page).click();
    await expect(input(page)).toBeFocused();
  });

  test('команда набирается и получает ответ', async ({ page }) => {
    await run(page, 'nothing');
    await expect.poll(() => lines(page)).toContain('demo $ nothing');
    await expect.poll(() => lines(page)).toContain('unknown command: nothing');
    await expect.poll(() => lastLine(page)).toBe('demo $');
  });

  test('ширина окна меняет размер, который видит программа', async ({ page }) => {
    const label = page.getByTestId('terminal-size');
    const wide = (await label.textContent())!.trim();
    await run(page, 'size');
    await expect.poll(() => lines(page)).toContain(wide);

    await page.setViewportSize({ width: 800, height: 720 });
    await expect(label).not.toHaveText(wide);
    const narrow = (await label.textContent())!.trim();
    expect(parseInt(narrow)).toBeLessThan(parseInt(wide));
    await run(page, 'size');
    await expect.poll(() => lines(page)).toContain(narrow);
  });

  test('после 5 МиБ вывода страница отвечает и видна последняя строка', async ({ page }) => {
    test.setTimeout(60_000);
    await run(page, 'flood');
    await expect.poll(async () => (await lines(page)).join('\n'), { timeout: 40_000 }).toMatch(/5\.0 MiB in .+\ndemo \$$/);

    await page.getByRole('tab', { name: 'On', exact: true }).click();
    await expect(page.getByRole('group', { name: 'Demo shell' })).toBeVisible();
    await screen(page).click();
    await run(page, 'nothing');
    await expect.poll(() => lines(page)).toContain('unknown command: nothing');
    await expect.poll(() => lastLine(page)).toBe('demo $');
  });

  test('смена темы меняет фон', async ({ page }) => {
    // Фон рисует сам xterm по теме, которую ему передали, а не таблица стилей.
    const background = () =>
      page
        .getByTestId('terminal')
        .locator('.xterm-scrollable-element')
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    const light = await background();
    expect(light).not.toBe('rgba(0, 0, 0, 0)');
    await page.getByRole('button', { name: 'Toggle theme' }).click();
    await expect.poll(background).not.toBe(light);
  });
});

test.describe('сенсорный экран', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('ряд клавиш: Esc доходит до программы и оставляет фокус в терминале', async ({ page }) => {
    await open(page);
    const keys = page.getByRole('group', { name: 'Demo shell' });
    await expect(keys).toBeVisible();

    await screen(page).tap();
    await expect(input(page)).toBeFocused();
    await keys.getByRole('button', { name: 'Esc' }).tap();
    // Оболочка показывает код клавиши: ESC — как «^[».
    await expect.poll(() => lastLine(page)).toBe('demo $ ^[');
    await expect(input(page)).toBeFocused();

    await expectNoSidewaysScroll(page, 'terminal');
  });

  test('движение пальцем прокручивает прежний вывод', async ({ page }) => {
    await open(page);
    await screen(page).tap();
    await expect(input(page)).toBeFocused();
    for (let i = 0; i < 5; i++) {
      await run(page, 'help');
      await expect.poll(() => lastLine(page)).toBe('demo $');
    }
    const bottom = await lines(page);

    const box = (await screen(page).boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const swipe = (yDistance: number) =>
      cdp.send('Input.synthesizeScrollGesture', {
        x: Math.round(box.x + box.width / 2),
        y: Math.round(box.y + box.height / 2),
        yDistance,
        gestureSourceType: 'touch',
        speed: 400,
        preventFling: true,
      });

    // Палец вниз — к прежним строкам: приглашение внизу уходит с экрана.
    await swipe(100);
    await expect.poll(() => lines(page)).not.toEqual(bottom);
    expect((await lines(page)).at(-1)).not.toBe('demo $');
    // Прокрутился терминал, а не страница под ним.
    expect((await screen(page).boundingBox())!.y).toBe(box.y);

    await swipe(-140);
    await expect.poll(() => lines(page)).toEqual(bottom);
  });
});
