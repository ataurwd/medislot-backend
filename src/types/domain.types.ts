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
  /** Contact details the patient entered for this booking. */
  patientName?: string;
  patientPhone?: string;
  reason?: string;
  status: AppointmentStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type NotificationType =
  | 'appointment_requested'
  | 'appointment_status'
  | 'appointment_cancelled'
  | 'doctor_verification'
  | 'account';

export interface NotificationDocument {
  _id?: ObjectId;
  userId: ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  isRead: boolean;
  createdAt: Date;
}
