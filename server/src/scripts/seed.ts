import bcrypt from 'bcryptjs';
import { pool, withTransaction } from '../db';

/**
 * Demo data: an office and electronics supplies distributor.
 * History is spread over the last 21 days so the dashboard charts have data.
 * Stock is built only through movements (opening stock, purchases, sales),
 * so products.stock_qty always equals the sum of its stock_movements.
 *
 * Demo logins (shown on the login page of the live demo):
 *   admin@stockflow.demo / Admin@123   (role: admin)
 *   staff@stockflow.demo / Staff@123   (role: staff)
 */

const products = [
  // sku, name, category, unit, cost, sell, opening stock, reorder level
  ['KB-101', 'Wireless Keyboard', 'Computer Accessories', 'pcs', 650, 899, 40, 15],
  ['MS-102', 'Optical Mouse', 'Computer Accessories', 'pcs', 220, 349, 80, 25],
  ['HS-103', 'USB Headset with Mic', 'Computer Accessories', 'pcs', 780, 1099, 25, 10],
  ['WC-104', 'HD Webcam 1080p', 'Computer Accessories', 'pcs', 1450, 1999, 12, 8],
  ['PD-105', 'Mouse Pad XL', 'Computer Accessories', 'pcs', 150, 249, 60, 20],
  ['CB-201', 'USB-C Cable 1m', 'Cables & Chargers', 'pcs', 90, 179, 150, 40],
  ['CB-202', 'HDMI Cable 2m', 'Cables & Chargers', 'pcs', 160, 299, 70, 25],
  ['CH-203', '65W Laptop Charger', 'Cables & Chargers', 'pcs', 1100, 1599, 18, 10],
  ['PB-204', 'Power Bank 10000mAh', 'Cables & Chargers', 'pcs', 750, 1149, 30, 12],
  ['EX-205', '6-Socket Extension Board', 'Cables & Chargers', 'pcs', 380, 599, 35, 15],
  ['PP-301', 'A4 Copier Paper (500 sheets)', 'Stationery', 'ream', 210, 289, 120, 50],
  ['NB-302', 'Spiral Notebook 200 pages', 'Stationery', 'pcs', 45, 75, 300, 100],
  ['PN-303', 'Ball Pen Blue (Box of 10)', 'Stationery', 'box', 60, 99, 90, 40],
  ['ST-304', 'Stapler with Pins', 'Stationery', 'pcs', 95, 160, 45, 20],
  ['FL-305', 'Box File', 'Stationery', 'pcs', 70, 120, 80, 30],
  ['TN-401', 'Laser Toner Cartridge', 'Printer Supplies', 'pcs', 1800, 2499, 10, 6],
  ['IK-402', 'Ink Bottle Set (4 colours)', 'Printer Supplies', 'set', 520, 799, 22, 10],
  ['LB-403', 'Label Sticker Roll', 'Printer Supplies', 'roll', 140, 230, 6, 15],
  ['MN-501', '24" LED Monitor', 'Electronics', 'pcs', 7200, 9499, 8, 5],
  ['RT-502', 'Wi-Fi Router Dual Band', 'Electronics', 'pcs', 1650, 2299, 14, 6],
  ['SP-503', 'Bluetooth Speaker', 'Electronics', 'pcs', 900, 1399, 3, 8],
  ['PD-504', 'Pen Drive 64GB', 'Electronics', 'pcs', 330, 499, 55, 20],
] as const;

const suppliers = [
  ['Sri Murugan Traders', 'orders@srimurugantraders.example', '0452 2345678', 'Madurai'],
  ['TechLink Distributors', 'sales@techlink.example', '044 23456789', 'Chennai'],
  ['Kovai Paper Mart', 'kovaipaper@example.com', '0422 2456789', 'Coimbatore'],
  ['Bharat Electronics Wholesale', 'bew@example.com', '080 41234567', 'Bengaluru'],
  ['PrintPoint Supplies', 'printpoint@example.com', '0431 2765432', 'Tiruchirappalli'],
];

const customers = [
  ['Annai Computer Centre', 'annaicc@example.com', '98400 11223', 'Tenkasi'],
  ['Vel Tech Solutions', 'accounts@veltech.example', '98410 22334', 'Madurai'],
  ['Green Valley School', 'office@greenvalley.example', '94430 33445', 'Tirunelveli'],
  ['Sakthi Xerox & Printing', 'sakthixerox@example.com', '99940 44556', 'Rajapalayam'],
  ['Nexus IT Services', 'purchase@nexusit.example', '90030 55667', 'Chennai'],
  ['Arul Medical Agencies', 'arulmed@example.com', '97890 66778', 'Kovilpatti'],
];

// Simple deterministic random so the demo data is the same on every reset.
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = <T>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
const daysAgo = (d: number, hour = 11) => {
  const t = new Date();
  t.setDate(t.getDate() - d);
  t.setHours(hour, Math.floor(rand() * 60), 0, 0);
  // Never in the future (e.g. today's 4 PM when it is still morning).
  return new Date(Math.min(t.getTime(), Date.now() - 60_000)).toISOString();
};

