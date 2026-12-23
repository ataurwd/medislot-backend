import { ObjectId } from 'mongodb';
import { getDB } from '../../config/database';
import { NotificationDocument, NotificationType } from '../../types/domain.types';
import { AppError } from '../../utils/AppError';
import { buildMeta, getPagination, toObjectId } from '../../utils/helpers';

const notificationsCollection = () => getDB().collection<NotificationDocument>('notifications');

export interface NewNotification {
  userId: ObjectId | string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
}

/**
 * Saves a notification for a user.
 * A failed notification must never break the main action (booking, approving, ...),
 * so errors are logged and swallowed here.
 */
export async function notify(input: NewNotification): Promise<void> {
  try {
    await notificationsCollection().insertOne({
      userId: typeof input.userId === 'string' ? toObjectId(input.userId) : input.userId,
      type: input.type,
      title: input.title,
      message: input.message,
      link: input.link,
      isRead: false,
      createdAt: new Date(),
    });
  } catch (error) {
    console.error('Failed to create notification:', error instanceof Error ? error.message : error);
  }
}

/** The logged-in user's notifications (newest first) plus how many are still unread. */
export async function listMyNotifications(userId: string, options: { page?: unknown; limit?: unknown } = {}) {
  const { page, limit, skip } = getPagination(options.page, options.limit, 10);
  const owner = { userId: toObjectId(userId) };

  const [data, total, unreadCount] = await Promise.all([
    notificationsCollection().find(owner).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    notificationsCollection().countDocuments(owner),
    notificationsCollection().countDocuments({ ...owner, isRead: false }),
  ]);

  return { data, meta: { ...buildMeta(total, page, limit), unreadCount } };
}

/** Marks one notification as read. Users can only touch their own notifications. */
export async function markAsRead(notificationId: string, userId: string): Promise<NotificationDocument> {
  const updated = await notificationsCollection().findOneAndUpdate(
    { _id: toObjectId(notificationId, 'notification ID'), userId: toObjectId(userId) },
    { $set: { isRead: true } },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new AppError('Notification not found', 404);
  }

  return updated;
}

/** Marks every unread notification of the user as read. */
export async function markAllAsRead(userId: string): Promise<number> {
  const result = await notificationsCollection().updateMany(
    { userId: toObjectId(userId), isRead: false },
    { $set: { isRead: true } }
  );
  return result.modifiedCount;
}
