import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  SacMissionTypeSchema,
  SacTargetTypeSchema,
} from '@/lib/game/alliances';
import {
  AllianceActionError,
  createAllianceSacGroup,
  listAllianceSacGroups,
} from '@/lib/game/alliance-actions';

const CreateSacSchema = z.object({
  missionType: SacMissionTypeSchema,
  targetType: SacTargetTypeSchema,
  targetId: z.string().min(1),
  windowArrivesAt: z.string().datetime(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const db = await ensureDatabaseReady();
    const result = await listAllianceSacGroups(db, user.id, id);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof AllianceActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = CreateSacSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  try {
    const db = await ensureDatabaseReady();
    const result = await createAllianceSacGroup(db, user.id, id, {
      missionType: parsed.data.missionType,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      windowArrivesAt: new Date(parsed.data.windowArrivesAt),
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof AllianceActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}
