'use client';

import React, { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Dices, KeyRound, Rocket } from 'lucide-react';
import type { GodType, NightTruceMode } from '@/db/schema';
import { getGodPortraitPath } from '@/lib/game/art';
import { ALL_GODS, SPEED_PRESETS, type SpeedPresetId } from '@/lib/game/constants';
import { Badge, Button, Surface, TextInput } from '@/components/ds';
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
  const [nightTruceMode, setNightTruceMode] = useState<NightTruceMode>('OFF');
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
          nightTruceMode,
          nightTruceEnabled: nightTruceMode !== 'OFF',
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
        <Surface tier="gilded" elevation="surface" className="p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2 ds-title text-xl text-[var(--ds-gold-bright)]">
            <KeyRound className="w-4 h-4" />
            <span>{t('setupToken')}</span>
          </div>
          <p className="ds-caption">{t('setupTokenHint')}</p>
          <TextInput
            type="password"
            required
            value={setupToken}
            onChange={(e) => setSetupToken(e.target.value)}
            className="max-w-md ds-num"
          />
        </Surface>
      )}

      {/* Step 1: Universe & Seed Preview */}
      <Surface tier="frame" elevation="surface" className="p-5 sm:p-6 space-y-5">
        <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
          {t('stepUniverse')}
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="space-y-4">
            <TextInput
              label={t('universeName')}
              type="text"
              required
              minLength={2}
              maxLength={40}
              value={universeName}
              onChange={(e) => setUniverseName(e.target.value)}
            />

            <div className="space-y-1.5">
              <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                {t('mapSeed')}
              </span>
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <TextInput
                  type="text"
                  required
                  minLength={2}
                  maxLength={40}
                  value={mapSeed}
                  onChange={(e) => setMapSeed(e.target.value)}
                  className="flex-1 ds-num"
                />
                <Button variant="secondary" onClick={randomizeSeed}>
                  <Dices className="w-4 h-4 text-[var(--ds-gold)]" />
                  <span>{t('randomizeSeed')}</span>
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
              {t('previewTitle')}
            </span>
            <div className="h-52 rounded-[3px] overflow-hidden border border-[var(--ds-border-frame)] bg-[#0F2A43]">
              <HexMapCanvas seed={mapSeed || 'delos'} realm="OLYMPUS" previewOnly />
            </div>
          </div>
        </div>
      </Surface>

      {/* Step 2: Speeds & Rules */}
      <Surface tier="frame" elevation="surface" className="p-5 sm:p-6 space-y-5">
        <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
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
                className={`p-3.5 rounded-[3px] border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--ds-elevated)] border-[var(--ds-border-gilded)] text-[var(--ds-ink)]'
                    : 'ds-surface-recessed border-[var(--ds-border-frame)] hover:border-[var(--ds-gold)]/55 text-[var(--ds-ink-muted)]'
                }`}
              >
                <div className="ds-title text-lg text-[var(--ds-gold-bright)]">
                  {t(`presets.${id}.name`)}
                </div>
                <div className="text-xs mt-1">{t(`presets.${id}.desc`)}</div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <TextInput
            label={t('resourceSpeed')}
            type="number"
            min={0.5}
            max={500}
            step={0.5}
            value={resourceSpeed}
            onChange={(e) => setResourceSpeed(Number(e.target.value) || 1)}
            className="ds-num"
          />
          <TextInput
            label={t('buildSpeed')}
            type="number"
            min={0.5}
            max={500}
            step={0.5}
            value={buildSpeed}
            onChange={(e) => setBuildSpeed(Number(e.target.value) || 1)}
            className="ds-num"
          />
          <TextInput
            label={t('fleetSpeed')}
            type="number"
            min={0.5}
            max={200}
            step={0.5}
            value={fleetSpeed}
            onChange={(e) => setFleetSpeed(Number(e.target.value) || 1)}
            className="ds-num"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[var(--ds-border-hairline)]">
          <label className="block space-y-1.5">
            <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
              {t('pveDensity')}
            </span>
            <select
              value={pveDensity}
              onChange={(e) => setPveDensity(e.target.value as 'sparse' | 'normal' | 'abundant')}
              className="w-full h-10 px-3.5 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
            >
              <option value="sparse">{t('pveOptions.sparse')}</option>
              <option value="normal">{t('pveOptions.normal')}</option>
              <option value="abundant">{t('pveOptions.abundant')}</option>
            </select>
          </label>

          <div className="space-y-3">
            <label className="block space-y-1.5">
              <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                {t('nightTruceMode')}
              </span>
              <select
                value={nightTruceMode}
                onChange={(e) => setNightTruceMode(e.target.value as NightTruceMode)}
                className="w-full h-10 px-3.5 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
              >
                <option value="OFF">{t('nightTruceModes.OFF')}</option>
                <option value="DEFENSE_BONUS">{t('nightTruceModes.DEFENSE_BONUS')}</option>
                <option value="STRICT_BLOCK">{t('nightTruceModes.STRICT_BLOCK')}</option>
              </select>
            </label>
            {nightTruceMode !== 'OFF' && (
              <div className="flex items-center gap-3 text-xs text-[var(--ds-ink-muted)]">
                <span>{t('nightTruceHours')}:</span>
                <TextInput
                  type="number"
                  min={0}
                  max={23}
                  value={nightTruceStartHour}
                  onChange={(e) => setNightTruceStartHour(Number(e.target.value))}
                  aria-label="Start hour UTC"
                  className="w-20 ds-num"
                />
                <span>→</span>
                <TextInput
                  type="number"
                  min={0}
                  max={23}
                  value={nightTruceEndHour}
                  onChange={(e) => setNightTruceEndHour(Number(e.target.value))}
                  aria-label="End hour UTC"
                  className="w-20 ds-num"
                />
              </div>
            )}
          </div>
        </div>
      </Surface>

      {/* Step 3: Founder & Patron God */}
      <Surface tier="frame" elevation="surface" className="p-5 sm:p-6 space-y-5">
        <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
          {t('stepFounder')}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextInput
            label={t('username')}
            type="text"
            required
            minLength={3}
            maxLength={24}
            value={adminUsername}
            onChange={(e) => setAdminUsername(e.target.value)}
          />
          <TextInput
            label={t('email')}
            type="email"
            required
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
          />
          <TextInput
            label={t('password')}
            type="password"
            required
            minLength={6}
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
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
            {ALL_GODS.map((god) => {
              const selected = adminGod === god.id;
              return (
                <button
                  key={god.id}
                  type="button"
                  onClick={() => setAdminGod(god.id)}
                  className={`group rounded-[3px] border text-left transition-colors cursor-pointer overflow-hidden flex flex-col focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)] ${
                    selected
                      ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-elevated)] shadow-[0_0_20px_rgba(198,161,86,0.16)]'
                      : 'border-[var(--ds-border-frame)] bg-[var(--ds-surface)] hover:border-[var(--ds-gold)]/55'
                  }`}
                >
                  <div className="ds-art-fade-bottom h-32 w-full shrink-0">
                    <img
                      src={getGodPortraitPath(god.id)}
                      alt={tGods(`${god.id}.name`)}
                      className="ds-art-zoom absolute inset-0 w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="px-3.5 pt-1 pb-3.5 space-y-1.5 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="ds-title text-xl text-[var(--ds-ink)] leading-none group-hover:text-[var(--ds-gold-bright)] transition-colors">
                        {tGods(`${god.id}.name`)}
                      </span>
                      {selected && <Badge tone="gold" dot>Elegido</Badge>}
                    </div>
                    <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ds-gold)]/85">
                      {tRealms(god.realm)}
                    </div>
                    <div className="text-xs text-[var(--ds-ink-muted)] leading-snug pt-0.5">
                      {tGods(`${god.id}.bonus`)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </Surface>

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-[var(--ds-terracotta-soft)] text-sm font-medium"
        >
          {errorMsg}
        </div>
      )}

      <div className="flex justify-end">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submitting}
          className="w-full sm:w-auto"
        >
          <Rocket className="w-4 h-4" />
          <span>{submitting ? t('submitting') : t('submit')}</span>
        </Button>
      </div>
    </form>
  );
}
