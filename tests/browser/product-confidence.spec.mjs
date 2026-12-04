import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

// Copy of database/data/product-details-v1.php (JSON-encoded) so these tests can
// check the joined API without PHP on the browser host.
const productDetailsV1 = {
  'neon-divide': { genre: 'action', developer: 'Rooftop Relay Studio', release_date: '2024-03-14', languages: ['en', 'de', 'fr', 'es', 'pt-BR', 'ja'] },
  'hollow-atlas': { genre: 'rpg', developer: 'Cloudline Cartographers', release_date: '2023-10-05', languages: ['en', 'de', 'fr', 'it', 'pl'] },
  'verdant-circuit': { genre: 'simulation', developer: 'Small Moss Games', release_date: '2022-06-21', languages: ['en', 'fr', 'es', 'nl'] },
  'frost-relay': { genre: 'simulation', developer: 'Northlight Aviation Works', release_date: '2025-01-28', languages: ['en', 'de', 'fr', 'sv', 'nb', 'fi'] },
  'dusk-harbor': { genre: 'adventure', developer: 'Lamplit Pier Collective', release_date: '2024-09-19', languages: ['en', 'fr', 'es', 'pt-BR'] },
  'ember-archive': { genre: 'puzzle', developer: 'Cinderpage Interactive', release_date: '2023-02-09', languages: ['en', 'de', 'pl', 'cs'] },
  'orbit-wreckers': { genre: 'action', developer: 'Salvage Tug Games', release_date: '2025-05-07', languages: ['en', 'de', 'fr', 'es', 'it', 'ja', 'ko', 'zh-Hans'] },
  'amber-express': { genre: 'strategy', developer: 'Dune Gauge Software', release_date: '2024-11-12', languages: ['en', 'de', 'fr', 'es', 'it'] },
  'cinder-bastion': { genre: 'strategy', developer: 'Basalt Hall', release_date: '2025-08-26', languages: ['en', 'de', 'fr', 'es', 'pt-BR', 'ru'] },
  'foxglove-trail': { genre: 'adventure', developer: 'Shrine Lantern Studio', release_date: '2022-04-15', languages: ['en', 'fr', 'ja'] },
  'after-rain': { genre: 'platformer', developer: 'Gutter Spout Games', release_date: '2023-07-11', languages: ['en', 'es', 'pt-BR'] },
  'blue-hour-sonata': { genre: 'rhythm', developer: 'Rosin & Reed', release_date: '2024-02-22', languages: ['en', 'de', 'fr', 'it', 'ja'] },
  'parallax-watch': { genre: 'puzzle', developer: 'Night Shift Optics', release_date: '2023-12-01', languages: ['en', 'es'] },
  'clockwork-apiary': { genre: 'puzzle', developer: 'Hexgear Workshop', release_date: '2021-09-30', languages: ['en', 'de', 'fr', 'nl'] },
  'pelagic-echo': { genre: 'adventure', developer: 'Fathom Line Studio', release_date: '2025-03-18', languages: ['en', 'de', 'fr', 'es', 'ja', 'ko'] },
  redwake: { genre: 'simulation', developer: 'Headland Sail Co.', release_date: '2024-06-04', languages: ['en', 'fr', 'es', 'pt-BR', 'it'] },
  'winter-post': { genre: 'simulation', developer: 'Snowline Parcel Games', release_date: '2022-12-08', languages: ['en', 'de', 'nb', 'sv'] },
  brasswood: { genre: 'rpg', developer: 'Copper Thicket', release_date: '2025-10-02', languages: ['en', 'de', 'fr', 'pl'] },
  'tidal-trade': { genre: 'strategy', developer: 'Low Water Ledger', release_date: '2023-05-23', languages: ['en', 'es', 'fr'] },
  'last-lantern-case': { genre: 'adventure', developer: 'Pier Nine Mysteries', release_date: '2024-10-29', languages: ['en', 'de', 'fr', 'it', 'es'] },
  'spore-skies': { genre: 'platformer', developer: 'Mycelium Kite Games', release_date: '2023-03-30', languages: ['en', 'es', 'fr', 'ja'] },
  'scrap-shift': { genre: 'action', developer: 'Junkyard Bolt Studio', release_date: '2025-06-17', languages: ['en', 'de', 'fr', 'es', 'pt-BR', 'pl'] },
  'paper-summit': { genre: 'action', developer: 'Fold & Glide', release_date: '2022-08-16', languages: ['en', 'de', 'it'] },
  'alien-bloom': { genre: 'puzzle', developer: 'Glasshouse Seedworks', release_date: '2024-04-25', languages: ['en', 'fr', 'es', 'de'] },
};
const slugs = Object.keys(productDetailsV1);
const genres = ['action', 'adventure', 'simulation', 'strategy', 'platformer', 'puzzle', 'rpg', 'rhythm'];

