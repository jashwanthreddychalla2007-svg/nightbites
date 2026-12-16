import { Body, Controller, ForbiddenException, Get, Module, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { loginSchema, registerSchema, updateProfileSchema } from '@nightbite/validation';
import type { RoleCode } from '@nightbite/domain-types';

const ADMIN_PRIVILEGED_ROLES: RoleCode[] = [
  'super_admin',
  'operations_manager',
  'campus_manager',
  'security_admin',
  'finance_manager',
  'support_agent',
  'inventory_operator',
];
import { DatabaseService } from '../../common/db/database.module.js';
import { AuthGuard } from '../../common/guards/auth.guard.js';
import { RateLimitGuard } from '../../common/guards/rate-limit.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { verifyPasscode } from '../../common/security/passcode.js';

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

  @Post('admin-google-verify')
  @UseGuards(RateLimitGuard)
  async verifyAdminGoogleIdToken(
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

    const fullName = String(claims.name ?? email.split('@')[0] ?? 'Admin').trim();
    const { userId, roles } = await this.authorizeAndIssueStaffAccount(email, fullName, 'ADMIN_GOOGLE_LOGIN');
    const accessToken = this.signDevJwt({
      sub: userId,
      roles,
      aal: 'aal2',
      exp: Math.floor(Date.now() / 1000) + 3600 * 8,
    });

    res.cookie('nb_access_token', accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 8 * 3600 * 1000,
    });

    return {
      verified: true,
      accessToken,
      user: { id: userId, email, fullName, roles },
    };
  }

  @Post('admin-login')
  @UseGuards(RateLimitGuard)
  async adminPasscodeLogin(
    @Body() body: { email?: string; passcode?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const expectedPasscode = (process.env.ADMIN_ACCESS_PASSCODE ?? '').trim();
    if (!expectedPasscode) {
      throw new ForbiddenException({
        code: 'ADMIN_PASSCODE_DISABLED',
        message: 'Staff passcode sign-in is disabled; sign in with an authorized Google Admin account.',
      });
    }

    const email = String(body.email ?? '').trim().toLowerCase();
    const supplied = String(body.passcode ?? '').trim();
    if (!email || !supplied) {
      throw new ForbiddenException({ code: 'MISSING_CREDENTIALS', message: 'Operator email and passcode are required.' });
    }

    const suppliedBuf = Buffer.from(supplied, 'utf8');
    const expectedBuf = Buffer.from(expectedPasscode, 'utf8');
    if (suppliedBuf.length !== expectedBuf.length || !timingSafeEqual(suppliedBuf, expectedBuf)) {
      throw new ForbiddenException({ code: 'INVALID_CREDENTIALS', message: 'Invalid admin credentials.' });
    }

    const fullName = email.split('@')[0] || 'Admin Operator';
    const { userId, roles } = await this.authorizeAndIssueStaffAccount(email, fullName, 'ADMIN_PASSCODE_LOGIN');
    const accessToken = this.signDevJwt({
      sub: userId,
      roles,
      aal: 'aal2',
      exp: Math.floor(Date.now() / 1000) + 3600 * 8,
    });

    res.cookie('nb_access_token', accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 8 * 3600 * 1000,
    });

    return {
      verified: true,
      accessToken,
      user: { id: userId, email, fullName, roles },
    };
  }

  @Post('demo-customer-login')
  @UseGuards(RateLimitGuard)
  async demoCustomerLogin(
    @Body() body: { email?: string; passcode?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const expectedPasscode = (process.env.DEMO_CUSTOMER_PASSCODE ?? '').trim();
    if (!expectedPasscode) {
      throw new ForbiddenException({
        code: 'DEMO_LOGIN_DISABLED',
        message: 'Customer demo sign-in is disabled; use Continue with Google.',
      });
    }

    const email = String(body.email ?? '').trim().toLowerCase();
    const supplied = String(body.passcode ?? '').trim();
    const allowedEmails = (process.env.DEMO_CUSTOMER_EMAIL ?? 'demo-customer@nightbite.in')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (!email || !supplied || !allowedEmails.includes(email)) {
      throw new ForbiddenException({ code: 'INVALID_DEMO_CREDENTIALS', message: 'Invalid demo customer credentials.' });
    }

    const suppliedBuf = Buffer.from(supplied, 'utf8');
    const expectedBuf = Buffer.from(expectedPasscode, 'utf8');
    if (suppliedBuf.length !== expectedBuf.length || !timingSafeEqual(suppliedBuf, expectedBuf)) {
      throw new ForbiddenException({ code: 'INVALID_DEMO_CREDENTIALS', message: 'Invalid demo customer credentials.' });
    }

    const fullName = 'Nightbite Demo Student';
    const existing = await this.db.query<{ id: string }>('SELECT id FROM profiles WHERE LOWER(email) = $1 LIMIT 1', [email]);
    let userId: string;
    if (existing.rowCount === 0) {
      const created = await this.db.query<{ id: string }>(
        `INSERT INTO profiles (email, phone_e164, full_name)
         VALUES ($1, '+919876543210', $2) RETURNING id`,
        [email, fullName],
      );
      userId = created.rows[0]!.id;
      await this.db.query('INSERT INTO user_preferences (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
    } else {
      userId = existing.rows[0]!.id;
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

  @Post('rider-login')
  @UseGuards(RateLimitGuard)
  async riderLogin(
    @Body() body: { identifier?: string; passcode?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const raw = String(body.identifier ?? '').trim();
    const suppliedPasscode = String(body.passcode ?? '').trim();
    if (!raw) {
      throw new ForbiddenException({
        code: 'RIDER_IDENTIFIER_REQUIRED',
        message: 'Enter your assigned rider username, staff code, or phone number.',
      });
    }
    const digits = raw.replace(/\D/g, '');
    const last10 = digits.length >= 10 ? digits.slice(-10) : digits;

    const riderRes = await this.db.query<{
      id: string;
      user_id: string | null;
      display_name: string;
      phone: string;
      username: string | null;
      staff_code: string | null;
      passcode_hash: string | null;
      vehicle_type: string;
      assigned_hostel_code: string;
      is_online: boolean;
    }>(
      `SELECT r.id, r.user_id,
              COALESCE(r.display_name, p.full_name, 'Campus Rider') AS display_name,
              COALESCE(r.phone, p.phone_e164, '') AS phone,
              r.username,
              r.staff_code,
              r.passcode_hash,
              r.vehicle_type,
              COALESCE(r.assigned_hostel_code, 'ALL') AS assigned_hostel_code,
              COALESCE(ra.is_online, TRUE) AS is_online
       FROM riders r
       LEFT JOIN profiles p ON p.id = r.user_id
       LEFT JOIN rider_availability ra ON ra.rider_id = r.id
       WHERE r.is_active = TRUE
         AND (
           r.id::text = $1
           OR (r.username IS NOT NULL AND LOWER(r.username) = LOWER($1))
           OR (r.staff_code IS NOT NULL AND UPPER(r.staff_code) = UPPER($1))
           OR LOWER(COALESCE(r.display_name, p.full_name, '')) = LOWER($1)
           OR ($2 <> '' AND RIGHT(REGEXP_REPLACE(COALESCE(r.phone, p.phone_e164, ''), '\\D', '', 'g'), 10) = $2)
         )
       LIMIT 1`,
      [raw, last10],
    );

    if (riderRes.rowCount === 0) {
      throw new ForbiddenException({
        code: 'RIDER_NOT_FOUND',
        message: 'No active rider found matching that username, staff code, or phone. Ask Admin to add you in Delivery Staff.',
      });
    }

    const rider = riderRes.rows[0]!;
    if (rider.passcode_hash) {
      if (!suppliedPasscode || !verifyPasscode(suppliedPasscode, rider.passcode_hash)) {
        throw new ForbiddenException({
          code: 'INVALID_RIDER_CREDENTIALS',
          message: 'Incorrect rider username or shift passcode.',
        });
      }
    }

    const token = this.signDevJwt({
      sub: rider.user_id ?? rider.id,
      rider_id: rider.id,
      roles: ['rider'],
      aal: 'aal1',
      exp: Math.floor(Date.now() / 1000) + 3600 * 12,
    });

    res.cookie('nb_access_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 12 * 3600 * 1000,
    });

    return {
      verified: true,
      accessToken: token,
      rider: {
        id: rider.id,
        displayName: rider.display_name,
        phone: rider.phone,
        username: rider.username,
        staffCode: rider.staff_code,
        vehicleType: rider.vehicle_type,
        assignedHostelCode: rider.assigned_hostel_code,
        isOnline: rider.is_online,
      },
    };
  }

  private async authorizeAndIssueStaffAccount(
    email: string,
    fullName: string,
    auditAction: string,
  ): Promise<{ userId: string; roles: RoleCode[] }> {
    const allowlist = (process.env.ADMIN_ALLOWED_EMAILS ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const isAllowlisted = allowlist.includes(email);

    const existing = await this.db.query<{ id: string }>('SELECT id FROM profiles WHERE LOWER(email) = $1 LIMIT 1', [email]);
    let dbRoles: RoleCode[] = [];
    let userId = existing.rows[0]?.id;

    if (userId) {
      const rolesRes = await this.db.query<{ code: RoleCode }>(
        `SELECT r.code
         FROM user_roles ur
         JOIN roles r ON r.id = ur.role_id
         WHERE ur.user_id = $1`,
        [userId],
      );
      dbRoles = rolesRes.rows.map((r) => r.code).filter((r) => ADMIN_PRIVILEGED_ROLES.includes(r));
    }

    if (!isAllowlisted && dbRoles.length === 0) {
      throw new ForbiddenException({
        code: 'ADMIN_NOT_AUTHORIZED',
        message: 'This account is not authorized for Nightbite Admin Operations.',
      });
    }

    const safeName = (fullName.trim() || 'Admin').slice(0, 120);
    if (!userId) {
      const created = await this.db.query<{ id: string }>(
        `INSERT INTO profiles (email, full_name) VALUES ($1, $2) RETURNING id`,
        [email, safeName],
      );
      userId = created.rows[0]!.id;
      await this.db.query('INSERT INTO user_preferences (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
    } else {
      await this.db.query('UPDATE profiles SET full_name = COALESCE(NULLIF($2, \'\'), full_name) WHERE id = $1::uuid', [
        userId,
        safeName,
      ]);
    }

    if (isAllowlisted && !dbRoles.includes('super_admin')) {
      await this.db.query(
        `INSERT INTO user_roles (user_id, role_id)
         SELECT $1::uuid, r.id
         FROM roles r
         WHERE r.code = 'super_admin'
           AND NOT EXISTS (
             SELECT 1 FROM user_roles ur2 WHERE ur2.user_id = $1::uuid AND ur2.role_id = r.id
           )`,
        [userId],
      );
      dbRoles = ['super_admin', ...dbRoles];
    }

    const assignedRoles = dbRoles.length > 0 ? dbRoles : (['super_admin'] as RoleCode[]);
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, actor_role, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1::uuid, $2, $3, 'admin_session', $4, 'auth', $5::jsonb)`,
      [userId, assignedRoles[0] ?? 'super_admin', auditAction, String(userId), JSON.stringify({ email })],
    );

    return { userId, roles: assignedRoles };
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

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('nb_access_token', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
    return { loggedOut: true };
  }

  @Post('logout-all')
  @UseGuards(AuthGuard)
  async logoutAll(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.clearCookie('nb_access_token', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
    const rawUserId = String(req.principal!.userId ?? '');
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawUserId);
    if (isUuid) {
      await this.db.query(
        `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id)
         VALUES ($1::uuid, 'AUTH_LOGOUT_ALL', 'profile', $2, $3)`,
        [rawUserId, rawUserId, (req.headers['x-correlation-id'] as string) ?? 'none'],
      );
    }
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
