/**
 * Custom error with an HTTP status code.
 * Throw it anywhere: `throw new AppError('Not found', 404)`
 * The global errorHandler turns it into a JSON response.
 */
export class AppError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
  }
}
