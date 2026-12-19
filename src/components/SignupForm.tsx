'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import type { GodType } from '@/db/schema';
import { ALL_GODS } from '@/lib/game/constants';
import { ClassicalMedallion } from './ClassicalMedallions';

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
    <form onSubmit={handleSubmit} className="glass-surface rounded-2xl p-6 sm:p-7 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#f8f7f4]">
          {t('signupTitle')}
        </h1>
        <p className="text-sm sm:text-base text-[#c7cdd6]">{t('signupSubtitle')}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-[#f8f7f4]">{t('username')}</span>
          <input
            type="text"
            required
            minLength={3}
            maxLength={24}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-[#f8f7f4]"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-[#f8f7f4]">{t('email')}</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-[#f8f7f4]"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-[#f8f7f4]">{t('password')}</span>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-[#f8f7f4]"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-[#f8f7f4]">{t('polisName')}</span>
          <input
            type="text"
            maxLength={32}
            placeholder="New Delos"
            value={polisName}
            onChange={(e) => setPolisName(e.target.value)}
            className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-[#f8f7f4]"
          />
        </label>
      </div>

      <div className="space-y-2.5">
        <span className="text-sm font-medium text-[#f8f7f4] block">{t('chooseGod')}</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ALL_GODS.map((item) => {
            const selected = god === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setGod(item.id)}
                className={`p-4 rounded-xl border text-left transition-colors duration-150 cursor-pointer min-h-24 flex items-start gap-3 ${
                  selected
                    ? 'bg-white/14 border-[#d9b664]'
                    : 'bg-black/35 border-white/10 hover:border-white/25'
                }`}
              >
                <ClassicalMedallion id={item.id} className="w-12 h-12 shrink-0" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-base text-[#f8f7f4]">
                      {tGods(`${item.id}.name`)}
                    </span>
                    <span className="laurel-badge px-2 py-0.5 rounded text-sm">
                      {tRealms(item.realm)}
                    </span>
                  </div>
                  <div className="text-sm text-[#f3d98b] mt-0.5">
                    {tGods(`${item.id}.title`)}
                  </div>
                  <div className="text-sm text-[#c7cdd6] mt-1.5">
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
          className="p-3 rounded-xl border border-rose-400/50 bg-rose-950/60 text-rose-100 text-sm"
        >
          {errorMsg}
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-white/10">
        <div className="text-sm text-[#c7cdd6] flex items-center gap-2">
          <span>{t('hasAccount')}</span>
          <Link
            href="/login"
            className="min-h-11 inline-flex items-center px-2 text-[#f3d98b] hover:text-white font-semibold"
          >
            {t('goToLogin')}
          </Link>
        </div>

        <button
          type="submit"
          disabled={pending}
          className="alabaster-btn w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <ShieldCheck className="w-5 h-5" />
          <span>{pending ? t('signingUp') : t('signupButton')}</span>
        </button>
      </div>
    </form>
  );
}
