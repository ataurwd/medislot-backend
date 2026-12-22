import dns from 'dns';
import { Db, MongoClient } from 'mongodb';
import { env } from './env';

dns.setServers(['8.8.8.8', '1.1.1.1']);

let client: MongoClient | null = null;
let db: Db | null = null;

/**
 * Establishes a singleton MongoDB connection and ensures required indexes exist.
 */
export async function connectDB(): Promise<Db> {
  if (db) {
    return db;
  }

  client = new MongoClient(env.MONGO_URI);
  await client.connect();
  db = client.db(env.DB_NAME);

  await ensureIndexes(db);
  return db;
}

/**
 * Returns the active MongoDB database instance.
 */
export function getDB(): Db {
  if (!db) {
    throw new Error('Database not initialized. Call connectDB() first.');
  }
  return db;
}

/**
 * Closes the MongoDB client connection gracefully.
 */
export async function closeDB(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
    db = null;
  }
}

/**
 * Creates unique and query indexes required across MediSlot collections.
 */
export async function ensureIndexes(database: Db): Promise<void> {
  await Promise.all([
    database.collection('users').createIndex({ email: 1 }, { unique: true }),
    database.collection('users').createIndex({ googleId: 1 }, { unique: true, sparse: true }),
    database.collection('users').createIndex({ role: 1, status: 1 }),

    database.collection('specialties').createIndex({ name: 1 }, { unique: true }),

    database.collection('doctor_slots').createIndex({ doctorId: 1, startAt: 1 }),
    database.collection('doctor_slots').createIndex({ doctorId: 1, status: 1 }),

    database.collection('appointments').createIndex({ patientId: 1, createdAt: -1 }),
    database.collection('appointments').createIndex({ doctorId: 1, createdAt: -1 }),
    database.collection('appointments').createIndex({ slotId: 1 }),

    database.collection('conversations').createIndex({ appointmentId: 1 }, { unique: true }),
    database.collection('conversations').createIndex({ patientId: 1, updatedAt: -1 }),
    database.collection('conversations').createIndex({ doctorId: 1, updatedAt: -1 }),

    database.collection('messages').createIndex({ conversationId: 1, createdAt: 1 }),
  ]);
}
