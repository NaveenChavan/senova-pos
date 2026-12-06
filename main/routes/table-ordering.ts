import { createHash, randomBytes } from 'node:crypto';
import { Router } from 'express';
import expressRateLimit from 'express-rate-limit';
import QRCode from 'qrcode';
import { getDatabase } from '../db';
import { asyncHandler } from '../middleware/async-handler';
import { isAllowedPrivateIp } from '../middleware/security';
import { getLocalIP, getServerPort } from '../server-state';
import { requirePermission } from '../services/authorization';
import { getTenantCurrency } from '../services/refund';
import {
  findTableOrderLink,
  MAX_TABLE_ORDER_QUANTITY,
  tableOrderMenu,
  type TableOrderItem,
} from '../services/table-ordering';
import { tableOrderPage } from '../views/table-ordering';
import { appendOrderItems, createOrder, getStoredOrderReplay, tableOrderReceipt } from './orders';

export const tableOrderAdminRoutes = Router({ mergeParams: true });
export const tableOrderGuestRoutes = Router();

tableOrderAdminRoutes.use(requirePermission('tables.manage'), (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

tableOrderAdminRoutes.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDatabase();
    const link = db
      .prepare('SELECT token FROM table_order_links WHERE table_id = ?')
      .get(req.params.id) as { token: string } | undefined;
    if (!link || !findTableOrderLink(db, link.token)) return res.json({ link: null });

    const url = `http://${getLocalIP()}:${getServerPort()}/api/table-order/${link.token}`;
    const qr_data_url = await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', width: 480 });
    return res.json({ link: { url, qr_data_url } });
  }),
);

tableOrderAdminRoutes.post('/', requirePermission('orders.create'), (req, res) => {
  const db = getDatabase();
  const actor = (req as typeof req & { user: { userId: string } }).user.userId;
  const table = db
    .prepare('SELECT id FROM tables WHERE id = ? AND is_active = 1')
    .get(req.params.id);
  if (!table) return res.status(404).json({ error: 'Active table not found' });

  const existing = db
    .prepare('SELECT token FROM table_order_links WHERE table_id = ?')
    .get(req.params.id) as { token: string } | undefined;
  if (!existing || !findTableOrderLink(db, existing.token)) {
    db.prepare(`
      INSERT INTO table_order_links (table_id, token, issued_by) VALUES (?, ?, ?)
      ON CONFLICT (table_id) DO UPDATE SET token = excluded.token, issued_by = excluded.issued_by
    `).run(req.params.id, randomBytes(16).toString('hex'), actor);
  }
  return res.sendStatus(204);
});

tableOrderAdminRoutes.delete('/', (req, res) => {
  const { id } = req.params as { id: string };
  getDatabase().prepare('DELETE FROM table_order_links WHERE table_id = ?').run(id);
  return res.sendStatus(204);
});

tableOrderGuestRoutes.use((req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  if (!isAllowedPrivateIp(req.socket.remoteAddress || '')) {
    return res
      .status(404)
      .json({ error: 'Table ordering is available on the restaurant network.' });
  }
  next();
});

tableOrderGuestRoutes.use(expressRateLimit({ windowMs: 60_000, limit: 60 }));

tableOrderGuestRoutes.get('/:token', (req, res) => {
  const link = findTableOrderLink(getDatabase(), req.params.token);
  return res
    .status(link ? 200 : 404)
    .type('html')
    .send(tableOrderPage);
});

tableOrderGuestRoutes.get('/:token/menu', (req, res) => {
  const db = getDatabase();
  const link = findTableOrderLink(db, req.params.token);
  if (!link) return res.status(404).json({ error: 'This table code is unavailable.' });
  return res.json({
    table: link.number,
    currency: getTenantCurrency(db),
    menu: tableOrderMenu(db),
  });
});

