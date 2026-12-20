'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CheckCircle2, Flag, Save, Scale, ServerCog, Shield } from 'lucide-react';
import { SPEED_PRESETS, type SpeedPresetId } from '@/lib/game/constants';
import type { NightTruceMode } from '@/db/schema';
import { Button, Surface, TextInput } from '@/components/ds';

export default function AdminConsolePage() {
  const t = useTranslations('admin');
  const tSetup = useTranslations('setup');
  const tCommon = useTranslations('common');

  const [universeName, setUniverseName] = useState('');
  const [resourceSpeed, setResourceSpeed] = useState(1);
  const [buildSpeed, setBuildSpeed] = useState(1);
  const [fleetSpeed, setFleetSpeed] = useState(1);
  const [nightTruceMode, setNightTruceMode] = useState<NightTruceMode>('OFF');
  const [newbieProtectionEnabled, setNewbieProtectionEnabled] = useState(true);
  const [newbieProtectionMaxPoints, setNewbieProtectionMaxPoints] = useState(500);
  const [newbieProtectionRatio, setNewbieProtectionRatio] = useState(0.2);
  const [antiBashingEnabled, setAntiBashingEnabled] = useState(true);
  const [antiBashingMaxAttacksPerDay, setAntiBashingMaxAttacksPerDay] = useState(6);
  const [basePolisCap, setBasePolisCap] = useState(2);
  const [maxPolisCap, setMaxPolisCap] = useState(8);
  const [marketMinRatio, setMarketMinRatio] = useState(0.5);
  const [marketMaxRatio, setMarketMaxRatio] = useState(2.0);
  const [npcDailyCapPerMarketLevel, setNpcDailyCapPerMarketLevel] = useState(500);
  const [antiPushingMaxDailyGift, setAntiPushingMaxDailyGift] = useState(2000);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setUniverseName(data.universeName);
          setResourceSpeed(data.resourceSpeed);
          setBuildSpeed(data.buildSpeed);
          setFleetSpeed(data.fleetSpeed);
          setNightTruceMode(
            data.nightTruceMode ?? (data.nightTruceEnabled ? 'STRICT_BLOCK' : 'OFF')
          );
          if (typeof data.newbieProtectionEnabled === 'boolean') {
            setNewbieProtectionEnabled(data.newbieProtectionEnabled);
          }
          if (typeof data.newbieProtectionMaxPoints === 'number') {
            setNewbieProtectionMaxPoints(data.newbieProtectionMaxPoints);
          }
          if (typeof data.newbieProtectionRatio === 'number') {
            setNewbieProtectionRatio(data.newbieProtectionRatio);
          }
          if (typeof data.antiBashingEnabled === 'boolean') {
            setAntiBashingEnabled(data.antiBashingEnabled);
          }
          if (typeof data.antiBashingMaxAttacksPerDay === 'number') {
            setAntiBashingMaxAttacksPerDay(data.antiBashingMaxAttacksPerDay);
          }
          if (typeof data.basePolisCap === 'number') {
            setBasePolisCap(data.basePolisCap);
          }
          if (typeof data.maxPolisCap === 'number') {
            setMaxPolisCap(data.maxPolisCap);
          }
          if (typeof data.marketMinRatio === 'number') {
            setMarketMinRatio(data.marketMinRatio);
          }
          if (typeof data.marketMaxRatio === 'number') {
            setMarketMaxRatio(data.marketMaxRatio);
          }
          if (typeof data.npcDailyCapPerMarketLevel === 'number') {
            setNpcDailyCapPerMarketLevel(data.npcDailyCapPerMarketLevel);
          }
          if (typeof data.antiPushingMaxDailyGift === 'number') {
            setAntiPushingMaxDailyGift(data.antiPushingMaxDailyGift);
          }
        }
      })
      .finally(() => setLoading(false));
  }, []);

  function applyPreset(id: SpeedPresetId) {
    const p = SPEED_PRESETS[id];
    setResourceSpeed(p.resourceSpeed);
    setBuildSpeed(p.buildSpeed);
    setFleetSpeed(p.fleetSpeed);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setSavedBanner(false);
    setErrorBanner(null);
    try {
      const clampedBase = Math.max(1, Math.min(20, Math.floor(basePolisCap)));
      const clampedMax = Math.max(clampedBase, Math.min(50, Math.floor(maxPolisCap)));

      const res = await fetch('/api/admin/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          universeName,
          resourceSpeed,
          buildSpeed,
          fleetSpeed,
          nightTruceMode,
          nightTruceEnabled: nightTruceMode !== 'OFF',
          newbieProtectionEnabled,
          newbieProtectionMaxPoints: Math.max(
            0,
            Math.min(1000000, Math.floor(newbieProtectionMaxPoints))
          ),
          newbieProtectionRatio: Math.max(
            0.01,
            Math.min(1, Number(newbieProtectionRatio) || 0.2)
          ),
          antiBashingEnabled,
          antiBashingMaxAttacksPerDay: Math.max(
            1,
            Math.min(100, Math.floor(antiBashingMaxAttacksPerDay))
          ),
          basePolisCap: clampedBase,
          maxPolisCap: clampedMax,
          marketMinRatio: Math.max(0.1, Math.min(1, Number(marketMinRatio) || 0.5)),
          marketMaxRatio: Math.max(1, Math.min(10, Number(marketMaxRatio) || 2.0)),
          npcDailyCapPerMarketLevel: Math.max(
            50,
            Math.min(100000, Math.floor(npcDailyCapPerMarketLevel))
          ),
          antiPushingMaxDailyGift: Math.max(
            0,
            Math.min(1000000, Math.floor(antiPushingMaxDailyGift))
          ),
        }),
      });
      if (res.ok) {
        setBasePolisCap(clampedBase);
        setMaxPolisCap(clampedMax);
        setSavedBanner(true);
      } else {
        setErrorBanner(tCommon('errorGeneric'));
      }
    } catch {
      setErrorBanner(tCommon('errorGeneric'));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <Surface tier="frame" elevation="surface" className="p-6 text-sm text-[var(--ds-gold-bright)] max-w-3xl mx-auto">
        {tCommon('loading')}
      </Surface>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-3xl mx-auto">
      <div className="space-y-1">
        <div className="ds-eyebrow text-[var(--ds-gold)]">{t('eyebrow')}</div>
        <h1 className="ds-display text-3xl text-[var(--ds-ink)] flex items-center gap-2.5">
          <ServerCog className="w-6 h-6 text-[var(--ds-gold)]" />
          <span>{t('title')}</span>
        </h1>
        <p className="ds-body text-sm text-[var(--ds-ink-muted)]">{t('subtitle')}</p>
      </div>

      {/* Core Universe & Speeds */}
      <Surface tier="gilded" elevation="surface" ornate className="p-5 sm:p-6 space-y-5">
        <TextInput
          label={t('universeName')}
          type="text"
          required
          minLength={2}
          maxLength={40}
          value={universeName}
          onChange={(e) => setUniverseName(e.target.value)}
        />

        <div className="space-y-2">
          <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
            {t('quickPreset')}
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(['classic', 'heroic', 'titan', 'crazy'] as SpeedPresetId[]).map((id) => (
              <Button
                key={id}
                variant="secondary"
                size="sm"
                onClick={() => applyPreset(id)}
                className="min-h-[44px] sm:min-h-[36px]"
              >
                {tSetup(`presets.${id}.name`)}
              </Button>
            ))}
          </div>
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
      </Surface>

      {/* PvP Fair-Play & Protection Rules */}
      <Surface tier="frame" elevation="surface" className="p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[var(--ds-gold)]" />
          <h2 className="ds-eyebrow text-[var(--ds-gold)]">
            {t('fairPlayTitle')}
          </h2>
        </div>

        <label className="block space-y-1.5 max-w-md">
          <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
            {t('nightTruceMode')}
          </span>
          <select
            value={nightTruceMode}
            onChange={(e) => setNightTruceMode(e.target.value as NightTruceMode)}
            className="w-full min-h-[44px] px-3.5 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
          >
            <option value="OFF">{tSetup('nightTruceModes.OFF')}</option>
            <option value="DEFENSE_BONUS">{tSetup('nightTruceModes.DEFENSE_BONUS')}</option>
            <option value="STRICT_BLOCK">{tSetup('nightTruceModes.STRICT_BLOCK')}</option>
          </select>
        </label>

        {/* Newbie Protection */}
        <div className="pt-3 border-t border-[var(--ds-border-hairline)] space-y-3">
          <label className="flex items-center gap-3 p-3 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={newbieProtectionEnabled}
              onChange={(e) => setNewbieProtectionEnabled(e.target.checked)}
              className="w-4 h-4 accent-[var(--ds-gold)]"
            />
            <span className="text-xs text-[var(--ds-ink)]">
              <span className="font-semibold block">
                {t('newbieProtectionEnabled')}
              </span>
              <span className="text-[11px] text-[var(--ds-ink-subtle)]">
                {t('newbieProtectionHint')}
              </span>
            </span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextInput
              label={t('newbieProtectionMaxPoints')}
              type="number"
              min={0}
              max={1000000}
              step={100}
              disabled={!newbieProtectionEnabled}
              value={newbieProtectionMaxPoints}
              onChange={(e) =>
                setNewbieProtectionMaxPoints(Math.max(0, Number(e.target.value) || 0))
              }
              className="ds-num"
            />
            <TextInput
              label={t('newbieProtectionRatio')}
              type="number"
              min={0.01}
              max={1}
              step={0.05}
              disabled={!newbieProtectionEnabled}
              value={newbieProtectionRatio}
              onChange={(e) =>
                setNewbieProtectionRatio(
                  Math.max(0.01, Math.min(1, Number(e.target.value) || 0.2))
                )
              }
              className="ds-num"
            />
          </div>
        </div>

        {/* Anti-Bashing */}
        <div className="pt-3 border-t border-[var(--ds-border-hairline)] space-y-3">
          <label className="flex items-center gap-3 p-3 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={antiBashingEnabled}
              onChange={(e) => setAntiBashingEnabled(e.target.checked)}
              className="w-4 h-4 accent-[var(--ds-gold)]"
            />
            <span className="text-xs text-[var(--ds-ink)]">
              <span className="font-semibold block">
                {t('antiBashingEnabled')}
              </span>
              <span className="text-[11px] text-[var(--ds-ink-subtle)]">
                {t('antiBashingHint')}
              </span>
            </span>
          </label>

          <div className="max-w-xs">
            <TextInput
              label={t('antiBashingMaxAttacksPerDay')}
              type="number"
              min={1}
              max={100}
              step={1}
              disabled={!antiBashingEnabled}
              value={antiBashingMaxAttacksPerDay}
              onChange={(e) =>
                setAntiBashingMaxAttacksPerDay(
                  Math.max(1, Math.min(100, Number(e.target.value) || 6))
                )
              }
              className="ds-num"
            />
          </div>
        </div>
      </Surface>

      {/* Colonization Caps */}
      <Surface tier="frame" elevation="surface" className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Flag className="w-4 h-4 text-[var(--ds-gold)]" />
          <h2 className="ds-eyebrow text-[var(--ds-gold)]">
            {t('colonizationTitle')}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextInput
            label={t('basePolisCap')}
            type="number"
            min={1}
            max={20}
            step={1}
            value={basePolisCap}
            onChange={(e) =>
              setBasePolisCap(Math.max(1, Math.min(20, Number(e.target.value) || 2)))
            }
            className="ds-num"
          />
          <TextInput
            label={t('maxPolisCap')}
            type="number"
            min={1}
            max={50}
            step={1}
            value={maxPolisCap}
            onChange={(e) =>
              setMaxPolisCap(Math.max(1, Math.min(50, Number(e.target.value) || 8)))
            }
            className="ds-num"
          />
        </div>
      </Surface>

      {/* Market & Anti-Pushing */}
      <Surface tier="frame" elevation="surface" className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-[var(--ds-gold)]" />
          <h2 className="ds-eyebrow text-[var(--ds-gold)]">
            {t('marketTitle')}
          </h2>
        </div>
        <p className="text-xs text-[var(--ds-ink-subtle)]">
          {t('marketHint')}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextInput
            label={t('marketMinRatio')}
            type="number"
            min={0.1}
            max={1}
            step={0.1}
            value={marketMinRatio}
            onChange={(e) =>
              setMarketMinRatio(
                Math.max(0.1, Math.min(1, Number(e.target.value) || 0.5))
              )
            }
            className="ds-num"
          />
          <TextInput
            label={t('marketMaxRatio')}
            type="number"
            min={1}
            max={10}
            step={0.1}
            value={marketMaxRatio}
            onChange={(e) =>
              setMarketMaxRatio(
                Math.max(1, Math.min(10, Number(e.target.value) || 2.0))
              )
            }
            className="ds-num"
          />
          <TextInput
            label={t('npcDailyCapPerMarketLevel')}
            type="number"
            min={50}
            max={100000}
            step={50}
            value={npcDailyCapPerMarketLevel}
            onChange={(e) =>
              setNpcDailyCapPerMarketLevel(
                Math.max(50, Math.min(100000, Number(e.target.value) || 500))
              )
            }
            className="ds-num"
          />
          <TextInput
            label={t('antiPushingMaxDailyGift')}
            type="number"
            min={0}
            max={1000000}
            step={100}
            value={antiPushingMaxDailyGift}
            onChange={(e) =>
              setAntiPushingMaxDailyGift(
                Math.max(0, Math.min(1000000, Number(e.target.value) || 0))
              )
            }
            className="ds-num"
          />
        </div>
      </Surface>

      {errorBanner && (
        <div
          role="alert"
          className="p-3 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-[var(--ds-terracotta-soft)] text-xs sm:text-sm"
        >
          {errorBanner}
        </div>
      )}

      {savedBanner && (
        <div className="p-3 rounded-[2px] border border-[var(--ds-olive)]/55 bg-[var(--ds-olive)]/12 text-[var(--ds-olive-soft)] text-xs sm:text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t('saveSuccess')}</span>
        </div>
      )}

      <div className="flex justify-end">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={saving}
          className="min-h-[44px]"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? tCommon('saving') : tCommon('save')}</span>
        </Button>
      </div>
    </form>
  );
}
