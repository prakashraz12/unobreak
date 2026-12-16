import { Module, type DynamicModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import { validateEnv, type Env } from './config/env.validation.js';
import { UserModule } from './modules/user/user.module.js';
import { AuthModule } from './modules/auth/auth.module.ts';
import { MatchModule } from './modules/match/match.module.ts';
import { GameSessionModule } from './modules/game-session/game-session.module.ts';
import { FriendModule } from './modules/friend/friend.module.ts';
import { RoomModule } from './modules/room/room.module.ts';
import { UploadModule } from './modules/upload/upload.module.ts';
import { ProgressModule } from './modules/progress/progress.module.ts';
import { HealthController } from './health.controller.ts';
import {
  CHAT_BINDINGS,
  ChatController,
  type ChatBindings,
} from './modules/chat/chat.controller.js';

type DatabaseOverrides = Pick<
  Extract<TypeOrmModuleOptions, { type?: 'postgres' }>,
  'driver' | 'migrations' | 'migrationsRun' | 'retryAttempts'
>;

@Module({})
export class BackendModule {
  static register(
    database: DatabaseOverrides = {},
    chat?: ChatBindings,
  ): DynamicModule {
    return {
      module: BackendModule,
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          cache: true,
          validate: validateEnv,
        }),
        TypeOrmModule.forRootAsync({
          inject: [ConfigService],
          useFactory: (config: ConfigService<Env, true>) => ({
            type: 'postgres',
            url: config.get('DATABASE_URL'),
            ssl: config.get('DATABASE_SSL')
              ? { rejectUnauthorized: true }
              : false,
            extra: { max: config.get('DATABASE_POOL_SIZE') },
            autoLoadEntities: true,
            synchronize: false,
            migrationsRun: config.get('NODE_ENV') === 'production',
            migrations: ['dist/database/migrations/*.js'],
            logging: config.get('DATABASE_LOGGING'),
            ...database,
          }),
        }),
        AuthModule,
        UserModule,
        MatchModule,
        GameSessionModule,
        FriendModule,
        RoomModule,
        UploadModule,
        ProgressModule,
      ],
      controllers: chat
        ? [HealthController, ChatController]
        : [HealthController],
      providers: chat ? [{ provide: CHAT_BINDINGS, useValue: chat }] : [],
    };
  }
}
