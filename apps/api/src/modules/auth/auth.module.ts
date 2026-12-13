import { Body, Controller, ForbiddenException, Get, Module, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { createHmac } from 'node:crypto';
import { loginSchema, registerSchema, updateProfileSchema } from '@nightbite/validation';
import type { RoleCode } from '@nightbite/domain-types';
import { DatabaseService } from '../../common/db/database.module.js';
import { AuthGuard } from '../../common/guards/auth.guard.js';
import { RateLimitGuard } from '../../common/guards/rate-limit.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly db: DatabaseService) {}

  @Post('register')
  @UseGuards(RateLimitGuard)
  async register(@Body(new ZodValidationPipe(registerSchema)) body: ReturnType<typeof registerSchema.parse>) {
    const existing = await this.db.query<{ id: string }>('SELECT id FROM profiles WHERE email = $1', [body.email]);
    if (existing.rowCount === 0) {
      const inserted = await this.db.query<{ id: string }>(
        `INSERT INTO profiles (email, phone_e164, full_name)
         VALUES ($1, $2, $3) RETURNING id`,
        [body.email, body.phoneE164 ?? null, body.fullName],
      );
      const userId = inserted.rows[0]!.id;
      await this.db.query(
        `INSERT INTO consent_records (user_id, consent_type, granted, policy_version, source_channel)
         VALUES ($1, 'terms_of_service', TRUE, '2026-12-11', 'api'),
                ($1, 'privacy_policy', TRUE, '2026-12-11', 'api'),
                ($1, 'marketing_promotional', $2, '2026-12-11', 'api'),
                ($1, 'optional_analytics', $3, '2026-12-11', 'api')`,
        [userId, body.marketingOptIn, body.analyticsOptIn],
      );
      await this.db.query('INSERT INTO user_preferences (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
    }
    return {
      accepted: true,
      message: 'If this email is eligible, verification instructions have been sent.',
    };
  }

  @Get('google-url')
  getGoogleOAuthUrl(@Query('redirectTo') redirectTo?: string) {
    const supabaseUrl = process.env.SUPABASE_URL;
    const safeRedirect = redirectTo ?? process.env.WEB_APP_URL ?? 'http://localhost:3000/login';
    if (!supabaseUrl) {
      return { configured: false, url: null, provider: 'google' };
    }
    const url = `${supabaseUrl.replace(/\/$/, '')}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(safeRedirect)}`;
    return { configured: true, url, provider: 'google' };
  }

  @Post('login')
  @UseGuards(RateLimitGuard)
  async login(@Body(new ZodValidationPipe(loginSchema)) _body: ReturnType<typeof loginSchema.parse>) {
    return {
      provider: 'supabase_auth',
      message: 'Authenticate via Supabase Auth PKCE flow or configured OTP provider.',
    };
  }

  @Post('google-verify')
  @UseGuards(RateLimitGuard)
  async verifyGoogleIdToken(
    @Body() body: { idToken?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
    if (!idToken) {
      throw new ForbiddenException({ code: 'MISSING_GOOGLE_TOKEN', message: 'Google id_token is required.' });
    }

    const verifyRes = (await globalThis.fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    )) as unknown as { ok: boolean; json: () => Promise<unknown> };
    if (!verifyRes.ok) {
      throw new ForbiddenException({ code: 'INVALID_GOOGLE_TOKEN', message: 'Google token verification failed.' });
    }
    const claims = (await verifyRes.json()) as {
      aud?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
    };

    const expectedAud = process.env.GOOGLE_CLIENT_ID ?? process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (expectedAud && !expectedAud.includes('REPLACE_WITH') && claims.aud !== expectedAud) {
      throw new ForbiddenException({ code: 'GOOGLE_AUDIENCE_MISMATCH', message: 'Google token client ID mismatch.' });
    }
    const emailVerified = claims.email_verified === true || claims.email_verified === 'true';
    const email = String(claims.email ?? '').trim().toLowerCase();
    if (!email || !emailVerified) {
      throw new ForbiddenException({ code: 'GOOGLE_EMAIL_UNVERIFIED', message: 'Verified Google email required.' });
    }

    const fullName = String(claims.name ?? email.split('@')[0] ?? 'Customer').trim();
    const existing = await this.db.query<{ id: string }>('SELECT id FROM profiles WHERE email = $1', [email]);
    let userId: string;
    if (existing.rowCount === 0) {
      const created = await this.db.query<{ id: string }>(
        `INSERT INTO profiles (email, full_name) VALUES ($1, $2) RETURNING id`,
        [email, fullName],
      );
      userId = created.rows[0]!.id;
      await this.db.query('INSERT INTO user_preferences (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
    } else {
      userId = existing.rows[0]!.id;
      await this.db.query('UPDATE profiles SET full_name = COALESCE(NULLIF($2, \'\'), full_name) WHERE id = $1', [
        userId,
        fullName,
      ]);
    }

    const accessToken = this.signDevJwt({
      sub: userId,
      roles: ['customer'],
      aal: 'aal1',
      exp: Math.floor(Date.now() / 1000) + 3600 * 24,
    });

    res.cookie('nb_access_token', accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 24 * 3600 * 1000,
    });

    return {
      verified: true,
      accessToken,
      user: { id: userId, email, fullName },
    };
  }

  /**
   * Sandbox/development session helper for automated tests and local review only.
   * Hard-blocked whenever NODE_ENV === 'production'.
   */
  @Post('dev-session')
  @UseGuards(RateLimitGuard)
  async createDevSession(
    @Body() body: { email: string; role?: RoleCode; mfaVerified?: boolean },
    @Res({ passthrough: true }) res: Response,
  ) {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException({ code: 'DEV_SESSION_DISABLED', message: 'Disabled in production.' });
    }
    const email = String(body.email ?? 'demo.student@nightbite.local').trim().toLowerCase();
    const role: RoleCode = body.role ?? 'customer';
    const existing = await this.db.query<{ id: string }>('SELECT id FROM profiles WHERE email = $1', [email]);
    let userId: string;
    if (existing.rowCount === 0) {
      const created = await this.db.query<{ id: string }>(
        `INSERT INTO profiles (email, full_name) VALUES ($1, $2) RETURNING id`,
        [email, 'Demo User (Sandbox)'],
      );
      userId = created.rows[0]!.id;
      await this.db.query('INSERT INTO user_preferences (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
    } else {
      userId = existing.rows[0]!.id;
    }

    const token = this.signDevJwt({
      sub: userId,
      roles: [role],
      aal: body.mfaVerified ? 'aal2' : 'aal1',
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    res.cookie('nb_access_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      maxAge: 3600 * 1000,
    });

    return { accessToken: token, userId, role, sandbox: true };
  }

  @Post('forgot-password')
  @UseGuards(RateLimitGuard)
  forgotPassword(@Body() _body: { email: string }) {
    // Uniform non-enumerating response
    return { accepted: true, message: 'If an account matches that email, recovery instructions have been dispatched.' };
  }

  @Post('logout-all')
  @UseGuards(AuthGuard)
  async logoutAll(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.clearCookie('nb_access_token', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id)
       VALUES ($1, 'AUTH_LOGOUT_ALL', 'profile', $1::text, $2)`,
      [req.principal!.userId, (req.headers['x-correlation-id'] as string) ?? 'none'],
    );
    return { revoked: true };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  async me(@Req() req: Request) {
    const res = await this.db.query(
      `SELECT p.id, p.email, p.phone_e164, p.full_name, p.account_status, up.theme_preference, up.locale,
              up.selected_campus_id, up.selected_hostel_id, up.selected_delivery_location_id
       FROM profiles p
       LEFT JOIN user_preferences up ON up.user_id = p.id
       WHERE p.id = $1`,
      [req.principal!.userId],
    );
    return { profile: res.rows[0] ?? null, roles: req.principal!.roles };
  }

  @Post('me')
  @UseGuards(AuthGuard)
  async updateMe(
    @Req() req: Request,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: ReturnType<typeof updateProfileSchema.parse>,
  ) {
    await this.db.query(
      `UPDATE profiles
       SET full_name = COALESCE($2, full_name),
           phone_e164 = COALESCE($3, phone_e164)
       WHERE id = $1`,
      [req.principal!.userId, body.fullName ?? null, body.phoneE164 ?? null],
    );
    return { updated: true };
  }

  private signDevJwt(payload: Record<string, unknown>): string {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const secret = process.env.SUPABASE_JWT_SECRET ?? 'dev-only-jwt-secret-change-me';
    const sig = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
    return `${header}.${body}.${sig}`;
  }
}

@Module({ controllers: [AuthController] })
export class AuthModule {}
