'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Globe } from 'lucide-react';

export function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const locale = useLocale();
  const t = useTranslations('common');
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const nextLocale = locale === 'es' ? 'en' : 'es';

  async function toggleLocale() {
    if (pending) return;
    setPending(true);
    try {
      await fetch('/api/locale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: nextLocale }),
      });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggleLocale}
      disabled={pending}
      aria-label={t('language')}
      className="glass-btn min-h-11 min-w-11 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-60"
    >
      <Globe className="w-4 h-4 text-[#d9b664] shrink-0" />
      <span className="font-mono uppercase tracking-wider">
        {compact ? locale : locale === 'es' ? 'ES → EN' : 'EN → ES'}
      </span>
    </button>
  );
}
