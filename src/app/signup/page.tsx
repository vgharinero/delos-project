import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BrandCrest } from '@/components/BrandCrest';
import { LanguageToggle } from '@/components/LanguageToggle';
import { SignupForm } from '@/components/SignupForm';
import { getCurrentUser } from '@/lib/auth';
import { getServerStatus } from '@/lib/game/server-state';

export const dynamic = 'force-dynamic';

export default async function SignupPage() {
  const [status, user] = await Promise.all([
    getServerStatus(),
    getCurrentUser(),
  ]);

  if (!status.initialized) redirect('/install');
  if (user) redirect('/game');

  return (
    <div className="relative min-h-screen flex flex-col bg-[#0f1115]">
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <img
          src="/art/hero_aegean.jpg"
          alt=""
          className="w-full h-full object-cover opacity-28 blur-sm"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(12,14,18,0.68) 0%, #0f1115 100%)',
          }}
        />
      </div>

      <header className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-3 min-h-11">
          <BrandCrest className="w-9 h-9" />
          <span className="font-crest text-xl font-bold tracking-[0.14em] text-[#f3d98b]">
            DELOS
          </span>
        </Link>
        <LanguageToggle />
      </header>
      <main className="relative z-10 flex-1 max-w-4xl w-full mx-auto px-4 py-6 pb-16">
        <SignupForm />
      </main>
    </div>
  );
}
