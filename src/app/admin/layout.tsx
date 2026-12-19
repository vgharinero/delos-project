import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ArrowLeft } from 'lucide-react';
import { BrandCrest } from '@/components/BrandCrest';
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
    <div className="relative min-h-screen bg-[#0f1115]">
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <img
          src="/art/hero_aegean.jpg"
          alt=""
          className="w-full h-full object-cover opacity-20 blur-md"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(12,14,18,0.75) 0%, #0f1115 100%)',
          }}
        />
      </div>

      <header className="relative z-10 border-b border-white/10 bg-[#0f1115]/80 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandCrest className="w-9 h-9" />
            <span className="font-crest text-xl font-bold tracking-[0.14em] text-[#f3d98b]">
              DELOS · ARCHON
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <LanguageToggle compact />
            <Link
              href="/game"
              className="glass-btn px-3.5 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4 text-[#d9b664]" />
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
