import { getDB } from '../../config/database';
import { AppointmentDocument, ConversationDocument } from '../../types/domain.types';
import { AppError } from '../../utils/AppError';
import { toObjectId } from '../../utils/helpers';

// One appointment = one conversation between that patient and that doctor.

const conversationsCollection = () => getDB().collection<ConversationDocument>('conversations');

/** Is this user the patient or the doctor of this conversation/appointment? */
function isParticipant(doc: { patientId: unknown; doctorId: unknown }, userId: string): boolean {
  return String(doc.patientId) === userId || String(doc.doctorId) === userId;
}

/** Loads a conversation and throws 403 if the user is not part of it. */
export async function assertConversationMember(conversationId: string, userId: string): Promise<ConversationDocument> {
  const conversation = await conversationsCollection().findOne({
    _id: toObjectId(conversationId, 'conversation ID'),
  });

  if (!conversation) {
    throw new AppError('Conversation not found', 404);
  }
  if (!isParticipant(conversation, userId)) {
    throw new AppError('You do not have access to this conversation', 403);
  }

  return conversation;
}

/** Opens the chat for an appointment. Creates the conversation the first time. */
export async function getOrCreateConversation(appointmentId: string, userId: string): Promise<ConversationDocument> {
  const appointment = await getDB()
    .collection<AppointmentDocument>('appointments')
    .findOne({ _id: toObjectId(appointmentId, 'appointment ID') });

  if (!appointment) {
    throw new AppError('Appointment not found', 404);
  }
  if (!isParticipant(appointment, userId)) {
    throw new AppError('You do not have access to this appointment conversation', 403);
  }

  const existing = await conversationsCollection().findOne({ appointmentId: appointment._id });
  if (existing) {
    return existing;
  }

  const now = new Date();
  const conversation: ConversationDocument = {
    appointmentId: appointment._id!,
    patientId: appointment.patientId,
    doctorId: appointment.doctorId,
    createdAt: now,
    updatedAt: now,
  };

  const result = await conversationsCollection().insertOne(conversation);
  return { ...conversation, _id: result.insertedId };
}

/**
 * All conversations of this user (newest first), with:
 * - the other person's name
 * - the appointment date/time
 * - how many messages from the other person are unread
 */
export async function listMyConversations(userId: string) {
  const me = toObjectId(userId, 'user ID');

  const conversations = await conversationsCollection()
    .aggregate([
      { $match: { $or: [{ patientId: me }, { doctorId: me }] } },
      { $sort: { updatedAt: -1 } },
      { $lookup: { from: 'users', localField: 'patientId', foreignField: '_id', as: 'patient' } },
      { $lookup: { from: 'users', localField: 'doctorId', foreignField: '_id', as: 'doctor' } },
      { $lookup: { from: 'appointments', localField: 'appointmentId', foreignField: '_id', as: 'appointment' } },
      {
        $project: {
          appointmentId: 1,
          patientId: 1,
          doctorId: 1,
          lastMessage: 1,
          createdAt: 1,
          updatedAt: 1,
          patientName: { $first: '$patient.name' },
          doctorName: { $first: '$doctor.name' },
          appointmentDate: { $first: '$appointment.date' },
          appointmentStartAt: { $first: '$appointment.startAt' },
        },
      },
    ])
    .toArray();

  // Add the unread count to each conversation
  const messages = getDB().collection('messages');
  return Promise.all(
    conversations.map(async (conversation) => ({
      ...conversation,
      unreadCount: await messages.countDocuments({
        conversationId: conversation._id,
        senderId: { $ne: me },
        isRead: false,
      }),
    }))
  );
}
