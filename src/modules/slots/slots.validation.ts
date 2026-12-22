import { z } from 'zod';

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const createSlotSchema = z.object({
  body: z
    .object({
      date: z.string().regex(dateRegex, 'Date must be in YYYY-MM-DD format'),
      startAt: z.string().regex(timeRegex, 'Start time must be in HH:mm format'),
      endAt: z.string().regex(timeRegex, 'End time must be in HH:mm format'),
    })
    .refine((data) => data.endAt > data.startAt, {
      message: 'End time must be after start time',
      path: ['endAt'],
    }),
});

export const createBatchSlotsSchema = z.object({
  body: z
    .object({
      date: z.string().regex(dateRegex, 'Date must be in YYYY-MM-DD format'),
      startAt: z.string().regex(timeRegex, 'Start time must be in HH:mm format'),
      endAt: z.string().regex(timeRegex, 'End time must be in HH:mm format'),
      slotDurationMinutes: z.coerce.number().int().min(0).max(240).optional().default(30),
    })
    .refine((data) => data.endAt > data.startAt, {
      message: 'End time must be after start time',
      path: ['endAt'],
    }),
});

export const updateSlotSchema = z.object({
  params: z.object({
    id: z.string().min(1),
  }),
  body: z
    .object({
      date: z.string().regex(dateRegex, 'Date must be in YYYY-MM-DD format').optional(),
      startAt: z.string().regex(timeRegex, 'Start time must be in HH:mm format').optional(),
      endAt: z.string().regex(timeRegex, 'End time must be in HH:mm format').optional(),
    })
    .refine(
      (data) => {
        if (data.startAt && data.endAt) {
          return data.endAt > data.startAt;
        }
        return true;
      },
      {
        message: 'End time must be after start time',
        path: ['endAt'],
      }
    ),
});
