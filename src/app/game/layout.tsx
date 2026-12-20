import React from 'react';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { ensureDatabaseReady } from '@/db';
import { polises } from '@/db/schema';
import { GameShell } from '@/components/GameShell';
import { PolisProvider } from '@/components/PolisProvider';
import { getCurrentUser } from '@/lib/auth';
import {
  computePlayerRanking,
  createCapitalPolisForUser,
  getServerStatus,
} from '@/lib/game/server-state';
import { syncPolisState } from '@/lib/game/sync';

export const dynamic = 'force-dynamic';

export default async function GameLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [status, user] = await Promise.all([
    getServerStatus(),
    getCurrentUser(),
  ]);

  if (!status.initialized || !status.config) {
    redirect('/install');
  }
  if (!user) {
    redirect('/login');
  }

  const db = await ensureDatabaseReady();
  let userPolises = await db
    .select()
    .from(polises)
    .where(eq(polises.userId, user.id));

  if (userPolises.length === 0) {
    await createCapitalPolisForUser({
      userId: user.id,
      username: user.username,
      god: user.god,
      mapSeed: status.config.mapSeed,
    });
    userPolises = await db
      .select()
      .from(polises)
      .where(eq(polises.userId, user.id));
  }

  const capital = userPolises.find((p) => p.isCapital) ?? userPolises[0];
  const [initialSnapshot, initialPlayerStats] = await Promise.all([
    syncPolisState(capital.id),
    computePlayerRanking(user.id),
  ]);

  if (!initialSnapshot) {
    redirect('/login');
  }

  return (
    <PolisProvider
      initialSnapshot={initialSnapshot}
      initialPolises={userPolises.map((p) => ({
        id: p.id,
        name: p.name,
        isCapital: p.isCapital,
        realm: p.realm,
        era: p.era,
        q: p.q,
        r: p.r,
      }))}
      initialPlayerStats={initialPlayerStats}
      nightTruceEnabled={
        status.config.nightTruceEnabled && status.config.nightTruceMode !== 'OFF'
      }
      userRole={user.role}
      username={user.username}
    >
      <GameShell>{children}</GameShell>
    </PolisProvider>
  );
}
