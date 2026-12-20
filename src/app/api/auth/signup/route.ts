import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { users, type GodType } from '@/db/schema';
import { createCapitalPolisForUser, getServerStatus } from '@/lib/game/server-state';
import { MajorGodIdSchema } from '@/lib/game/registries';
import { createSessionCookie, hashPassword, isHttpsRequest } from '@/lib/auth';
import { isValidLocale, LOCALE_COOKIE } from '@/i18n/config';

const signupSchema = z.object({
  username: z.string().trim().min(3).max(24),
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
  god: MajorGodIdSchema,
  polisName: z.string().trim().min(2).max(32).optional(),
  locale: z.enum(['en', 'es']).optional(),
});

export async function POST(req: Request) {
  try {
    const status = await getServerStatus();
    if (!status.initialized || !status.config) {
      return NextResponse.json(
        { error: 'Universe not initialized yet' },
        { status: 400 }
      );
    }

    const body = await req.json();
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid signup fields', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const db = await ensureDatabaseReady();
    const normalizedEmail = data.email.toLowerCase();

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(
        or(
          eq(users.email, normalizedEmail),
          eq(users.username, data.username)
        )
      )
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: 'Username or email already registered' },
        { status: 409 }
      );
    }

    const cookieStore = await cookies();
    const cookieLocale = cookieStore.get(LOCALE_COOKIE)?.value;
    const locale = isValidLocale(data.locale)
      ? data.locale
      : isValidLocale(cookieLocale)
        ? cookieLocale
        : 'en';

    const userId = crypto.randomUUID();
    await db.insert(users).values({
      id: userId,
      username: data.username,
      email: normalizedEmail,
      passwordHash: hashPassword(data.password),
      role: 'PLAYER',
      god: data.god as GodType,
      ambrosia: 50,
      preferredLocale: locale,
    });

    const capital = await createCapitalPolisForUser({
      userId,
      username: data.username,
      god: data.god as GodType,
      polisName: data.polisName,
      mapSeed: status.config.mapSeed,
    });

    await createSessionCookie(userId, req);
    cookieStore.set(LOCALE_COOKIE, locale, {
      httpOnly: false,
      sameSite: 'lax',
      secure: isHttpsRequest(req),
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });

    return NextResponse.json({ ok: true, capitalPolisId: capital.id });
  } catch (err) {
    console.error('POST /api/auth/signup error:', err);
    return NextResponse.json({ error: 'Signup failed' }, { status: 500 });
  }
}
