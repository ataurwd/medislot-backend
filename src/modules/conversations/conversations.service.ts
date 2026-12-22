import { ObjectId } from 'mongodb';
import { getDB } from '../../config/database';
import {
  AppointmentDocument,
  ConversationDocument,
  MessageDocument,
} from '../../types/domain.types';
import { AppError } from '../../utils/AppError';

export async function assertConversationMember(
  conversationId: string,
  userId: string
): Promise<ConversationDocument> {
  if (!ObjectId.isValid(conversationId)) {
    throw new AppError('Invalid conversation ID', 400);
  }

  const db = getDB();
  const conversation = await db
    .collection<ConversationDocument>('conversations')
    .findOne({ _id: new ObjectId(conversationId) });

  if (!conversation) {
    throw new AppError('Conversation not found', 404);
  }

  const isMember =
    conversation.patientId.toString() === userId ||
    conversation.doctorId.toString() === userId;

  if (!isMember) {
    throw new AppError('You do not have access to this conversation', 403);
  }

  return conversation;
}

export async function getOrCreateConversation(appointmentId: string, userId: string) {
  if (!ObjectId.isValid(appointmentId)) {
    throw new AppError('Invalid appointment ID', 400);
  }

  const db = getDB();
  const appointment = await db
    .collection<AppointmentDocument>('appointments')
    .findOne({ _id: new ObjectId(appointmentId) });

  if (!appointment) {
    throw new AppError('Appointment not found', 404);
  }

  const isParticipant =
    appointment.patientId.toString() === userId ||
    appointment.doctorId.toString() === userId;

  if (!isParticipant) {
    throw new AppError('You do not have access to this appointment conversation', 403);
  }

  const conversations = db.collection<ConversationDocument>('conversations');
  const existing = await conversations.findOne({ appointmentId: appointment._id });
  if (existing) {
    return existing;
  }

  const now = new Date();
  const newDoc: ConversationDocument = {
    appointmentId: appointment._id!,
    patientId: appointment.patientId,
    doctorId: appointment.doctorId,
    createdAt: now,
    updatedAt: now,
  };

  const result = await conversations.insertOne(newDoc);
  return { ...newDoc, _id: result.insertedId };
}

export async function listMyConversations(userId: string) {
  const db = getDB();
  const userObjId = new ObjectId(userId);

  const conversations = await db
    .collection<ConversationDocument>('conversations')
    .aggregate([
      {
        $match: {
          $or: [{ patientId: userObjId }, { doctorId: userObjId }],
        },
      },
      { $sort: { updatedAt: -1 } },
      {
        $lookup: {
          from: 'users',
          localField: 'patientId',
          foreignField: '_id',
          as: 'patient',
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: 'doctorId',
          foreignField: '_id',
          as: 'doctor',
        },
      },
      {
        $lookup: {
          from: 'appointments',
          localField: 'appointmentId',
          foreignField: '_id',
          as: 'appointment',
        },
      },
      {
        $project: {
          _id: 1,
          appointmentId: 1,
          patientId: 1,
          doctorId: 1,
          lastMessage: 1,
          updatedAt: 1,
          createdAt: 1,
          patientName: { $arrayElemAt: ['$patient.name', 0] },
          doctorName: { $arrayElemAt: ['$doctor.name', 0] },
          appointmentDate: { $arrayElemAt: ['$appointment.date', 0] },
          appointmentStartAt: { $arrayElemAt: ['$appointment.startAt', 0] },
        },
      },
    ])
    .toArray();

  const messagesCol = db.collection<MessageDocument>('messages');
  const enriched = await Promise.all(
    conversations.map(async (conv) => {
      const unreadCount = await messagesCol.countDocuments({
        conversationId: conv._id,
        senderId: { $ne: userObjId },
        isRead: false,
      });
      return { ...conv, unreadCount };
    })
  );

  return enriched;
}
