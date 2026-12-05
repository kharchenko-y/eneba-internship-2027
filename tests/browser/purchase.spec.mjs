import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('a buyer recovers a confirmed purchase, receives a key and returns to their order history', async ({ browser, page }) => {
  const email = `buyer-${randomUUID()}@example.com`;
  const password = 'browser-demo-password';
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/product/dusk-harbor');
  const defaultOffer = page.getByRole('radio', { name: /Pixel Harbor/ });
  const alternative = page.getByRole('radio', { name: /Afterglow Games/ });
  await expect(defaultOffer).toBeChecked();
  await defaultOffer.press('ArrowDown');
  await expect(page).toHaveURL(/\/product\/dusk-harbor\?offer=\d+$/);
  await expect(alternative).toBeChecked();
  await expect(page.getByRole('complementary', { name: 'Selected offer' })).toContainText('Afterglow Games');
  await page.getByRole('button', { name: 'Add to cart' }).press('Enter');
  await page.getByRole('link', { name: 'View cart' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Your cart' })).toBeVisible();
  await expect(page).toHaveTitle('Your cart – Night Arcade');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page.getByRole('article')).toContainText('Afterglow Games');
  await page.getByRole('link', { name: 'Review checkout' }).press('Enter');
  await expect(page).toHaveTitle('Checkout – Night Arcade');
  await expect(page.getByRole('main')).toBeFocused();
  const handoff = page.getByRole('region', { name: 'Sign in to finish your order' });
  await expect(handoff).toContainText('Prices and stock checked just now.');
  await expect(page.getByRole('complementary', { name: 'Order summary' })).toContainText('Afterglow Games · PlayStation · North America');
  await handoff.getByRole('link', { name: 'Sign in' }).click();
  await expect(page).toHaveTitle('Sign in – Night Arcade');
  await page.goBack();
  await expect(page).toHaveTitle('Checkout – Night Arcade');
  await handoff.getByRole('link', { name: 'Create account' }).click();
  await expect(page).toHaveTitle('Create account – Night Arcade');
  await expect(page.getByRole('note')).toContainText('Your cart is saved: 1 offer, €12.99.');
  await expect(page.getByRole('button', { name: 'Create account' })).toBeEnabled();
  const anonymous = (await page.context().cookies()).find(({ name }) => name.endsWith('_session'));
  expect(anonymous).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax' });
  await page.getByLabel('Name', { exact: true }).fill('Browser Buyer');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByRole('complementary', { name: 'Order summary' }))
    .toContainText('Afterglow Games · PlayStation · North America');
  const displaced = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    await displaced.addCookies([anonymous]);
    const restored = await displaced.request.get(new URL('/api/orders', page.url()).href);
    expect(restored.status()).toBe(401);
  } finally {
    await displaced.close();
  }

  await page.getByRole('button', { name: 'Decline demo payment' }).click();
  await expect(page.getByRole('alert')).toHaveText('The simulated payment was declined.');
  await expect(page.getByRole('link', { name: 'Cart, 1 offer' })).toBeVisible();
  const confirmations = [];
  await page.route('**/api/checkout', async (route) => {
    confirmations.push(route.request().postDataJSON());
    const response = await route.fetch();
    if (confirmations.length === 1) {
      expect(response.status()).toBe(201);
      await route.fulfill({ status: 503, json: { message: 'Simulated lost response.' } });
    } else {
      expect(response.status()).toBe(200);
      await route.fulfill({ response });
    }
  });
  await page.getByRole('button', { name: 'Approve demo payment' }).click();
  await expect(page.getByRole('alert')).toHaveText('Payment confirmation is pending. Retry this same attempt to recover the result.');
  await page.reload();
  await page.getByRole('button', { name: 'Retry confirmation' }).click();
  await expect(page).toHaveURL(/\/orders\/[1-9]\d*$/);
  expect(confirmations).toHaveLength(2);
  expect(confirmations[0]).toEqual(confirmations[1]);
  const receipt = page.url();
  await expect(page.locator('code')).toHaveText(/^DEMO-/);
  await expect(page).toHaveTitle(/Order #[1-9]\d* – Night Arcade/);
  await expect(page.getByRole('main')).toContainText('Afterglow Games');
  await expect(page.getByRole('link', { name: 'Cart, 0 offers' })).toBeVisible();

  const historyResponse = page.waitForResponse((response) =>
    new URL(response.url()).pathname === '/api/orders' && response.status() === 200,
  );
  await page.getByRole('link', { name: 'Back to orders' }).press('Enter');
  const history = await historyResponse;
  expect(history.headers()['cache-control']).toMatch(/\bno-store\b/);
  expect(await history.text()).not.toContain('DEMO-');
  await expect(page.getByRole('heading', { name: 'Order history' })).toBeVisible();
  await expect(page).toHaveTitle('Order history – Night Arcade');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page.getByRole('link', { name: /Dusk Harbor Order #/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Order #/ })).toHaveCount(1);
  await expect(page.getByRole('navigation', { name: 'Buyer navigation' }).getByRole('link', { name: 'Orders', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('navigation', { name: 'Buyer navigation' }).getByRole('link', { name: 'Sign in' })).toBeVisible();
  await page.goto(receipt);
  await expect(page.locator('code')).toHaveCount(0);
  await page.locator('main').getByRole('link', { name: 'Sign in' }).click();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(receipt);
  await expect(page.locator('code')).toHaveText(/^DEMO-/);

  await page.setViewportSize({ width: 360, height: 780 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('a stale cart requires price acceptance and blocks a sold-out offer on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  let inStock = true;
  await page.route(/\/api\/cart\?offers/, async (route) => {
    const response = await route.fetch();
    const quote = await response.json();
    for (const item of quote.items) {
      item.price_cents = 399;
      item.in_stock = inStock;
    }
    await route.fulfill({ json: quote });
  });

  await page.goto('/product/paper-summit');
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await page.getByRole('link', { name: 'View cart' }).click();
  await expect(page.getByRole('button', { name: 'Review checkout' })).toBeDisabled();
  await page.getByRole('button', { name: 'Accept new price €3.99' }).click();
  await expect(page.getByRole('link', { name: 'Review checkout' })).toBeVisible();
  await expect(page.getByRole('complementary')).toContainText('€3.99');

  inStock = false;
  await page.reload();
  await expect(page.getByText('Sold out', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Review checkout' })).toBeDisabled();
  await page.getByRole('button', { name: /Remove Paper Summit/ }).click();
  await expect(page.getByText('Your cart is empty.')).toBeVisible();
  await page.unrouteAll({ behavior: 'wait' });
});

test('the browser cart survives reload and follows updates from another tab', async ({ page, context }) => {
  const other = await context.newPage();
  try {
    await other.goto('/cart');
    await expect(other.getByText('Your cart is empty.')).toBeVisible();
    await page.bringToFront();
    await page.goto('/product/dusk-harbor');
    const defaultOffer = page.getByRole('radio', { name: /Pixel Harbor/ });
    await expect(defaultOffer).toBeChecked();
    await defaultOffer.press('ArrowDown');
    await expect(page.getByRole('radio', { name: /Afterglow Games/ })).toBeChecked();
    await page.getByRole('button', { name: 'Add to cart' }).click();
    await expect(other.getByRole('article')).toContainText('Afterglow Games');
    await other.reload();
    await expect(other.getByRole('article')).toContainText('Afterglow Games');
    const summary = other.getByRole('complementary').filter({ has: other.getByRole('heading', { name: 'Order summary' }) });
    await expect(summary).toContainText('€12.99');
    await other.getByRole('button', { name: /Remove Dusk Harbor/ }).click();
    await expect(page.getByRole('link', { name: 'Cart, 0 offers' })).toBeVisible();
  } finally {
    await other.close();
  }
});
