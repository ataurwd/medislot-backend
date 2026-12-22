import { ObjectId } from 'mongodb';

export type UserRole = 'patient' | 'doctor' | 'admin';
export type UserStatus = 'active' | 'blocked';

export interface DoctorProfile {
  specialization: string;
  qualification: string;
  experience: number;
  bio: string;
  verificationStatus: 'pending' | 'verified';
}

export interface UserDocument {
  _id?: ObjectId;
  name: string;
  email: string;
  passwordHash?: string;
  googleId?: string;
  role: UserRole;
  status: UserStatus;
  avatar?: string;
  doctorProfile?: DoctorProfile;
  createdAt: Date;
  updatedAt: Date;
}

export interface SafeUser {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  avatar?: string;
  doctorProfile?: DoctorProfile;
  createdAt: Date;
}

export interface AuthTokenPayload {
  userId: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthTokenPayload;
    }
  }
}
