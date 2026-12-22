import { z } from 'zod';

export const sendMessageSchema = z.object({
  params: z.object({
    id: z.string().min(1),
  }),
  body: z.object({
    message: z.string().trim().min(1, 'Message cannot be empty').max(2000),
  }),
});
