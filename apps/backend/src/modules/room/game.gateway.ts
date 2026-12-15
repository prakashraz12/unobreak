import {
  ConnectedSocket,
  MessageBody,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { Server } from 'socket.io';
import type { GameAction } from '@repo/game-engine';
import { AuthService } from '../auth/auth.service.ts';
import { GameSession } from '../game-session/game-session.entity.ts';
import { GameSessionService } from '../game-session/game-session.service.ts';
import { GameRuntimeService } from './game-runtime.service.ts';
import { MatchService } from '../match/match.service.ts';
import { UserService } from '../user/user.service.ts';
import {
  authenticateSocket,
  gameRoom,
  watchRoom,
  type AuthedSocket,
} from './socket-helpers.ts';

/**
 * Live game traffic: per-player views, actions, restarts, and leaves.
 * Bots, broadcasting, and turn timers live in GameRuntimeService; presence
 * and match tickets live in LobbyGateway.
 */
@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()) ?? true,
    credentials: true,
  },
})
export class GameGateway implements OnGatewayInit {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly authService: AuthService,
    private readonly sessionService: GameSessionService,
    private readonly gameRuntime: GameRuntimeService,
    private readonly matchService: MatchService,
    private readonly userService: UserService,
  ) {}

  afterInit(server: Server) {
    // Both gateways share the namespace — the runtime emits through this ref.
    this.gameRuntime.server = server;
    // Authenticate once, before the connection is accepted. Previously each
    // gateway verified the JWT in its own async handleConnection: twice the
    // work, handlers could run before `data.user` was set, and whichever
    // gateway joined the user room first made the other misread presence.
    server.use((socket, next) => {
      authenticateSocket(socket, this.authService).then(
        () => next(),
        () => next(new Error('Unauthorized')),
      );
    });
  }

  private async requireSessionPlayer(
    client: AuthedSocket,
    sessionId: number,
  ): Promise<GameSession> {
    const session = await this.sessionService.findById(sessionId);
    if (
      !session ||
      !this.sessionService.isPlayer(session, client.data.user.sub)
    ) {
      throw new WsException(`Game session ${sessionId} not found`);
    }
    return session;
  }

  /** Subscribe to a session and get your current view back. */
  @SubscribeMessage('game:state')
  async gameState(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('sessionId') sessionId: number,
  ) {
    const session = await this.requireSessionPlayer(client, sessionId);
    await client.join(gameRoom(sessionId));
    this.gameRuntime.ensureRunning(session);
    return this.gameRuntime.payloadFor(session, client.data.user.sub);
  }

  /** Take your seat back from the bot after an idle takeover. */
  @SubscribeMessage('game:resume')
  async gameResume(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('sessionId') sessionId: number,
  ) {
    await this.requireSessionPlayer(client, sessionId);
    await this.gameRuntime.resumeControl(
      sessionId,
      String(client.data.user.sub),
    );
    return { ok: true };
  }

  @SubscribeMessage('game:chat')
  async gameChat(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('sessionId') sessionId: number,
    @MessageBody('text') text: unknown,
  ) {
    if (typeof text !== 'string' || !text.trim() || text.length > 40) {
      // Quick-chat lines and emoji reactions are both short strings.
      throw new WsException('Invalid chat message');
    }
    await this.requireSessionPlayer(client, sessionId);
    client.to(gameRoom(sessionId)).emit('game:chat', {
      playerId: String(client.data.user.sub),
      text: text.trim(),
    });
    return { ok: true };
  }

  @SubscribeMessage('game:action')
  async gameAction(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('sessionId') sessionId: number,
    @MessageBody('action') action: GameAction,
  ) {
    // A client may only ever act as itself — never for another seat or a bot.
    if (action.playerId !== String(client.data.user.sub)) {
      throw new WsException('You can only act as yourself');
    }
    // Serialized per session: a racing action loads the state this one saved.
    const result = await this.gameRuntime.processAction(sessionId, action, {
      userPk: client.data.user.sub,
    });
    if (!result.ok) return result;
    void this.gameRuntime.runBots(sessionId);
    return result;
  }

  @SubscribeMessage('game:restart')
  async gameRestart(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('sessionId') sessionId: number,
  ) {
    const fresh = await this.gameRuntime.restart(
      sessionId,
      client.data.user.sub,
    );
    await client.join(gameRoom(sessionId));
    return this.gameRuntime.payloadFor(fresh, client.data.user.sub);
  }

  /** Vote for a rematch; the game restarts once every human has voted. */
  @SubscribeMessage('game:rematch')
  async gameRematch(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('sessionId') sessionId: number,
  ): Promise<{ ok: true; restarted: boolean }> {
    const restarted = await this.gameRuntime.voteRematch(
      sessionId,
      client.data.user.sub,
    );
    return { ok: true, restarted };
  }

  /**
   * Find a friend's live game to watch. Only friends may look — the
   * session id of a stranger's game is not handed out.
   */
  @SubscribeMessage('game:find-live')
  async findLive(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('userId') userId: number,
  ): Promise<{ sessionId: number | null }> {
    const friend = await this.userService.findByUserId(userId);
    if (
      !friend ||
      !(await this.matchService.areFriends(client.data.user.sub, friend.id))
    ) {
      throw new WsException('You can only watch friends');
    }
    return { sessionId: await this.sessionService.findLiveSessionIdOf(userId) };
  }

  /** Spectate a session where a friend is playing. */
  @SubscribeMessage('game:watch')
  async watch(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('sessionId') sessionId: number,
  ) {
    const session = await this.sessionService.findById(sessionId);
    if (!session) throw new WsException(`Game session ${sessionId} not found`);
    const me = client.data.user.sub;
    let allowed = this.sessionService.isPlayer(session, me);
    for (const p of session.players) {
      if (allowed) break;
      allowed = await this.matchService.areFriends(me, p.user.id);
    }
    if (!allowed) throw new WsException('You can only watch friends');
    await client.join(watchRoom(sessionId));
    this.gameRuntime.ensureRunning(session);
    return this.gameRuntime.spectatorPayload(session);
  }

  @SubscribeMessage('game:unwatch')
  async unwatch(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('sessionId') sessionId: number,
  ): Promise<{ ok: true }> {
    await client.leave(watchRoom(sessionId));
    return { ok: true };
  }

  @SubscribeMessage('game:leave')
  async gameLeave(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('sessionId') sessionId: number,
  ): Promise<{ ok: true }> {
    await client.leave(gameRoom(sessionId));
    await this.gameRuntime.leave(sessionId, client.data.user.sub);
    return { ok: true };
  }
}
