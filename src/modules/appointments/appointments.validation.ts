import { z } from 'zod';

export const createAppointmentSchema = z.object({
  body: z.object({
    doctorId: z.string().min(1, 'Doctor ID is required'),
    slotId: z.string().min(1, 'Time slot ID is required'),
    patientName: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    // Digits with an optional leading "+", spaces or dashes allowed, e.g. "+880 1712-345678"
    patientPhone: z
      .string()
      .trim()
      .regex(/^\+?[0-9][0-9\s-]{5,18}[0-9]$/, 'Enter a valid phone number')
      .refine((value) => {
        const digits = value.replace(/\D/g, '').length;
        return digits >= 7 && digits <= 15;
      }, 'Phone number must have 7 to 15 digits'),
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
