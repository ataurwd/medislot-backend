import { z } from 'zod';

export const createSpecialtySchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Specialty name is required').max(60),
    description: z.string().trim().min(5, 'Description is required').max(300),
    isActive: z.boolean().optional().default(true),
  }),
});

export const updateSpecialtySchema = z.object({
  params: z.object({
    id: z.string().min(1),
  }),
  body: z.object({
    name: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().min(5).max(300).optional(),
    isActive: z.boolean().optional(),
  }),
});
