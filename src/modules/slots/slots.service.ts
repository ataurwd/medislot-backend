import { Filter, ObjectId } from 'mongodb';
import { getDB } from '../../config/database';
import { DoctorSlotDocument } from '../../types/domain.types';
import { AppError } from '../../utils/AppError';

export async function getDoctorSlots(
  doctorId: string,
  options: { date?: string; status?: 'Available' | 'Booked' | 'all' } = {}
): Promise<DoctorSlotDocument[]> {
  if (!ObjectId.isValid(doctorId)) {
    throw new AppError('Invalid doctor ID', 400);
  }

  const db = getDB();
  const filter: Filter<DoctorSlotDocument> = {
    doctorId: new ObjectId(doctorId),
  };

  if (options.date) {
    filter.date = options.date;
  }

  if (options.status !== 'all') {
    filter.status = options.status || 'Available';
  }

  return db
    .collection<DoctorSlotDocument>('doctor_slots')
    .find(filter)
    .sort({ date: 1, startAt: 1 })
    .toArray();
}

async function assertNoOverlap(
  doctorId: ObjectId,
  date: string,
  startAt: string,
  endAt: string,
  excludeSlotId?: ObjectId
): Promise<void> {
  const db = getDB();
  const query: Filter<DoctorSlotDocument> = {
    doctorId,
    date,
    startAt: { $lt: endAt },
    endAt: { $gt: startAt },
  };

  if (excludeSlotId) {
    query._id = { $ne: excludeSlotId };
  }

  const conflict = await db.collection<DoctorSlotDocument>('doctor_slots').findOne(query);
  if (conflict) {
    throw new AppError('This time slot overlaps with an existing slot', 409);
  }
}

export async function createSlot(
  doctorId: string,
  input: { date: string; startAt: string; endAt: string }
): Promise<DoctorSlotDocument> {
  if (!ObjectId.isValid(doctorId)) {
    throw new AppError('Invalid doctor ID', 400);
  }

  const doctorObjectId = new ObjectId(doctorId);
  await assertNoOverlap(doctorObjectId, input.date, input.startAt, input.endAt);

  const now = new Date();
  const doc: DoctorSlotDocument = {
    doctorId: doctorObjectId,
    date: input.date,
    startAt: input.startAt,
    endAt: input.endAt,
    status: 'Available',
    createdAt: now,
    updatedAt: now,
  };

  const db = getDB();
  const result = await db.collection<DoctorSlotDocument>('doctor_slots').insertOne(doc);
  return { ...doc, _id: result.insertedId };
}

export async function updateSlot(
  slotId: string,
  doctorId: string,
  payload: { date?: string; startAt?: string; endAt?: string }
): Promise<DoctorSlotDocument> {
  if (!ObjectId.isValid(slotId)) {
    throw new AppError('Invalid slot ID', 400);
  }

  const db = getDB();
  const slots = db.collection<DoctorSlotDocument>('doctor_slots');
  const existing = await slots.findOne({ _id: new ObjectId(slotId) });

  if (!existing) {
    throw new AppError('Time slot not found', 404);
  }

  if (existing.doctorId.toString() !== doctorId) {
    throw new AppError('You can only modify your own time slots', 403);
  }

  if (existing.status !== 'Available') {
    throw new AppError('Booked time slots cannot be modified', 409);
  }

  const nextDate = payload.date ?? existing.date;
  const nextStart = payload.startAt ?? existing.startAt;
  const nextEnd = payload.endAt ?? existing.endAt;

  if (nextEnd <= nextStart) {
    throw new AppError('End time must be after start time', 400);
  }

  await assertNoOverlap(existing.doctorId, nextDate, nextStart, nextEnd, existing._id);

  const updated = await slots.findOneAndUpdate(
    { _id: existing._id },
    {
      $set: {
        date: nextDate,
        startAt: nextStart,
        endAt: nextEnd,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new AppError('Time slot not found', 404);
  }

  return updated;
}

export async function deleteSlot(slotId: string, doctorId: string): Promise<void> {
  if (!ObjectId.isValid(slotId)) {
    throw new AppError('Invalid slot ID', 400);
  }

  const db = getDB();
  const slots = db.collection<DoctorSlotDocument>('doctor_slots');
  const existing = await slots.findOne({ _id: new ObjectId(slotId) });

  if (!existing) {
    throw new AppError('Time slot not found', 404);
  }

  if (existing.doctorId.toString() !== doctorId) {
    throw new AppError('You can only delete your own time slots', 403);
  }

  if (existing.status !== 'Available') {
    throw new AppError('Booked time slots cannot be deleted', 409);
  }

  await slots.deleteOne({ _id: existing._id });
}
