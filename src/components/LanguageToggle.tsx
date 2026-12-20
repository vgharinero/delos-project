'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Globe } from 'lucide-react';

export function LanguageToggle({
  compact = false,
  micro = false,
}: {
  compact?: boolean;
  micro?: boolean;
}) {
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

  if (micro) {
    return (
      <button
        type="button"
        onClick={toggleLocale}
        disabled={pending}
        aria-label={t('language')}
        title={`${t('language')}: ${locale.toUpperCase()} → ${nextLocale.toUpperCase()}`}
        className="w-7 h-7 rounded-[2px] inline-flex items-center justify-center text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--ds-ink-subtle)] hover:text-[var(--ds-gold-bright)] hover:bg-white/[0.05] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
      >
        {locale}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleLocale}
      disabled={pending}
      aria-label={t('language')}
      className="ds-btn ds-btn-secondary h-9 px-3 text-xs uppercase tracking-[0.06em]"
    >
      <Globe className="w-3.5 h-3.5 text-[var(--ds-gold)] shrink-0" />
      <span>
        {compact ? locale : locale === 'es' ? 'ES → EN' : 'EN → ES'}
      </span>
    </button>
  );
}
