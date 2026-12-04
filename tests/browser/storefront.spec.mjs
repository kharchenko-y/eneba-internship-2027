import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 900 }]) {
  test('browse, filter, search and select a shareable offer at ' + viewport.width + 'px', async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page).toHaveTitle('Indie game marketplace – Night Arcade');
    await expect(page.getByRole('heading', { name: 'Find your next obsession.' })).toBeVisible();
    const hero = page.getByRole('region', { name: 'Discover' }).locator('img');
    await expect.poll(() => hero.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
    await expect(page.getByRole('region', { name: 'Featured games' }).getByRole('heading', { name: 'Neon Divide' })).toBeVisible();
    await page.getByRole('link', { name: 'Explore the catalog' }).click();
    await expect(page).toHaveTitle('Game catalog – Night Arcade');
    await expect(page.getByRole('heading', { name: 'Game catalog' })).toBeVisible();
    await expect(page.getByRole('main')).toBeFocused();

    if (viewport.width === 375) await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await page.getByLabel('Platform', { exact: true }).selectOption('steam');
    await page.getByLabel('Activation region', { exact: true }).selectOption('global');
    await page.getByLabel('Max', { exact: true }).fill('15');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL(/platform=steam&region=global&max_price=1500/);
    await expect(page.getByRole('group', { name: 'Applied filters' })).toContainText('Steam');
    await expect(page.getByRole('heading', { name: 'Hollow Atlas' })).toHaveCount(0);
    await page.getByLabel('Sort games').selectOption('price-asc');
    const search = page.getByRole('combobox', { name: 'Search games' });
    await search.fill('neon ');
    await expect(page).toHaveURL(/q=neon(?:&|$)/);
    await expect(search).toHaveValue('neon ');
    await expect(search).toBeFocused();
    await search.press('End');
    await search.pressSequentially('divid');
    await expect(page).toHaveURL(/q=neon\+divid/);
    await expect(page.getByRole('heading', { name: 'Search results' })).toBeVisible();
    await expect(page).toHaveTitle('Search results – Night Arcade');
    await search.press('Escape');
    await page.getByRole('link', { name: /Neon Divide/ }).click();
    await expect(page.getByRole('heading', { name: 'Neon Divide' })).toBeVisible();
    await expect(page).toHaveTitle('Neon Divide – Night Arcade');
    const cheapest = page.getByRole('radio', { name: /Afterglow Games/ });
    const alternative = page.getByRole('radio', { name: /Moonbase Keys/ });
    await expect(page.getByRole('main')).toBeFocused();
    await expect(cheapest).toBeChecked();
    await expect(page.getByRole('radio', { name: /Pixel Harbor.*Sold out/ })).toBeDisabled();
    if (viewport.width === 375) {
      const offers = await page.getByRole('region', { name: 'Seller offers' }).boundingBox();
      const add = await page.getByRole('button', { name: 'Add to cart' }).boundingBox();
      expect(offers.y + offers.height).toBeLessThan(add.y);
    }
    await cheapest.focus();
    await cheapest.press('ArrowDown');
    await expect(page).toHaveURL(/\/product\/neon-divide\?offer=\d+/);
    await expect(alternative).toBeChecked();
    await expect(alternative).toBeFocused();
    await page.reload();
    await expect(alternative).toBeChecked();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Search results' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Search games' })).toHaveValue('neon divid');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  });
}

test('platform shortcuts open a real catalog filter and clearing it follows URL history', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Shop by platform' }).getByRole('link', { name: 'GOG', exact: true }).click();
  await expect(page).toHaveURL(/\/search\?platform=gog$/);
  await expect(page.getByRole('group', { name: 'Applied filters' })).toContainText('GOG');
  await page.getByRole('button', { name: 'Remove filter: GOG' }).click();
  await expect(page).toHaveURL(/\/search$/);
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Remove filter: GOG' })).toBeVisible();
});

test('an unavailable shared offer selects a valid seller and a sold-out product cannot be added', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/product/neon-divide?offer=999999999');
  await expect(page.getByText(/The shared offer is unavailable/)).toBeVisible();
  await expect(page.getByRole('radio', { name: /Afterglow Games/ })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Add to cart' })).toBeEnabled();

  await page.goto('/product/ember-archive');
  await expect(page.getByText('All offers are sold out.')).toBeVisible();
  await expect(page.getByRole('radio')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Add to cart' })).toHaveCount(0);
});

test('a failed deals feed does not disable featured games, navigation or the banner', async ({ page }) => {
  await page.route('**/api/homepage/blocks/deals/deals', (route) => route.fulfill({ status: 503, json: { message: 'Fixture failure' } }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Find your next obsession.' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Current deals' }).getByRole('status')).toHaveText(/temporarily unavailable/);
  await expect(page.getByRole('region', { name: 'Featured games' }).getByRole('heading', { name: 'Neon Divide' })).toBeVisible();
  await page.getByRole('link', { name: 'Explore the catalog' }).click();
  await expect(page.getByRole('heading', { name: 'Game catalog' })).toBeVisible();
});
