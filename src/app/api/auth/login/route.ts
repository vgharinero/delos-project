import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { users } from '@/db/schema';
import { createSessionCookie, isHttpsRequest, verifyPassword } from '@/lib/auth';
import { LOCALE_COOKIE } from '@/i18n/config';

const loginSchema = z.object({
  identifier: z.string().trim().min(1),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Missing credentials' }, { status: 400 });
    }

    const db = await ensureDatabaseReady();
    const idLower = parsed.data.identifier.toLowerCase();

    const [user] = await db
      .select()
      .from(users)
      .where(
        or(
          eq(users.email, idLower),
          eq(users.username, parsed.data.identifier)
        )
      )
      .limit(1);

    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json(
        { error: 'Invalid credentials' },
        { status: 401 }
      );
    }

    await createSessionCookie(user.id, req);

    const cookieStore = await cookies();
    cookieStore.set(LOCALE_COOKIE, user.preferredLocale, {
      httpOnly: false,
      sameSite: 'lax',
      secure: isHttpsRequest(req),
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    return NextResponse.json({ error: 'Login failed' }, { status: 500 });
  }
}
