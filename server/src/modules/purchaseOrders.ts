import { Router } from 'express';
import Joi from 'joi';
import { pool, withTransaction } from '../db';
import { notFound } from '../errors';
import { validate, idParam } from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import { applyStockChanges } from './stock';
import { loadOrderProducts, lockOrder, orderListQuery, orderNumber } from './orderHelpers';

export const purchaseOrdersRouter = Router();
purchaseOrdersRouter.use(requireAuth);

const withNumber = (o: any) => ({ ...o, number: orderNumber('PO', o.id) });

purchaseOrdersRouter.get('/', validate(orderListQuery, 'query'), async (req, res) => {
  const { status, page, pageSize } = (req as any).valid.query;
  const params: unknown[] = [];
  let where = '';
  if (status) { params.push(status); where = 'WHERE po.status = $1'; }
  const total = (await pool.query(`SELECT COUNT(*) AS n FROM purchase_orders po ${where}`, params)).rows[0].n;
  params.push(pageSize, (page - 1) * pageSize);
  const { rows } = await pool.query(
    `SELECT po.*, s.name AS supplier_name,
       (SELECT COUNT(*) FROM purchase_order_items i WHERE i.po_id = po.id) AS item_count
     FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id
     ${where} ORDER BY po.created_at DESC, po.id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  res.json({ data: rows.map(withNumber), page, pageSize, total });
});

async function getPurchaseOrder(id: number) {
  const { rows } = await pool.query(
    `SELECT po.*, s.name AS supplier_name, u.name AS created_by_name
     FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id LEFT JOIN users u ON u.id = po.created_by
     WHERE po.id = $1`, [id]);
  if (!rows[0]) throw notFound('Purchase order');
  const items = await pool.query(
    `SELECT i.*, p.name AS product_name, p.sku, (i.qty * i.unit_cost) AS line_total
     FROM purchase_order_items i JOIN products p ON p.id = i.product_id WHERE i.po_id = $1 ORDER BY i.id`, [id]);
  return { ...withNumber(rows[0]), items: items.rows };
}

purchaseOrdersRouter.get('/:id', validate(idParam, 'params'), async (req, res) => {
  res.json({ data: await getPurchaseOrder((req as any).valid.params.id) });
});

const createSchema = Joi.object({
  supplierId: Joi.number().integer().positive().required(),
  notes: Joi.string().trim().max(500).allow(''),
  items: Joi.array().min(1).max(50).required().items(Joi.object({
    productId: Joi.number().integer().positive().required(),
    qty: Joi.number().integer().min(1).max(100000).required(),
    unitCost: Joi.number().min(0).precision(2), // defaults to the product's cost price
  })),
});

purchaseOrdersRouter.post('/', validate(createSchema), async (req, res) => {
  const body = (req as any).valid.body;
  const id = await withTransaction(async (client) => {
    const products = await loadOrderProducts(client, body.items.map((i: any) => i.productId));
    const lines = body.items.map((i: any) => ({ ...i, unitCost: i.unitCost ?? products.get(i.productId).cost_price }));
    const total = lines.reduce((sum: number, l: any) => sum + l.qty * l.unitCost, 0);
    const { rows } = await client.query(
      'INSERT INTO purchase_orders (supplier_id, total, notes, created_by) VALUES ($1, $2, $3, $4) RETURNING id',
      [body.supplierId, total.toFixed(2), body.notes || null, req.user!.id],
    );
    for (const l of lines) {
      await client.query('INSERT INTO purchase_order_items (po_id, product_id, qty, unit_cost) VALUES ($1, $2, $3, $4)',
        [rows[0].id, l.productId, l.qty, l.unitCost]);
    }
    return rows[0].id as number;
  });
  res.status(201).json({ data: await getPurchaseOrder(id) });
});

// Goods arrived: add every line's quantity to stock, once.
purchaseOrdersRouter.post('/:id/receive', validate(idParam, 'params'), async (req, res) => {
  const id = (req as any).valid.params.id;
  await withTransaction(async (client) => {
    await lockOrder(client, 'purchase_orders', id, 'ordered');
    const { rows: items } = await client.query('SELECT product_id, qty FROM purchase_order_items WHERE po_id = $1', [id]);
    await applyStockChanges(client, items.map((i) => ({
      productId: i.product_id, change: i.qty, reason: 'purchase' as const,
      refType: 'purchase_order' as const, refId: id, userId: req.user!.id,
    })));
    await client.query(`UPDATE purchase_orders SET status = 'received', received_at = now() WHERE id = $1`, [id]);
  });
  res.json({ data: await getPurchaseOrder(id) });
});

purchaseOrdersRouter.post('/:id/cancel', validate(idParam, 'params'), async (req, res) => {
  const id = (req as any).valid.params.id;
  await withTransaction(async (client) => {
    await lockOrder(client, 'purchase_orders', id, 'ordered');
    await client.query(`UPDATE purchase_orders SET status = 'cancelled' WHERE id = $1`, [id]);
  });
  res.json({ data: await getPurchaseOrder(id) });
});
