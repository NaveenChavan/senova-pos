import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';

const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'senova-table-order-'));
const Module = require('node:module');
const originalLoad = Module._load;
Module._load = function (request: string) {
  if (request === 'electron') {
    return { app: { isPackaged: true, getPath: () => testDir, getVersion: () => 'test' } };
  }
  return originalLoad.apply(this, arguments);
};

const {
  initTestDb,
  seedOwnerUser,
  seedTable,
  seedCategory,
  seedProduct,
  startServer,
  closeDatabase,
} = require('./helpers/test-setup');
const { requireAuth } = require('../main/server');
const { tableOrderGuestRoutes } = require('../main/routes/table-ordering');
const { tableRoutes } = require('../main/routes/tables');
const { kdsRoutes } = require('../main/routes/kds');
const { billRoutes } = require('../main/routes/bills');
const { databaseRoutes } = require('../main/routes/database');

async function main() {
  const db = initTestDb();
  const { authHeader, userId } = seedOwnerUser(db);
  seedTable(db, 'table-qr', 17);
  db.prepare('UPDATE tables SET number = ? WHERE id = ?').run('Patio 17', 'table-qr');
  seedTable(db, 'table-other', 18);
  seedCategory(db, 'category-qr', 'Beverages');
  seedProduct(db, 'tea-qr', 'category-qr', 'Tea', 5);
  seedProduct(db, 'hidden-qr', 'category-qr', 'Hidden', 100);
  db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run('hidden-qr');
  db.prepare("UPDATE settings SET value = 'true' WHERE key = 'kds_enabled'").run();

  const app = express();
  app.use(express.json());
  app.use('/api/table-order', tableOrderGuestRoutes);
  app.use(requireAuth);
  app.use('/api/tables', tableRoutes);
  app.use('/api/kds', kdsRoutes);
  app.use('/api/bills', billRoutes);
  app.use('/api/db', databaseRoutes);
  const { baseUrl, server } = await startServer(app);

  try {
    const admin = '/api/tables/table-qr/ordering-qr';
    const get = (pathname: string, headers?: Record<string, string>) =>
      fetch(baseUrl + pathname, { headers });
    const changeLink = (method: string, headers?: Record<string, string>) =>
      fetch(baseUrl + admin, { method, headers });

    assert.equal((await changeLink('POST')).status, 401);
    assert.deepEqual(await (await get(admin, authHeader)).json(), { link: null });
    assert.equal((await changeLink('POST', authHeader)).status, 204);
    const { link } = await (await get(admin, authHeader)).json();
    assert.match(link.qr_data_url, /^data:image\/png;base64,/);
    assert.equal((await changeLink('POST', authHeader)).status, 204);
    assert.equal((await (await get(admin, authHeader)).json()).link.url, link.url);
    const exported = await (await get('/api/db/export', authHeader)).json();
    assert.ok(exported.redacted_fields.includes('table:table_order_links'));
    assert.equal('table_order_links' in exported.data, false);

    const guestPath = new URL(link.url).pathname;
    const page = await get(guestPath);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /Order at your table/);
    assert.doesNotThrow(() => new Function(html.split('<script>')[1].split('</script>')[0]));
    const menu = await (await get(guestPath + '/menu')).json();
    assert.equal(menu.table, 'Patio 17');
    assert.deepEqual(
      menu.menu.map((item: { name: string }) => item.name),
      ['Tea'],
    );

    const submit = (key: string, productId: string) =>
      fetch(baseUrl + guestPath + '/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key.repeat(32) },
        body: JSON.stringify({
          table_id: 'table-other',
          items: [{ product_id: productId, quantity: 1, price_override: { price: 0 } }],
        }),
      });

    assert.equal((await submit('a', 'hidden-qr')).status, 400);
    const first = await submit('b', 'tea-qr');
    assert.equal(first.status, 201);
    const receipt = await first.json();
    assert.deepEqual(Object.keys(receipt), ['order_number']);
    assert.deepEqual(await (await submit('b', 'tea-qr')).json(), receipt);
    assert.equal((await submit('b', 'hidden-qr')).status, 409);
    assert.deepEqual(await (await submit('c', 'tea-qr')).json(), receipt);
    assert.deepEqual(await (await submit('c', 'tea-qr')).json(), receipt);

    const order = db.prepare('SELECT * FROM orders').get();
    assert.equal(order.table_id, 'table-qr');
    assert.equal(order.subtotal, 10);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM orders').get().count, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM order_items').get().count, 2);
    assert.equal(
      db
        .prepare("SELECT actor_user_id FROM order_audit_log WHERE action = 'table_qr_order_placed'")
        .get().actor_user_id,
      userId,
    );
    const table = await (await get('/api/tables/table-qr', authHeader)).json();
    assert.equal(table.table.activeOrder.order_number, receipt.order_number);
    assert.equal(table.table.activeOrder.total, 10);

    const kds = await get('/api/kds/orders', authHeader);
    assert.equal(kds.status, 200);
    const kitchen = (await kds.json()).orders.find(
      (entry: { id: number }) => entry.id === order.id,
    );
    assert.equal(kitchen.table.name, 'Patio 17');
    assert.equal(kitchen.items.length, 2);

    const billResponse = await fetch(baseUrl + '/api/bills/generate', {
      method: 'POST',
      headers: { ...authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_id: order.id }),
    });
    assert.equal(billResponse.ok, true);
    assert.equal((await billResponse.json()).bill.total, 10);
    assert.equal((await submit('d', 'tea-qr')).status, 409);

    db.prepare("UPDATE tables SET status = 'cleaning' WHERE id = ?").run('table-qr');
    assert.equal((await submit('e', 'tea-qr')).status, 409);
    assert.equal((await changeLink('DELETE', authHeader)).status, 204);
    assert.equal((await get(guestPath + '/menu')).status, 404);
    assert.equal((await submit('f', 'tea-qr')).status, 404);
    console.log('Table QR ordering, cashier check, kitchen routing, replay and revocation passed.');
  } finally {
    await new Promise<void>((resolve) => server.close(resolve));
    closeDatabase();
    fs.rmSync(testDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
