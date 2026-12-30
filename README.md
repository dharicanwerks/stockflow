# StockFlow: Inventory & Order Management

A full-stack web app for a small distributor to manage **products, stock, suppliers, customers, purchase orders and sales orders**, with a live dashboard.

**Stack:** Angular 21 (standalone components, signals) · Node.js · Express 5 · TypeScript · PostgreSQL

> **Live demo:** https://dharicanwerks.github.io/stockflow/ (click **Admin** or **Staff** on the login page)
>
> The API runs on a free Render instance that sleeps when idle, so the **first login can take 30-60 seconds** while it wakes up.

**Hosting:** Angular on GitHub Pages · Express API on Render · PostgreSQL on Neon

---

## Features

| Area | What it does |
|---|---|
| **Dashboard** | Revenue (30 days), stock value, orders to ship, pending purchases, low-stock alerts, a 14-day sales chart (hand-built SVG), top products and recent stock movements |
| **Products** | Search, category and low-stock filters, pagination, add and edit with validation, per-product stock history |
| **Purchase orders** | Create with several lines, then **receive** (adds stock) or cancel |
| **Sales orders** | Create with several lines (warns if stock is short), then **ship** (removes stock) or cancel |
| **Stock history** | A ledger of every stock change (purchase, sale, adjustment) with who made it and when |
| **Suppliers & customers** | Search, add, edit, delete (blocked if they have orders) |
| **Users & roles** | `admin` can do everything; `staff` can't delete records, adjust stock or manage users |

---

## How stock stays correct

Stock is **never edited directly**. It changes only when a purchase order is received, a sales order is shipped, or an admin records an adjustment with a reason. Every change goes through one function, which:

1. updates the quantity with a single atomic SQL statement that succeeds only if the result stays at zero or above:
   ```sql
   UPDATE products SET stock_qty = stock_qty + $change
   WHERE id = $id AND stock_qty + $change >= 0
   ```
   If two orders are shipped at the same moment, PostgreSQL's row lock makes the second one wait, re-check and fail with `409 INSUFFICIENT_STOCK`, so stock can't be oversold or go negative;
2. writes a row to `stock_movements`, so current stock always equals the sum of its history;
3. runs inside the order's transaction, so if any line of an order is short, **nothing** changes.

Orders are locked with `SELECT … FOR UPDATE` and their status is checked first, so an order can't be received or shipped twice.

---

## Security

- Passwords hashed with **bcrypt**; login returns a **JWT** that is sent as a `Bearer` token
- **Role checks** on the server for every protected action (the UI also hides what a role can't do)
- **Joi** validation on every request body and query string, with field-level error messages shown in the forms
- **Rate limiting**: 10 login attempts per 15 minutes, 300 API requests per minute per IP
- `helmet` security headers, CORS limited to the configured front-end address, parameterised SQL everywhere

---

## Project structure

```
server/                 Express API
  db/001_init.sql       Database schema
  src/
    app.ts              Middleware and routes
    db.ts               PostgreSQL pool + transaction helper
    middleware/         Auth (JWT + roles), Joi validation, error handling
    modules/            products, contacts, purchaseOrders, salesOrders, stock, dashboard, auth
    scripts/            migrate.ts, seed.ts (demo data)
client/                 Angular app
  src/app/
    core/               API service, auth service (signals), HTTP interceptor, route guards
    shared/             Dialog, SVG bar chart, pager, status badge, toasts
    features/           dashboard, products, orders (one set of components for both purchase and sales), contacts, stock, users
```

---

## Run locally

**You need** Node.js 20+ and PostgreSQL.

```bash
# API
cd server
cp .env.example .env          # set DATABASE_URL and JWT_SECRET
npm install
npm run db:reset              # create tables + load demo data
npm run dev                   # http://localhost:3000

# Front end (in a second terminal)
cd client
npm install
npm start                     # http://localhost:4200
```

Demo logins: `admin@stockflow.demo` / `Admin@123`, and `staff@stockflow.demo` / `Staff@123`

---

## API overview

| Method | Endpoint | Notes |
|---|---|---|
| POST | `/api/auth/login` | Returns `{ token, user }` |
| GET | `/api/dashboard` | All dashboard figures in one call |
| GET / POST / PUT / DELETE | `/api/products` | `?search=&category=&lowStock=true&page=&pageSize=` |
| GET / POST / PUT / DELETE | `/api/suppliers`, `/api/customers` | |
| GET / POST | `/api/purchase-orders` | `POST /:id/receive`, `POST /:id/cancel` |
| GET / POST | `/api/sales-orders` | `POST /:id/ship`, `POST /:id/cancel` |
| GET | `/api/stock/movements` | `?productId=` |
| POST | `/api/stock/adjust` | Admin only; reason required |
| GET / POST | `/api/users` | Admin only |

Errors always look like `{ "error": "CODE", "message": "Readable message", "details": [...] }`.

---

Built by **Dharic Anwer K S** · [Portfolio](https://dharicanwerks.github.io) · [LinkedIn](https://www.linkedin.com/in/dharicanwerks)
