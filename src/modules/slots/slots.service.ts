import { Filter, ObjectId } from 'mongodb';
import { getDB } from '../../config/database';
import { DoctorSlotDocument } from '../../types/domain.types';
import { AppError } from '../../utils/AppError';
import { toObjectId } from '../../utils/helpers';

const slotsCollection = () => getDB().collection<DoctorSlotDocument>('doctor_slots');

// Times are stored as "HH:mm" strings, e.g. "09:30".
// "HH:mm" strings sort correctly as text ("09:30" < "10:00"), so we can compare them directly.

/** "09:30" -> 570 (minutes since midnight) */
function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** 570 -> "09:30" */
function fromMinutes(total: number): string {
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
}

/** Builds a new "Available" slot document. */
function newSlot(doctorId: ObjectId, date: string, startAt: string, endAt: string): DoctorSlotDocument {
  const now = new Date();
  return { doctorId, date, startAt, endAt, status: 'Available', createdAt: now, updatedAt: now };
}

/**
 * Throws if the doctor already has a slot that overlaps [startAt, endAt) on this date.
 * Two ranges overlap when: existing.start < new.end AND existing.end > new.start
 */
async function assertNoOverlap(
  doctorId: ObjectId,
  date: string,
  startAt: string,
  endAt: string,
  ignoreSlotId?: ObjectId
): Promise<void> {
  const query: Filter<DoctorSlotDocument> = {
    doctorId,
    date,
    startAt: { $lt: endAt },
    endAt: { $gt: startAt },
  };

  // When editing a slot, don't compare it with itself
  if (ignoreSlotId) {
    query._id = { $ne: ignoreSlotId };
  }

  const conflict = await slotsCollection().findOne(query);
  if (conflict) {
    throw new AppError('This time slot overlaps with an existing slot', 409);
  }
}

/** Finds a slot and checks it belongs to this doctor and is not booked yet. */
async function findEditableSlot(slotId: string, doctorId: string): Promise<DoctorSlotDocument> {
  const slot = await slotsCollection().findOne({ _id: toObjectId(slotId, 'slot ID') });

  if (!slot) {
    throw new AppError('Time slot not found', 404);
  }
  if (slot.doctorId.toString() !== doctorId) {
    throw new AppError('You can only change your own time slots', 403);
  }
  if (slot.status !== 'Available') {
    throw new AppError('Booked time slots cannot be changed', 409);
  }

  return slot;
}

/**
 * Lists a doctor's slots, sorted by date and time.
 * status: 'Available' (default), 'Booked', or 'all'
 */
export async function getDoctorSlots(
  doctorId: string,
  options: { date?: string; status?: 'Available' | 'Booked' | 'all' } = {}
): Promise<DoctorSlotDocument[]> {
  const filter: Filter<DoctorSlotDocument> = { doctorId: toObjectId(doctorId, 'doctor ID') };

  if (options.date) {
    filter.date = options.date;
  }
  if (options.status !== 'all') {
    filter.status = options.status || 'Available';
  }

  return slotsCollection().find(filter).sort({ date: 1, startAt: 1 }).toArray();
}

/** Creates one slot. */
export async function createSlot(
  doctorId: string,
  input: { date: string; startAt: string; endAt: string }
): Promise<DoctorSlotDocument> {
  const doctorObjectId = toObjectId(doctorId, 'doctor ID');
  await assertNoOverlap(doctorObjectId, input.date, input.startAt, input.endAt);

  const slot = newSlot(doctorObjectId, input.date, input.startAt, input.endAt);
  const result = await slotsCollection().insertOne(slot);
  return { ...slot, _id: result.insertedId };
}

/**
 * Doctor publishes a sitting window, e.g. 09:00–11:00 with 30-minute slots.
 * We split it into: 09:00–09:30, 09:30–10:00, 10:00–10:30, 10:30–11:00.
 * If duration is 0 (or longer than the window), we create one single slot.
 */
export async function createBatchSlots(
  doctorId: string,
  input: { date: string; startAt: string; endAt: string; slotDurationMinutes?: number }
): Promise<DoctorSlotDocument[]> {
  const doctorObjectId = toObjectId(doctorId, 'doctor ID');
  await assertNoOverlap(doctorObjectId, input.date, input.startAt, input.endAt);

  const start = toMinutes(input.startAt);
  const end = toMinutes(input.endAt);
  const duration = input.slotDurationMinutes || 0;

  const slots: DoctorSlotDocument[] = [];

  if (duration <= 0 || end - start <= duration) {
    slots.push(newSlot(doctorObjectId, input.date, input.startAt, input.endAt));
  } else {
    for (let time = start; time + duration <= end; time += duration) {
      slots.push(newSlot(doctorObjectId, input.date, fromMinutes(time), fromMinutes(time + duration)));
    }
  }

  const result = await slotsCollection().insertMany(slots);
  return slots.map((slot, index) => ({ ...slot, _id: result.insertedIds[index] }));
}

/** Changes the date/time of an unbooked slot. */
export async function updateSlot(
  slotId: string,
  doctorId: string,
  payload: { date?: string; startAt?: string; endAt?: string }
): Promise<DoctorSlotDocument> {
  const existing = await findEditableSlot(slotId, doctorId);

  // Use the new value if sent, otherwise keep the old one
  const date = payload.date ?? existing.date;
  const startAt = payload.startAt ?? existing.startAt;
  const endAt = payload.endAt ?? existing.endAt;

  if (endAt <= startAt) {
    throw new AppError('End time must be after start time', 400);
  }

  await assertNoOverlap(existing.doctorId, date, startAt, endAt, existing._id);

  const updated = await slotsCollection().findOneAndUpdate(
    { _id: existing._id },
    { $set: { date, startAt, endAt, updatedAt: new Date() } },
    { returnDocument: 'after' }
  );

  return updated!;
}

/** Deletes an unbooked slot. */
export async function deleteSlot(slotId: string, doctorId: string): Promise<void> {
  const existing = await findEditableSlot(slotId, doctorId);
  await slotsCollection().deleteOne({ _id: existing._id });
}
