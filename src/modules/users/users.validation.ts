import { z } from 'zod';

export const updateProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80).optional(),
    avatar: z.string().trim().url('Avatar must be a valid URL').optional().or(z.literal('')),
  }),
});