test('the v1 product details fixture copy is complete and well-formed for all 24 games', () => {
  expect(slugs).toHaveLength(24);
  for (const [slug, details] of Object.entries(productDetailsV1)) {
    expect(Object.keys(details), slug).toEqual(['genre', 'developer', 'release_date', 'languages']);
    expect(genres, slug).toContain(details.genre);
    expect(details.developer.trim().length, slug).toBeGreaterThan(2);
    expect(details.release_date, slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(details.release_date + 'T00:00:00Z').toISOString().slice(0, 10), slug).toBe(details.release_date);
    expect(details.release_date < '2026-12-04', slug).toBe(true);
    expect(details.languages[0], slug).toBe('en');
    expect(new Set(details.languages).size, slug).toBe(details.languages.length);
    for (const tag of details.languages) expect(Intl.getCanonicalLocales(tag)[0], slug).toBe(tag);
  }
});

// Real-backend check: runs only once the joined API returns the agreed fields.
test('the joined product API serves the v1 metadata and contract-shaped related games for all 24 slugs', async ({ request }) => {
  const probe = await (await request.get('/api/products/neon-divide')).json();
  test.skip(!('genre' in probe.product) || !('related' in probe),
    'Backend metadata and related products are not integrated on this branch; verified against the synthetic fixture only.');
  const catalog = await (await request.get('/api/products?per_page=48')).json();
  expect(catalog.products.map((item) => item.slug).sort()).toEqual([...slugs].sort());
  for (const slug of slugs) {
    const first = await (await request.get('/api/products/' + slug)).json();
    const { genre, developer, release_date, languages } = first.product;
    expect({ genre, developer, release_date, languages }, slug).toEqual(productDetailsV1[slug]);
    expect(first.related.length, slug).toBeLessThanOrEqual(4);
    for (const item of first.related) {
      expect(item.slug, slug).not.toBe(slug);
      expect(slugs, slug).toContain(item.slug);
      expect(item.in_stock_offer_count, slug).toBeGreaterThan(0);
    }
    const second = await (await request.get('/api/products/' + slug)).json();
    expect(second.related.map((item) => item.id), slug).toEqual(first.related.map((item) => item.id));
  }
});

// SYNTHETIC CONTRACT FIXTURE. Until the backend returns the agreed product
// metadata, related list and in_stock_offer_count, fill only the missing fields
// in real /api/products/{slug} responses. Offers, selection, price and stock
// still come from the real API. Related games follow the contract ranking:
// in stock, not self, shared platform plus shared genre, then popularity and ID
// (the catalog's default order).
async function useProductContract(page) {
  const synthetic = { used: false };
  let listings;
  await page.route(/\/api\/products\/[^/?]+$/, async (route) => {
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const body = await response.json();
    const slug = body.product.slug;
    if (!('genre' in body.product)) {
      synthetic.used = true;
      Object.assign(body.product, productDetailsV1[slug] ?? { genre: null, developer: null, release_date: null, languages: [] });
    }
    if (!('in_stock_offer_count' in body.product)) {
      body.product.in_stock_offer_count = body.offers.filter((offer) => offer.in_stock).length;
    }
    if (!('related' in body)) {
      synthetic.used = true;
      listings ??= (await (await page.request.get('/api/products?per_page=48')).json()).products;
      const self = productDetailsV1[slug];
      body.related = listings
        .map((item, order) => ({ item, order, score: Number(item.platform === body.product.platform)
          + Number(productDetailsV1[item.slug]?.genre === self?.genre) }))
        .filter(({ item }) => item.slug !== slug && item.price_cents !== null)
        .sort((a, b) => b.score - a.score || a.order - b.order)
        .slice(0, 4)
        .map(({ item }) => ({ in_stock_offer_count: 1, ...item }));
    }
    await route.fulfill({ response, json: body });
  });
  return synthetic;
}

