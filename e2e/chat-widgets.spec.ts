import { test, expect, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

// The chat-widget gallery (/chat/widgets): every kit fixture in a frame of the feed's width, driven by local mock
// handlers, plus widget messages inside a real ChatMessageList with the pinned strip above it.

const SHOTS = 'test-results/chat-widgets';

async function open(page: Page) {
  await page.goto('/chat/widgets');
  // Set after onMount: the controls are hydrated and their handlers attached.
  await expect(page.getByTestId('gallery')).toHaveAttribute('data-ready', 'true');
}

const item = (page: Page, key: string) => page.locator(`[data-testid="gallery-item"][data-fixture="${key}"]`);
const widgetOf = (scope: Locator) => scope.getByTestId('widget').first();
const action = (scope: Locator, id: string) => scope.locator(`[data-testid="widget-action"][data-action-id="${id}"]`);
const field = (scope: Locator, key: string) => scope.locator(`[data-testid="widget-field"][data-field-key="${key}"] input`);

/** Clicks a cycling gallery control until it shows `value` (a click before hydration is lost otherwise). */
async function setControl(page: Page, id: string, value: string) {
  const control = page.getByTestId(id);
  await expect(async () => {
    if ((await control.getAttribute('data-value')) !== value) await control.click();
    await expect(control).toHaveAttribute('data-value', value, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
}

/** The feed's scroll container: the nearest scrollable ancestor of a feed row. */
async function feedScroller(page: Page) {
  return page.getByTestId('gallery-feed').locator('[data-testid="chat-message"]').first().evaluateHandle((el) => {
    let node: HTMLElement | null = el as HTMLElement;
    while (node && !(node.scrollHeight > node.clientHeight && /(auto|scroll)/.test(getComputedStyle(node).overflowY))) node = node.parentElement;
    return node!;
  });
}

test.beforeEach(async ({ page }) => {
  await open(page);
});

test('карточка: нажатие → processing → done, результат виден', async ({ page }) => {
  const scope = item(page, 'state_active');
  const card = widgetOf(scope);
  await expect(card).toHaveAttribute('data-state', 'active');
  await action(scope, 'confirm').click();
  await expect(card).toHaveAttribute('aria-busy', 'true');
  await expect(card).toHaveAttribute('data-state', 'done');
  await expect(card).not.toHaveAttribute('aria-busy', 'true');
  await expect(scope.getByTestId('widget-result')).toBeVisible();
  await expect(scope.getByTestId('widget-result')).toContainText('Done');
});

test('ошибки полей: текст ошибки у поля, набранное сохранено', async ({ page }) => {
  const scope = item(page, 'field_errors');
  // The empty required name keeps the submit disabled; the malformed e-mail is the server's to reject.
  await expect(action(scope, 'confirm')).toBeDisabled();
  await field(scope, 'name').fill('Alice');
  await expect(action(scope, 'confirm')).toBeEnabled();
  await expect(field(scope, 'email')).toHaveValue('bad');
  await action(scope, 'confirm').click();
  const email = scope.locator('[data-testid="widget-field"][data-field-key="email"]');
  await expect(email.getByTestId('widget-field-error')).toHaveText('Check the address');
  await expect(widgetOf(scope)).toHaveAttribute('data-state', 'active');
  await expect(field(scope, 'name')).toHaveValue('Alice');

  // A stale reply redraws the card from the reply and does not repeat the press.
  const stale = item(page, 'stale');
  const before = Number(await page.getByTestId('gallery-act-count').textContent());
  await action(stale, 'confirm').click();
  await expect(stale.getByTestId('widget-block-text').first()).toContainText('Changed elsewhere');
  await expect(widgetOf(stale)).toHaveAttribute('data-version', '2');
  await expect(page.getByTestId('gallery-act-count')).toHaveText(String(before + 1));
});

test('danger: подтверждение, отказ ничего не шлёт', async ({ page }) => {
  const scope = item(page, 'danger_confirm');
  const before = await page.getByTestId('gallery-act-count').textContent();
  await action(scope, 'remove').click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Remove item?');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await page.waitForTimeout(800);
  await expect(page.getByTestId('gallery-act-count')).toHaveText(before!);
  await expect(widgetOf(scope)).toHaveAttribute('data-state', 'active');

  // Network down: the next press fails, the retry line appears and a retry goes through.
  await page.getByTestId('gallery-fail-next').click();
  await action(scope, 'keep').click();
  await expect(scope.getByTestId('widget-failed')).toBeVisible();
  await scope.getByTestId('widget-retry').click();
  await expect(widgetOf(scope)).toHaveAttribute('data-state', 'done');
});

test('подробный вид открывается из таблицы и листается', async ({ page }) => {
  const scope = item(page, 'table_more');
  await scope.getByTestId('widget-table-more').click();
  const detail = page.getByTestId('widget-detail');
  await expect(detail).toBeVisible();
  await expect(detail.locator('tbody tr')).toHaveCount(4);
  await page.getByTestId('widget-detail-next').click();
  await expect(detail.locator('tbody tr')).toHaveCount(8);
  await expect(page.getByTestId('widget-detail-next')).toHaveCount(0);
});

test('лента: виджет рисуется в сообщении; набранное переживает прокрутку вверх и обратно', async ({ page }) => {
  const feed = page.getByTestId('gallery-feed');
  const row = feed.locator('[data-testid="chat-message"][data-message-id="wf-form"]');
  await row.scrollIntoViewIfNeeded();
  await expect(row.getByTestId('widget')).toBeVisible();
  await field(row, 'note').fill('Typed in the feed');

  const scroller = await feedScroller(page);
  // Scroll to the top until the row is unmounted by the virtualizer.
  await expect(async () => {
    await scroller.evaluate((el: HTMLElement) => { el.scrollTop = 0; });
    await expect(row).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 10_000 });

  await expect(async () => {
    await scroller.evaluate((el: HTMLElement) => { el.scrollTop = el.scrollHeight; });
    await expect(row).toHaveCount(1, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await row.scrollIntoViewIfNeeded();
  await expect(field(row, 'note')).toHaveValue('Typed in the feed');
});

test('закреплённые: тап по полосе прокручивает к карточке', async ({ page }) => {
  const feed = page.getByTestId('gallery-feed');
  const pinned = feed.getByTestId('widget-pinned-item');
  await expect(pinned).toHaveAttribute('data-message-id', 'wf-form');
  const row = feed.locator('[data-testid="chat-message"][data-message-id="wf-form"]');
  await expect(row.getByTestId('widget')).toBeVisible();
  // Scroll far away: the card's row leaves the screen (and the virtualizer's window).
  const scroller = await feedScroller(page);
  await expect(async () => {
    await scroller.evaluate((el: HTMLElement) => { el.scrollTop = 0; });
    await expect(row).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await pinned.click();
  await expect(row.getByTestId('widget-header')).toBeInViewport();
  // The feed does not snap back to the bottom: the card is still on screen a second later.
  await page.waitForTimeout(1000);
  await expect(row.getByTestId('widget-header')).toBeInViewport();

  // The other pinned card is reached through "+1".
  await feed.getByTestId('widget-pinned-more').click();
  await page.locator('[data-testid="widget-pinned-option"][data-message-id="wf-danger"]').click();
  await expect(feed.locator('[data-testid="chat-message"][data-message-id="wf-danger"]').getByTestId('widget-header')).toBeInViewport();

  // A message that is not in the list: the method says so and the feed stays put.
  const before = await (await feedScroller(page)).evaluate((el: HTMLElement) => el.scrollTop);
  await page.getByTestId('gallery-scroll-missing').click();
  await expect(feed).toHaveAttribute('data-scroll-result', 'false');
  expect(await (await feedScroller(page)).evaluate((el: HTMLElement) => el.scrollTop)).toBe(before);
});

/** Waits until running CSS transitions (the theme switch's colours) have finished; infinite spinners are not waited for. */
async function settleAnimations(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a instanceof CSSTransition)
    .map((a) => a.finished.catch(() => undefined))));
}

/**
 * Waits until every image of the page (or of `scope`, when the rest is off screen) has loaded (or failed) and two frames have been painted.
 * Tiles past the edge of a carousel strip are lazy: their images start loading only once scrolled in.
 */
async function settleImages(page: Page, scope = 'body') {
  await page.waitForFunction((sel) => Array.from(document.querySelectorAll<HTMLImageElement>(`${sel} img`)).every((img) => {
    if (img.complete) return true;
    const strip = img.closest('[data-testid="widget-choice-carousel"]')?.getBoundingClientRect();
    const box = img.getBoundingClientRect();
    return !!strip && (box.left >= strip.right || box.right <= strip.left);
  }), scope);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** Scrolls the feed until the row of `messageId` is mounted, then brings it to the top of the scroller. */
async function scrollFeedTo(page: Page, messageId: string) {
  const row = page.getByTestId('gallery-feed').locator(`[data-testid="chat-message"][data-message-id="${messageId}"]`);
  const feed = page.getByTestId('gallery-feed');
  await feed.scrollIntoViewIfNeeded();
  const box = (await feed.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  // A real wheel is the user gesture that releases the feed from the bottom.
  await expect(async () => {
    if ((await row.count()) === 0) await page.mouse.wheel(0, -200);
    await expect(row).toHaveCount(1, { timeout: 300 });
  }).toPass({ timeout: 10_000 });
  await row.scrollIntoViewIfNeeded();
  await expect(row.getByTestId('widget')).toBeInViewport();
  return row;
}

/** Grows the viewport to the gallery's full height (the layout scrolls inside <main>, not the page). */
async function fullShot(page: Page, width: number, name: string, target: Locator) {
  const height = await target.evaluate((el) => {
    let node: HTMLElement | null = el.parentElement;
    while (node && !/(auto|scroll)/.test(getComputedStyle(node).overflowY)) node = node.parentElement;
    return (node?.scrollHeight ?? el.scrollHeight) + 120;
  });
  await page.setViewportSize({ width, height: Math.min(height, 30_000) });
  // The feed re-settles after a resize (a spinner until its rows are measured).
  await expect(page.getByTestId('gallery-feed').locator('[data-testid="chat-message"]').first()).toBeVisible();
  await settleImages(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

async function expectNoHorizontalScroll(page: Page) {
  const report = await page.evaluate(() => {
    const out: string[] = [];
    if (document.documentElement.scrollWidth > window.innerWidth) out.push(`document ${document.documentElement.scrollWidth}>${window.innerWidth}`);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-testid="gallery"] *'))) {
      const style = getComputedStyle(el);
      // Scroll containers that are allowed to scroll sideways: the table's own wrapper and the choice carousel.
      if (el.scrollWidth > el.clientWidth + 1 && /(auto|scroll)/.test(style.overflowX)) {
        if (el.querySelector(':scope > table') || el.closest('[data-testid="widget-block-choice"]')) continue;
        out.push(`${el.tagName}.${el.className.toString().slice(0, 60)} ${el.scrollWidth}>${el.clientWidth}`);
      }
    }
    // No widget may stick out of its frame.
    for (const frame of Array.from(document.querySelectorAll<HTMLElement>('[data-testid="gallery-item"], [data-testid="gallery-feed"]'))) {
      const box = frame.getBoundingClientRect();
      for (const w of Array.from(frame.querySelectorAll<HTMLElement>('[data-testid="widget"]'))) {
        const r = w.getBoundingClientRect();
        if (r.width && (r.right > box.right + 1 || r.left < box.left - 1)) out.push(`widget ${w.dataset.name} ${Math.round(r.left)}..${Math.round(r.right)} outside ${Math.round(box.left)}..${Math.round(box.right)}`);
        // Nothing inside a card sticks out of it, except content of its own sideways scroll areas (table, carousel).
        for (const el of Array.from(w.querySelectorAll<HTMLElement>('*'))) {
          let clip: HTMLElement | null = el.parentElement;
          while (clip && clip !== w && !/(auto|scroll|hidden|clip)/.test(getComputedStyle(clip).overflowX)) clip = clip.parentElement;
          if (clip && clip !== w) continue;
          const e = el.getBoundingClientRect();
          if (e.width && e.right > r.right + 1) out.push(`${w.dataset.name}: ${el.tagName}.${el.className.toString().slice(0, 50)} right ${Math.round(e.right)} > ${Math.round(r.right)}`);
        }
      }
    }
    return out;
  });
  expect(report).toEqual([]);
}

/** Every date range's calendar button sits inside its input box (the box itself is checked by expectNoHorizontalScroll). */
async function expectDateRangeInside(page: Page, scope: string) {
  const report = await page.evaluate((sel) => {
    const out: string[] = [];
    const fields = Array.from(document.querySelectorAll<HTMLElement>(`${sel} [data-field-type="dateRange"]`));
    if (fields.length === 0) out.push('no dateRange field found');
    for (const field of fields) {
      const button = field.querySelector<HTMLElement>('button[aria-label="Open calendar"]');
      const box = button?.parentElement;
      if (!button || !box) { out.push('no calendar button'); continue; }
      const b = button.getBoundingClientRect();
      const r = box.getBoundingClientRect();
      if (b.right > r.right + 0.5 || b.left < r.left - 0.5) out.push(`button ${Math.round(b.left)}..${Math.round(b.right)} outside box ${Math.round(r.left)}..${Math.round(r.right)}`);
    }
    return out;
  }, scope);
  expect(report).toEqual([]);
}

/** The long amount of the long card's total row stays on one line (it may move under its label, never split). */
async function expectAmountsWhole(page: Page) {
  const heights = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('[data-testid="widget"][data-name="long_content"] [data-testid="widget-block-rows"] [data-total] > :last-child'))
      .map((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
  expect(heights.length).toBeGreaterThan(0);
  for (const lines of heights) expect(lines).toBeLessThan(1.5);
}

const strip = (scope: Locator) => scope.getByTestId('widget-choice-carousel');
const tile = (scope: Locator, id: string) => scope.locator(`[data-testid="widget-choice-option"][data-option-id="${id}"]`);

/** How far the tile sticks out of its strip on either side (positive = cut off there). */
const cutOff = (scope: Locator, id: string) => tile(scope, id).evaluate((el) => {
  const t = el.getBoundingClientRect();
  const s = el.closest('[data-testid="widget-choice-carousel"]')!.getBoundingClientRect();
  return { left: s.left - t.left, right: t.right - s.right };
});

async function expectWhole(scope: Locator, id: string) {
  await expect(async () => {
    const cut = await cutOff(scope, id);
    expect(cut.left).toBeLessThanOrEqual(1);
    expect(cut.right).toBeLessThanOrEqual(1);
  }).toPass({ timeout: 5_000 });
}

/** Scroll positions of every scroller above the strip: the carousel must never move them. */
const outerScroll = (scope: Locator) => strip(scope).evaluate((el) => {
  const out: number[] = [window.scrollY];
  for (let node = el.parentElement; node; node = node.parentElement) out.push(node.scrollTop);
  return out;
});

async function shootCard(page: Page, fixture: string, name: string) {
  await item(page, fixture).scrollIntoViewIfNeeded();
  await settleImages(page, `[data-fixture="${fixture}"]`);
  await item(page, fixture).screenshot({ path: `${SHOTS}/${name}.png` });
}

test('карусель: край, стрелка, выбранная плитка', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });

  // Two tiles fit: nothing extra.
  const fits = item(page, 'choice_carousel');
  await expect(strip(fits)).not.toHaveAttribute('data-more-end');
  await expect(fits.getByTestId('widget-choice-next')).toHaveCount(0);
  await expect(fits.getByTestId('widget-choice-prev')).toHaveCount(0);

  // In the feed bubble: the arrow pages the strip and nothing else.
  // While the feed is still settling it returns to its bottom: go on once the row stays put.
  const row = page.getByTestId('gallery-feed').locator('[data-testid="chat-message"][data-message-id="wf-carousel"]');
  await expect(async () => {
    await scrollFeedTo(page, 'wf-carousel');
    await tile(row, 'a').scrollIntoViewIfNeeded({ timeout: 1_000 });
    const at = await outerScroll(row);
    await page.waitForTimeout(500);
    expect(await outerScroll(row)).toEqual(at);
  }).toPass({ timeout: 15_000 });
  await expect(strip(row)).toHaveAttribute('data-more-end', 'true');
  await expect(strip(row)).not.toHaveAttribute('data-more-start');
  await expect(row.getByTestId('widget-choice-next')).toBeVisible();
  await expect(row.getByTestId('widget-choice-prev')).toHaveCount(0);
  const before = await outerScroll(row);
  await row.getByTestId('widget-choice-next').click();
  await expect(row.getByTestId('widget-choice-prev')).toBeVisible();
  await expectWhole(row, 'b');
  // One tile on: the first is gone but for its sliver under the fade.
  await expect.poll(async () => Math.round((await cutOff(row, 'a')).left)).toBe(188 - 24);
  expect(await outerScroll(row)).toEqual(before);
  await expect(row.locator('[aria-checked="true"]')).toHaveCount(0);
  await expect(page.getByTestId('widget-detail')).toHaveCount(0);
  await settleImages(page, '[data-message-id="wf-carousel"]');
  await row.screenshot({ path: `${SHOTS}/carousel-1280-middle.png` });

  // The keyboard walks the tiles, the strip follows, the feed stays. The last tile wraps to the first.
  await tile(row, 'b').click();
  const picked = await outerScroll(row); // the screenshot above may have moved the feed
  for (const id of ['c', 'd', 'e', 'a']) {
    await page.keyboard.press('ArrowRight');
    await expect(tile(row, id)).toBeFocused();
    await expectWhole(row, id);
  }
  expect(await outerScroll(row)).toEqual(picked);

  // The answered card opens at its last tile, in the feed and in the gallery.
  const answered = item(page, 'choice_carousel_done');
  await expect(widgetOf(answered)).toHaveAttribute('data-state', 'done');
  await expectWhole(answered, 'e');
  await expect(strip(answered)).toHaveAttribute('data-more-start', 'true');
  await expect(strip(answered)).not.toHaveAttribute('data-more-end');
  await expectWhole(await scrollFeedTo(page, 'wf-carousel-done'), 'e');
  // It stays there when the card gets narrower (a rotated phone, a resized window).
  await setControl(page, 'gallery-width', '375');
  await expectWhole(answered, 'e');
  await setControl(page, 'gallery-width', '720');
  await expectWhole(answered, 'e');

  // Both surfaces of the fade (bubble and framed card) in both themes.
  for (const theme of ['light', 'dark'] as const) {
    await setControl(page, 'gallery-theme', theme);
    await settleAnimations(page);
    await scrollFeedTo(page, 'wf-carousel-done');
    await settleImages(page, '[data-message-id="wf-carousel-done"]');
    await page.getByTestId('gallery-feed').screenshot({ path: `${SHOTS}/carousel-1280-feed-${theme}.png` });
    await shootCard(page, 'choice_carousel_many', `carousel-1280-card-${theme}`);
    await shootCard(page, 'choice_carousel_done', `carousel-1280-done-${theme}`);
  }
});

test('карусель: карточка с выбранной последней плиткой, появляясь повторно, не сдвигает ленту чата', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // The row is mounted twice. The first time the virtualizer itself shifts the feed (estimated heights give
  // way to real ones); the second time the heights are known, and the feed may move by the wheel's step only.
  const STEP = 40;
  const feed = page.getByTestId('gallery-feed');
  const row = feed.locator('[data-testid="chat-message"][data-message-id="wf-carousel-done"]');
  await expect(feed.locator('[data-message-id="wt40"]')).toBeInViewport();
  const scroller = await feedScroller(page);
  const top = () => scroller.evaluate((el: HTMLElement) => el.scrollTop);
  const box = (await feed.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  /** Wheels by `step` until the row is (un)mounted; how far the feed scrolled in the last step. */
  const wheelUntil = async (count: number, step: number) => {
    for (let i = 0; i < 100; i++) {
      const before = await top();
      await page.mouse.wheel(0, step);
      await page.waitForTimeout(100);
      if ((await row.count()) !== count) continue;
      await page.waitForTimeout(500);
      return (await top()) - before;
    }
    throw new Error(`the row did not reach count ${count}`);
  };
  await wheelUntil(1, -STEP);
  await wheelUntil(0, STEP);
  expect(await wheelUntil(1, -STEP)).toBe(-STEP);
  await expectWhole(row, 'e');
});

/** Waits until the strip has not moved for 300 ms: a tile may look whole in passing. */
const stripStopped = (scope: Locator) => strip(scope).evaluate((el) => new Promise<number>((resolve) => {
  let left = el.scrollLeft;
  let since = performance.now();
  const tick = () => {
    if (el.scrollLeft !== left) {
      left = el.scrollLeft;
      since = performance.now();
    }
    if (performance.now() - since > 300) resolve(left);
    else requestAnimationFrame(tick);
  };
  tick();
}));

test('карусель: стрелка назад от конца не пропускает плитку; полосы прокрутки под стрелками нет', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const card = item(page, 'choice_carousel_many');
  await expect(strip(card)).toHaveCSS('scrollbar-width', 'none');
  // A strip 312px wide: from its end the nearest stop to "one tile back" is two tiles back.
  await card.evaluate((el) => {
    const inner = el.querySelector('[data-testid="widget-choice-carousel"]')!;
    el.style.width = `${el.getBoundingClientRect().width - inner.clientWidth + 312}px`;
  });
  await expect.poll(() => strip(card).evaluate((el) => el.clientWidth)).toBe(312);
  await strip(card).evaluate((el) => el.scrollTo({ left: el.scrollWidth, behavior: 'instant' }));
  await expect(strip(card)).not.toHaveAttribute('data-more-end');
  await stripStopped(card);
  expect((await cutOff(card, 'd')).left).toBeGreaterThan(1);

  await card.getByTestId('widget-choice-prev').click();
  await stripStopped(card);
  const cut = await cutOff(card, 'd');
  expect(cut.left).toBeLessThanOrEqual(1);
  expect(cut.right).toBeLessThanOrEqual(1);
});

test('карусель: быстрый лишний клик у края не выбирает плитку', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const card = item(page, 'choice_carousel_many');
  const next = card.getByTestId('widget-choice-next');
  await next.click();
  await expect.poll(async () => Math.round((await cutOff(card, 'a')).left)).toBe(188 - 24);
  const at = (await next.boundingBox())!;
  const spot = [at.x + at.width / 2, at.y + at.height / 2] as const;
  await page.mouse.click(...spot);
  // Polled every frame: the extra click comes right after the arrow's edge is reached.
  await page.waitForFunction(() => !document.querySelector('[data-fixture="choice_carousel_many"] [data-testid="widget-choice-carousel"]')!.hasAttribute('data-more-end'));
  await page.mouse.click(...spot);
  await expect(next).toHaveCount(0);
  await expect(card.locator('[aria-checked="true"]')).toHaveCount(0);
  // Once the arrow is gone the same spot is the tile's again.
  await page.mouse.click(...spot);
  await expect(tile(card, 'e')).toHaveAttribute('aria-checked', 'true');
});

/** Texts of tiles that are inside the strip and still lie under an arrow. */
const coveredTexts = (scope: Locator) => scope.evaluate((root) => {
  const box = root.querySelector('[data-testid="widget-choice-carousel"]')!.getBoundingClientRect();
  const arrows = Array.from(root.querySelectorAll('[data-testid="widget-choice-prev"], [data-testid="widget-choice-next"]')).map((el) => el.getBoundingClientRect());
  if (arrows.length === 0) return ['no arrows'];
  const out: string[] = [];
  for (const option of Array.from(root.querySelectorAll('[data-option-id]'))) {
    const t = option.getBoundingClientRect();
    if (t.left < box.left - 1 || t.right > box.right + 1) continue;
    const range = document.createRange();
    range.selectNodeContents(option.lastElementChild!);
    for (const r of Array.from(range.getClientRects())) {
      if (arrows.some((a) => a.left < r.right && a.right > r.left && a.top < r.bottom - 1 && a.bottom > r.top + 1)) out.push(option.getAttribute('data-option-id')!);
    }
  }
  return out;
});

test('карусель без картинок: стрелка не закрывает текст целой плитки', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const [fixture, name] of [['choice_carousel_plain', 'plain'], ['choice_carousel_mixed', 'mixed']] as const) {
    const card = item(page, fixture);
    // Several widths: where the edge cuts the tiles depends on it.
    for (const width of [320, 400, 410, 600, 720]) {
      await card.evaluate((el, w) => { el.style.width = `${w}px`; }, width);
      for (const id of ['a', 'b', 'c', 'd', 'e']) {
        await tile(card, id).click();
        await expectWhole(card, id);
        await expect.poll(() => coveredTexts(card), { message: `${name} ${width} ${id}` }).toEqual([]);
      }
      // The arrows do not reach what follows the strip either.
      const under = await card.evaluate((el) => {
        const actions = el.querySelector('[data-testid="widget-actions"]')!.getBoundingClientRect();
        return Array.from(el.querySelectorAll('[data-testid="widget-choice-prev"], [data-testid="widget-choice-next"]'))
          .filter((a) => a.getBoundingClientRect().bottom > actions.top).length;
      });
      expect(under).toBe(0);
    }
  }
  await open(page);
  for (const theme of ['light', 'dark'] as const) {
    await setControl(page, 'gallery-theme', theme);
    await settleAnimations(page);
    await shootCard(page, 'choice_carousel_plain', `carousel-1280-plain-${theme}`);
    await shootCard(page, 'choice_carousel_mixed', `carousel-1280-mixed-${theme}`);
  }
  await item(page, 'choice_carousel_plain').getByTestId('widget-choice-next').click();
  await expectWhole(item(page, 'choice_carousel_plain'), 'b');
  await expect(item(page, 'choice_carousel_plain').getByTestId('widget-choice-prev')).toBeVisible();
  await page.waitForTimeout(500);
  await shootCard(page, 'choice_carousel_plain', 'carousel-1280-plain-middle');
});

test.describe('сенсорный экран 375', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('карусель: стрелок нет, край отмечен', async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true });
    await setControl(page, 'gallery-width', '375');
    const card = item(page, 'choice_carousel_many');
    await expect(strip(card)).toHaveAttribute('data-more-end', 'true');
    await expect(card.getByTestId('widget-choice-next')).toBeHidden();
    const answered = item(page, 'choice_carousel_done');
    await expect(answered.getByTestId('widget-choice-prev')).toBeHidden();
    await expectWhole(answered, 'e');
    await expectNoHorizontalScroll(page);
    await shootCard(page, 'choice_carousel_many', 'carousel-375-touch');
    await shootCard(page, 'choice_carousel_done', 'carousel-375-touch-done');
  });
});

