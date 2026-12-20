'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { Button, Surface, TextInput } from '@/components/ds';

export function LoginForm() {
  const t = useTranslations('auth');
  const tCommon = useTranslations('common');
  const router = useRouter();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setErrorMsg(null);
    setPending(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      if (!res.ok) {
        setErrorMsg(res.status === 401 ? t('invalidCredentials') : tCommon('errorGeneric'));
        setPending(false);
        return;
      }
      router.push('/game');
      router.refresh();
    } catch {
      setErrorMsg(tCommon('errorGeneric'));
      setPending(false);
    }
  }

  return (
    <Surface tier="gilded" elevation="surface" ornate className="p-6 sm:p-7">
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-1">
          <div className="ds-eyebrow text-[var(--ds-gold)]">Delos · Acceso</div>
          <h1 className="ds-title text-3xl text-[var(--ds-ink)]">
            {t('loginTitle')}
          </h1>
          <p className="ds-body text-sm text-[var(--ds-ink-muted)]">{t('loginSubtitle')}</p>
        </div>

        <TextInput
          label={t('identifier')}
          type="text"
          required
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
        />

        <TextInput
          label={t('password')}
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-[var(--ds-terracotta-soft)] text-xs sm:text-sm"
          >
            {errorMsg}
          </div>
        )}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          loading={pending}
        >
          <LogIn className="w-4 h-4" />
          <span>{pending ? t('loggingIn') : t('loginButton')}</span>
        </Button>

        <div className="pt-3 border-t border-[var(--ds-border-hairline)] text-xs sm:text-sm text-[var(--ds-ink-muted)] flex items-center justify-between gap-2">
          <span>{t('noAccount')}</span>
          <Link
            href="/signup"
            className="text-[var(--ds-gold-bright)] hover:text-[var(--ds-ink)] font-semibold transition-colors"
          >
            {t('goToSignup')}
          </Link>
        </div>
      </form>
    </Surface>
  );
}
