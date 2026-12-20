import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { serverConfig, users, worldPois, type GodType } from '@/db/schema';
import { ALL_REALMS } from '@/lib/game/constants';
import { generateInitialPois } from '@/lib/game/map-generator';
import { MajorGodIdSchema, NightTruceModeSchema } from '@/lib/game/registries';
import { createCapitalPolisForUser, getServerStatus } from '@/lib/game/server-state';
import { createSessionCookie, hashPassword, isHttpsRequest } from '@/lib/auth';
import { isValidLocale, LOCALE_COOKIE } from '@/i18n/config';

const setupSchema = z.object({
  setupToken: z.string().optional(),
  universeName: z.string().trim().min(2).max(40),
  mapSeed: z.string().trim().min(2).max(40),
  resourceSpeed: z.number().min(0.5).max(500),
  buildSpeed: z.number().min(0.5).max(500),
  fleetSpeed: z.number().min(0.5).max(200),
  pveDensity: z.enum(['sparse', 'normal', 'abundant']),
  nightTruceEnabled: z.boolean().optional(),
  nightTruceMode: NightTruceModeSchema.optional(),
  nightTruceStartHour: z.number().int().min(0).max(23),
  nightTruceEndHour: z.number().int().min(0).max(23),
  adminUsername: z.string().trim().min(3).max(24),
  adminEmail: z.string().trim().email(),
  adminPassword: z.string().min(6).max(128),
  adminGod: MajorGodIdSchema,
  polisName: z.string().trim().min(2).max(32).optional(),
  locale: z.enum(['en', 'es']).optional(),
});

export async function GET() {
  try {
    const status = await getServerStatus();
    const requiresToken = Boolean(process.env.SETUP_TOKEN?.trim());

    if (!status.initialized) {
      return NextResponse.json({ initialized: false, requiresToken });
    }
    return NextResponse.json({
      initialized: true,
      requiresToken: false,
      config: {
        universeName: status.config.universeName,
        resourceSpeed: status.config.resourceSpeed,
        buildSpeed: status.config.buildSpeed,
        fleetSpeed: status.config.fleetSpeed,
        pveDensity: status.config.pveDensity,
        nightTruceEnabled: status.config.nightTruceEnabled,
        nightTruceMode: status.config.nightTruceMode,
        newbieProtectionEnabled: status.config.newbieProtectionEnabled,
        newbieProtectionMaxPoints: status.config.newbieProtectionMaxPoints,
        newbieProtectionRatio: status.config.newbieProtectionRatio,
        antiBashingEnabled: status.config.antiBashingEnabled,
        antiBashingMaxAttacksPerDay: status.config.antiBashingMaxAttacksPerDay,
        basePolisCap: status.config.basePolisCap,
        maxPolisCap: status.config.maxPolisCap,
      },
    });
  } catch (err) {
    console.error('GET /api/setup error:', err);
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const status = await getServerStatus();
    if (status.initialized) {
      return NextResponse.json(
        { error: 'Universe already initialized' },
        { status: 409 }
      );
    }

    const body = await req.json();
    const parsed = setupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid setup parameters', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const expectedToken = process.env.SETUP_TOKEN?.trim();
    if (expectedToken && data.setupToken?.trim() !== expectedToken) {
      return NextResponse.json(
        { error: 'Invalid setup token' },
        { status: 403 }
      );
    }

    const db = await ensureDatabaseReady();
    const locale = isValidLocale(data.locale) ? data.locale : 'en';

    const nightTruceMode =
      data.nightTruceMode ?? (data.nightTruceEnabled ? 'STRICT_BLOCK' : 'OFF');
    const nightTruceEnabled = nightTruceMode !== 'OFF';

    await db.insert(serverConfig).values({
      id: 'default',
      universeName: data.universeName,
      mapSeed: data.mapSeed,
      resourceSpeed: data.resourceSpeed,
      buildSpeed: data.buildSpeed,
      fleetSpeed: data.fleetSpeed,
      pveDensity: data.pveDensity,
      nightTruceEnabled,
      nightTruceMode,
      nightTruceStartHour: data.nightTruceStartHour,
      nightTruceEndHour: data.nightTruceEndHour,
      initializedAt: new Date(),
    });

    const allPois = ALL_REALMS.flatMap((realmDef) =>
      generateInitialPois(data.mapSeed, realmDef.id, data.pveDensity).map((poi) => ({
        id: crypto.randomUUID(),
        ...poi,
      }))
    );

    if (allPois.length > 0) {
      await db.insert(worldPois).values(allPois);
    }

    const userId = crypto.randomUUID();
    await db.insert(users).values({
      id: userId,
      username: data.adminUsername,
      email: data.adminEmail.toLowerCase(),
      passwordHash: hashPassword(data.adminPassword),
      role: 'ADMIN',
      god: data.adminGod as GodType,
      ambrosia: 100,
      preferredLocale: locale,
    });

    const capital = await createCapitalPolisForUser({
      userId,
      username: data.adminUsername,
      god: data.adminGod as GodType,
      polisName: data.polisName,
      mapSeed: data.mapSeed,
    });

    await createSessionCookie(userId, req);

    const cookieStore = await cookies();
    cookieStore.set(LOCALE_COOKIE, locale, {
      httpOnly: false,
      sameSite: 'lax',
      secure: isHttpsRequest(req),
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });

    return NextResponse.json({
      ok: true,
      capitalPolisId: capital.id,
    });
  } catch (err) {
    console.error('POST /api/setup error:', err);
    return NextResponse.json(
      { error: 'Failed to initialize universe' },
      { status: 500 }
    );
  }
}
