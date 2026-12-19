import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Compass, Flame, Globe2, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { BrandCrest } from '@/components/BrandCrest';
import { GlassCard } from '@/components/GlassCard';
import { LanguageToggle } from '@/components/LanguageToggle';
import { getCurrentUser } from '@/lib/auth';
import { countUsersAndPolises, getServerStatus } from '@/lib/game/server-state';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const status = await getServerStatus();
  if (!status.initialized || !status.config) {
    redirect('/install');
  }

  const [t, tCommon, user, counts] = await Promise.all([
    getTranslations('landing'),
    getTranslations('common'),
    getCurrentUser(),
    countUsersAndPolises(),
  ]);

  const featureCards = [
    {
      title: t('features.hexTitle'),
      desc: t('features.hexDesc'),
      image: '/art/buildings/shipyard.jpg',
    },
    {
      title: t('features.godsTitle'),
      desc: t('features.godsDesc'),
      image: '/art/buildings/temple.jpg',
    },
    {
      title: t('features.constraintsTitle'),
      desc: t('features.constraintsDesc'),
      image: '/art/buildings/agora.jpg',
    },
    {
      title: t('features.selfHostTitle'),
      desc: t('features.selfHostDesc'),
      image: '/art/buildings/stone_quarry.jpg',
    },
  ];

  return (
    <div className="relative min-h-screen flex flex-col bg-[#0f1115] overflow-hidden">
      {/* Full-bleed Aegean Atmospheric Backdrop */}
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <img
          src="/art/hero_aegean.jpg"
          alt=""
          className="w-full h-full object-cover opacity-35"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(12,14,18,0.58) 0%, rgba(15,17,21,0.88) 60%, #0f1115 100%)',
          }}
        />
      </div>

      {/* Portal Top Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BrandCrest className="w-10 h-10 shrink-0" />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-crest text-xl font-bold tracking-[0.14em] text-[#f3d98b] leading-none">
                DELOS
              </span>
              <span className="laurel-badge px-2 py-0.5 rounded-full text-sm font-mono tabular-nums">
                {status.config.universeName}
              </span>
            </div>
            <span className="text-sm text-[#c7cdd6]">{t('badge')}</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <LanguageToggle />
          <Link
            href={user ? '/game' : '/login'}
            className="alabaster-btn inline-flex items-center justify-center px-4 py-2 rounded-xl font-bold text-sm sm:text-base"
          >
            {t('enterWorldCta')}
          </Link>
        </div>
      </header>

      {/* Main Shareable Universe Portal */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-12 flex flex-col gap-8">
        <section className="glass-surface rounded-3xl p-6 sm:p-10 space-y-7">
          <div className="max-w-3xl space-y-4">
            <div className="laurel-badge inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-semibold">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{status.config.universeName} · {t('badge')}</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#f8f7f4] leading-tight">
              {t('heroTitle')}
            </h1>

            <p className="text-base sm:text-lg text-[#c7cdd6] max-w-2xl leading-relaxed">
              {t('heroDescription')}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                href={user ? '/game' : '/login'}
                className="alabaster-btn inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl font-bold text-base"
              >
                <Compass className="w-5 h-5" />
                <span>{t('enterWorldCta')}</span>
              </Link>

              {!user && (
                <Link
                  href="/signup"
                  className="glass-btn inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl font-semibold text-base"
                >
                  <ShieldCheck className="w-5 h-5 text-[#d9b664]" />
                  <span>{t('foundPolisCta')}</span>
                </Link>
              )}
            </div>
          </div>

          {/* Live Universe Telemetry */}
          <div className="pt-6 border-t border-white/10">
            <p className="text-sm uppercase tracking-wider text-[#d9b664] font-semibold mb-3">
              {t('serverPulseTitle')} — {status.config.universeName}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="rounded-xl bg-black/35 border border-white/10 p-3.5">
                <div className="text-sm text-[#c7cdd6] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#d9b664]" />
                  <span>{t('playersLabel')}</span>
                </div>
                <div className="text-xl font-bold font-mono tabular-nums text-[#f8f7f4] mt-1">
                  {counts.playerCount}
                </div>
              </div>

              <div className="rounded-xl bg-black/35 border border-white/10 p-3.5">
                <div className="text-sm text-[#c7cdd6] flex items-center gap-1.5">
                  <Globe2 className="w-4 h-4 text-sky-300" />
                  <span>{t('polisesLabel')}</span>
                </div>
                <div className="text-xl font-bold font-mono tabular-nums text-[#f8f7f4] mt-1">
                  {counts.polisCount}
                </div>
              </div>

              <div className="rounded-xl bg-black/35 border border-white/10 p-3.5">
                <div className="text-sm text-[#c7cdd6]">{t('resourceSpeedLabel')}</div>
                <div className="text-xl font-bold font-mono tabular-nums text-emerald-300 mt-1">
                  {status.config.resourceSpeed}x
                </div>
              </div>

              <div className="rounded-xl bg-black/35 border border-white/10 p-3.5">
                <div className="text-sm text-[#c7cdd6]">{t('buildSpeedLabel')}</div>
                <div className="text-xl font-bold font-mono tabular-nums text-[#f3d98b] mt-1">
                  {status.config.buildSpeed}x
                </div>
              </div>

              <div className="rounded-xl bg-black/35 border border-white/10 p-3.5 col-span-2 sm:col-span-1">
                <div className="text-sm text-[#c7cdd6]">{t('fleetSpeedLabel')}</div>
                <div className="text-xl font-bold font-mono tabular-nums text-sky-300 mt-1">
                  {status.config.fleetSpeed}x
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Illustrated Feature Showcase */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {featureCards.map((card) => (
            <GlassCard key={card.title} className="rounded-2xl">
              <div className="relative h-44 overflow-hidden">
                <img
                  src={card.image}
                  alt=""
                  className="art-zoom w-full h-full object-cover"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(15,17,21,0.05) 35%, rgba(16,18,22,0.94) 100%)',
                  }}
                />
                <h2 className="absolute bottom-3 left-5 right-5 text-lg sm:text-xl font-bold text-[#f8f7f4] hud-text-shadow">
                  {card.title}
                </h2>
              </div>
              <div className="p-5 pt-3">
                <p className="text-sm sm:text-base text-[#c7cdd6] leading-relaxed">
                  {card.desc}
                </p>
              </div>
            </GlassCard>
          ))}
        </section>
      </main>

      <footer className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 border-t border-white/10 text-sm text-[#c7cdd6] flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2">
          <Flame className="w-4 h-4 text-[#d9b664]" />
          Delos Project — MIT Open Source
        </span>
        <span>{tCommon('language')}: EN / ES</span>
      </footer>
    </div>
  );
}
