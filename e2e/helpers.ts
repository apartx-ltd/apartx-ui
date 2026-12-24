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

// Лишней ширины нет ни у самого блока, ни у страницы, ни у её прокручиваемых блоков. Свой блок важен:
// он бывает `overflow-hidden`, и выше содержимое, вылезшее из него, уже не видно. В демо прокручивается
// не документ, а блок внутри `main`.
export async function expectNoSidewaysScroll(page: Page, testId: string) {
  const overflow = () =>
    page.getByTestId(testId).evaluate((el) => {
      const wide: string[] = [];
      for (let at: Element | null = el; at; at = at.parentElement) {
        if (at.scrollWidth > at.clientWidth) wide.push(`${at.tagName} ${at.scrollWidth} > ${at.clientWidth}`);
      }
      return wide;
    });
  await expect.poll(overflow).toEqual([]);
}
