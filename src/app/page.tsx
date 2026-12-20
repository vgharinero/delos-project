import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Compass, Flame, Globe2, ShieldCheck, Users } from 'lucide-react';
import { Badge, DelosSigil, Surface } from '@/components/ds';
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
    <div className="relative min-h-screen flex flex-col bg-[var(--ds-canvas)] overflow-hidden">
      {/* Full-bleed Aegean Atmospheric Backdrop */}
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <img
          src="/art/hero_aegean.jpg"
          alt=""
          className="w-full h-full object-cover opacity-30"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,10,15,0.58) 0%, rgba(8,10,15,0.88) 60%, var(--ds-canvas) 100%)',
          }}
        />
      </div>

      {/* Portal Top Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4 border-b border-[var(--ds-border-hairline)]">
        <Link href="/" className="flex items-center gap-3 min-w-0">
          <DelosSigil className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="ds-title text-xl tracking-[0.14em] text-[var(--ds-gold-bright)] leading-none">
                DELOS
              </span>
              <Badge tone="gold" dot>{status.config.universeName}</Badge>
            </div>
            <span className="text-xs text-[var(--ds-ink-subtle)] truncate block">
              {t('badge')}
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2.5 shrink-0">
          <LanguageToggle />
          <Link
            href={user ? '/game' : '/login'}
            className="ds-btn ds-btn-primary h-9 px-4 text-xs sm:text-[13px]"
          >
            {t('enterWorldCta')}
          </Link>
        </div>
      </header>

      {/* Main Shareable Universe Portal */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col gap-8">
        <Surface tier="gilded" elevation="surface" ornate className="p-6 sm:p-10 space-y-8">
          <div className="max-w-3xl space-y-4">
            <div className="ds-eyebrow text-[var(--ds-gold)]">
              {status.config.universeName} · {t('badge')}
            </div>

            <h1 className="ds-display text-4xl sm:text-5xl text-[var(--ds-ink)]">
              {t('heroTitle')}
            </h1>

            <p className="ds-body text-[var(--ds-ink-muted)] max-w-2xl">
              {t('heroDescription')}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                href={user ? '/game' : '/login'}
                className="ds-btn ds-btn-primary h-11 px-6 text-sm"
              >
                <Compass className="w-4 h-4" />
                <span>{t('enterWorldCta')}</span>
              </Link>

              {!user && (
                <Link
                  href="/signup"
                  className="ds-btn ds-btn-secondary h-11 px-6 text-sm"
                >
                  <ShieldCheck className="w-4 h-4 text-[var(--ds-gold)]" />
                  <span>{t('foundPolisCta')}</span>
                </Link>
              )}
            </div>
          </div>

          {/* Live Universe Telemetry */}
          <div className="pt-6 border-t border-[var(--ds-border-hairline)]">
            <div className="ds-eyebrow text-[var(--ds-gold)] mb-3">
              {t('serverPulseTitle')} — {status.config.universeName}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="ds-surface-recessed rounded-[2px] border border-[var(--ds-border-hairline)] p-3.5">
                <div className="text-xs text-[var(--ds-ink-muted)] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[var(--ds-gold)]" />
                  <span>{t('playersLabel')}</span>
                </div>
                <div className="ds-num text-xl font-bold text-[var(--ds-ink)] mt-1">
                  {counts.playerCount}
                </div>
              </div>

              <div className="ds-surface-recessed rounded-[2px] border border-[var(--ds-border-hairline)] p-3.5">
                <div className="text-xs text-[var(--ds-ink-muted)] flex items-center gap-1.5">
                  <Globe2 className="w-3.5 h-3.5 text-[var(--ds-lapis-soft)]" />
                  <span>{t('polisesLabel')}</span>
                </div>
                <div className="ds-num text-xl font-bold text-[var(--ds-ink)] mt-1">
                  {counts.polisCount}
                </div>
              </div>

              <div className="ds-surface-recessed rounded-[2px] border border-[var(--ds-border-hairline)] p-3.5">
                <div className="text-xs text-[var(--ds-ink-muted)]">{t('resourceSpeedLabel')}</div>
                <div className="ds-num text-xl font-bold text-[var(--ds-olive-soft)] mt-1">
                  {status.config.resourceSpeed}x
                </div>
              </div>

              <div className="ds-surface-recessed rounded-[2px] border border-[var(--ds-border-hairline)] p-3.5">
                <div className="text-xs text-[var(--ds-ink-muted)]">{t('buildSpeedLabel')}</div>
                <div className="ds-num text-xl font-bold text-[var(--ds-gold-bright)] mt-1">
                  {status.config.buildSpeed}x
                </div>
              </div>

              <div className="ds-surface-recessed rounded-[2px] border border-[var(--ds-border-hairline)] p-3.5 col-span-2 sm:col-span-1">
                <div className="text-xs text-[var(--ds-ink-muted)]">{t('fleetSpeedLabel')}</div>
                <div className="ds-num text-xl font-bold text-[var(--ds-lapis-soft)] mt-1">
                  {status.config.fleetSpeed}x
                </div>
              </div>
            </div>
          </div>
        </Surface>

        {/* Illustrated Feature Showcase — titles strictly on solid obsidian body */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {featureCards.map((card) => (
            <Surface
              key={card.title}
              tier="frame"
              elevation="surface"
              className="group overflow-hidden flex flex-col"
            >
              <div className="ds-art-fade-bottom h-44 w-full shrink-0">
                <img
                  src={card.image}
                  alt={card.title}
                  className="ds-art-zoom absolute inset-0 w-full h-full object-cover"
                />
              </div>
              <div className="px-5 pt-1 pb-5 bg-[var(--ds-surface)] space-y-1.5 flex-1">
                <h2 className="ds-title text-2xl text-[var(--ds-ink)] leading-tight group-hover:text-[var(--ds-gold-bright)] transition-colors">
                  {card.title}
                </h2>
                <p className="ds-body text-sm text-[var(--ds-ink-muted)]">
                  {card.desc}
                </p>
              </div>
            </Surface>
          ))}
        </section>
      </main>

      <footer className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 border-t border-[var(--ds-border-hairline)] text-xs text-[var(--ds-ink-subtle)] flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2">
          <Flame className="w-3.5 h-3.5 text-[var(--ds-gold)]" />
          Delos Project — MIT Open Source
        </span>
        <span>{tCommon('language')}: EN / ES</span>
      </footer>
    </div>
  );
}
