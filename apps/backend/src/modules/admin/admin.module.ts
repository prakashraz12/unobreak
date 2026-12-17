import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../user/user.entity.ts';
import { AdminController } from './admin.controller.ts';
import { AdminGuard } from './admin.guard.ts';
import { AdminService } from './admin.service.ts';

@Module({
  imports: [TypeOrmModule.forFeature([User])],
  controllers: [AdminController],
  providers: [AdminService, AdminGuard],
})
export class AdminModule {}
