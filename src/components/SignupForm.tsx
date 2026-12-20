'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import type { GodType } from '@/db/schema';
import { getGodPortraitPath } from '@/lib/game/art';
import { ALL_GODS } from '@/lib/game/constants';
import { Badge, Button, Surface, TextInput } from '@/components/ds';

export function SignupForm() {
  const t = useTranslations('auth');
  const tGods = useTranslations('gods');
  const tRealms = useTranslations('realms');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [polisName, setPolisName] = useState('');
  const [god, setGod] = useState<GodType>('ZEUS');
  const [pending, setPending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setErrorMsg(null);
    setPending(true);

    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          email,
          password,
          god,
          polisName: polisName.trim() || undefined,
          locale: locale === 'es' ? 'es' : 'en',
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        setErrorMsg(payload.error || tCommon('errorGeneric'));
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
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-1">
          <div className="ds-eyebrow text-[var(--ds-gold)]">Delos · Nueva Polis</div>
          <h1 className="ds-title text-3xl sm:text-4xl text-[var(--ds-ink)]">
            {t('signupTitle')}
          </h1>
          <p className="ds-body text-sm text-[var(--ds-ink-muted)]">{t('signupSubtitle')}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextInput
            label={t('username')}
            type="text"
            required
            minLength={3}
            maxLength={24}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <TextInput
            label={t('email')}
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <TextInput
            label={t('password')}
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <TextInput
            label={t('polisName')}
            type="text"
            maxLength={32}
            placeholder="Delos"
            value={polisName}
            onChange={(e) => setPolisName(e.target.value)}
          />
        </div>

        <div className="space-y-2.5">
          <span className="ds-eyebrow text-[var(--ds-gold)] block">{t('chooseGod')}</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ALL_GODS.map((item) => {
              const selected = god === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setGod(item.id)}
                  className={`group rounded-[3px] border text-left transition-colors cursor-pointer overflow-hidden flex flex-col focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)] ${
                    selected
                      ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-elevated)] shadow-[0_0_20px_rgba(198,161,86,0.16)]'
                      : 'border-[var(--ds-border-frame)] bg-[var(--ds-surface)] hover:border-[var(--ds-gold)]/55'
                  }`}
                >
                  <div className="ds-art-fade-bottom h-32 w-full shrink-0">
                    <img
                      src={getGodPortraitPath(item.id)}
                      alt={tGods(`${item.id}.name`)}
                      className="ds-art-zoom absolute inset-0 w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="px-3.5 pt-1 pb-3.5 space-y-1.5 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="ds-title text-xl text-[var(--ds-ink)] leading-none group-hover:text-[var(--ds-gold-bright)] transition-colors">
                        {tGods(`${item.id}.name`)}
                      </span>
                      {selected && <Badge tone="gold" dot>Elegido</Badge>}
                    </div>
                    <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ds-gold)]/85">
                      {tRealms(item.realm)}
                    </div>
                    <div className="text-xs text-[var(--ds-ink-muted)] leading-snug pt-0.5">
                      {tGods(`${item.id}.bonus`)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-[var(--ds-terracotta-soft)] text-xs sm:text-sm"
          >
            {errorMsg}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-[var(--ds-border-hairline)]">
          <div className="text-xs sm:text-sm text-[var(--ds-ink-muted)] flex items-center gap-2">
            <span>{t('hasAccount')}</span>
            <Link
              href="/login"
              className="text-[var(--ds-gold-bright)] hover:text-[var(--ds-ink)] font-semibold transition-colors"
            >
              {t('goToLogin')}
            </Link>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={pending}
            className="w-full sm:w-auto"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{pending ? t('signingUp') : t('signupButton')}</span>
          </Button>
        </div>
      </form>
    </Surface>
  );
}
