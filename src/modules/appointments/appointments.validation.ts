import { z } from 'zod';

export const createAppointmentSchema = z.object({
  body: z.object({
    doctorId: z.string().min(1, 'Doctor ID is required'),
    slotId: z.string().min(1, 'Time slot ID is required'),
    reason: z.string().trim().max(500, 'Reason must be under 500 characters').optional(),
  }),
});

export const updateAppointmentStatusSchema = z.object({
  params: z.object({
    id: z.string().min(1),
  }),
  body: z.object({
    status: z.enum(['Approved', 'Rejected', 'Completed']),
  }),
});

export const cancelAppointmentSchema = z.object({
  params: z.object({
    id: z.string().min(1),
  }),
});