tableOrderGuestRoutes.post(
  '/:token/orders',
  expressRateLimit({ windowMs: 60_000, limit: 12 }),
  asyncHandler(async (req, res) => {
    const origin = req.get('Origin');
    if (origin && origin !== `${req.protocol}://${req.get('Host')}`) {
      return res.status(403).json({ error: 'Open the table link before placing an order.' });
    }
    if (!req.is('application/json')) {
      return res.status(415).json({ error: 'Send orders as JSON.' });
    }
    const db = getDatabase();
    const token = String(req.params.token);
    const link = findTableOrderLink(db, token);
    if (!link) return res.status(404).json({ error: 'This table code is unavailable.' });

    const requestId = req.get('Idempotency-Key') || '';
    const requested: unknown = req.body?.items;
    if (
      !/^[a-f0-9]{32}$/.test(requestId) ||
      !Array.isArray(requested) ||
      requested.length === 0 ||
      requested.length > MAX_TABLE_ORDER_QUANTITY
    ) {
      return res.status(400).json({ error: 'Choose between 1 and 20 items.' });
    }
    const items: TableOrderItem[] = [];
    for (const row of requested) {
      if (
        !row ||
        typeof row.product_id !== 'string' ||
        row.product_id.length > 128 ||
        (row.variant_id != null &&
          (typeof row.variant_id !== 'string' || row.variant_id.length > 128)) ||
        !Number.isInteger(row.quantity) ||
        row.quantity < 1 ||
        row.quantity > MAX_TABLE_ORDER_QUANTITY
      ) {
        return res.status(400).json({ error: 'An item or quantity is invalid.' });
      }
      items.push({
        product_id: row.product_id,
        variant_id: row.variant_id ?? null,
        quantity: row.quantity,
      });
    }
    if (items.reduce((sum, item) => sum + item.quantity, 0) > MAX_TABLE_ORDER_QUANTITY) {
      return res.status(400).json({ error: 'Choose up to 20 items per order.' });
    }

    const key =
      'table-qr:' +
      createHash('sha256')
        .update(token + ':' + requestId)
        .digest('hex');
    const hash = createHash('sha256').update(JSON.stringify(items)).digest('hex');
    try {
      const replay = getStoredOrderReplay(db, link.issued_by, key, hash) as {
        order: { order_number: string };
      } | null;
      if (replay) return res.json(tableOrderReceipt(replay.order));
    } catch (error) {
      if ((error as { statusCode?: number }).statusCode === 409) {
        return res
          .status(409)
          .json({ error: 'This request has already been used for a different order.' });
      }
      throw error;
    }

    const openOrders = db
      .prepare(`
      SELECT o.id, o.type, o.release_status, o.dispatch_policy,
        EXISTS (SELECT 1 FROM bills b WHERE b.order_id = o.id) AS has_bill
      FROM orders o
      WHERE o.table_id = ? AND o.status NOT IN ('completed', 'cancelled')
      LIMIT 2
    `)
      .all(link.table_id) as Array<{
      id: number;
      type: string;
      release_status: string;
      dispatch_policy: string;
      has_bill: number;
    }>;
    const open = openOrders[0];
    if (
      !['available', 'occupied'].includes(link.status) ||
      openOrders.length > 1 ||
      (open &&
        (open.type !== 'dine_in' ||
          open.release_status !== 'released' ||
          open.dispatch_policy !== 'immediate' ||
          open.has_bill))
    ) {
      return res
        .status(409)
        .json({ error: 'This table cannot accept orders right now. Please ask a staff member.' });
    }

    const itemKey = (item: Pick<TableOrderItem, 'product_id' | 'variant_id'>) =>
      JSON.stringify([item.product_id, item.variant_id]);
    const available = new Set(tableOrderMenu(db).map(itemKey));
    if (items.some((item) => !available.has(itemKey(item)))) {
      return res
        .status(400)
        .json({ error: 'An item is no longer on the menu. Refresh the page and try again.' });
    }

    const submission = { tableId: link.table_id, actorId: link.issued_by, key, hash, items };
    if (open) return appendOrderItems(req, res, String(open.id), submission);
    return createOrder(req, res, submission);
  }),
);
