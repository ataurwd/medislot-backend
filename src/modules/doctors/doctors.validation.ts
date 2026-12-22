import { z } from 'zod';

export const createDoctorSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(6).max(100),
    doctorProfile: z.object({
      specialization: z.string().trim().min(2).max(60),
      qualification: z.string().trim().min(2).max(120),
      experience: z.coerce.number().int().min(0).max(70),
      bio: z.string().trim().min(10).max(1000),
      verificationStatus: z.enum(['pending', 'verified']).optional().default('verified'),
    }),
  }),
});

export const updateDoctorSchema = z.object({
  params: z.object({
    id: z.string().min(1),
  }),
  body: z.object({
    name: z.string().trim().min(2).max(80).optional(),
    avatar: z.string().trim().url('Avatar must be a valid URL').optional().or(z.literal('')),
    doctorProfile: z
      .object({
        specialization: z.string().trim().min(2).max(60).optional(),
        qualification: z.string().trim().min(2).max(120).optional(),
        experience: z.coerce.number().int().min(0).max(70).optional(),
        bio: z.string().trim().min(10).max(1000).optional(),
        verificationStatus: z.enum(['pending', 'verified']).optional(),
      })
      .optional(),
  }),
});
