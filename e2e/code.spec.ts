import { test, expect, type Locator, type Page } from '@playwright/test';
import { expectNoSidewaysScroll, openOverlay } from './helpers';

// Редактор кода и разница: то, чего не видит jsdom, — настоящий ввод, раскладка, прокрутка и цвета.
// `.cm-content` появляется только после монтирования, поэтому отдельно ждать гидратации не нужно.

const content = (page: Page, testId: string) => page.getByTestId(testId).locator('.cm-content');

const hasFocus = (locator: Locator) => locator.evaluate((el) => el.contains(document.activeElement));

test.describe('набор текста', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/code');
  });

  test('поле: текст набирается и доходит до хоста, Tab уводит фокус', async ({ page }) => {
    const field = content(page, 'code-field');
    await expect(page.getByTestId('code-field')).toContainText('This is not valid JSON');

    await field.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('[1, 2]');
    await expect(field).toHaveText('[1, 2]');
    // Ошибку считает хост по значению: она ушла — значит, правка до него дошла.
    await expect(page.getByTestId('code-field')).not.toContainText('This is not valid JSON');

    await page.keyboard.press('Tab');
    expect(await hasFocus(field)).toBe(false);
    await expect(field).toHaveText('[1, 2]');
  });

  test('на всю область: текст набирается, Tab делает отступ и оставляет фокус', async ({ page }) => {
    const fill = content(page, 'code-fill');
    await fill.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('word');
    await expect(fill).toHaveText('word');

    await page.keyboard.press('Tab');
    expect(await fill.locator('.cm-line').first().evaluate((el) => el.textContent)).toBe('  word');
    expect(await hasFocus(fill)).toBe(true);
  });
});

