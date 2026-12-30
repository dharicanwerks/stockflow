import { NextFunction, Request, Response } from 'express';
import { HttpError } from '../errors';

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ error: 'NOT_FOUND', message: `No route for ${req.method} ${req.path}` });
}

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.code, message: err.message, details: err.details });
  }
  // PostgreSQL constraint errors -> friendly 4xx responses
  if (err?.code === '23505') {
    return res.status(409).json({ error: 'DUPLICATE', message: 'A record with this value already exists', details: err.detail });
  }
  if (err?.code === '23503') {
    return res.status(409).json({ error: 'IN_USE', message: 'This record is referenced by other data and cannot be changed or deleted' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'INVALID_JSON', message: 'Request body is not valid JSON' });
  }
  console.error('[error]', err);
  res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Something went wrong' });
}
