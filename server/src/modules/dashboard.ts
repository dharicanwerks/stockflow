import { Router } from 'express';
import { pool } from '../db';
import { requireAuth } from '../middleware/auth';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get('/', async (_req, res) => {
  const [totals, lowStock, salesByDay, topProducts, recent] = await Promise.all([
    pool.query(`
      SELECT
        (SELECT COUNT(*) FROM products WHERE is_active) AS product_count,
        (SELECT COALESCE(SUM(stock_qty * cost_price), 0) FROM products WHERE is_active) AS stock_value,
        (SELECT COUNT(*) FROM products WHERE is_active AND stock_qty <= reorder_level) AS low_stock_count,
        (SELECT COUNT(*) FROM sales_orders WHERE status = 'confirmed') AS orders_to_ship,
        (SELECT COUNT(*) FROM purchase_orders WHERE status = 'ordered') AS purchases_pending,
        (SELECT COALESCE(SUM(total), 0) FROM sales_orders
           WHERE status = 'shipped' AND shipped_at >= now() - interval '30 days') AS revenue_30d`),
    pool.query(`
      SELECT id, sku, name, stock_qty, reorder_level FROM products
      WHERE is_active AND stock_qty <= reorder_level ORDER BY stock_qty - reorder_level, name LIMIT 8`),
    // One row per day for the last 14 days, including days with no sales.
    pool.query(`
      SELECT to_char(d.day, 'YYYY-MM-DD') AS day, COALESCE(SUM(so.total), 0) AS revenue, COUNT(so.id) AS orders
      FROM generate_series(current_date - 13, current_date, interval '1 day') AS d(day)
      LEFT JOIN sales_orders so ON so.status = 'shipped' AND so.shipped_at::date = d.day::date
      GROUP BY d.day ORDER BY d.day`),
    pool.query(`
      SELECT p.id, p.name, SUM(i.qty) AS qty_sold, SUM(i.qty * i.unit_price) AS revenue
      FROM sales_order_items i
      JOIN sales_orders so ON so.id = i.so_id AND so.status = 'shipped' AND so.shipped_at >= now() - interval '30 days'
      JOIN products p ON p.id = i.product_id
      GROUP BY p.id, p.name ORDER BY revenue DESC LIMIT 5`),
    pool.query(`
      SELECT m.id, m.change, m.reason, m.created_at, p.name AS product_name
      FROM stock_movements m JOIN products p ON p.id = m.product_id
      ORDER BY m.created_at DESC, m.id DESC LIMIT 8`),
  ]);
  res.json({
    data: {
      totals: totals.rows[0],
      lowStock: lowStock.rows,
      salesByDay: salesByDay.rows,
      topProducts: topProducts.rows,
      recentMovements: recent.rows,
    },
  });
});
