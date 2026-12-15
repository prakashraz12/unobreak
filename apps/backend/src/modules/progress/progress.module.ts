import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GameSessionModule } from '../game-session/game-session.module.ts';
import { User } from '../user/user.entity.ts';
import { MissionClaim } from './mission-claim.entity.ts';
import { ProgressController } from './progress.controller.ts';
import { ProgressService } from './progress.service.ts';

@Module({
  imports: [TypeOrmModule.forFeature([User, MissionClaim]), GameSessionModule],
  controllers: [ProgressController],
  providers: [ProgressService],
})
export class ProgressModule {}
