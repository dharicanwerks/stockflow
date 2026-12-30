import Joi from 'joi';
import { PoolClient } from 'pg';
import { HttpError } from '../errors';

export const orderListQuery = Joi.object({
  status: Joi.string().allow(''),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
});

export const orderNumber = (prefix: 'PO' | 'SO', id: number) => `${prefix}-${String(id).padStart(5, '0')}`;

/** Loads active products for the order lines; fails if any is missing or listed twice. */
export async function loadOrderProducts(client: PoolClient, productIds: number[]) {
  if (new Set(productIds).size !== productIds.length) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Each product can appear only once in an order');
  }
  const { rows } = await client.query(
    'SELECT id, name, cost_price, sell_price FROM products WHERE id = ANY($1) AND is_active',
    [productIds],
  );
  if (rows.length !== productIds.length) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'One or more products do not exist');
  }
  return new Map(rows.map((r) => [r.id as number, r]));
}

/** Locks the order row and checks it is in the expected status before changing it. */
export async function lockOrder(client: PoolClient, table: 'purchase_orders' | 'sales_orders', id: number, expected: string) {
  const { rows } = await client.query(`SELECT * FROM ${table} WHERE id = $1 FOR UPDATE`, [id]);
  const order = rows[0];
  if (!order) throw new HttpError(404, 'NOT_FOUND', 'Order not found');
  if (order.status !== expected) {
    throw new HttpError(409, 'INVALID_STATUS', `Order is "${order.status}"; this action needs it to be "${expected}"`);
  }
  return order;
}
