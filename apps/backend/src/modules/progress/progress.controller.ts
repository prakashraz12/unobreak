import {
  BadRequestException,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.ts';
import type { JwtPayload } from '../auth/auth.types.ts';
import { ProgressService } from './progress.service.ts';

@Controller('progress')
export class ProgressController {
  constructor(private readonly progress: ProgressService) {}

  @Get('me/stats')
  myStats(@CurrentUser() user: JwtPayload) {
    return this.progress.statsFor(user.userId);
  }

  @Get('users/:userId/stats')
  userStats(@Param('userId', ParseIntPipe) userId: number) {
    return this.progress.statsFor(userId);
  }

  @Get('leaderboard')
  leaderboard(@Query('scope') scope = 'rating') {
    if (scope !== 'rating' && scope !== 'weekly') {
      throw new BadRequestException('scope must be rating or weekly');
    }
    return this.progress.leaderboard(scope);
  }

  @Get('missions')
  missions(@CurrentUser() user: JwtPayload) {
    return this.progress.missions(user.userId);
  }

  @Post('missions/:id/claim')
  claim(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.progress.claim(user.userId, id);
  }
}
