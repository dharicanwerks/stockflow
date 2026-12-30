import { NextFunction, Request, Response } from 'express';
import Joi from 'joi';
import { HttpError } from '../errors';

type Part = 'body' | 'query' | 'params';

/** Validates and cleans req[part] with a Joi schema. Validated values go to req.valid[part]. */
export const validate = (schema: Joi.ObjectSchema, part: Part = 'body') =>
  (req: Request, _res: Response, next: NextFunction) => {
    const { value, error } = schema.validate(req[part], { abortEarly: false, stripUnknown: true, convert: true });
    if (error) {
      const details = error.details.map((d) => ({ field: d.path.join('.'), message: d.message.replace(/"/g, '') }));
      return next(new HttpError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields', details));
    }
    (req as any).valid = { ...(req as any).valid, [part]: value };
    next();
  };

export const idParam = Joi.object({ id: Joi.number().integer().positive().required() });
