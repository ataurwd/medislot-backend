import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import * as messagesService from '../messages/messages.service';
import * as conversationsService from './conversations.service';

export const getMyConversations = asyncHandler(async (req: Request, res: Response) => {
  const data = await conversationsService.listMyConversations(req.user!.userId);
  res.status(200).json({ success: true, data });
});

export const getOrCreateByAppointment = asyncHandler(async (req: Request, res: Response) => {
  const data = await conversationsService.getOrCreateConversation(
    String(req.params.appointmentId),
    req.user!.userId
  );
  res.status(200).json({ success: true, data });
});

export const getConversation = asyncHandler(async (req: Request, res: Response) => {
  const data = await conversationsService.assertConversationMember(
    String(req.params.id),
    req.user!.userId
  );
  res.status(200).json({ success: true, data });
});

export const getMessages = asyncHandler(async (req: Request, res: Response) => {
  const data = await messagesService.getMessages(
    String(req.params.id),
    req.user!.userId
  );
  res.status(200).json({ success: true, data });
});

export const sendMessage = asyncHandler(async (req: Request, res: Response) => {
  const data = await messagesService.sendMessage(
    String(req.params.id),
    req.user!.userId,
    req.body.message
  );
  res.status(201).json({ success: true, data });
});
