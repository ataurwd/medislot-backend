import bcrypt from 'bcrypt';
import { closeDB, connectDB } from '../config/database';
import { DoctorSlotDocument, SpecialtyDocument } from '../types/domain.types';
import { UserDocument } from '../types/user.types';

async function seed(): Promise<void> {
  const db = await connectDB();
  const now = new Date();
  const passwordHash = await bcrypt.hash('MediSlot@123', 10);

  const specialtiesData = [
    { name: 'Cardiology', description: 'Heart and cardiovascular system care' },
    { name: 'Neurology', description: 'Brain, spine, and nervous system care' },
    { name: 'Dermatology', description: 'Skin, hair, and nail treatments' },
    { name: 'General Care', description: 'Primary health consultations and checkups' },
    { name: 'Diagnostics', description: 'Preventive health screenings and evaluations' },
  ];

  const specialtiesCol = db.collection<SpecialtyDocument>('specialties');
  for (const spec of specialtiesData) {
    await specialtiesCol.updateOne(
      { name: spec.name },
      {
        $setOnInsert: {
          name: spec.name,
          description: spec.description,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true }
    );
  }

  const usersCol = db.collection<UserDocument>('users');

  await usersCol.updateOne(
    { email: 'admin@medislot.local' },
    {
      $setOnInsert: {
        name: 'MediSlot Admin',
        email: 'admin@medislot.local',
        passwordHash,
        role: 'admin',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
    },
    { upsert: true }
  );

  await usersCol.updateOne(
    { email: 'patient@medislot.local' },
    {
      $setOnInsert: {
        name: 'Sarah Ahmed',
        email: 'patient@medislot.local',
        passwordHash,
        role: 'patient',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
    },
    { upsert: true }
  );

  const doctors = [
    {
      name: 'Dr. Tariq Rahman',
      email: 'dr.rahman@medislot.local',
      doctorProfile: {
        specialization: 'Cardiology',
        qualification: 'MBBS, MD (Cardiology)',
        experience: 11,
        bio: 'Senior cardiologist specializing in preventive heart care and hypertension management.',
        verificationStatus: 'verified' as const,
      },
    },
    {
      name: 'Dr. Sadia Karim',
      email: 'dr.sadia@medislot.local',
      doctorProfile: {
        specialization: 'Dermatology',
        qualification: 'MBBS, DDV',
        experience: 7,
        bio: 'Clinical dermatologist focused on evidence-based skin and allergy treatments.',
        verificationStatus: 'verified' as const,
      },
    },
  ];

  const slotsCol = db.collection<DoctorSlotDocument>('doctor_slots');
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  for (const doc of doctors) {
    await usersCol.updateOne(
      { email: doc.email },
      {
        $setOnInsert: {
          name: doc.name,
          email: doc.email,
          passwordHash,
          role: 'doctor',
          status: 'active',
          doctorProfile: doc.doctorProfile,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true }
    );

    const savedDoc = await usersCol.findOne({ email: doc.email });
    if (savedDoc?._id) {
      const existingCount = await slotsCol.countDocuments({ doctorId: savedDoc._id });
      if (existingCount === 0) {
        await slotsCol.insertMany([
          {
            doctorId: savedDoc._id,
            date: tomorrow,
            startAt: '09:30',
            endAt: '10:00',
            status: 'Available',
            createdAt: now,
            updatedAt: now,
          },
          {
            doctorId: savedDoc._id,
            date: tomorrow,
            startAt: '11:00',
            endAt: '11:30',
            status: 'Available',
            createdAt: now,
            updatedAt: now,
          },
        ]);
      }
    }
  }

  console.log('MediSlot seed completed successfully.');
  await closeDB();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
