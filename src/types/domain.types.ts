import { ObjectId } from 'mongodb';

export interface SpecialtyDocument {
  _id?: ObjectId;
  name: string;
  description: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface DoctorSlotDocument {
  _id?: ObjectId;
  doctorId: ObjectId;
  date: string; // YYYY-MM-DD
  startAt: string; // HH:mm
  endAt: string; // HH:mm
  status: 'Available' | 'Booked';
  createdAt: Date;
  updatedAt: Date;
}

export type AppointmentStatus =
  | 'Pending'
  | 'Approved'
  | 'Rejected'
  | 'Completed'
  | 'Cancelled';

export interface AppointmentDocument {
  _id?: ObjectId;
  patientId: ObjectId;
  doctorId: ObjectId;
  slotId: ObjectId;
  date: string;
  startAt: string;
  endAt: string;
  reason?: string;
  status: AppointmentStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface ConversationDocument {
  _id?: ObjectId;
  appointmentId: ObjectId;
  patientId: ObjectId;
  doctorId: ObjectId;
  lastMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageDocument {
  _id?: ObjectId;
  conversationId: ObjectId;
  senderId: ObjectId;
  message: string;
  isRead: boolean;
  createdAt: Date;
}
