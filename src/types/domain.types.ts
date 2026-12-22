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
