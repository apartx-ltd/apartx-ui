import { expect, type Page } from '@playwright/test';

// SvelteKit SSRs the trigger button, so Playwright can click it BEFORE hydration
// attaches the Svelte onclick handler — that first click is lost. Retry the open
// until the overlay actually appears (absorbs the hydration race deterministically).
export async function openOverlay(page: Page, triggerTestId: string, bodyTestId: string) {
  const body = page.getByTestId(bodyTestId);
  await expect(async () => {
    await page.getByTestId(triggerTestId).click();
    await expect(body).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
  return body;
}

// Горизонтальной прокрутки нет ни у страницы, ни у её прокручиваемых блоков: в демо прокручивается
// не документ, а блок внутри `main`, и лишняя ширина видна только на нём.
export async function expectNoSidewaysScroll(page: Page, testId: string) {
  const overflow = () =>
    page.getByTestId(testId).evaluate((el) => {
      const wide: string[] = [];
      for (let at = el.parentElement; at; at = at.parentElement) {
        if (at.scrollWidth > at.clientWidth) wide.push(`${at.tagName} ${at.scrollWidth} > ${at.clientWidth}`);
      }
      return wide;
    });
  await expect.poll(overflow).toEqual([]);
}
