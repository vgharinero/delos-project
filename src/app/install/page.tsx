import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { BrandCrest } from '@/components/BrandCrest';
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
    <div className="relative min-h-screen bg-[#0f1115]">
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <img
          src="/art/hero_aegean.jpg"
          alt=""
          className="w-full h-full object-cover opacity-25 blur-sm"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(12,14,18,0.72) 0%, #0f1115 100%)',
          }}
        />
      </div>

      <header className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
        <div className="inline-flex items-center gap-3 min-h-11">
          <BrandCrest className="w-9 h-9" />
          <span className="font-crest text-xl font-bold tracking-[0.14em] text-[#f3d98b]">
            DELOS
          </span>
        </div>
        <LanguageToggle />
      </header>

      <main className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-6 pb-16 space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#f8f7f4]">
            {t('title')}
          </h1>
          <p className="text-base text-[#c7cdd6] max-w-3xl">{t('subtitle')}</p>
        </div>

        <SetupWizard requiresToken={requiresToken} />
      </main>
    </div>
  );
}
