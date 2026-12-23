import { ObjectId } from 'mongodb';
import { AppError } from './AppError';

/**
 * Converts a string id (from URL / body) into a MongoDB ObjectId.
 * Throws a 400 error if the id is not a valid ObjectId.
 *
 * Example: toObjectId(req.params.id, 'doctor') -> ObjectId("...")
 */
export function toObjectId(id: string, label = 'ID'): ObjectId {
  if (!ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label}`, 400);
  }
  return new ObjectId(id);
}

/**
 * Reads page & limit from the query and returns the values MongoDB needs.
 * - page is at least 1
 * - limit is between 1 and 50
 */
export function getPagination(page: unknown, limit: unknown, defaultLimit = 10) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || defaultLimit));
  const skip = (safePage - 1) * safeLimit;
  return { page: safePage, limit: safeLimit, skip };
}

/**
 * Builds the "meta" object we send with every paginated list.
 */
export function buildMeta(total: number, page: number, limit: number) {
  return {
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

/**
 * Escapes special regex characters so user search text is matched literally.
 * Example: "c++" -> "c\+\+"
 */
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
