import { ObjectId } from 'mongodb';
import { getDB } from '../../config/database';
import { SpecialtyDocument } from '../../types/domain.types';
import { UserDocument } from '../../types/user.types';
import { AppError } from '../../utils/AppError';

export async function listSpecialties(includeInactive = false): Promise<SpecialtyDocument[]> {
  const db = getDB();
  const filter = includeInactive ? {} : { isActive: true };
  return db
    .collection<SpecialtyDocument>('specialties')
    .find(filter)
    .sort({ name: 1 })
    .toArray();
}

export async function createSpecialty(input: {
  name: string;
  description: string;
  isActive?: boolean;
}): Promise<SpecialtyDocument> {
  const db = getDB();
  const collection = db.collection<SpecialtyDocument>('specialties');

  const existing = await collection.findOne({
    name: { $regex: `^${input.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
  });
  if (existing) {
    throw new AppError('Specialty with this name already exists', 409);
  }

  const now = new Date();
  const doc: SpecialtyDocument = {
    name: input.name,
    description: input.description,
    isActive: input.isActive ?? true,
    createdAt: now,
    updatedAt: now,
  };

  const result = await collection.insertOne(doc);
  return { ...doc, _id: result.insertedId };
}

export async function updateSpecialty(
  id: string,
  payload: { name?: string; description?: string; isActive?: boolean }
): Promise<SpecialtyDocument> {
  if (!ObjectId.isValid(id)) {
    throw new AppError('Invalid specialty ID', 400);
  }

  const db = getDB();
  const updated = await db
    .collection<SpecialtyDocument>('specialties')
    .findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { ...payload, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );

  if (!updated) {
    throw new AppError('Specialty not found', 404);
  }

  return updated;
}

export async function deleteSpecialty(id: string): Promise<{ softDeleted: boolean }> {
  if (!ObjectId.isValid(id)) {
    throw new AppError('Invalid specialty ID', 400);
  }

  const db = getDB();
  const specialties = db.collection<SpecialtyDocument>('specialties');
  const existing = await specialties.findOne({ _id: new ObjectId(id) });

  if (!existing) {
    throw new AppError('Specialty not found', 404);
  }

  const referencedByDoctor = await db.collection<UserDocument>('users').findOne({
    role: 'doctor',
    'doctorProfile.specialization': existing.name,
  });

  if (referencedByDoctor) {
    await specialties.updateOne(
      { _id: existing._id },
      { $set: { isActive: false, updatedAt: new Date() } }
    );
    return { softDeleted: true };
  }

  await specialties.deleteOne({ _id: existing._id });
  return { softDeleted: false };
}
