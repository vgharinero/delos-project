import { redirect } from 'next/navigation';
import { getServerStatus } from '@/lib/game/server-state';

export const dynamic = 'force-dynamic';

export default async function LegacySetupRedirectPage() {
  const status = await getServerStatus();
  if (status.initialized) {
    redirect('/');
  }
  redirect('/install');
}