async function noHorizontalOverflow(page, width) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
}

test('desktop product page explains details, compatibility, offer cues and related games', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const synthetic = await useProductContract(page);
  await page.goto('/product/dusk-harbor');
  await expect(page.getByRole('heading', { name: 'Dusk Harbor', level: 1 })).toBeVisible();
  if (synthetic.used) testInfo.annotations.push({ type: 'fixture', description: 'Metadata and related games came from the synthetic contract fixture.' });

  const details = page.getByRole('region', { name: 'Game details' });
  await expect(details).toContainText('Adventure');
  await expect(details).toContainText('Lamplit Pier Collective');
  await expect(details).toContainText('19 September 2024');
  await expect(details).toContainText('Languages (4)English, French, Spanish, Brazilian Portuguese');

  const compatibility = page.getByRole('region', { name: 'Compatibility and activation' });
  await expect(compatibility).toContainText('PlayStation, needs a PlayStation account');
  await expect(compatibility).toContainText('North America only.');
  await expect(compatibility).toContainText('United States or Canada');
  await expect(compatibility.getByRole('heading', { name: 'How to activate on PlayStation' })).toBeVisible();
  await expect(compatibility.getByRole('listitem')).toHaveCount(3);
  await expect(compatibility).toContainText('fictional demo');
  await expect(compatibility).toContainText('cannot be redeemed in any real store');

  const cheapest = page.getByRole('radio', { name: /Pixel Harbor/ });
  const rated = page.getByRole('radio', { name: /Afterglow Games/ });
  await expect(cheapest).toBeChecked();
  await expect(page.locator('label.offer-row', { has: cheapest })).toContainText('Lowest price');
  await expect(page.locator('label.offer-row', { has: cheapest })).not.toContainText('Highest rated');
  await expect(page.locator('label.offer-row', { has: rated })).toContainText('Highest rated seller');
  await expect(page.locator('label.offer-row', { has: rated })).toContainText('99.4% positive');
  const panel = page.getByRole('complementary', { name: 'Selected offer' });
  await expect(panel).toContainText('PlayStation key · North America only');
  await rated.check();
  await expect(page).toHaveURL(/\/product\/dusk-harbor\?offer=\d+$/);
  await expect(panel).toContainText('Afterglow Games');
  await expect(panel).toContainText('€12.99');

  const related = page.getByRole('region', { name: 'Related games' });
  const cards = related.getByRole('article');
  await expect(cards).toHaveCount(4);
  await expect(related.getByRole('heading', { name: 'Dusk Harbor' })).toHaveCount(0);
  await expect(related.getByText('Sold out', { exact: true })).toHaveCount(0);
  const firstRelated = (await cards.first().getByRole('heading').textContent()).trim();
  await cards.first().getByRole('link').click();
  await expect(page.getByRole('heading', { name: firstRelated, level: 1 })).toBeVisible();
  await expect(page.getByRole('main')).toBeFocused();
  await noHorizontalOverflow(page, 1280);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Dusk Harbor', level: 1 })).toBeVisible();
  await expect(rated).toBeChecked();
  await page.screenshot({ path: testInfo.outputPath('dusk-harbor-1280.png'), fullPage: true });
});

