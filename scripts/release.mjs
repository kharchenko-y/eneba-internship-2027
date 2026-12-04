import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

class ReleaseError extends Error {}

function assert(condition, message) {
  if (!condition) throw new ReleaseError(message);
}

function url(value, label) {
  try {
    return new URL(value);
  } catch {
    throw new ReleaseError(label + ' must be a valid URL.');
  }
}

function originUrl(value) {
  const origin = url(value, 'Public application origin');
  assert(origin.protocol === 'https:' && origin.pathname === '/' && !origin.search && !origin.hash
    && !origin.username && !origin.password, 'Use an HTTPS application origin without credentials or a path.');
  return origin;
}

function requireSha(sha) {
  assert(/^[a-f0-9]{40}$/.test(sha ?? ''), 'The release must specify a full Git SHA.');
}

export function exactDeployUrl(hook, sha) {
  requireSha(sha);
  const target = url(hook, 'Render deploy hook');
  assert(target.origin === 'https://api.render.com' && /^\/deploy\/srv-[a-z0-9]+$/i.test(target.pathname)
    && target.searchParams.get('key') && !target.username && !target.password && !target.hash,
  'Configure the service-scoped Render deploy hook in Actions secrets.');
  target.searchParams.set('ref', sha);
  return target;
}

export function validateRelease({ sha, origin, hook, database, restockBatch = '' }) {
  originUrl(origin);
  exactDeployUrl(hook, sha);
  const db = url(database, 'Neon migration URL');
  assert(['postgres:', 'postgresql:'].includes(db.protocol) && db.hostname.endsWith('.neon.tech')
    && !db.hostname.includes('-pooler') && db.username && db.password && db.pathname.length > 1
    && ['require', 'verify-ca', 'verify-full'].includes(db.searchParams.get('sslmode')),
  'Configure a direct Neon migration URL with TLS required.');
  assert(typeof restockBatch === 'string' && (restockBatch === '' || /^[a-z0-9][a-z0-9-]{0,39}$/.test(restockBatch)),
    'Use a demo stock batch of 1–40 lowercase letters, digits or hyphens starting with a letter or digit.');
}

