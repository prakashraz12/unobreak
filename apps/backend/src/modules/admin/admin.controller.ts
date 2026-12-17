import {
  BadRequestException,
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator.ts';
import { AdminGuard } from './admin.guard.ts';
import {
  AdminService,
  type BoardScope,
  type UserSort,
} from './admin.service.ts';

const SORTS: UserSort[] = ['newest', 'rating', 'wins', 'active'];
const SCOPES: BoardScope[] = ['rating', 'wins', 'weekly'];

/**
 * Backoffice API. Skips the player JWT guard (@Public) and is protected by
 * the admin key instead.
 */
@Controller('admin')
@Public()
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  /** Lets the backoffice sign-in screen check a key. */
  @Get('session')
  session() {
    return { ok: true };
  }

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('users')
  users(
    @Query('search') search?: string,
    @Query('sort') sort: string = 'newest',
    @Query('page') page?: string,
    @Query('take') take?: string,
  ) {
    if (!SORTS.includes(sort as UserSort)) {
      throw new BadRequestException(`sort must be one of ${SORTS.join(', ')}`);
    }
    return this.admin.listUsers({
      search,
      sort: sort as UserSort,
      page: page ? Number(page) : 0,
      take: take ? Number(take) : undefined,
    });
  }

  @Get('leaderboard')
  leaderboard(@Query('scope') scope: string = 'rating') {
    if (!SCOPES.includes(scope as BoardScope)) {
      throw new BadRequestException(
        `scope must be one of ${SCOPES.join(', ')}`,
      );
    }
    return this.admin.leaderboard(scope as BoardScope);
  }
}
