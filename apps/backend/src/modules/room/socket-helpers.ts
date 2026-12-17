import { Socket } from 'socket.io';
import { AuthService } from '../auth/auth.service.ts';
import type { JwtPayload } from '../auth/auth.types.ts';

export type AuthedSocket = Socket & { data: { user: JwtPayload } };

export const LOBBY_ROOM = 'lobby';
export const matchRoom = (matchId: number) => `match:${matchId}`;
export const gameRoom = (sessionId: number) => `game:${sessionId}`;
export const USER_ROOM_PREFIX = 'user:';
export const userRoom = (userId: number) => `${USER_ROOM_PREFIX}${userId}`;
/** Spectators of a game session (friends watching). */
export const watchRoom = (sessionId: number) => `watch:${sessionId}`;

/**
 * Verify the handshake token and attach the user to the socket. Runs once
 * per connection as namespace middleware (see GameGateway.afterInit), so
 * every handler can rely on `client.data.user`.
 */
export const authenticateSocket = async (
  client: Socket,
  authService: AuthService,
): Promise<JwtPayload> => {
  const token =
    client.handshake.auth?.token ??
    client.handshake.headers.authorization?.split(' ')[1];
  if (!token) throw new Error('Token not found');
  const payload = await authService.verifyAccessToken(token);
  client.data.user = payload;
  return payload;
};
