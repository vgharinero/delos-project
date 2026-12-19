'use client';

import React, { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Dices, KeyRound, Rocket, Shield } from 'lucide-react';
import type { GodType } from '@/db/schema';
import { ALL_GODS, SPEED_PRESETS, type SpeedPresetId } from '@/lib/game/constants';
import { ClassicalMedallion } from './ClassicalMedallions';
import { HexMapCanvas } from './HexMapCanvas';

export function SetupWizard({ requiresToken = false }: { requiresToken?: boolean }) {
  const t = useTranslations('setup');
  const tGods = useTranslations('gods');
  const tRealms = useTranslations('realms');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();

  const [setupToken, setSetupToken] = useState('');
  const [universeName, setUniverseName] = useState('Delos I');
  const [mapSeed, setMapSeed] = useState('aegean-dawn-42');
  const [selectedPreset, setSelectedPreset] = useState<SpeedPresetId>('heroic');
  const [resourceSpeed, setResourceSpeed] = useState<number>(SPEED_PRESETS.heroic.resourceSpeed);
  const [buildSpeed, setBuildSpeed] = useState<number>(SPEED_PRESETS.heroic.buildSpeed);
  const [fleetSpeed, setFleetSpeed] = useState<number>(SPEED_PRESETS.heroic.fleetSpeed);
  const [pveDensity, setPveDensity] = useState<'sparse' | 'normal' | 'abundant'>('normal');
  const [nightTruceEnabled, setNightTruceEnabled] = useState(true);
  const [nightTruceStartHour, setNightTruceStartHour] = useState(0);
  const [nightTruceEndHour, setNightTruceEndHour] = useState(7);

  const [adminUsername, setAdminUsername] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [polisName, setPolisName] = useState('');
  const [adminGod, setAdminGod] = useState<GodType>('ZEUS');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function applyPreset(presetId: SpeedPresetId) {
    const preset = SPEED_PRESETS[presetId];
    setSelectedPreset(presetId);
    setResourceSpeed(preset.resourceSpeed);
    setBuildSpeed(preset.buildSpeed);
    setFleetSpeed(preset.fleetSpeed);
  }

  function randomizeSeed() {
    const words = ['delos', 'aegean', 'argo', 'olympus', 'athena', 'triton', 'sparta', 'delphi'];
    const word = words[Math.floor(Math.random() * words.length)];
    const num = Math.floor(100 + Math.random() * 900);
    setMapSeed(`${word}-${num}`);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          setupToken: requiresToken ? setupToken : undefined,
          universeName,
          mapSeed,
          resourceSpeed,
          buildSpeed,
          fleetSpeed,
          pveDensity,
          nightTruceEnabled,
          nightTruceStartHour,
          nightTruceEndHour,
          adminUsername,
          adminEmail,
          adminPassword,
          adminGod,
          polisName: polisName.trim() || undefined,
          locale: locale === 'es' ? 'es' : 'en',
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        setErrorMsg(
          res.status === 403
            ? t('setupTokenInvalid')
            : payload.error || tCommon('errorGeneric')
        );
        setSubmitting(false);
        return;
      }

      router.push('/game');
      router.refresh();
    } catch {
      setErrorMsg(tCommon('errorGeneric'));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {requiresToken && (
        <section className="glass-surface rounded-2xl p-5 sm:p-6 space-y-3 border border-[#d9b664]/45">
          <div className="flex items-center gap-2 text-base font-bold text-[#f3d98b]">
            <KeyRound className="w-5 h-5" />
            <span>{t('setupToken')}</span>
          </div>
          <p className="text-sm text-[#c7cdd6]">{t('setupTokenHint')}</p>
          <input
            type="password"
            required
            value={setupToken}
            onChange={(e) => setSetupToken(e.target.value)}
            className="w-full max-w-md min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-[#f8f7f4] font-mono"
          />
        </section>
      )}

      {/* Step 1: Universe & Seed Preview */}
      <section className="glass-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <h2 className="text-xl font-bold text-[#f8f7f4]">
          {t('stepUniverse')}
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#f8f7f4]">{t('universeName')}</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={40}
                value={universeName}
                onChange={(e) => setUniverseName(e.target.value)}
                className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-[#f8f7f4] text-base"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-sm font-medium text-[#f8f7f4] block">{t('mapSeed')}</span>
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={40}
                  value={mapSeed}
                  onChange={(e) => setMapSeed(e.target.value)}
                  className="flex-1 min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 font-mono text-[#f8f7f4] text-base"
                />
                <button
                  type="button"
                  onClick={randomizeSeed}
                  className="glass-btn px-4 py-2.5 rounded-xl inline-flex items-center gap-2 text-sm font-semibold cursor-pointer"
                >
                  <Dices className="w-4 h-4 text-[#d9b664]" />
                  <span>{t('randomizeSeed')}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-sm font-medium text-[#c7cdd6] block">
              {t('previewTitle')}
            </span>
            <div className="h-52 rounded-xl overflow-hidden border border-white/15 bg-[#0F2A43]">
              <HexMapCanvas seed={mapSeed || 'delos'} realm="OLYMPUS" previewOnly />
            </div>
          </div>
        </div>
      </section>

      {/* Step 2: Speeds & Rules */}
      <section className="glass-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <h2 className="text-xl font-bold text-[#f8f7f4]">
          {t('stepSpeeds')}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(['classic', 'heroic', 'titan', 'crazy'] as SpeedPresetId[]).map((id) => {
            const active = selectedPreset === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => applyPreset(id)}
                className={`min-h-20 p-3.5 rounded-xl border text-left transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'bg-white/15 border-[#d9b664] text-[#f8f7f4]'
                    : 'bg-black/35 border-white/10 hover:border-white/25 text-[#c7cdd6]'
                }`}
              >
                <div className="font-bold text-base text-[#f3d98b]">
                  {t(`presets.${id}.name`)}
                </div>
                <div className="text-sm mt-1">{t(`presets.${id}.desc`)}</div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#f8f7f4]">{t('resourceSpeed')}</span>
            <input
              type="number"
              min={0.5}
              max={500}
              step={0.5}
              value={resourceSpeed}
              onChange={(e) => setResourceSpeed(Number(e.target.value) || 1)}
              className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 font-mono tabular-nums text-[#f8f7f4]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#f8f7f4]">{t('buildSpeed')}</span>
            <input
              type="number"
              min={0.5}
              max={500}
              step={0.5}
              value={buildSpeed}
              onChange={(e) => setBuildSpeed(Number(e.target.value) || 1)}
              className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 font-mono tabular-nums text-[#f8f7f4]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#f8f7f4]">{t('fleetSpeed')}</span>
            <input
              type="number"
              min={0.5}
              max={200}
              step={0.5}
              value={fleetSpeed}
              onChange={(e) => setFleetSpeed(Number(e.target.value) || 1)}
              className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 font-mono tabular-nums text-[#f8f7f4]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#f8f7f4]">{t('pveDensity')}</span>
            <select
              value={pveDensity}
              onChange={(e) => setPveDensity(e.target.value as 'sparse' | 'normal' | 'abundant')}
              className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-[#101216] border border-white/15 text-[#f8f7f4] text-base"
            >
              <option value="sparse">{t('pveOptions.sparse')}</option>
              <option value="normal">{t('pveOptions.normal')}</option>
              <option value="abundant">{t('pveOptions.abundant')}</option>
            </select>
          </label>

          <div className="space-y-2">
            <label className="flex items-center gap-3 min-h-11 cursor-pointer">
              <input
                type="checkbox"
                checked={nightTruceEnabled}
                onChange={(e) => setNightTruceEnabled(e.target.checked)}
                className="w-5 h-5 accent-[#d9b664]"
              />
              <span className="text-sm font-medium text-[#f8f7f4] inline-flex items-center gap-2">
                <Shield className="w-4 h-4 text-sky-300" />
                {t('nightTruce')}
              </span>
            </label>
            {nightTruceEnabled && (
              <div className="flex items-center gap-3 text-sm text-[#c7cdd6]">
                <span>{t('nightTruceHours')}:</span>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={nightTruceStartHour}
                  onChange={(e) => setNightTruceStartHour(Number(e.target.value))}
                  aria-label="Start hour UTC"
                  className="w-20 min-h-11 px-2.5 rounded-xl bg-black/50 border border-white/15 font-mono tabular-nums text-[#f8f7f4]"
                />
                <span>→</span>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={nightTruceEndHour}
                  onChange={(e) => setNightTruceEndHour(Number(e.target.value))}
                  aria-label="End hour UTC"
                  className="w-20 min-h-11 px-2.5 rounded-xl bg-black/50 border border-white/15 font-mono tabular-nums text-[#f8f7f4]"
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Step 3: Founder & Patron God */}
      <section className="glass-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <h2 className="text-xl font-bold text-[#f8f7f4]">
          {t('stepFounder')}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#f8f7f4]">{t('username')}</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={24}
              value={adminUsername}
              onChange={(e) => setAdminUsername(e.target.value)}
              className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-[#f8f7f4]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#f8f7f4]">{t('email')}</span>
            <input
              type="email"
              required
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-[#f8f7f4]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#f8f7f4]">{t('password')}</span>
            <input
              type="password"
              required
              minLength={6}
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-[#f8f7f4]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#f8f7f4]">{t('polisName')}</span>
            <input
              type="text"
              maxLength={32}
              placeholder="Delos"
              value={polisName}
              onChange={(e) => setPolisName(e.target.value)}
              className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-[#f8f7f4]"
            />
          </label>
        </div>

        <div className="space-y-2.5">
          <span className="text-sm font-medium text-[#f8f7f4] block">{t('chooseGod')}</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ALL_GODS.map((god) => {
              const selected = adminGod === god.id;
              return (
                <button
                  key={god.id}
                  type="button"
                  onClick={() => setAdminGod(god.id)}
                  className={`p-4 rounded-xl border text-left transition-colors duration-150 cursor-pointer min-h-24 flex items-start gap-3 ${
                    selected
                      ? 'bg-white/14 border-[#d9b664]'
                      : 'bg-black/35 border-white/10 hover:border-white/25'
                  }`}
                >
                  <ClassicalMedallion id={god.id} className="w-12 h-12 shrink-0" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-base text-[#f8f7f4]">
                        {tGods(`${god.id}.name`)}
                      </span>
                      <span className="laurel-badge px-2 py-0.5 rounded text-sm">
                        {tRealms(god.realm)}
                      </span>
                    </div>
                    <div className="text-sm text-[#f3d98b] mt-0.5">
                      {tGods(`${god.id}.title`)}
                    </div>
                    <div className="text-sm text-[#c7cdd6] mt-1.5">
                      {tGods(`${god.id}.bonus`)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-rose-400/50 bg-rose-950/60 text-rose-100 text-sm font-medium"
        >
          {errorMsg}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="alabaster-btn w-full sm:w-auto px-8 py-3.5 rounded-xl font-bold text-base inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
        >
          <Rocket className="w-5 h-5" />
          <span>{submitting ? t('submitting') : t('submit')}</span>
        </button>
      </div>
    </form>
  );
}
