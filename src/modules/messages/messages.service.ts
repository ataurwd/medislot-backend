import { ObjectId } from 'mongodb';
import { getDB } from '../../config/database';
import { ConversationDocument, MessageDocument } from '../../types/domain.types';
import { AppError } from '../../utils/AppError';
import { assertConversationMember } from '../conversations/conversations.service';

export async function getMessages(conversationId: string, userId: string) {
  await assertConversationMember(conversationId, userId);

  const db = getDB();
  const convObjId = new ObjectId(conversationId);
  const userObjId = new ObjectId(userId);
  const messagesCol = db.collection<MessageDocument>('messages');

  await messagesCol.updateMany(
    { conversationId: convObjId, senderId: { $ne: userObjId }, isRead: false },
    { $set: { isRead: true } }
  );

  return messagesCol.find({ conversationId: convObjId }).sort({ createdAt: 1 }).toArray();
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  text: string
): Promise<MessageDocument> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new AppError('Message text cannot be empty', 400);
  }

  const conversation = await assertConversationMember(conversationId, senderId);
  const db = getDB();
  const now = new Date();

  const messageDoc: MessageDocument = {
    conversationId: conversation._id!,
    senderId: new ObjectId(senderId),
    message: trimmed,
    isRead: false,
    createdAt: now,
  };

  const result = await db.collection<MessageDocument>('messages').insertOne(messageDoc);
  await db
    .collection<ConversationDocument>('conversations')
    .updateOne(
      { _id: conversation._id },
      { $set: { lastMessage: trimmed, updatedAt: now } }
    );

  return { ...messageDoc, _id: result.insertedId };
}