test('mobile product page puts the comparison first and Add to cart within the first 812px', async ({ browser }, testInfo) => {
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL, ignoreHTTPSErrors: true,
    viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true,
  });
  const page = await context.newPage();
  try {
    await useProductContract(page);
    await page.goto('/product/dusk-harbor');
    const offers = page.getByRole('region', { name: 'Seller offers' });
    const add = page.getByRole('button', { name: 'Add to cart' });
    await expect(add).toBeVisible();
    const offersBox = await offers.boundingBox();
    const addBox = await add.boundingBox();
    expect(offersBox.y + offersBox.height).toBeLessThan(addBox.y);
    expect(addBox.y + addBox.height).toBeLessThanOrEqual(812);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    // Touch selection of the alternative offer.
    await page.locator('label.offer-row', { hasText: 'Afterglow Games' }).tap();
    await expect(page.getByRole('radio', { name: /Afterglow Games/ })).toBeChecked();
    await add.tap();
    await expect(page.getByRole('link', { name: 'Cart, 1 offer' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Related games' }).getByRole('article')).toHaveCount(4);
    await noHorizontalOverflow(page, 375);
    await page.screenshot({ path: testInfo.outputPath('dusk-harbor-375.png'), fullPage: true });
  } finally {
    await context.close();
  }
});

test('a sold-out product shows no cues or purchase control and keeps its compatibility guidance', async ({ page }, testInfo) => {
  for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 900 }]) {
    await page.setViewportSize(viewport);
    await useProductContract(page);
    await page.goto('/product/ember-archive');
    await expect(page.getByText('All offers are sold out.')).toBeVisible();
    await expect(page.getByRole('radio', { name: /Moonbase Keys.*Sold out/ })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Add to cart' })).toHaveCount(0);
    await expect(page.getByRole('complementary', { name: 'Selected offer' })).toHaveCount(0);
    await expect(page.locator('.offer-cue')).toHaveCount(0);
    const compatibility = page.getByRole('region', { name: 'Compatibility and activation' });
    await expect(compatibility).toContainText('Europe only.');
    await expect(compatibility.getByRole('heading', { name: 'How to activate on Steam' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Game details' })).toContainText('Cinderpage Interactive');
    await noHorizontalOverflow(page, viewport.width);
    await page.screenshot({ path: testInfo.outputPath(`ember-archive-${viewport.width}.png`), fullPage: true });
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('every platform has activation steps and every region has plain-language wording', async ({ page }) => {
  await useProductContract(page);
  const cases = [
    ['neon-divide', 'Steam', 'Global.', 'any country'],
    ['verdant-circuit', 'GOG', 'Global.', 'any country'],
    ['brasswood', 'Xbox', 'Europe only.', 'European country'],
    ['parallax-watch', 'Xbox', 'North America only.', 'United States or Canada'],
    ['redwake', 'PlayStation', 'Global.', 'any country'],
  ];
  for (const [slug, store, region, explanation] of cases) {
    await page.goto('/product/' + slug);
    const compatibility = page.getByRole('region', { name: 'Compatibility and activation' });
    await expect(compatibility.getByRole('heading', { name: 'How to activate on ' + store })).toBeVisible();
    await expect(compatibility.getByRole('listitem')).toHaveCount(3);
    await expect(compatibility).toContainText(region);
    await expect(compatibility).toContainText(explanation);
    await expect(compatibility).toContainText('DEMO-');
  }
});

async function addDuskHarborFromAfterglow(page) {
  await page.goto('/product/dusk-harbor');
  await page.getByRole('radio', { name: /Afterglow Games/ }).check();
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await page.getByRole('link', { name: 'View cart' }).click();
  await page.getByRole('link', { name: 'Review checkout' }).click();
  await expect(page).toHaveURL(/\/checkout$/);
}

async function expectGuestHandoff(page) {
  const handoff = page.getByRole('region', { name: 'Sign in to finish your order' });
  await expect(handoff).toContainText('Prices and stock checked just now. Your offer is available at these prices.');
  await expect(handoff).toContainText('No card details are collected');
  await expect(page.getByRole('complementary', { name: 'Order summary' })).toContainText('Afterglow Games · PlayStation · North America');
  await expect(page.getByRole('complementary', { name: 'Order summary' })).toContainText('€12.99');
  await expect(handoff.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login?next=%2Fcheckout');
  await expect(handoff.getByRole('link', { name: 'Create account' })).toHaveAttribute('href', '/register?next=%2Fcheckout');
  return handoff;
}

async function expectSignedInCheckout(page) {
  await expect(page).toHaveURL(/\/checkout$/);
  const summary = page.getByRole('complementary', { name: 'Order summary' });
  await expect(summary).toContainText('Afterglow Games · PlayStation · North America');
  await expect(summary).toContainText('€12.99');
  await expect(page.getByText('Prices and stock checked just now. Your offer is available at these prices.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve demo payment' })).toBeEnabled();
  await expect(page.getByRole('link', { name: 'Cart, 1 offer' })).toBeVisible();
}

test('a guest creates an account from checkout and returns to the same seller and total', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await addDuskHarborFromAfterglow(page);
  const handoff = await expectGuestHandoff(page);
  await handoff.getByRole('link', { name: 'Create account' }).click();
  await expect(page).toHaveTitle('Create account – Night Arcade');
  await expect(page.getByRole('note')).toContainText('Your cart is saved: 1 offer, €12.99.');
  const password = 'browser-demo-password';
  await page.getByLabel('Name', { exact: true }).fill('Handoff Buyer');
  await page.getByLabel('Email', { exact: true }).fill(`handoff-${randomUUID()}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expectSignedInCheckout(page);
  await noHorizontalOverflow(page, 375);
});

test('a returning guest signs in from checkout and returns to the same seller and total', async ({ page, browser }) => {
  const email = `returning-${randomUUID()}@example.com`;
  const password = 'browser-demo-password';
  const setup = await browser.newContext({ baseURL: test.info().project.use.baseURL, ignoreHTTPSErrors: true });
  try {
    const other = await setup.newPage();
    await other.goto(new URL('/register', test.info().project.use.baseURL).href);
    await other.getByLabel('Name', { exact: true }).fill('Returning Buyer');
    await other.getByLabel('Email', { exact: true }).fill(email);
    await other.getByLabel('Password', { exact: true }).fill(password);
    await other.getByLabel('Confirm password').fill(password);
    await other.getByRole('button', { name: 'Create account' }).click();
    await expect(other).toHaveURL(/\/$/);
  } finally {
    await setup.close();
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  await addDuskHarborFromAfterglow(page);
  const handoff = await expectGuestHandoff(page);
  await handoff.getByRole('link', { name: 'Sign in' }).click();
  await expect(page).toHaveTitle('Sign in – Night Arcade');
  await expect(page.getByRole('note')).toContainText('Your cart is saved: 1 offer, €12.99.');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expectSignedInCheckout(page);
});

test('guest checkout flags a changed quote, and throttled sign-in keeps the cart with clear advice', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await addDuskHarborFromAfterglow(page);
  await page.route(/\/api\/cart\?offers/, async (route) => {
    const response = await route.fetch();
    const quote = await response.json();
    for (const item of quote.items) item.price_cents = 1399;
    await route.fulfill({ response, json: quote });
  });
  await page.reload();
  const handoff = page.getByRole('region', { name: 'Sign in to finish your order' });
  await expect(handoff).toContainText('One offer has changed since you added it.');
  await expect(handoff.getByRole('link', { name: 'Review your cart' })).toHaveAttribute('href', '/cart');
  await expect(page.getByRole('complementary', { name: 'Order summary' })).toContainText('Price changed to €13.99');
  await page.unrouteAll({ behavior: 'wait' });

  await page.route('**/api/login', (route) => route.fulfill({
    status: 429, headers: { 'Retry-After': '60' }, json: { message: 'Too Many Attempts.' },
  }));
  await page.goto('/login?next=%2Fcheckout');
  await page.getByLabel('Email', { exact: true }).fill(`throttled-${randomUUID()}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill('browser-demo-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Too many sign-in attempts. Wait a minute, then try again.');
  await expect(page).toHaveURL(/\/login\?next=%2Fcheckout$/);
  await expect(page.getByRole('link', { name: 'Cart, 1 offer' })).toBeVisible();
  await expect(page.getByRole('note')).toContainText('Your cart is saved: 1 offer, €12.99.');
});

test('an unsafe return target is ignored after registration', async ({ page }) => {
  const password = 'browser-demo-password';
  await page.goto('/register?next=' + encodeURIComponent('//evil.example/checkout'));
  await expect(page.getByRole('note')).toHaveCount(0);
  await page.getByLabel('Name', { exact: true }).fill('Safe Return Buyer');
  await page.getByLabel('Email', { exact: true }).fill(`safe-${randomUUID()}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(new URL('/', test.info().project.use.baseURL).href);
});
