import { Server as HttpServer } from 'http';
import { ObjectId } from 'mongodb';
import { Server as SocketIOServer } from 'socket.io';
import { getDB } from '../config/database';
import { env } from '../config/env';
import { assertConversationMember } from '../modules/conversations/conversations.service';
import * as messagesService from '../modules/messages/messages.service';
import { UserDocument } from '../types/user.types';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../utils/jwt';

function parseCookieHeader(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const [key, ...rest] = pair.trim().split('=');
    if (key === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return undefined;
}

/**
 * Initializes Socket.IO with JWT cookie authentication and appointment-scoped rooms.
 */
export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const cookieToken = parseCookieHeader(
        socket.handshake.headers.cookie,
        AUTH_COOKIE_NAME
      );
      const authToken = socket.handshake.auth?.token as string | undefined;
      const token = cookieToken || authToken;

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = verifyAuthToken(token);
      if (!ObjectId.isValid(decoded.userId)) {
        return next(new Error('Invalid user identity'));
      }

      const db = getDB();
      const user = await db
        .collection<UserDocument>('users')
        .findOne({ _id: new ObjectId(decoded.userId) });

      if (!user || user.status === 'blocked') {
        return next(new Error('Account unavailable or blocked'));
      }

      socket.data.userId = user._id!.toString();
      socket.data.role = user.role;
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string;

    socket.on('join_conversation', async (conversationId: string, ack?: (res: { ok: boolean; error?: string }) => void) => {
      try {
        await assertConversationMember(conversationId, userId);
        await socket.join(conversationId);
        ack?.({ ok: true });
      } catch (err) {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'Forbidden' });
      }
    });

    socket.on(
      'send_message',
      async (
        payload: { conversationId: string; message: string },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          const saved = await messagesService.sendMessage(
            payload.conversationId,
            userId,
            payload.message
          );
          io.to(payload.conversationId).emit('new_message', saved);
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : 'Failed to send' });
        }
      }
    );
  });

  return io;
}
