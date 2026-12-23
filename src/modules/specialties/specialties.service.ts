import { getDB } from '../../config/database';
import { SpecialtyDocument } from '../../types/domain.types';
import { UserDocument } from '../../types/user.types';
import { AppError } from '../../utils/AppError';
import { escapeRegex, toObjectId } from '../../utils/helpers';

const specialtiesCollection = () => getDB().collection<SpecialtyDocument>('specialties');

/** Public list shows only active specialties. Admin can ask for inactive ones too. */
export async function listSpecialties(includeInactive = false): Promise<SpecialtyDocument[]> {
  const filter = includeInactive ? {} : { isActive: true };
  return specialtiesCollection().find(filter).sort({ name: 1 }).toArray();
}

export async function createSpecialty(input: {
  name: string;
  description: string;
  isActive?: boolean;
}): Promise<SpecialtyDocument> {
  // Case-insensitive duplicate check: "Cardiology" and "cardiology" are the same
  const existing = await specialtiesCollection().findOne({
    name: { $regex: `^${escapeRegex(input.name)}$`, $options: 'i' },
  });
  if (existing) {
    throw new AppError('Specialty with this name already exists', 409);
  }

  const now = new Date();
  const specialty: SpecialtyDocument = {
    name: input.name,
    description: input.description,
    isActive: input.isActive ?? true,
    createdAt: now,
    updatedAt: now,
  };

  const result = await specialtiesCollection().insertOne(specialty);
  return { ...specialty, _id: result.insertedId };
}

export async function updateSpecialty(
  id: string,
  payload: { name?: string; description?: string; isActive?: boolean }
): Promise<SpecialtyDocument> {
  const updated = await specialtiesCollection().findOneAndUpdate(
    { _id: toObjectId(id, 'specialty ID') },
    { $set: { ...payload, updatedAt: new Date() } },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new AppError('Specialty not found', 404);
  }

  return updated;
}

/**
 * Delete a specialty.
 * If any doctor still uses it, we only deactivate it (soft delete) so their profile isn't broken.
 */
export async function deleteSpecialty(id: string): Promise<{ softDeleted: boolean }> {
  const existing = await specialtiesCollection().findOne({ _id: toObjectId(id, 'specialty ID') });
  if (!existing) {
    throw new AppError('Specialty not found', 404);
  }

  const usedByDoctor = await getDB().collection<UserDocument>('users').findOne({
    role: 'doctor',
    'doctorProfile.specialization': existing.name,
  });

  if (usedByDoctor) {
    await specialtiesCollection().updateOne(
      { _id: existing._id },
      { $set: { isActive: false, updatedAt: new Date() } }
    );
    return { softDeleted: true };
  }

  await specialtiesCollection().deleteOne({ _id: existing._id });
  return { softDeleted: false };
}
