import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { DelosSigil } from '@/components/ds';
import { LanguageToggle } from '@/components/LanguageToggle';
import { SetupWizard } from '@/components/SetupWizard';
import { getServerStatus } from '@/lib/game/server-state';

export const dynamic = 'force-dynamic';

export default async function InstallPage() {
  const status = await getServerStatus();
  if (status.initialized) {
    redirect('/');
  }

  const requiresToken = Boolean(process.env.SETUP_TOKEN?.trim());
  const t = await getTranslations('setup');

  return (
    <div className="relative min-h-screen bg-[var(--ds-canvas)]">
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <img
          src="/art/hero_aegean.jpg"
          alt=""
          className="w-full h-full object-cover opacity-22 blur-sm"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,10,15,0.72) 0%, var(--ds-canvas) 100%)',
          }}
        />
      </div>

      <header className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4 border-b border-[var(--ds-border-hairline)]">
        <div className="inline-flex items-center gap-3 min-h-10">
          <DelosSigil className="w-8 h-8" />
          <span className="ds-title text-xl tracking-[0.14em] text-[var(--ds-gold-bright)]">
            DELOS
          </span>
        </div>
        <LanguageToggle />
      </header>

      <main className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-8 pb-16 space-y-6">
        <div className="space-y-2">
          <div className="ds-eyebrow text-[var(--ds-gold)]">Instalación del Universo</div>
          <h1 className="ds-display text-3xl sm:text-4xl text-[var(--ds-ink)]">
            {t('title')}
          </h1>
          <p className="ds-body text-sm sm:text-base text-[var(--ds-ink-muted)] max-w-3xl">
            {t('subtitle')}
          </p>
        </div>

        <SetupWizard requiresToken={requiresToken} />
      </main>
    </div>
  );
}