test('снимки галереи 1280 и 375, светлая и тёмная', async ({ page }) => {
  test.setTimeout(120_000);
  mkdirSync(SHOTS, { recursive: true });
  const gallery = page.getByTestId('gallery');

  for (const [viewport, frame] of [[1280, '720'], [375, '375']] as const) {
    await page.setViewportSize({ width: viewport, height: 900 });
    await setControl(page, 'gallery-width', frame);

    for (const theme of ['light', 'dark'] as const) {
      await setControl(page, 'gallery-theme', theme);
      await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b).*$/);
      await page.setViewportSize({ width: viewport, height: 900 });
      await settleAnimations(page); // colour transitions of the theme switch
      if (viewport === 375) {
        await expectNoHorizontalScroll(page);
        await expectDateRangeInside(page, '[data-testid="gallery-item"][data-fixture="fields_more"]');
      }
      await expectAmountsWhole(page);
      await fullShot(page, viewport, `gallery-${viewport}-${theme}`, gallery);
    }
  }

  // The feed alone at 375, light.
  await page.setViewportSize({ width: 375, height: 900 });
  await setControl(page, 'gallery-theme', 'light');
  await settleAnimations(page);
  // A fields card with a date range inside the feed bubble: the narrowest place the picker lives in.
  await scrollFeedTo(page, 'wf-fields');
  await page.getByTestId('gallery-feed').scrollIntoViewIfNeeded();
  await expectNoHorizontalScroll(page);
  await expectDateRangeInside(page, '[data-testid="gallery-feed"]');
  await settleImages(page);
  await page.getByTestId('gallery-feed').screenshot({ path: `${SHOTS}/feed-375-fields-light.png` });
  // Bring the long card into the feed: its 4-column table and the long amount are the narrow-screen risk.
  await scrollFeedTo(page, 'wf-long');
  await page.getByTestId('gallery-feed').scrollIntoViewIfNeeded();
  await expectNoHorizontalScroll(page);
  await expectAmountsWhole(page);
  await settleImages(page);
  await page.getByTestId('gallery-feed').screenshot({ path: `${SHOTS}/feed-375-light.png` });
});

