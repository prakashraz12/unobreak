import { createHash, timingSafeEqual } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { Env } from '../../config/env.validation.ts';

export const ADMIN_KEY_HEADER = 'x-admin-key';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Backoffice access: a shared secret in the `x-admin-key` header.
 * With no ADMIN_API_KEY configured, the admin API is switched off entirely.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Env, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get('ADMIN_API_KEY', { infer: true });
    if (!expected) {
      throw new ServiceUnavailableException('Admin API is not configured');
    }
    const provided = context
      .switchToHttp()
      .getRequest<Request>()
      .header(ADMIN_KEY_HEADER);
    // Hash both sides so the comparison is constant-time regardless of length.
    if (!provided || !timingSafeEqual(digest(provided), digest(expected))) {
      throw new UnauthorizedException('Invalid admin key');
    }
    return true;
  }
}
