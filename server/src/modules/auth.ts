import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import Joi from 'joi';
import rateLimit from 'express-rate-limit';
import { pool } from '../db';
import { config } from '../config';
import { HttpError } from '../errors';
import { validate } from '../middleware/validate';
import { requireAuth, requireRole, AuthUser } from '../middleware/auth';

export const authRouter = Router();

// Slow down password guessing: 10 login attempts per 15 minutes per IP.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'TOO_MANY_ATTEMPTS', message: 'Too many login attempts. Try again in a few minutes.' },
});

const loginSchema = Joi.object({
  email: Joi.string().email({ tlds: { allow: false } }).required(),
  password: Joi.string().required(),
});

authRouter.post('/login', loginLimiter, validate(loginSchema), async (req, res) => {
  const { email, password } = (req as any).valid.body;
  const { rows } = await pool.query('SELECT id, name, email, role, password_hash FROM users WHERE lower(email) = lower($1)', [email]);
  const row = rows[0];
  // Same message for unknown email and wrong password, so emails can't be discovered.
  if (!row || !(await bcrypt.compare(password, row.password_hash))) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  }
  const user: AuthUser = { id: row.id, name: row.name, email: row.email, role: row.role };
  const token = jwt.sign(user, config.jwtSecret, { expiresIn: config.jwtExpiresIn } as SignOptions);
  res.json({ token, user });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// ---- Users (admin only) ----
export const usersRouter = Router();
usersRouter.use(requireAuth, requireRole('admin'));

usersRouter.get('/', async (_req, res) => {
  const { rows } = await pool.query('SELECT id, name, email, role, created_at FROM users ORDER BY id');
  res.json({ data: rows });
});

const userSchema = Joi.object({
  name: Joi.string().trim().min(2).max(80).required(),
  email: Joi.string().email({ tlds: { allow: false } }).required(),
  password: Joi.string().min(8).max(72).required(),
  role: Joi.string().valid('admin', 'staff').required(),
});

usersRouter.post('/', validate(userSchema), async (req, res) => {
  const { name, email, password, role } = (req as any).valid.body;
  const hash = await bcrypt.hash(password, 10);
  const { rows } = await pool.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1, lower($2), $3, $4) RETURNING id, name, email, role, created_at',
    [name, email, hash, role],
  );
  res.status(201).json({ data: rows[0] });
});
