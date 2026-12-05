import { expect, test } from '@playwright/test';

const suggestionRequest = (url) => url.pathname === '/api/products' && url.searchParams.get('per_page') === '5';
const searchField = (page) => page.getByRole('combobox', { name: 'Search games' });

test('homepage exposes real starting prices above the fold and links to useful browse scopes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const featured = page.getByRole('region', { name: 'Featured games' });
  const card = featured.getByRole('link', { name: /Neon Divide/ });
  await expect(card).toContainText('From €12.99');
  await expect(card).toContainText('2 offers');
  await expect(card).toContainText('View offers');
  await expect(card.locator('.card-price strong')).toBeInViewport({ ratio: 1 });
  await expect(card.getByRole('heading', { name: 'Neon Divide' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('region', { name: 'Shop by platform' }).getByRole('link', { name: /Steam 7 games/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Best sellers' })).toHaveCount(0);
  await page.getByRole('link', { name: 'View all under €10' }).click();
  await expect(page).toHaveURL(/\/search\?max_price=999$/);
  await expect(page.getByRole('button', { name: /Remove filter: Up to €9.99/ })).toBeVisible();
});

test.describe('responsive cover selection', () => {
  test.use({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true });

  test('mobile cards and suggestions load the smaller real cover', async ({ page }) => {
    await page.goto('/search?q=neon');
    const card = page.getByRole('link', { name: /Neon Divide/ });
    const cover = card.locator('img');
    await expect(cover).toHaveAttribute('src', '/art/neon-divide.webp');
    const loadedVariant = (image) => image.complete && image.naturalWidth > 0 && new URL(image.currentSrc).pathname;
    const variant = /\/art\/neon-divide-360-[a-f0-9]{12}\.webp$/;
    await expect.poll(() => cover.evaluate(loadedVariant)).toMatch(variant);

    await searchField(page).fill('neon div');
    const option = page.getByRole('option', { name: /Neon Divide/ });
    await expect(option).toBeVisible();
    await expect.poll(() => option.locator('img').evaluate(loadedVariant)).toMatch(variant);
  });
});

test('catalog cards update their price and discount as the available offers change', async ({ page }) => {
  let available = 2;
  await page.route((url) => url.pathname === '/api/products' && url.searchParams.get('q') === 'neon', async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    if (available < 2) {
      Object.assign(data.products[0], {
        price_cents: available === 1 ? 1499 : null,
        original_price_cents: null,
        in_stock_offer_count: available,
      });
    }
    await route.fulfill({ response, json: data });
  });
  await page.goto('/search?q=neon');
  const card = page.getByRole('link', { name: /Neon Divide/ });
  await expect(card).toContainText('From €12.99');
  await expect(card.locator('.card-discount')).toHaveText('−35%');
  await expect(card).toContainText('2 offers');
  available = 1;
  await page.reload();
  await expect(card).toContainText('From €14.99');
  await expect(card).toContainText('1 offer');
  await expect(card.locator('.card-discount')).toHaveCount(0);
  available = 0;
  await page.reload();
  await expect(card).toContainText('Sold out');
  await expect(card.locator('.card-price strong')).toHaveCount(0);
  await expect(card.locator('.card-discount')).toHaveCount(0);
});

test('submitting a scoped catalog search keeps the active filters', async ({ page }) => {
  await page.goto('/search?platform=gog&region=global');
  const search = searchField(page);
  await search.fill('verdent circuit');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/search\?platform=gog&region=global&q=verdent\+circuit$/);
  await expect(page.getByRole('link', { name: /Verdant Circuit/ })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Applied filters' })).toContainText('Global');
});

test('a banner failure retains the homepage heading and the independent shelves', async ({ page }) => {
  const banner = '**/api/homepage/blocks/discover/banner';
  await page.route(banner, (route) => route.fulfill({ status: 503, json: { message: 'Fixture failure' } }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Discover games' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'The feature is temporarily unavailable.' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Featured games' }).getByRole('heading', { name: 'Neon Divide' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Games under €10' }).getByRole('heading', { name: 'Paper Summit' })).toBeVisible();
  await page.unroute(banner);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Find your next obsession.' })).toBeVisible();
});

test('instant suggestions distinguish states and accept arrow keys, Enter and Escape', async ({ page }) => {
  await page.goto('/');
  const search = searchField(page);
  await search.fill('frost toothpaste');
  await expect(page.getByText('Finding games…', { exact: true })).toBeVisible();
  await expect(page.getByText('No matching games.', { exact: true })).toBeVisible();
  await page.route(suggestionRequest, (route) => route.fulfill({ status: 503, json: { message: 'Fixture failure' } }));
  await search.fill('ember');
  await expect(page.getByText('Suggestions are temporarily unavailable.', { exact: true })).toBeVisible();
  await page.unroute(suggestionRequest);
  await search.fill('ember archive');
  const soldOut = page.getByRole('option', { name: /Ember Archive/ });
  await expect(soldOut).toContainText('Sold out');
  await search.press('Escape');
  await expect(page.getByRole('listbox', { name: 'Suggested games' })).toHaveCount(0);
  await expect(search).toBeFocused();
  await search.fill('nein divde');
  const neon = page.getByRole('option', { name: /Neon Divide/ });
  await expect(neon).toContainText('From €12.99');
  await expect(neon.locator('img')).toHaveAttribute('src', '/art/neon-divide.webp');
  await search.press('ArrowDown');
  await expect(neon).toHaveAttribute('aria-selected', 'true');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/product\/neon-divide$/);
});

test('stale suggestions cannot replace newer query results', async ({ page }) => {
  const stale = Promise.withResolvers();
  await page.route(suggestionRequest, async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('q') !== 'ember') return route.continue();
    const response = await route.fetch();
    await stale.promise;
    await route.fulfill({ response }).catch(() => {});
  });
  await page.goto('/');
  const search = searchField(page);
  const request = page.waitForRequest((req) => suggestionRequest(new URL(req.url())) && new URL(req.url()).searchParams.get('q') === 'ember');
  await search.fill('ember');
  await request;
  await search.fill('neon');
  await expect(page.getByRole('option', { name: /Neon Divide/ })).toBeVisible();
  stale.resolve();
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option')).toContainText('Neon Divide');
});

test('catalog recovers scoped searches and saves their browse context on cards', async ({ page }) => {
  await page.goto('/search?q=frost+relay&platform=steam&sort=title');
  await expect(page.getByText('No games match these filters.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).last().click();
  await expect(page).toHaveURL(/\/search\?q=frost\+relay&sort=title$/);
  await page.getByRole('link', { name: /Frost Relay/ }).click();
  expect(await page.evaluate(() => history.state.usr.catalogReturn)).toEqual({
    search: '?q=frost+relay&sort=title', anchor: 'frost-relay',
  });
  await page.goBack();
  await expect(searchField(page)).toHaveValue('frost relay');

  await page.goto('/search?platform=gog');
  await searchField(page).fill('neon');
  await expect(page.getByText('Suggestions search all games.')).toBeVisible();
  await expect(page.getByRole('option', { name: /Neon Divide/ })).toBeVisible();
  await page.getByRole('button', { name: 'See all results' }).click();
  await expect(page).toHaveURL(/\/search\?q=neon$/);
  await expect(page.getByRole('link', { name: /Neon Divide/ })).toBeVisible();
});

test('product return restores the full browse URL and focuses the matching card after seller selection', async ({ page }) => {
  const search = '/search?q=e&platform=steam&region=global&min_price=1000&max_price=2800&sort=price-asc&page=2&per_page=1';
  await page.goto(search);
  const card = page.getByRole('link', { name: /Pelagic Echo/ });
  await expect(card).toBeVisible();
  await card.click();
  await expect(page.getByRole('heading', { name: 'Pelagic Echo', level: 1 })).toBeVisible();
  const alternative = page.getByRole('radio', { name: /Afterglow Games/ });
  await page.locator('label.offer-row', { has: alternative }).click();
  await expect(alternative).toBeChecked();
  await expect(page).toHaveURL(/\/product\/pelagic-echo\?offer=\d+$/);
  const back = page.getByRole('link', { name: 'Back to catalog' });
  await expect(back).toHaveAttribute('href', search);
  await back.click();
  await expect(page).toHaveURL(new URL(search, page.url()).href);
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport();
  await expect(searchField(page)).toHaveValue('e');
});

test('direct product links and malformed return state use the same-app catalog fallback', async ({ page }) => {
  await page.goto('/product/dusk-harbor?offer=999999999');
  const back = page.getByRole('link', { name: 'Back to catalog' });
  await expect(back).toHaveAttribute('href', '/search');
  for (const search of ['//example.invalid/search', '?platform=gog&platform=steam', '?max_price=10&min_price=20']) {
    await page.evaluate((search) => history.replaceState({ ...history.state, usr: { catalogReturn: {
      search, anchor: 'dusk-harbor',
    } } }, '', location.href), search);
    await page.reload();
    await expect(back).toHaveAttribute('href', '/search');
  }
  await back.click();
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.getByRole('main')).toBeFocused();
});

test('genre and availability filters preserve query and browse return with a clear sort vocabulary', async ({ page }) => {
  await page.goto('/search');
  const sort = page.getByLabel('Sort games');
  await expect(sort.locator('option:checked')).toHaveText('Most popular');
  await expect(sort.getByRole('option', { name: 'Best match' })).toHaveCount(0);
  await page.goto('/search?q=ember&platform=steam&region=europe');
  await expect(sort.locator('option:checked')).toHaveText('Best match');
  await page.getByLabel('Genre').selectOption('puzzle');
  await page.getByLabel('Availability').selectOption('sold-out');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  const scoped = '/search?q=ember&platform=steam&region=europe&genre=puzzle&stock=sold-out';
  await expect(page).toHaveURL(new URL(scoped, page.url()).href);
  await expect(page.getByRole('button', { name: 'Remove filter: Puzzle' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove filter: Sold out' })).toBeVisible();
  const card = page.getByRole('link', { name: /Ember Archive/ });
  await card.click();
  await page.getByRole('link', { name: 'Back to catalog' }).click();
  await expect(page).toHaveURL(new URL(scoped, page.url()).href);
  await expect(card).toBeFocused();
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await expect(page).toHaveURL(/\/search\?q=ember$/);
  await expect(card).toBeVisible();
  await page.goto('/search?q=ember&genre=__proto__');
  await page.getByRole('button', { name: 'Reset settings' }).click();
  await expect(page).toHaveURL(/\/search\?q=ember$/);
  await expect(card).toBeVisible();
});

test.describe('mobile discovery', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('two compact cards fit and a suggestion can be selected by touch', async ({ page }) => {
    await page.goto('/search');
    const cards = page.locator('.results-grid .product-card');
    await expect(cards.first()).toBeVisible();
    const [first, second] = await Promise.all([cards.nth(0).boundingBox(), cards.nth(1).boundingBox()]);
    expect(first.y).toBe(second.y);
    expect(first.x + first.width).toBeLessThan(second.x);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await searchField(page).fill('duskharbor');
    await page.getByRole('option', { name: /Dusk Harbor/ }).tap();
    await expect(page).toHaveURL(/\/product\/dusk-harbor$/);
  });
});
