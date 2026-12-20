'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CheckCircle2, Save, ServerCog } from 'lucide-react';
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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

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
    try {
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
        }),
      });
      if (res.ok) {
        setSavedBanner(true);
      }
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
        <div className="ds-eyebrow text-[var(--ds-gold)]">Administración en vivo</div>
        <h1 className="ds-display text-3xl text-[var(--ds-ink)] flex items-center gap-2.5">
          <ServerCog className="w-6 h-6 text-[var(--ds-gold)]" />
          <span>{t('title')}</span>
        </h1>
        <p className="ds-body text-sm text-[var(--ds-ink-muted)]">{t('subtitle')}</p>
      </div>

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

        <div className="pt-2 border-t border-[var(--ds-border-hairline)]">
          <label className="block space-y-1.5 max-w-md">
            <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
              {t('nightTruceMode')}
            </span>
            <select
              value={nightTruceMode}
              onChange={(e) => setNightTruceMode(e.target.value as NightTruceMode)}
              className="w-full h-10 px-3.5 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
            >
              <option value="OFF">{tSetup('nightTruceModes.OFF')}</option>
              <option value="DEFENSE_BONUS">{tSetup('nightTruceModes.DEFENSE_BONUS')}</option>
              <option value="STRICT_BLOCK">{tSetup('nightTruceModes.STRICT_BLOCK')}</option>
            </select>
          </label>
        </div>

        {savedBanner && (
          <div className="p-3 rounded-[2px] border border-[var(--ds-olive)]/55 bg-[var(--ds-olive)]/12 text-[var(--ds-olive-soft)] text-xs sm:text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{t('saveSuccess')}</span>
          </div>
        )}

        <div className="flex justify-end">
          <Button type="submit" variant="primary" size="lg" loading={saving}>
            <Save className="w-4 h-4" />
            <span>{saving ? tCommon('saving') : tCommon('save')}</span>
          </Button>
        </div>
      </Surface>
    </form>
  );
}
