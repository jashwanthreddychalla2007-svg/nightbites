import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import type { RoleCode } from '@nightbite/domain-types';

export interface AuthenticatedPrincipal {
  userId: string;
  roles: RoleCode[];
  mfaVerified: boolean;
  campusScopeId?: string | undefined;
  partnerScopeId?: string | undefined;
  riderScopeId?: string | undefined;
}

declare module 'express' {
  interface Request {
    principal?: AuthenticatedPrincipal;
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const token = this.extractToken(req);
    if (!token) {
      throw new UnauthorizedException({ code: 'AUTH_REQUIRED', message: 'Authentication is required.' });
    }
    req.principal = this.verifyJwtHs256(token);
    return true;
  }

  private extractToken(req: Request): string | null {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    const cookieHeader = req.headers.cookie;
    if (typeof cookieHeader === 'string') {
      const match = cookieHeader.match(/(?:^|;\s*)nb_access_token=([^;]+)/);
      if (match?.[1]) return decodeURIComponent(match[1]);
    }
    return null;
  }

  private verifyJwtHs256(token: string): AuthenticatedPrincipal {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedException({ code: 'INVALID_TOKEN', message: 'Malformed authentication token.' });
    }
    const [headerB64, payloadB64, sigB64] = parts as [string, string, string];
    const secret = process.env.SUPABASE_JWT_SECRET ?? 'dev-only-jwt-secret-change-me';
    const expectedSig = createHmac('sha256', secret).update(`${headerB64}.${payloadB64}`).digest('base64url');

    const sigBuf = Buffer.from(sigB64);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
      throw new UnauthorizedException({ code: 'INVALID_TOKEN', message: 'Invalid token signature.' });
    }

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
      roles?: RoleCode[];
      aal?: string;
      campus_scope_id?: string;
      partner_scope_id?: string;
      rider_id?: string;
    };

    if (!payload.sub || (payload.exp !== undefined && payload.exp * 1000 < Date.now())) {
      throw new UnauthorizedException({ code: 'TOKEN_EXPIRED', message: 'Session has expired.' });
    }

    return {
      userId: payload.sub,
      roles: payload.roles ?? ['customer'],
      mfaVerified: payload.aal === 'aal2',
      campusScopeId: payload.campus_scope_id,
      partnerScopeId: payload.partner_scope_id,
      riderScopeId: payload.rider_id,
    };
  }
}
