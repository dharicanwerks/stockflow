import { Router } from 'express';
import Joi from 'joi';
import { PoolClient } from 'pg';
import { pool, withTransaction } from '../db';
import { HttpError } from '../errors';
import { validate } from '../middleware/validate';
import { requireAuth, requireRole } from '../middleware/auth';

export interface StockChange {
  productId: number;
  change: number; // positive = stock in, negative = stock out
  reason: 'purchase' | 'sale' | 'adjustment';
  refType?: 'purchase_order' | 'sales_order';
  refId?: number;
  note?: string;
  userId: number;
}

/**
 * Applies stock changes inside the caller's transaction.
 *
 * The UPDATE only succeeds when the new quantity stays >= 0. It is a single
 * atomic statement, so two orders shipped at the same moment can never
 * oversell: the second one waits for the first one's row lock, re-checks,
 * and fails with 409 INSUFFICIENT_STOCK if there isn't enough left.
 * Rows are updated in product-id order so concurrent transactions lock rows in
 * the same order and can't deadlock.
 */
export async function applyStockChanges(client: PoolClient, changes: StockChange[]): Promise<void> {
  const sorted = [...changes].sort((a, b) => a.productId - b.productId);
  for (const c of sorted) {
    const { rowCount } = await client.query(
      `UPDATE products SET stock_qty = stock_qty + $1, updated_at = now()
       WHERE id = $2 AND stock_qty + $1 >= 0`,
      [c.change, c.productId],
    );
    if (!rowCount) {
      const { rows } = await client.query('SELECT name, stock_qty FROM products WHERE id = $1', [c.productId]);
      const p = rows[0];
      throw new HttpError(409, 'INSUFFICIENT_STOCK',
        p ? `Not enough stock for "${p.name}": ${p.stock_qty} available, ${-c.change} needed` : 'Product not found',
        { productId: c.productId, available: p?.stock_qty ?? 0, requested: -c.change });
    }
    await client.query(
      `INSERT INTO stock_movements (product_id, change, reason, ref_type, ref_id, note, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [c.productId, c.change, c.reason, c.refType ?? null, c.refId ?? null, c.note ?? null, c.userId],
    );
  }
}

export const stockRouter = Router();
stockRouter.use(requireAuth);

const movementsQuery = Joi.object({
  productId: Joi.number().integer().positive(),
  limit: Joi.number().integer().min(1).max(200).default(50),
});

stockRouter.get('/movements', validate(movementsQuery, 'query'), async (req, res) => {
  const { productId, limit } = (req as any).valid.query;
  const params: unknown[] = [];
  let where = '';
  if (productId) { params.push(productId); where = 'WHERE m.product_id = $1'; }
  params.push(limit);
  const { rows } = await pool.query(
    `SELECT m.*, p.name AS product_name, p.sku, u.name AS created_by_name
     FROM stock_movements m
     JOIN products p ON p.id = m.product_id
     LEFT JOIN users u ON u.id = m.created_by
     ${where} ORDER BY m.created_at DESC, m.id DESC LIMIT $${params.length}`,
    params,
  );
  res.json({ data: rows });
});

const adjustSchema = Joi.object({
  productId: Joi.number().integer().positive().required(),
  change: Joi.number().integer().invalid(0).min(-100000).max(100000).required()
    .messages({ 'any.invalid': 'Change cannot be 0' }),
  note: Joi.string().trim().min(3).max(200).required(),
});

// Manual correction (damaged goods, stock count). Admin only; the note is mandatory.
stockRouter.post('/adjust', requireRole('admin'), validate(adjustSchema), async (req, res) => {
  const { productId, change, note } = (req as any).valid.body;
  await withTransaction((client) =>
    applyStockChanges(client, [{ productId, change, reason: 'adjustment', note, userId: req.user!.id }]),
  );
  const { rows } = await pool.query('SELECT * FROM products WHERE id = $1', [productId]);
  res.json({ data: rows[0] });
});