const CHARTS = ['chart_bar', 'chart_line_area', 'chart_stacked', 'chart_pie', 'chart_radar', 'chart_scatter', 'chart_doughnut', 'chart_polar', 'chart_bubble', 'chart_horizontal', 'chart_horizontal12', 'chart_mixed'];
/** Long rows and labels shown only by the gallery. */
const MORE_CHARTS = ['chart_line_month', 'chart_month', 'chart_names', 'chart_names_pie'];
const chartOf = (scope: Locator) => scope.getByTestId('widget-block-chart').locator('canvas');

/** Share of the canvas pixels that are not transparent: 0 — nothing was drawn. */
const inked = (canvas: Locator) => canvas.evaluate((el: HTMLCanvasElement) => {
  const { data } = el.getContext('2d')!.getImageData(0, 0, el.width, el.height);
  let painted = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) painted++;
  return painted / (data.length / 4);
});

/** Charts with value lines across the plot. */
const UPRIGHT = ['chart_bar', 'chart_line_area', 'chart_stacked', 'chart_scatter', 'chart_mixed', 'chart_line_month', 'chart_month', 'chart_bubble', 'chart_names'];

/** Height (css px) between the top and the bottom value line: the rows painted over most of the canvas width. */
const plotHeight = (canvas: Locator) => canvas.evaluate((el: HTMLCanvasElement) => {
  const { data } = el.getContext('2d')!.getImageData(0, 0, el.width, el.height);
  const lines: number[] = [];
  for (let y = 0; y < el.height; y++) {
    let painted = 0;
    for (let x = 0; x < el.width; x++) if (data[(y * el.width + x) * 4 + 3] > 0) painted++;
    if (painted > el.width * 0.6) lines.push(y);
  }
  return lines.length < 2 ? 0 : ((lines[lines.length - 1] - lines[0]) * el.clientHeight) / el.height;
});

