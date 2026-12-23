import { getDB } from '../../config/database';
import { ConversationDocument, MessageDocument } from '../../types/domain.types';
import { AppError } from '../../utils/AppError';
import { toObjectId } from '../../utils/helpers';
import { assertConversationMember } from '../conversations/conversations.service';

const messagesCollection = () => getDB().collection<MessageDocument>('messages');

/**
 * Returns all messages of a conversation (oldest first).
 * Opening the chat also marks the other person's messages as read.
 */
export async function getMessages(conversationId: string, userId: string): Promise<MessageDocument[]> {
  const conversation = await assertConversationMember(conversationId, userId);

  await messagesCollection().updateMany(
    { conversationId: conversation._id, senderId: { $ne: toObjectId(userId) }, isRead: false },
    { $set: { isRead: true } }
  );

  return messagesCollection()
    .find({ conversationId: conversation._id })
    .sort({ createdAt: 1 })
    .toArray();
}

/**
 * Saves a new message and updates the conversation's "lastMessage" preview.
 * Used by both the REST API and Socket.IO.
 */
export async function sendMessage(conversationId: string, senderId: string, text: string): Promise<MessageDocument> {
  const message = text.trim();
  if (!message) {
    throw new AppError('Message text cannot be empty', 400);
  }

  const conversation = await assertConversationMember(conversationId, senderId);
  const now = new Date();

  const doc: MessageDocument = {
    conversationId: conversation._id!,
    senderId: toObjectId(senderId),
    message,
    isRead: false,
    createdAt: now,
  };

  const result = await messagesCollection().insertOne(doc);

  await getDB()
    .collection<ConversationDocument>('conversations')
    .updateOne({ _id: conversation._id }, { $set: { lastMessage: message, updatedAt: now } });

  return { ...doc, _id: result.insertedId };
}
