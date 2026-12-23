import { NextFunction, Request, Response } from 'express';
import { AnyZodObject } from 'zod';

/**
 * Checks req.body / req.query / req.params against a Zod schema.
 * - Valid   -> replaces them with the cleaned values (trimmed, lowercased, etc.) and continues.
 * - Invalid -> passes the ZodError to errorHandler, which sends a 400 response.
 */
export function validateRequest(schema: AnyZodObject) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      });

      if (parsed.body !== undefined) req.body = parsed.body;
      if (parsed.query !== undefined) req.query = parsed.query;
      if (parsed.params !== undefined) req.params = parsed.params;

      next();
    } catch (error) {
      next(error);
    }
  };
}