/** Alpha and channels of the most frequent half-transparent colour: the fill of an area. */
const areaFill = (canvas: Locator) => canvas.evaluate((el: HTMLCanvasElement) => {
  const { data } = el.getContext('2d')!.getImageData(0, 0, el.width, el.height);
  const counts = new Map<string, number>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 40 || data[i + 3] > 60) continue;
    const key = [data[i], data[i + 1], data[i + 2]].join(',');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([key]) => key);
});

test('графики: холст нарисован, высота блока та же, что в оценке; 1280 и 375, светлая и тёмная', async ({ page }) => {
  test.setTimeout(120_000);
  mkdirSync(SHOTS, { recursive: true });
  for (const [viewport, frame] of [[1280, '720'], [375, '375']] as const) {
    await page.setViewportSize({ width: viewport, height: 900 });
    await setControl(page, 'gallery-width', frame);
    for (const theme of ['light', 'dark'] as const) {
      await setControl(page, 'gallery-theme', theme);
      await settleAnimations(page);
      for (const fixture of [...CHARTS, ...MORE_CHARTS]) {
        const scope = item(page, fixture);
        const block = scope.getByTestId('widget-block-chart');
        await expect(block).toBeVisible();
        await expect(chartOf(scope)).toHaveAttribute('role', 'img');
        await expect(chartOf(scope)).toHaveAttribute('aria-label', /.+/);
        // The canvas fills the block exactly: nothing is cut off and nothing sticks out.
        await expect(async () => {
          const outer = (await block.boundingBox())!;
          const canvas = (await chartOf(scope).boundingBox())!;
          expect(outer.height).toBeGreaterThanOrEqual(180);
          expect(Math.abs(canvas.height - outer.height)).toBeLessThanOrEqual(1);
          expect(Math.abs(canvas.width - outer.width)).toBeLessThanOrEqual(1);
          expect(await inked(chartOf(scope))).toBeGreaterThan(0.02);
          // Labels and legend may not squeeze the plot, whatever their length.
          if (UPRIGHT.includes(fixture)) expect(await plotHeight(chartOf(scope))).toBeGreaterThanOrEqual(110);
        }).toPass({ timeout: 5_000 });
        await shootCard(page, fixture, `${fixture}-${viewport}-${theme}`);
      }
      if (viewport === 375) await expectNoHorizontalScroll(page);
    }
  }
  // The narrowest place a chart lives in: a bubble of the feed on a phone.
  await setControl(page, 'gallery-theme', 'light');
  const row = await scrollFeedTo(page, 'wf-chart');
  await expect(chartOf(row)).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByTestId('gallery-feed').screenshot({ path: `${SHOTS}/chart_pie-375-feed-light.png` });
});

