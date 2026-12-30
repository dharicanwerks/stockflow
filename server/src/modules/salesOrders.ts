import { Router } from 'express';
import Joi from 'joi';
import { pool, withTransaction } from '../db';
import { notFound } from '../errors';
import { validate, idParam } from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import { applyStockChanges } from './stock';
import { loadOrderProducts, lockOrder, orderListQuery, orderNumber } from './orderHelpers';

export const salesOrdersRouter = Router();
salesOrdersRouter.use(requireAuth);

const withNumber = (o: any) => ({ ...o, number: orderNumber('SO', o.id) });

salesOrdersRouter.get('/', validate(orderListQuery, 'query'), async (req, res) => {
  const { status, page, pageSize } = (req as any).valid.query;
  const params: unknown[] = [];
  let where = '';
  if (status) { params.push(status); where = 'WHERE so.status = $1'; }
  const total = (await pool.query(`SELECT COUNT(*) AS n FROM sales_orders so ${where}`, params)).rows[0].n;
  params.push(pageSize, (page - 1) * pageSize);
  const { rows } = await pool.query(
    `SELECT so.*, c.name AS customer_name,
       (SELECT COUNT(*) FROM sales_order_items i WHERE i.so_id = so.id) AS item_count
     FROM sales_orders so JOIN customers c ON c.id = so.customer_id
     ${where} ORDER BY so.created_at DESC, so.id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  res.json({ data: rows.map(withNumber), page, pageSize, total });
});

async function getSalesOrder(id: number) {
  const { rows } = await pool.query(
    `SELECT so.*, c.name AS customer_name, u.name AS created_by_name
     FROM sales_orders so JOIN customers c ON c.id = so.customer_id LEFT JOIN users u ON u.id = so.created_by
     WHERE so.id = $1`, [id]);
  if (!rows[0]) throw notFound('Sales order');
  const items = await pool.query(
    `SELECT i.*, p.name AS product_name, p.sku, p.stock_qty AS available_qty, (i.qty * i.unit_price) AS line_total
     FROM sales_order_items i JOIN products p ON p.id = i.product_id WHERE i.so_id = $1 ORDER BY i.id`, [id]);
  return { ...withNumber(rows[0]), items: items.rows };
}

salesOrdersRouter.get('/:id', validate(idParam, 'params'), async (req, res) => {
  res.json({ data: await getSalesOrder((req as any).valid.params.id) });
});

const createSchema = Joi.object({
  customerId: Joi.number().integer().positive().required(),
  notes: Joi.string().trim().max(500).allow(''),
  items: Joi.array().min(1).max(50).required().items(Joi.object({
    productId: Joi.number().integer().positive().required(),
    qty: Joi.number().integer().min(1).max(100000).required(),
    unitPrice: Joi.number().min(0).precision(2), // defaults to the product's selling price
  })),
});

salesOrdersRouter.post('/', validate(createSchema), async (req, res) => {
  const body = (req as any).valid.body;
  const id = await withTransaction(async (client) => {
    const products = await loadOrderProducts(client, body.items.map((i: any) => i.productId));
    const lines = body.items.map((i: any) => ({ ...i, unitPrice: i.unitPrice ?? products.get(i.productId).sell_price }));
    const total = lines.reduce((sum: number, l: any) => sum + l.qty * l.unitPrice, 0);
    const { rows } = await client.query(
      'INSERT INTO sales_orders (customer_id, total, notes, created_by) VALUES ($1, $2, $3, $4) RETURNING id',
      [body.customerId, total.toFixed(2), body.notes || null, req.user!.id],
    );
    for (const l of lines) {
      await client.query('INSERT INTO sales_order_items (so_id, product_id, qty, unit_price) VALUES ($1, $2, $3, $4)',
        [rows[0].id, l.productId, l.qty, l.unitPrice]);
    }
    return rows[0].id as number;
  });
  res.status(201).json({ data: await getSalesOrder(id) });
});

// Ship: remove stock for every line. If any product is short, nothing changes (transaction rolls back).
salesOrdersRouter.post('/:id/ship', validate(idParam, 'params'), async (req, res) => {
  const id = (req as any).valid.params.id;
  await withTransaction(async (client) => {
    await lockOrder(client, 'sales_orders', id, 'confirmed');
    const { rows: items } = await client.query('SELECT product_id, qty FROM sales_order_items WHERE so_id = $1', [id]);
    await applyStockChanges(client, items.map((i) => ({
      productId: i.product_id, change: -i.qty, reason: 'sale' as const,
      refType: 'sales_order' as const, refId: id, userId: req.user!.id,
    })));
    await client.query(`UPDATE sales_orders SET status = 'shipped', shipped_at = now() WHERE id = $1`, [id]);
  });
  res.json({ data: await getSalesOrder(id) });
});

salesOrdersRouter.post('/:id/cancel', validate(idParam, 'params'), async (req, res) => {
  const id = (req as any).valid.params.id;
  await withTransaction(async (client) => {
    await lockOrder(client, 'sales_orders', id, 'confirmed');
    await client.query(`UPDATE sales_orders SET status = 'cancelled' WHERE id = $1`, [id]);
  });
  res.json({ data: await getSalesOrder(id) });
});
