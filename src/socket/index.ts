import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { getDB } from '../config/database';
import { env } from '../config/env';
import { assertConversationMember } from '../modules/conversations/conversations.service';
import * as messagesService from '../modules/messages/messages.service';
import { UserDocument } from '../types/user.types';
import { toObjectId } from '../utils/helpers';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../utils/jwt';

type Ack = (res: { ok: boolean; error?: string }) => void;

/** Reads one cookie value from the raw "Cookie" header: "a=1; medislot_token=xyz" */
function getCookie(cookieHeader: string | undefined, name: string): string | undefined {
  const match = cookieHeader
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}

/**
 * Real-time chat with Socket.IO.
 *
 * Flow:
 * 1. Client connects -> we check the JWT (same as the REST API).
 * 2. Client emits "join_conversation" -> we check they belong to it, then join that room.
 * 3. Client emits "send_message" -> we save it and broadcast "new_message" to the room.
 */
export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: { origin: env.CLIENT_URL.split(',').map((o) => o.trim()), credentials: true },
  });

  // Runs once per connection, before "connection" — like an Express middleware
  io.use(async (socket, next) => {
    try {
      const token =
        getCookie(socket.handshake.headers.cookie, AUTH_COOKIE_NAME) || socket.handshake.auth?.token;

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const { userId } = verifyAuthToken(token);
      const user = await getDB().collection<UserDocument>('users').findOne({ _id: toObjectId(userId) });

      if (!user || user.status === 'blocked') {
        return next(new Error('Account unavailable or blocked'));
      }

      socket.data.userId = userId;
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const userId: string = socket.data.userId;

    socket.on('join_conversation', async (conversationId: string, ack?: Ack) => {
      try {
        await assertConversationMember(conversationId, userId);
        await socket.join(conversationId);
        ack?.({ ok: true });
      } catch (err) {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'Forbidden' });
      }
    });

    socket.on('send_message', async (payload: { conversationId: string; message: string }, ack?: Ack) => {
      try {
        const saved = await messagesService.sendMessage(payload.conversationId, userId, payload.message);
        io.to(payload.conversationId).emit('new_message', saved);
        ack?.({ ok: true });
      } catch (err) {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'Failed to send' });
      }
    });
  });

  return io;
}
