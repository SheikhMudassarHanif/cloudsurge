import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuditService } from '../core/audit.service';
import { AuthService, Role } from './auth.service';

export const Public = () => SetMetadata('public', true);
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);
export const COOKIE = 'lab_session';

export const readToken = (cookieHeader = '') =>
  new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`).exec(cookieHeader)?.[1] ?? '';

/** Registered globally, so a new endpoint is closed until someone opens it on purpose. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly auth: AuthService, private readonly audit: AuditService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    // CSRF: another site cannot add a custom header without a CORS preflight, which we never allow
    if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'lab-portal') throw new ForbiddenException('Missing request header');
    const meta = <T>(key: string) => this.reflector.getAllAndOverride<T>(key, [ctx.getHandler(), ctx.getClass()]);
    if (meta<boolean>('public')) return true;

    const user = this.auth.userFor(readToken(req.headers.cookie));
    if (!user) throw new UnauthorizedException('Please sign in');
    req.user = user;

    const roles = meta<Role[]>('roles');
    if (roles && !roles.includes(user.role)) {
      this.audit.log(user, 'ACCESS_DENIED', { method: req.method, path: req.path });
      throw new ForbiddenException('Your role cannot do this');
    }
    return true;
  }
}
