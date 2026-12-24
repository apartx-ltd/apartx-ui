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

/** Внутри терминала лишнюю ширину обрезает его собственный блок: снаружи её не видно. */
async function expectScreenFits(page: Page) {
  const extra = () =>
    screen(page).evaluate((el) => {
      const box = el.closest('.xterm')!.parentElement!.getBoundingClientRect();
      return Math.ceil(el.getBoundingClientRect().right - box.right);
    });
  await expect.poll(extra).toBeLessThanOrEqual(0);
}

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
    await expectScreenFits(page);
  });

  test('движение пальцем прокручивает прежний вывод, а не страницу', async ({ page }) => {
    // Низкое окно: страница длиннее него и могла бы уехать в обе стороны.
    await page.setViewportSize({ width: 390, height: 560 });
    await open(page);
    await screen(page).tap();
    await expect(input(page)).toBeFocused();
    for (let i = 0; i < 5; i++) {
      await run(page, 'help');
      await expect.poll(() => lastLine(page)).toBe('demo $');
    }
    const bottom = await lines(page);

    // Прокручивается блок страницы, а не документ. Ставим его на середину.
    const pageScroll = (to?: 'middle') =>
      page.getByTestId('terminal').evaluate((el, place) => {
        let at = el.parentElement!;
        while (at.parentElement && !/auto|scroll/.test(getComputedStyle(at).overflowY)) at = at.parentElement;
        const max = at.scrollHeight - at.clientHeight;
        if (place) at.scrollTop = Math.round(max / 2);
        return { top: at.scrollTop, max };
      }, to);
    const { top, max } = await pageScroll('middle');
    expect(top).toBeGreaterThan(20);
    expect(max - top).toBeGreaterThan(20);

    const box = (await screen(page).boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    // Касания подаём сами: готовый жест (`Input.synthesizeScrollGesture`) в Chromium зависит от системы.
    const swipe = async (yDistance: number) => {
      const x = Math.round(box.x + box.width / 2);
      const y = Math.round(box.y + box.height / 2);
      const steps = Math.ceil(Math.abs(yDistance) / 4);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let i = 1; i <= steps; i++) {
        const to = y + Math.round((yDistance * i) / steps);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: to }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };

    // Палец вниз — к прежним строкам: приглашение внизу уходит с экрана.
    await swipe(100);
    await expect.poll(() => lines(page)).not.toEqual(bottom);
    expect((await lines(page)).at(-1)).not.toBe('demo $');
    expect((await pageScroll()).top).toBe(top);

    await swipe(-140);
    await expect.poll(() => lines(page)).toEqual(bottom);
    expect((await pageScroll()).top).toBe(top);

    // Та же страница под пальцем едет, когда терминалу прокручивать нечего.
    await swipe(-60);
    await expect.poll(async () => (await pageScroll()).top).toBeGreaterThan(top);
  });
});
