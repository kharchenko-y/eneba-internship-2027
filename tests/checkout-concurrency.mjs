import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { request } from '@playwright/test';
import pg from 'pg';

const baseURL = process.env.APP_URL;
const connectionString = process.env.DB_URL;
const database = new URL(connectionString);
assert.equal(baseURL, 'https://localhost:18443', 'Use the local production-image smoke server.');
assert.equal(database.hostname, '127.0.0.1');
assert.equal(database.pathname, '/catalog_smoke', 'Use the disposable smoke database.');

const db = new pg.Client({ connectionString, connectionTimeoutMillis: 5000, query_timeout: 6000 });
const clients = [];

async function buyer() {
  const client = await request.newContext({ baseURL, ignoreHTTPSErrors: true, extraHTTPHeaders: { Accept: 'application/json' } });
  clients.push(client);
  const session = await client.get('/api/session');
  assert.equal(session.status(), 200);
  const registration = {
    name: 'Concurrency Buyer', email: `race-${randomUUID()}@example.com`,
    password: 'concurrency-password', password_confirmation: 'concurrency-password',
  };
  const blocked = await client.post('/api/register', { data: registration });
  assert.equal(blocked.status(), 419, 'A request without valid origin metadata or a CSRF token is rejected.');
  const created = await client.post('/api/register', {
    headers: { 'X-CSRF-TOKEN': (await session.json()).csrf_token }, data: registration,
  });
  assert.equal(created.status(), 201);
  const { user, csrf_token: csrf } = await created.json();
  const headers = { 'X-CSRF-TOKEN': csrf, 'X-Buyer-ID': String(user.id) };
  return {
    user, client,
    confirm: (data) => client.post('/api/checkout', { data, headers, timeout: 20000 }),
  };
}

async function offer(slug, price) {
  const { rows } = await db.query(`
    SELECT offers.id::integer AS offer_id, offers.price_cents
    FROM offers JOIN products ON products.id = offers.product_id
    WHERE products.slug = $1 AND offers.price_cents = $2`, [slug, price]);
  assert.equal(rows.length, 1);
  return rows[0];
}

async function overlap(offerId, sendFirst, sendSecond) {
  await db.query('BEGIN');
  let replies;
  try {
    await db.query('SELECT id FROM offers WHERE id = $1 FOR UPDATE', [offerId]);
    replies = Promise.allSettled([sendFirst(), sendSecond()]);
    const deadline = Date.now() + 12000;
    while (true) {
      await db.query('SELECT pg_stat_clear_snapshot()');
      const { rows } = await db.query(`
        SELECT count(*)::integer AS blocked FROM pg_stat_activity
        WHERE datname = current_database() AND pid <> pg_backend_pid()
          AND wait_event_type = 'Lock'
          AND (query ILIKE '%from "offers"%for update%' OR query ILIKE '%insert into orders%')`);
      if (rows[0].blocked === 2) break;
      assert.ok(Date.now() < deadline, 'Both checkout requests must overlap at PostgreSQL locks.');
      await delay(50);
    }
  } finally {
    await db.query('ROLLBACK');
  }
  return (await replies).map((reply) => {
    if (reply.status === 'rejected') throw reply.reason;
    return reply.value;
  }).sort((a, b) => a.status() - b.status());
}

async function assignments(orders) {
  const { rows: [count] } = await db.query('SELECT count(*)::integer AS total FROM orders WHERE request_id = ANY($1::uuid[])', [orders]);
  assert.equal(count.total, 1);
  const { rows } = await db.query(`
    SELECT orders.user_id::integer AS buyer, orders.id::integer AS order_id,
           order_items.offer_id::integer AS offer_id, order_items.digital_key_id::integer AS key_id
    FROM orders JOIN order_items ON order_items.order_id = orders.id
    WHERE orders.request_id = ANY($1::uuid[]) ORDER BY order_items.offer_id`, [orders]);
  return rows;
}

await db.connect();
try {
  const [first, second, anotherSession] = await Promise.all([buyer(), buyer(), buyer()]);
  const otherSession = await anotherSession.client.post('/api/login', {
    headers: { 'X-CSRF-TOKEN': (await (await anotherSession.client.get('/api/session')).json()).csrf_token },
    data: { email: first.user.email, password: 'concurrency-password' },
  });
  assert.equal(otherSession.status(), 200);
  const { csrf_token: otherCsrf } = await otherSession.json();

  const frost = await offer('frost-relay', 2199);
  const verdant = await offer('verdant-circuit', 849);
  const repeated = { request_id: randomUUID(), simulation: 'approve', items: [frost, verdant] };
  const [replay, original] = await overlap(Math.min(frost.offer_id, verdant.offer_id), () => first.confirm(repeated), () =>
    anotherSession.client.post('/api/checkout', {
      data: repeated, headers: { 'X-CSRF-TOKEN': otherCsrf, 'X-Buyer-ID': String(first.user.id) }, timeout: 20000,
    }),
  );
  assert.deepEqual([replay.status(), original.status()], [200, 201]);
  const replayBody = await replay.json();
  const originalBody = await original.json();
  assert.equal(replayBody.replayed, true);
  assert.equal(originalBody.replayed, false);
  assert.deepEqual(replayBody.order, originalBody.order, 'The same receipt and allocations must be replayed.');
  const repeatedRows = await assignments([repeated.request_id]);
  assert.deepEqual(repeatedRows.map((row) => row.offer_id), [verdant.offer_id, frost.offer_id].sort((a, b) => a - b));
  assert.ok(repeatedRows.every((row) => row.order_id === originalBody.order.id && row.buyer === first.user.id));
  assert.equal(new Set(repeatedRows.map((row) => row.key_id)).size, 2);
  console.log('Concurrent duplicate confirmation passed: one order, two assignments, identical owned receipt.');

  const last = await offer('hollow-atlas', 1799);
  const { rows: [key] } = await db.query('SELECT min(id)::integer AS id FROM digital_keys WHERE offer_id = $1', [last.offer_id]);
  assert.ok(key.id);
  await db.query('UPDATE digital_keys SET revoked_at = now() WHERE offer_id = $1 AND id <> $2', [last.offer_id, key.id]);
  const one = { request_id: randomUUID(), simulation: 'approve', items: [last] };
  const two = { ...one, request_id: randomUUID() };
  const [winner, loser] = await overlap(last.offer_id, () => first.confirm(one), () => second.confirm(two));
  assert.deepEqual([winner.status(), loser.status()], [201, 409]);
  assert.equal((await loser.json()).reason, 'out_of_stock');
  const { order } = await winner.json();
  const awarded = await assignments([one.request_id, two.request_id]);
  assert.equal(awarded.length, 1);
  const { buyer: owner, ...allocation } = awarded[0];
  assert.deepEqual(allocation, { order_id: order.id, offer_id: last.offer_id, key_id: key.id });
  const losingBuyer = owner === first.user.id ? second : first;
  assert.equal((await losingBuyer.client.get('/api/orders/' + order.id)).status(), 404);
  const quote = await first.client.get('/api/cart?offers[]=' + last.offer_id);
  assert.equal((await quote.json()).items[0].in_stock, false);
  console.log('Concurrent last-key purchase passed: one paid order, one out-of-stock response, one assignment, receipt owner enforced.');
} finally {
  await Promise.all(clients.map((client) => client.dispose()));
  await db.end();
}
