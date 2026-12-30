import { Router } from 'express';
import Joi from 'joi';
import { pool } from '../db';
import { notFound } from '../errors';
import { validate, idParam } from '../middleware/validate';
import { requireAuth, requireRole } from '../middleware/auth';

export const productsRouter = Router();
productsRouter.use(requireAuth);

const listQuery = Joi.object({
  search: Joi.string().allow('').max(100),
  category: Joi.string().allow('').max(60),
  lowStock: Joi.boolean(),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
});

productsRouter.get('/', validate(listQuery, 'query'), async (req, res) => {
  const { search, category, lowStock, page, pageSize } = (req as any).valid.query;
  const where: string[] = ['is_active'];
  const params: unknown[] = [];
  if (search) {
    params.push(`%${search}%`);
    where.push(`(name ILIKE $${params.length} OR sku ILIKE $${params.length})`);
  }
  if (category) {
    params.push(category);
    where.push(`category = $${params.length}`);
  }
  if (lowStock) where.push('stock_qty <= reorder_level');

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const total = (await pool.query(`SELECT COUNT(*) AS n FROM products ${whereSql}`, params)).rows[0].n;
  params.push(pageSize, (page - 1) * pageSize);
  const { rows } = await pool.query(
    `SELECT *, (stock_qty <= reorder_level) AS low_stock FROM products ${whereSql}
     ORDER BY name LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  res.json({ data: rows, page, pageSize, total });
});

productsRouter.get('/categories', async (_req, res) => {
  const { rows } = await pool.query('SELECT DISTINCT category FROM products WHERE is_active ORDER BY category');
  res.json({ data: rows.map((r) => r.category) });
});

productsRouter.get('/:id', validate(idParam, 'params'), async (req, res) => {
  const { rows } = await pool.query('SELECT *, (stock_qty <= reorder_level) AS low_stock FROM products WHERE id = $1', [(req as any).valid.params.id]);
  if (!rows[0]) throw notFound('Product');
  res.json({ data: rows[0] });
});

const productSchema = Joi.object({
  sku: Joi.string().trim().uppercase().pattern(/^[A-Z0-9-]{2,30}$/).required()
    .messages({ 'string.pattern.base': 'SKU can contain only letters, numbers and dashes (2-30 characters)' }),
  name: Joi.string().trim().min(2).max(120).required(),
  category: Joi.string().trim().min(2).max(60).required(),
  unit: Joi.string().trim().max(20).default('pcs'),
  costPrice: Joi.number().min(0).precision(2).required(),
  sellPrice: Joi.number().min(0).precision(2).required(),
  reorderLevel: Joi.number().integer().min(0).default(10),
});

// Stock quantity is NOT editable here: it only changes through orders or adjustments,
// so every change is recorded in stock_movements.
productsRouter.post('/', validate(productSchema), async (req, res) => {
  const p = (req as any).valid.body;
  const { rows } = await pool.query(
    `INSERT INTO products (sku, name, category, unit, cost_price, sell_price, reorder_level)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [p.sku, p.name, p.category, p.unit, p.costPrice, p.sellPrice, p.reorderLevel],
  );
  res.status(201).json({ data: rows[0] });
});

productsRouter.put('/:id', validate(idParam, 'params'), validate(productSchema), async (req, res) => {
  const p = (req as any).valid.body;
  const { rows } = await pool.query(
    `UPDATE products SET sku = $1, name = $2, category = $3, unit = $4, cost_price = $5, sell_price = $6,
       reorder_level = $7, updated_at = now()
     WHERE id = $8 AND is_active RETURNING *`,
    [p.sku, p.name, p.category, p.unit, p.costPrice, p.sellPrice, p.reorderLevel, (req as any).valid.params.id],
  );
  if (!rows[0]) throw notFound('Product');
  res.json({ data: rows[0] });
});

// Soft delete: products stay in old orders and history.
productsRouter.delete('/:id', requireRole('admin'), validate(idParam, 'params'), async (req, res) => {
  const { rowCount } = await pool.query('UPDATE products SET is_active = false, updated_at = now() WHERE id = $1 AND is_active', [(req as any).valid.params.id]);
  if (!rowCount) throw notFound('Product');
  res.status(204).end();
});
