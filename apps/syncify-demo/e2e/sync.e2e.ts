import { type Browser, expect, type Page, test } from '@playwright/test';

test('an edit in one tab appears in another', async ({ browser }) => {
  const url = `/#${uniqueDocument()}`;
  const laptop = await openTab(browser, url);
  const phone = await openTab(browser, url);

  await apply(laptop, 'Add', 5);

  await expect(value(phone)).toHaveText('5');
  await expect(status(laptop)).toHaveText('Synced');
});

test('edits made offline on both sides merge automatically', async ({
  browser,
}) => {
  const { laptop, phone } = await openPairAt(browser, 10);

  await setOffline(laptop, true);
  await apply(laptop, 'Add', 5);
  await apply(phone, 'Multiply', 2);
  await expect(status(phone)).toHaveText('Synced');
  await expect(status(laptop)).toHaveText('Offline · 1 waiting');

  await setOffline(laptop, false);

  await expect(value(laptop)).toHaveText('30');
  await expect(value(phone)).toHaveText('30');
  await expect(historyRows(laptop).first()).toContainText(
    'Merged both sides · you',
  );
  await expect(historyRows(phone).first()).toContainText('Merged both sides');
});

test('with rebasing, offline edits replay on top and history stays linear', async ({
  browser,
}) => {
  const { laptop, phone } = await openPairAt(browser, 10);
  await laptop.getByLabel('Rebase instead of merging').check();
  await expect(value(laptop)).toHaveText('10');

  await setOffline(laptop, true);
  await apply(laptop, 'Add', 5);
  await apply(phone, 'Multiply', 2);
  await expect(status(phone)).toHaveText('Synced');
  await setOffline(laptop, false);

  await expect(value(laptop)).toHaveText('25');
  await expect(value(phone)).toHaveText('25');
  await expect(historyRows(laptop).first()).toContainText('+ 5 · you');
  await expect(historyRows(laptop).filter({ hasText: 'Merged' })).toHaveCount(
    0,
  );
});

test('a clash can be resolved by hand', async ({ browser }) => {
  const { laptop, phone } = await openPairAt(browser, 10);
  await laptop.getByLabel('When edits clash').selectOption('ask');

  await setOffline(laptop, true);
  await apply(laptop, 'Add', 5);
  await apply(phone, 'Multiply', 2);
  await expect(status(phone)).toHaveText('Synced');
  await setOffline(laptop, false);

  await expect(status(laptop)).toHaveText('Conflict');
  await laptop.getByRole('button', { name: 'Theirs, then mine 25' }).click();

  await expect(value(laptop)).toHaveText('25');
  await expect(value(phone)).toHaveText('25');
  await expect(status(laptop)).toHaveText('Synced');
});

test('undo removes only your own edit, keeping merged work', async ({
  browser,
}) => {
  const { laptop, phone } = await openPairAt(browser, 10);

  await setOffline(laptop, true);
  await apply(laptop, 'Add', 5);
  await apply(phone, 'Multiply', 2);
  await expect(status(phone)).toHaveText('Synced');
  await setOffline(laptop, false);
  await expect(value(phone)).toHaveText('30');

  await phone.getByRole('button', { name: 'Undo' }).click();

  await expect(value(phone)).toHaveText('15');
  await expect(value(laptop)).toHaveText('15');
});

test('changes made offline survive a reload and sync later', async ({
  browser,
}) => {
  const { laptop, phone } = await openPairAt(browser, 10);

  await setOffline(laptop, true);
  await apply(laptop, 'Add', 1);
  await apply(laptop, 'Add', 1);
  await expect(status(laptop)).toHaveText('Offline · 2 waiting');

  await laptop.reload();
  await expect(value(laptop)).toHaveText('12');
  await expect(status(laptop)).toHaveText('Synced');
  await expect(value(phone)).toHaveText('12');
});

test('tells a failing server apart from being offline', async ({ browser }) => {
  const laptop = await openTab(browser, `/#${uniqueDocument()}`);

  await laptop.route('**/api/docs/**', (route) =>
    route.fulfill({ status: 500, json: { error: 'The disk is full.' } }),
  );
  await apply(laptop, 'Add', 1);
  await expect(status(laptop)).toHaveText('Server error');
  await expect(
    laptop.getByText('The server answered 500: The disk is full.'),
  ).toBeVisible();

  await laptop.unroute('**/api/docs/**');
  await laptop.route('**/api/docs/**', (route) =>
    route.abort('internetdisconnected'),
  );
  await laptop.getByRole('button', { name: 'Sync now' }).click();
  await expect(status(laptop)).toHaveText('Offline · 1 waiting');

  await laptop.unroute('**/api/docs/**');
  await laptop.getByRole('button', { name: 'Sync now' }).click();
  await expect(status(laptop)).toHaveText('Synced');
});

/** Two tabs on a fresh document whose value is already `start` on both. */
async function openPairAt(browser: Browser, start: number) {
  const url = `/#${uniqueDocument()}`;
  const laptop = await openTab(browser, url);
  const phone = await openTab(browser, url);

  await apply(laptop, 'Set', start);
  await expect(value(phone)).toHaveText(String(start));

  return { laptop, phone };
}

async function setOffline(page: Page, offline: boolean): Promise<void> {
  await page.getByLabel('Work offline').setChecked(offline);
}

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

function historyRows(page: Page) {
  return page.getByRole('list', { name: 'History' }).getByRole('listitem');
}

function status(page: Page) {
  return page.getByRole('status', { name: 'Sync status' });
}

function uniqueDocument(): string {
  return `e2e-${Math.random().toString(36).slice(2, 10)}`;
}