async function main() {
  await withTransaction(async (c) => {
    await c.query(`TRUNCATE stock_movements, sales_order_items, sales_orders, purchase_order_items,
      purchase_orders, products, customers, suppliers, users RESTART IDENTITY CASCADE`);

    const adminHash = await bcrypt.hash('Admin@123', 10);
    const staffHash = await bcrypt.hash('Staff@123', 10);
    await c.query(`INSERT INTO users (name, email, password_hash, role) VALUES
      ('Demo Admin', 'admin@stockflow.demo', $1, 'admin'),
      ('Demo Staff', 'staff@stockflow.demo', $2, 'staff')`, [adminHash, staffHash]);

    for (const s of suppliers) await c.query('INSERT INTO suppliers (name, email, phone, city) VALUES ($1,$2,$3,$4)', s);
    for (const cu of customers) await c.query('INSERT INTO customers (name, email, phone, city) VALUES ($1,$2,$3,$4)', cu);

    const stock = new Map<number, number>();
    const prices = new Map<number, { cost: number; sell: number }>();
    const move = async (productId: number, change: number, reason: string, at: string, refType?: string, refId?: number, note?: string) => {
      stock.set(productId, (stock.get(productId) || 0) + change);
      await c.query(`INSERT INTO stock_movements (product_id, change, reason, ref_type, ref_id, note, created_by, created_at)
        VALUES ($1,$2,$3,$4,$5,$6,1,$7)`, [productId, change, reason, refType ?? null, refId ?? null, note ?? null, at]);
    };

    for (const [sku, name, category, unit, cost, sell, opening, reorder] of products) {
      const { rows } = await c.query(
        `INSERT INTO products (sku, name, category, unit, cost_price, sell_price, reorder_level, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, [sku, name, category, unit, cost, sell, reorder, daysAgo(21, 9)]);
      prices.set(rows[0].id, { cost, sell });
      await move(rows[0].id, opening, 'adjustment', daysAgo(21, 9), undefined, undefined, 'Opening stock');
    }
    const productIds = [...prices.keys()];

    // Purchase orders: most received, the latest two still pending.
    for (let i = 0; i < 8; i++) {
      const day = 19 - i * 2;
      const pending = i >= 6;
      const lines = [...new Set(Array.from({ length: 2 + Math.floor(rand() * 3) }, () => pick(productIds)))]
        .map((pid) => ({ pid, qty: 10 + Math.floor(rand() * 40), cost: prices.get(pid)!.cost }));
      const total = lines.reduce((s, l) => s + l.qty * l.cost, 0);
      const { rows } = await c.query(
        `INSERT INTO purchase_orders (supplier_id, status, total, created_by, created_at, received_at)
         VALUES ($1,$2,$3,1,$4,$5) RETURNING id`,
        [1 + Math.floor(rand() * suppliers.length), pending ? 'ordered' : 'received', total, daysAgo(day, 10), pending ? null : daysAgo(day - 1, 15)]);
      for (const l of lines) {
        await c.query('INSERT INTO purchase_order_items (po_id, product_id, qty, unit_cost) VALUES ($1,$2,$3,$4)', [rows[0].id, l.pid, l.qty, l.cost]);
        if (!pending) await move(l.pid, l.qty, 'purchase', daysAgo(day - 1, 15), 'purchase_order', rows[0].id);
      }
    }

    // Sales orders: shipped across the last 14 days, a few waiting to ship, one cancelled.
    for (let i = 0; i < 26; i++) {
      const day = Math.max(0, 13 - Math.floor(i / 2));
      const status = i >= 23 ? 'confirmed' : i === 20 ? 'cancelled' : 'shipped';
      const lines = [...new Set(Array.from({ length: 1 + Math.floor(rand() * 3) }, () => pick(productIds)))]
        .map((pid) => ({ pid, qty: 1 + Math.floor(rand() * 6), price: prices.get(pid)!.sell }))
        .filter((l) => status !== 'shipped' || (stock.get(l.pid) || 0) - l.qty >= 0);
      if (!lines.length) continue;
      const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
      const { rows } = await c.query(
        `INSERT INTO sales_orders (customer_id, status, total, created_by, created_at, shipped_at)
         VALUES ($1,$2,$3,2,$4,$5) RETURNING id`,
        [1 + Math.floor(rand() * customers.length), status, total, daysAgo(day, 10), status === 'shipped' ? daysAgo(day, 16) : null]);
      for (const l of lines) {
        await c.query('INSERT INTO sales_order_items (so_id, product_id, qty, unit_price) VALUES ($1,$2,$3,$4)', [rows[0].id, l.pid, l.qty, l.price]);
        if (status === 'shipped') await move(l.pid, -l.qty, 'sale', daysAgo(day, 16), 'sales_order', rows[0].id);
      }
    }

    for (const [pid, qty] of stock) await c.query('UPDATE products SET stock_qty = $1 WHERE id = $2', [qty, pid]);
  });
  console.log('[seed] demo data loaded');
  await pool.end();
}

main().catch((err) => { console.error(err); process.exit(1); });
