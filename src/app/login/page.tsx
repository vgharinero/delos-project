import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BrandCrest } from '@/components/BrandCrest';
import { LanguageToggle } from '@/components/LanguageToggle';
import { LoginForm } from '@/components/LoginForm';
import { getCurrentUser } from '@/lib/auth';
import { getServerStatus } from '@/lib/game/server-state';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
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
          className="w-full h-full object-cover opacity-30 blur-sm"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(12,14,18,0.68) 0%, #0f1115 100%)',
          }}
        />
      </div>

      <header className="relative z-10 w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-3 min-h-11">
          <BrandCrest className="w-9 h-9" />
          <span className="font-crest text-xl font-bold tracking-[0.14em] text-[#f3d98b]">
            DELOS
          </span>
        </Link>
        <LanguageToggle />
      </header>
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          <LoginForm />
        </div>
      </main>
    </div>
  );
}
