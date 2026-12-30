import { Router } from 'express';
import Joi from 'joi';
import { pool } from '../db';
import { notFound } from '../errors';
import { validate, idParam } from '../middleware/validate';
import { requireAuth, requireRole } from '../middleware/auth';

const contactSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required(),
  email: Joi.string().email({ tlds: { allow: false } }).allow('', null),
  phone: Joi.string().trim().pattern(/^[0-9+\-\s]{6,20}$/).allow('', null)
    .messages({ 'string.pattern.base': 'Phone can contain only digits, spaces, + and -' }),
  city: Joi.string().trim().max(60).allow('', null),
});

const listQuery = Joi.object({ search: Joi.string().allow('').max(100) });

/** Suppliers and customers have the same shape, so one router factory serves both. */
function contactRouter(table: 'suppliers' | 'customers', label: string) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', validate(listQuery, 'query'), async (req, res) => {
    const { search } = (req as any).valid.query;
    const { rows } = search
      ? await pool.query(`SELECT * FROM ${table} WHERE name ILIKE $1 OR city ILIKE $1 ORDER BY name`, [`%${search}%`])
      : await pool.query(`SELECT * FROM ${table} ORDER BY name`);
    res.json({ data: rows });
  });

  router.post('/', validate(contactSchema), async (req, res) => {
    const c = (req as any).valid.body;
    const { rows } = await pool.query(
      `INSERT INTO ${table} (name, email, phone, city) VALUES ($1, $2, $3, $4) RETURNING *`,
      [c.name, c.email || null, c.phone || null, c.city || null],
    );
    res.status(201).json({ data: rows[0] });
  });

  router.put('/:id', validate(idParam, 'params'), validate(contactSchema), async (req, res) => {
    const c = (req as any).valid.body;
    const { rows } = await pool.query(
      `UPDATE ${table} SET name = $1, email = $2, phone = $3, city = $4 WHERE id = $5 RETURNING *`,
      [c.name, c.email || null, c.phone || null, c.city || null, (req as any).valid.params.id],
    );
    if (!rows[0]) throw notFound(label);
    res.json({ data: rows[0] });
  });

  // Fails with 409 IN_USE if the contact has orders (foreign key), handled by errorHandler.
  router.delete('/:id', requireRole('admin'), validate(idParam, 'params'), async (req, res) => {
    const { rowCount } = await pool.query(`DELETE FROM ${table} WHERE id = $1`, [(req as any).valid.params.id]);
    if (!rowCount) throw notFound(label);
    res.status(204).end();
  });

  return router;
}

export const suppliersRouter = contactRouter('suppliers', 'Supplier');
export const customersRouter = contactRouter('customers', 'Customer');
