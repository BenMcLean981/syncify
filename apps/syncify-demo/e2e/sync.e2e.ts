import { type Browser, expect, type Page, test } from '@playwright/test';

test('an edit in one tab appears in another', async ({ browser }) => {
  const url = `/#${uniqueDocument()}`;
  const laptop = await openTab(browser, url);
  const phone = await openTab(browser, url);

  await apply(laptop, 'Add', 5);

  await expect(value(phone)).toHaveText('5');
  await expect(status(laptop)).toHaveText('Synced');
});

/** Each tab gets its own browser context: its own storage, so its own replica. */
async function openTab(browser: Browser, url: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(url);
  await expect(value(page)).toBeVisible();

  return page;
}

async function apply(page: Page, operation: string, n: number): Promise<void> {
  await page.getByLabel('Number').fill(String(n));
  await page.getByRole('button', { name: operation, exact: true }).click();
}

function value(page: Page) {
  return page.getByRole('status', { name: 'Value' });
}

function status(page: Page) {
  return page.getByRole('status', { name: 'Sync status' });
}

function uniqueDocument(): string {
  return `e2e-${Math.random().toString(36).slice(2, 10)}`;
}
