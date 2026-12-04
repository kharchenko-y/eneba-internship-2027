import assert from 'node:assert/strict';
import test from 'node:test';
import { exactDeployUrl, initiateDeploy, validateRelease, verifyDeployment } from './release.mjs';

const sha = 'a'.repeat(40);
const origin = 'https://storefront.example';
const hook = 'https://api.render.com/deploy/srv-example?key=fixture&ref=obsolete';
const database = 'postgresql://demo:fixture@ep-demo.eu-central-1.aws.neon.tech/demo?sslmode=require';

test('preflight requires HTTPS, a valid SHA, a scoped hook and a direct TLS database URL', () => {
  const inputs = { sha, origin, hook, database };
  assert.doesNotThrow(() => validateRelease(inputs));
  for (const invalid of [
    { hook: undefined },
    { hook: 'https://example.net/deploy/srv-example?key=fixture' },
    { database: database.replace('ep-demo', 'ep-demo-pooler') },
    { database: database.replace('sslmode=require', 'sslmode=disable') },
    { origin: 'http://storefront.example' },
    { sha: 'master' },
  ]) {
    assert.throws(() => validateRelease({ ...inputs, ...invalid }));
  }
});

test('Render initiation sets exactly one full ref and does not print the credential on rejection', async () => {
  const uri = exactDeployUrl(hook, sha);
  assert.deepEqual(uri.searchParams.getAll('ref'), [sha]);
  assert.equal(uri.searchParams.get('key'), 'fixture');
  await assert.rejects(initiateDeploy(hook, sha, async (target, options) => {
    assert.equal(target.href, uri.href);
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    return new Response('Do not print this fixture', { status: 409 });
  }), { message: 'Render did not accept the deploy request (HTTP 409).' });
});

test('release preflight accepts a named restock and rejects malformed batch names without echoing them', () => {
  const inputs = { sha, origin, hook, database };
  for (const restockBatch of ['', 'restock-2026-12', '9', 'a'.repeat(40)]) {
    assert.doesNotThrow(() => validateRelease({ ...inputs, restockBatch }));
  }
  for (const restockBatch of [null, 'A', '-batch', 'name with space', 'name\n', 'x'.repeat(41), 'bad;command']) {
    assert.throws(() => validateRelease({ ...inputs, restockBatch }), /Use a demo stock batch/);
  }
});

function publicResponses({ cookie = false, failAsset = false, neverCurrent = false, orderLeak = false, invalidBlock = false } = {}) {
  const calls = [];
  let versionPolls = 0;
  const shell = '<div id="catalog-root"></div><script src="/build/assets/app.js"></script><link href="/build/assets/app.css">';
  const product = { id: 2, slug: 'neon-divide', title: 'Edited title', price_cents: 1299 };
  return {
    calls,
    request: async (target) => {
      assert.equal(target.origin, origin);
      calls.push(target.pathname);
      switch (target.pathname) {
        case '/api/version': return Response.json({ sha: ++versionPolls > 1 && !neverCurrent ? sha : 'b'.repeat(40) });
        case '/': case '/search': case '/product/neon-divide': case '/login': case '/checkout': case '/orders': return new Response(shell);
        case '/up': return new Response('ready');
        case '/api/homepage': return Response.json({
          blocks: ['banner', 'platforms', 'featured', 'deals', 'under-10', invalidBlock ? 'unknown' : 'best-sellers']
            .map((type) => ({ slug: type, type, title: type, source: `/api/homepage/blocks/${type}/${type}` })),
        });
        case '/api/products': return Response.json({ products: [product], pagination: { total: 1 } }, {
          headers: cookie ? { 'Set-Cookie': 'session=fixture' } : {},
        });
        case '/api/products/neon-divide': return Response.json({ product, offers: [], selection: { offer_id: null } });
        case '/api/catalog': return Response.json({ products: [{ id: 1, slug: 'signal-drift', title: 'Preserved title' }] });
        case '/api/cart': return Response.json({ items: [] });
        case '/api/orders': return Response.json({ message: 'Unauthenticated.' }, { status: orderLeak ? 200 : 401 });
        case '/api/session': return Response.json({ user: null }, { headers: {
          'Cache-Control': 'no-store', 'Set-Cookie': 'night_arcade_session=fixture; Secure; HttpOnly; SameSite=Lax',
        } });
        case '/build/assets/app.js': return new Response('export{}', { headers: { 'Content-Type': 'text/javascript' } });
        case '/build/assets/app.css': return new Response('body{}', {
          status: failAsset ? 503 : 200, headers: { 'Content-Type': 'text/css' },
        });
        default: throw new Error('Unexpected public path');
      }
    },
  };
}

test('the release waits for the exact version before checking stateless endpoints, assets and deep links', async () => {
  const { request, calls } = publicResponses();
  await verifyDeployment({ origin, sha, request, timeout: 100, interval: 1 });
  assert.deepEqual(calls.slice(0, 2), ['/api/version', '/api/version']);
  assert.ok(calls.includes('/product/neon-divide'));
  assert.ok(calls.includes('/build/assets/app.css'));
});

test('release verification fails for an invalid SHA, response shape, cookie or asset', async () => {
  for (const [fixture, expected] of [
    [{ neverCurrent: true }, /did not attest/],
    [{ cookie: true }, /unexpectedly produced a session cookie/],
    [{ failAsset: true }, /app.css returned HTTP 503/],
    [{ invalidBlock: true }, /homepage layout response has an invalid shape/],
    [{ orderLeak: true }, /did not reject an unauthenticated request/],
  ]) {
    await assert.rejects(verifyDeployment({
      origin, sha, request: publicResponses(fixture).request, timeout: 100, interval: 1,
    }), expected);
  }
});
