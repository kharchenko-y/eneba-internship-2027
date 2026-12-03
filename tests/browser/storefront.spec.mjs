import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 900 }]) {
  test('browse, filter, search and select a shareable offer at ' + viewport.width + 'px', async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Find your next obsession.' })).toBeVisible();
    const hero = page.getByRole('region', { name: 'Discover' }).locator('img');
    await expect.poll(() => hero.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
    await expect(page.getByRole('region', { name: 'Featured games' }).getByRole('heading', { name: 'Neon Divide' })).toBeVisible();
    await page.getByRole('link', { name: 'Explore the catalog' }).click();
    await expect(page.getByRole('heading', { name: 'Game catalog' })).toBeVisible();

    if (viewport.width === 375) await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await page.getByLabel('Platform', { exact: true }).selectOption('steam');
    await page.getByLabel('Activation region', { exact: true }).selectOption('global');
    await page.getByLabel('Max', { exact: true }).fill('15');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL(/platform=steam&region=global&max_price=1500/);
    await expect(page.getByRole('heading', { name: 'Hollow Atlas' })).toHaveCount(0);
    await page.getByLabel('Sort games').selectOption('price-asc');
    const search = page.getByRole('searchbox', { name: 'Search games' });
    await search.fill('neon ');
    await expect(page).toHaveURL(/q=neon(?:&|$)/);
    await expect(search).toHaveValue('neon ');
    await search.press('End');
    await search.pressSequentially('divid');
    await expect(page).toHaveURL(/q=neon\+divid/);
    await expect(page.getByRole('heading', { name: 'Search results' })).toBeVisible();
    await page.getByRole('link', { name: /Neon Divide/ }).click();
    await expect(page.getByRole('heading', { name: 'Neon Divide' })).toBeVisible();
    const cheapest = page.getByRole('radio', { name: /Afterglow Games/ });
    const alternative = page.getByRole('radio', { name: /Moonbase Keys/ });
    await expect(cheapest).toBeChecked();
    await expect(page.getByRole('radio', { name: /Pixel Harbor.*Sold out/ })).toBeDisabled();
    await alternative.click();
    await expect(page).toHaveURL(/\/product\/neon-divide\?offer=\d+/);
    await expect(alternative).toBeChecked();
    await page.reload();
    await expect(alternative).toBeChecked();
    await page.goBack();
    await expect(cheapest).toBeChecked();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Search results' })).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Search games' })).toHaveValue('neon divid');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  });
}

test('a failed deals feed does not disable featured games, navigation or the banner', async ({ page }) => {
  await page.route('**/api/homepage/blocks/deals/deals', (route) => route.fulfill({ status: 503, json: { message: 'Fixture failure' } }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Find your next obsession.' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Current deals' }).getByRole('status')).toHaveText(/temporarily unavailable/);
  await expect(page.getByRole('region', { name: 'Featured games' }).getByRole('heading', { name: 'Neon Divide' })).toBeVisible();
  await page.getByRole('link', { name: 'Explore the catalog' }).click();
  await expect(page.getByRole('heading', { name: 'Game catalog' })).toBeVisible();
});
