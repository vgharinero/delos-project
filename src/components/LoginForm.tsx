'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { LogIn } from 'lucide-react';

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
    <form onSubmit={handleSubmit} className="glass-surface rounded-2xl p-6 sm:p-7 space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-[#f8f7f4]">
          {t('loginTitle')}
        </h1>
        <p className="text-sm sm:text-base text-[#c7cdd6]">{t('loginSubtitle')}</p>
      </div>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-[#f8f7f4]">{t('identifier')}</span>
        <input
          type="text"
          required
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-[#f8f7f4] text-base"
        />
      </label>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-[#f8f7f4]">{t('password')}</span>
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-[#f8f7f4] text-base"
        />
      </label>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-xl border border-rose-400/50 bg-rose-950/60 text-rose-100 text-sm"
        >
          {errorMsg}
        </div>
      )}

      <button
        type="submit"
        disabled={pending}
        className="alabaster-btn w-full py-3 rounded-xl font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
      >
        <LogIn className="w-5 h-5" />
        <span>{pending ? t('loggingIn') : t('loginButton')}</span>
      </button>

      <div className="pt-2 border-t border-white/10 text-sm text-[#c7cdd6] flex items-center justify-between gap-2">
        <span>{t('noAccount')}</span>
        <Link
          href="/signup"
          className="min-h-11 inline-flex items-center px-3 py-2 rounded-lg text-[#f3d98b] hover:text-white font-semibold"
        >
          {t('goToSignup')}
        </Link>
      </div>
    </form>
  );
}
