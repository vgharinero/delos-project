import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { users } from '@/db/schema';
import { getCurrentUser, isHttpsRequest } from '@/lib/auth';
import { isValidLocale, LOCALE_COOKIE } from '@/i18n/config';

const schema = z.object({
  locale: z.string(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success || !isValidLocale(parsed.data.locale)) {
      return NextResponse.json({ error: 'Invalid locale' }, { status: 400 });
    }

    const locale = parsed.data.locale;
    const cookieStore = await cookies();
    cookieStore.set(LOCALE_COOKIE, locale, {
      httpOnly: false,
      sameSite: 'lax',
      secure: isHttpsRequest(req),
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });

    const user = await getCurrentUser();
    if (user) {
      const db = await ensureDatabaseReady();
      await db
        .update(users)
        .set({ preferredLocale: locale })
        .where(eq(users.id, user.id));
    }

    return NextResponse.json({ ok: true, locale });
  } catch {
    return NextResponse.json({ error: 'Failed to set locale' }, { status: 500 });
  }
}
