import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config';
import { authRouter, usersRouter } from './modules/auth';
import { productsRouter } from './modules/products';
import { suppliersRouter, customersRouter } from './modules/contacts';
import { purchaseOrdersRouter } from './modules/purchaseOrders';
import { salesOrdersRouter } from './modules/salesOrders';
import { stockRouter } from './modules/stock';
import { dashboardRouter } from './modules/dashboard';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

export const app = express();

app.set('trust proxy', 1); // correct client IPs for rate limiting behind a host's proxy
app.use(helmet());
app.use(cors({ origin: config.corsOrigins }));
app.use(express.json({ limit: '100kb' }));
// General limit: 300 requests per minute per IP.
app.use('/api', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/products', productsRouter);
app.use('/api/suppliers', suppliersRouter);
app.use('/api/customers', customersRouter);
app.use('/api/purchase-orders', purchaseOrdersRouter);
app.use('/api/sales-orders', salesOrdersRouter);
app.use('/api/stock', stockRouter);
app.use('/api/dashboard', dashboardRouter);

app.use(notFoundHandler);
app.use(errorHandler);
