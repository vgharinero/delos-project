import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ArrowLeft } from 'lucide-react';
import { DelosSigil } from '@/components/ds';
import { LanguageToggle } from '@/components/LanguageToggle';
import { getCurrentUser } from '@/lib/auth';
import { getServerStatus } from '@/lib/game/server-state';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [status, user, tAdmin] = await Promise.all([
    getServerStatus(),
    getCurrentUser(),
    getTranslations('admin'),
  ]);

  if (!status.initialized) redirect('/install');
  if (!user) redirect('/login');
  if (user.role !== 'ADMIN') redirect('/game');

  return (
    <div className="relative min-h-screen bg-[var(--ds-canvas)]">
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <img
          src="/art/hero_aegean.jpg"
          alt=""
          className="w-full h-full object-cover opacity-18 blur-md"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,10,15,0.75) 0%, var(--ds-canvas) 100%)',
          }}
        />
      </div>

      <header className="relative z-10 border-b border-[var(--ds-border-hairline)] bg-[var(--ds-rail)]/88 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <Link href="/game" className="flex items-center gap-3">
            <DelosSigil className="w-8 h-8" />
            <span className="ds-title text-xl tracking-[0.14em] text-[var(--ds-gold-bright)]">
              DELOS · ARCONTE
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <LanguageToggle compact />
            <Link
              href="/game"
              className="ds-btn ds-btn-secondary h-9 px-3.5 text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[var(--ds-gold)]" />
              <span>{tAdmin('returnToPolis')}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {children}
      </main>
    </div>
  );
}
