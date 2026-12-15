import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WsException,
} from '@nestjs/websockets';
import type { HouseRules } from '@repo/game-engine';
import { MatchService } from '../match/match.service.ts';
import { UserService } from '../user/user.service.ts';
import { type AuthedSocket } from './socket-helpers.ts';
import {
  TournamentService,
  type TournamentView,
} from './tournament.service.ts';

/**
 * Tournament lobby traffic. Shares the namespace (and its auth middleware)
 * with the lobby and game gateways; pushes go out per user through
 * RealtimeService as `tournament:updated` / `tournament:invite`.
 */
@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()) ?? true,
    credentials: true,
  },
})
export class TournamentGateway {
  constructor(
    private readonly tournaments: TournamentService,
    private readonly users: UserService,
    private readonly matchService: MatchService,
  ) {}

  private async me(client: AuthedSocket) {
    const user = await this.users.findById(client.data.user.sub);
    if (!user) throw new WsException('User not found');
    return user;
  }

  /** Open a lobby (or get back the one you're already hosting). */
  @SubscribeMessage('tournament:create')
  async create(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('houseRules') houseRules?: HouseRules,
  ): Promise<TournamentView> {
    const t = this.tournaments.create(
      await this.me(client),
      houseRules ?? null,
    );
    return this.tournaments.view(t);
  }

  /** The tournament you're currently in, if any (reload / reconnect). */
  @SubscribeMessage('tournament:mine')
  mine(@ConnectedSocket() client: AuthedSocket): {
    tournament: TournamentView | null;
  } {
    const t = this.tournaments.currentOf(client.data.user.sub);
    return { tournament: t ? this.tournaments.view(t) : null };
  }

  @SubscribeMessage('tournament:state')
  state(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('tournamentId') id: string,
  ): TournamentView {
    return this.tournaments.view(
      this.tournaments.get(id, client.data.user.sub),
    );
  }

  /** Host invites a friend (by public userId). */
  @SubscribeMessage('tournament:invite')
  async invite(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { tournamentId: string; userId: number },
  ): Promise<{ ok: true }> {
    const target = await this.users.findByUserId(body.userId);
    const me = client.data.user.sub;
    if (!target || !(await this.matchService.areFriends(me, target.id))) {
      throw new WsException('You can only invite friends');
    }
    this.tournaments.invite(body.tournamentId, me, target);
    return { ok: true };
  }

  @SubscribeMessage('tournament:rules')
  rules(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { tournamentId: string; rules: HouseRules },
  ): TournamentView {
    return this.tournaments.view(
      this.tournaments.setRules(
        body.tournamentId,
        client.data.user.sub,
        body.rules,
      ),
    );
  }

  @SubscribeMessage('tournament:join')
  async join(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('tournamentId') id: string,
  ): Promise<TournamentView> {
    const t = this.tournaments.join(id, await this.me(client));
    return this.tournaments.view(t);
  }

  @SubscribeMessage('tournament:decline')
  decline(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('tournamentId') id: string,
  ): { ok: true } {
    this.tournaments.decline(id, client.data.user.sub);
    return { ok: true };
  }

  @SubscribeMessage('tournament:leave')
  leave(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('tournamentId') id: string,
  ): { ok: true } {
    this.tournaments.leave(id, client.data.user.sub);
    return { ok: true };
  }

  @SubscribeMessage('tournament:start')
  async start(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody('tournamentId') id: string,
  ): Promise<TournamentView> {
    const t = await this.tournaments.start(id, client.data.user.sub);
    return this.tournaments.view(t);
  }
}
