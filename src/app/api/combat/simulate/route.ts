import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { simulateCombat } from '@/lib/game/combat';
import { DoctrineIdSchema } from '@/lib/game/registries';

const TerrainSchema = z.enum([
  'DEEP_SEA',
  'COASTAL_SEA',
  'BEACH',
  'PLAINS',
  'FOREST',
  'MOUNTAIN',
  'SACRED_GROVE',
]);

const SideSchema = z.object({
  units: z.record(z.string(), z.number().int().nonnegative()),
  defenses: z.record(z.string(), z.number().int().nonnegative()).optional(),
  doctrine: DoctrineIdSchema.default('PHALANX'),
  wallLevel: z.number().int().min(0).max(20).optional(),
  resources: z
    .object({
      wood: z.number().nonnegative(),
      stone: z.number().nonnegative(),
      grain: z.number().nonnegative(),
      gold: z.number().nonnegative(),
    })
    .optional(),
  storageCapacity: z.number().nonnegative().optional(),
  protectedStorageRatio: z.number().min(0).max(0.5).optional(),
});

const SimulateBodySchema = z.object({
  seed: z.string().min(1).max(128).default('simulator-preview'),
  terrain: TerrainSchema.default('PLAINS'),
  isNaval: z.boolean().default(false),
  attacker: SideSchema,
  defender: SideSchema,
});

export async function POST(req: Request) {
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

  const parsed = SimulateBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid simulation payload', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const result = simulateCombat(parsed.data);
  return NextResponse.json(result);
}
