import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import { AllianceRoleSchema } from '@/lib/game/alliances';
import {
  AllianceActionError,
  manageAllianceMember,
} from '@/lib/game/alliance-actions';

const MemberActionSchema = z.object({
  action: z.enum(['SET_ROLE', 'KICK', 'LEAVE']),
  role: AllianceRoleSchema.optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; memberId: string }> }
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

  const parsed = MemberActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id, memberId } = await context.params;
  try {
    const db = await ensureDatabaseReady();
    const result = await manageAllianceMember(
      db,
      user.id,
      id,
      memberId,
      parsed.data
    );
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