test('график: горизонтальные столбцы — холст растёт с числом подписей', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await setControl(page, 'gallery-width', '375');
  const height = async (fixture: string) => (await chartOf(item(page, fixture)).boundingBox())!.height;
  await expect.poll(() => height('chart_horizontal')).toBe(180);
  await expect.poll(() => height('chart_horizontal12')).toBe(270);
});

test('график: смена токена темы перекрашивает холст, oklch заливка остаётся прозрачной', async ({ page }) => {
  const canvas = chartOf(item(page, 'chart_line_area'));
  await expect(canvas).toBeVisible();
  await expect.poll(async () => (await areaFill(canvas)).length).toBe(3);
  // A host may keep its tokens in oklch; chart.js gets rgb, so the area under the line keeps its 20%.
  await page.evaluate(() => document.documentElement.style.setProperty('--theme-primary', 'oklch(0.628 0.2577 29.23)'));
  await expect.poll(async () => (await areaFill(canvas)).some((key) => {
    const [r, g, b] = key.split(',').map(Number);
    return r > 245 && g < 10 && b < 10;
  })).toBe(true);
});

test('график: наведение показывает подсказку', async ({ page }) => {
  const canvas = chartOf(item(page, 'chart_bar'));
  await canvas.scrollIntoViewIfNeeded();
  await expect.poll(() => inked(canvas)).toBeGreaterThan(0.02);
  const before = await inked(canvas);
  await canvas.hover();
  await expect.poll(() => inked(canvas)).toBeGreaterThan(before);
  await item(page, 'chart_bar').screenshot({ path: `${SHOTS}/chart_bar-tooltip.png` });
});