export async function initiateDeploy(hook, sha, request = fetch) {
  const response = await request(exactDeployUrl(hook, sha), {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  assert(response.ok, 'Render did not accept the deploy request (HTTP ' + response.status + ').');
}

export async function verifyDeployment({
  origin, sha, product = 'neon-divide', request = fetch, timeout = 900000, interval = 5000,
}) {
  requireSha(sha);
  const base = originUrl(origin);
  async function get(path, accept) {
    const response = await request(new URL(path, base), {
      headers: { Accept: accept, 'Cache-Control': 'no-cache' },
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    assert(response.ok, path + ' returned HTTP ' + response.status + '.');
    assert(!response.headers.has('set-cookie'), path + ' unexpectedly produced a session cookie.');
    return response;
  }

  const json = async (path) => (await get(path, 'application/json')).json();
  const deadline = Date.now() + timeout;
  let liveSha;
  do {
    try {
      liveSha = (await json('/api/version')).sha;
      if (liveSha === sha) break;
    } catch {
      // The old instance or Render's free-tier wake screen can answer during a rollout.
    }
    if (Date.now() < deadline) await sleep(Math.min(interval, deadline - Date.now()));
  } while (Date.now() < deadline);
  assert(liveSha === sha, 'The public service did not attest the release SHA before the timeout.');

  const listing = (item) => Number.isSafeInteger(item?.id) && typeof item.slug === 'string'
    && typeof item.title === 'string' && (item.price_cents === null || Number.isSafeInteger(item.price_cents));
  const [health, page, search, home, catalog, details, deepLink, legacy] = await Promise.all([
    get('/up', 'text/html'), get('/', 'text/html'), get('/search', 'text/html'),
    json('/api/homepage'), json('/api/products'), json('/api/products/' + product),
    get('/product/' + product, 'text/html'), json('/api/catalog'),
  ]);
  assert(health.status === 200, 'The production health endpoint is unavailable.');
  const homepage = await page.text();
  assert([homepage, await search.text(), await deepLink.text()].every((html) => html.includes('id="catalog-root"')),
    'A storefront route did not serve the React shell.');
  assert(Array.isArray(home.blocks) && home.blocks.every((block) =>
    typeof block.slug === 'string' && ['banner', 'platforms', 'featured', 'deals', 'under-10', 'best-sellers'].includes(block.type)
    && typeof block.title === 'string' && block.source?.startsWith('/api/homepage/blocks/')),
  'The homepage layout response has an invalid shape.');
  assert(Array.isArray(catalog.products) && catalog.products.every(listing) && Number.isSafeInteger(catalog.pagination?.total),
    'The storefront catalog response has an invalid shape.');
  assert(listing(details.product) && details.product.slug === product && Array.isArray(details.offers)
    && details.selection && details.offers.every((offer) => typeof offer.in_stock === 'boolean' && !('code' in offer)),
  'The known product detail response has an invalid shape.');
  const spelling = await json('/api/products?q=neno');
  assert(spelling.products?.some((item) => item.slug === 'neon-divide'), 'The search API did not match a transposed title word.');
  assert(Array.isArray(legacy.products) && legacy.products.some((item) =>
    item.slug === 'signal-drift' && Number.isSafeInteger(item.id)), 'The legacy catalog row is missing.');

  const [cart, login, checkout, orders] = await Promise.all([
    json('/api/cart'), get('/login', 'text/html'), get('/checkout', 'text/html'), get('/orders', 'text/html'),
  ]);
  assert(Array.isArray(cart.items) && cart.items.length === 0, 'The public cart quote is unavailable.');
  assert((await Promise.all([login.text(), checkout.text(), orders.text()])).every((html) => html.includes('id="catalog-root"')),
    'A buyer route did not serve the React shell.');

  const denied = await request(new URL('/api/orders', base), {
    headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  assert(denied.status === 401 && typeof (await denied.json()).message === 'string',
    'The order API did not reject an unauthenticated request.');
  const session = await request(new URL('/api/session', base), {
    headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  assert(session.ok && /\bno-store\b/i.test(session.headers.get('cache-control') ?? ''), 'The buyer session is unavailable or cacheable.');
  const sessionCookie = session.headers.getSetCookie().find((cookie) => /_session=/i.test(cookie));
  assert(sessionCookie && ['secure', 'httponly', 'samesite=lax'].every((attribute) =>
    sessionCookie.split(';').slice(1).some((part) => part.trim().toLowerCase() === attribute)),
  'The buyer session cookie lacks required attributes.');

  const assets = [...new Set([...homepage.matchAll(/(?:src|href)="(\/build\/assets\/[^"?#]+\.(?:js|css))"/g)]
    .map((match) => match[1]))];
  assert(assets.some((asset) => asset.endsWith('.js')) && assets.some((asset) => asset.endsWith('.css')),
    'Expected built JavaScript and CSS on the homepage.');
  await Promise.all(assets.map(async (asset) => {
    const response = await get(asset, '*/*');
    const mime = response.headers.get('content-type') ?? '';
    const validMime = asset.endsWith('.css') ? mime.includes('text/css') : mime.includes('javascript');
    assert(validMime && (await response.arrayBuffer()).byteLength > 0, 'Invalid production asset: ' + asset);
  }));
}

async function main() {
  const sha = process.env.RELEASE_SHA;
  const origin = process.env.PUBLIC_APP_ORIGIN;
  const hook = process.env.RENDER_DEPLOY_HOOK_URL;
  switch (process.argv[2]) {
    case 'validate':
      validateRelease({ sha, origin, hook, database: process.env.NEON_MIGRATION_DB_URL, restockBatch: process.env.RESTOCK_BATCH });
      console.log('Production release configuration is valid.');
      break;
    case 'trigger':
      await initiateDeploy(hook, sha);
      console.log('Render accepted the deploy request for ' + sha + '. Waiting for the public service.');
      break;
    case 'verify':
      await verifyDeployment({ origin, sha, timeout: Number(process.env.RELEASE_TIMEOUT_MS ?? 900000) });
      console.log('Verified ' + sha + ': HTTPS, storefront, buyer routes, anonymous order denial and session cookies.');
      break;
    default:
      throw new ReleaseError('Use validate, trigger, or verify.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof ReleaseError ? error.message : 'Release request failed.');
    process.exitCode = 1;
  });
}