// Редактор — последняя остановка Tab в диалоге: именно с неё диалог переводит фокус по кругу.
test.describe('редактор в диалоге', () => {
  const dialog = (page: Page) => page.getByRole('dialog', { name: 'Edit document' });

  test.beforeEach(async ({ page }) => {
    await page.goto('/code');
    await openOverlay(page, 'code-dialog-open', 'code-dialog');
    await content(page, 'code-dialog').click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('word');
  });

  test('Tab делает отступ и не уводит фокус', async ({ page }) => {
    const editor = content(page, 'code-dialog');
    await page.keyboard.press('Tab');
    expect(await editor.locator('.cm-line').first().evaluate((el) => el.textContent)).toBe('  word');
    expect(await hasFocus(editor)).toBe(true);
  });

  test('Escape закрывает поиск, а не диалог', async ({ page }) => {
    const search = page.getByTestId('code-dialog').locator('.cm-search');
    await page.keyboard.press('ControlOrMeta+f');
    await expect(search.locator('[name=search]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(search).toHaveCount(0);
    await expectStaysOpen(page);
    expect(await hasFocus(content(page, 'code-dialog'))).toBe(true);
  });

  test('один Escape диалог не закрывает, второй закрывает', async ({ page }) => {
    await page.keyboard.press('Escape');
    await expectStaysOpen(page);
    // Два нажатия, а не одно: под нагрузкой с первого могло пройти больше двух секунд, и счёт начался бы заново.
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
  });

  test('Escape, затем Tab — фокус уходит к кнопке диалога, диалог открыт', async ({ page }) => {
    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await expect(dialog(page).getByRole('button').first()).toBeFocused();
    await expect(content(page, 'code-dialog')).toHaveText('word');
  });

  /** Закрытие идёт с анимацией: ждём дольше неё. */
  async function expectStaysOpen(page: Page) {
    await page.waitForTimeout(400);
    await expect(page.getByTestId('code-dialog')).toBeVisible();
    await expect(content(page, 'code-dialog')).toHaveText('word');
  }
});

test('1 MiB в одну строку: открывается, прокручивается колесом, DOM не растёт', async ({ page }) => {
  await page.goto('/code');
  const big = page.getByTestId('code-big');
  await expect(big.locator('.cm-content')).toBeVisible();
  await page.getByRole('button', { name: 'Load 1 MiB' }).click();
  await expect(big.locator('.cm-content')).toContainText('"item 0"', { timeout: 5_000 });

  const elements = () => big.evaluate((el) => el.querySelectorAll('*').length);
  const scroller = big.locator('.cm-scroller');
  const left = () => scroller.evaluate((el) => el.scrollLeft);
  expect(await elements()).toBeLessThan(4_000);

  await scroller.hover();
  for (let i = 1; i <= 5; i++) {
    const before = await left();
    await page.mouse.wheel(800, 0);
    await expect.poll(left).toBeGreaterThan(before);
    expect(await elements()).toBeLessThan(4_000);
  }
  await expect(big.locator('.cm-content')).toContainText('"item ');
});

test.describe('разница', () => {
  // Низкое окно: показ разницы строится за краем экрана.
  test.use({ viewport: { width: 1280, height: 600 } });

  test('в два столбца: построенная ниже края экрана, после прокрутки к ней выровнена', async ({ page }) => {
    await page.goto('/code');
    const diff = page.getByTestId('code-diff');
    await expect(diff.locator('.cm-merge-b .cm-content')).toBeAttached();
    expect((await diff.boundingBox())!.y).toBeGreaterThan(600);

    await diff.scrollIntoViewIfNeeded();
    // Строки без правок, которые есть в обоих столбцах, стоят на одной высоте.
    const misaligned = () =>
      diff.evaluate((root) => {
        const tops = (side: string) =>
          new Map(
            [...root.querySelectorAll(`.cm-merge-${side} .cm-line:not(.cm-changedLine)`)].map((line) => [
              line.textContent,
              line.getBoundingClientRect().top,
            ]),
          );
        const before = tops('a');
        const after = tops('b');
        const common = [...before.keys()].filter((text) => text && after.has(text));
        if (common.length < 5) return [`only ${common.length} common lines`];
        return common.filter((text) => Math.abs(before.get(text)! - after.get(text)!) > 1);
      });
    await expect.poll(misaligned).toEqual([]);
  });
});

test.describe('узкий экран', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('шрифт 16px, разница в один столбец, страница вбок не прокручивается', async ({ page }) => {
    await page.goto('/code');
    for (const testId of ['code-field', 'code-fill']) {
      await expect(content(page, testId)).toHaveCSS('font-size', '16px');
    }

    const diff = page.getByTestId('code-diff');
    await expect(diff.locator('.cm-content')).toHaveCount(1);
    await expect(diff.locator('.cm-deletedChunk').first()).toBeAttached();
    await expect(diff.locator('.cm-mergeView')).toHaveCount(0);

    for (const testId of ['code-field', 'code-fill', 'code-diff', 'code-big']) {
      await expectNoSidewaysScroll(page, testId);
    }
  });
});

test('контраст подсветки не меньше 4,5 в светлой и тёмной теме', async ({ page }) => {
  await page.goto('/code');
  await expect(content(page, 'code-fill')).toBeVisible();
  await page.getByRole('tab', { name: 'YAML' }).click();
  await expect(content(page, 'code-fill').locator('.k-tok-comment')).toBeVisible();

  // Наименьший контраст каждого класса на странице. Фон — всё, что лежит под словом, с учётом
  // прозрачности: у правок в разнице он свой. Цвета складывает canvas — он понимает любую запись.
  const contrast = () =>
    page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const paint = canvas.getContext('2d', { willReadFrequently: true })!;
      const luminance = (layers: string[]) => {
        for (const layer of layers) {
          paint.fillStyle = layer;
          paint.fillRect(0, 0, 1, 1);
        }
        const [r, g, b] = [...paint.getImageData(0, 0, 1, 1).data].map((byte) => {
          const c = byte / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const worst: Record<string, number> = {};
      for (const token of document.querySelectorAll('[class*="k-tok-"]')) {
        const layers: string[] = [];
        for (let at: Element | null = token; at; at = at.parentElement) {
          layers.unshift(getComputedStyle(at).backgroundColor);
        }
        const back = luminance(layers);
        const text = luminance([getComputedStyle(token).color]);
        const ratio = (Math.max(back, text) + 0.05) / (Math.min(back, text) + 0.05);
        const name = [...token.classList].find((c) => c.startsWith('k-tok-'))!;
        worst[name] = Math.min(worst[name] ?? Infinity, ratio);
      }
      return worst;
    });

  const backgrounds: string[] = [];
  for (const dark of [false, true]) {
    // Путь — переменной: модуль отдаёт dev-сервер, TypeScript его здесь не ищет.
    await page.evaluate(
      async ([path, on]) => (await import(path as string)).toggleDarkMode(on),
      ['/src/lib/theme/apply-theme.ts', dark] as const,
    );
    backgrounds.push(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-surface')));
    const worst = await contrast();
    expect(Object.keys(worst).sort()).toEqual(['k-tok-atom', 'k-tok-comment', 'k-tok-key', 'k-tok-string']);
    for (const [name, ratio] of Object.entries(worst)) {
      expect(ratio, `${name}, ${dark ? 'dark' : 'light'}`).toBeGreaterThanOrEqual(4.5);
    }
  }
  expect(backgrounds[0]).not.toBe(backgrounds[1]);
});
