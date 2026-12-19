'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CheckCircle2, Save, ServerCog, Shield } from 'lucide-react';
import { SPEED_PRESETS, type SpeedPresetId } from '@/lib/game/constants';

export default function AdminConsolePage() {
  const t = useTranslations('admin');
  const tSetup = useTranslations('setup');
  const tCommon = useTranslations('common');

  const [universeName, setUniverseName] = useState('');
  const [resourceSpeed, setResourceSpeed] = useState(1);
  const [buildSpeed, setBuildSpeed] = useState(1);
  const [fleetSpeed, setFleetSpeed] = useState(1);
  const [nightTruceEnabled, setNightTruceEnabled] = useState(true);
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
          setNightTruceEnabled(data.nightTruceEnabled);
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
          nightTruceEnabled,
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
      <div className="glass-surface rounded-2xl p-6 text-base text-[#f3d98b]">
        {tCommon('loading')}
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-3xl mx-auto">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#f8f7f4] flex items-center gap-2.5">
          <ServerCog className="w-7 h-7 text-[#d9b664]" />
          <span>{t('title')}</span>
        </h1>
        <p className="text-sm sm:text-base text-[#c7cdd6]">{t('subtitle')}</p>
      </div>

      <section className="glass-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-[#f8f7f4]">
            {t('universeName')}
          </span>
          <input
            type="text"
            required
            minLength={2}
            maxLength={40}
            value={universeName}
            onChange={(e) => setUniverseName(e.target.value)}
            className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-[#f8f7f4]"
          />
        </label>

        <div className="space-y-2">
          <span className="text-sm font-medium text-[#f8f7f4] block">
            {t('quickPreset')}
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(['classic', 'heroic', 'titan', 'crazy'] as SpeedPresetId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => applyPreset(id)}
                className="glass-btn min-h-12 px-3 py-2 rounded-xl text-sm font-semibold text-[#f3d98b] cursor-pointer"
              >
                {tSetup(`presets.${id}.name`)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#f8f7f4]">
              {t('resourceSpeed')}
            </span>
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
            <span className="text-sm font-medium text-[#f8f7f4]">
              {t('buildSpeed')}
            </span>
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
            <span className="text-sm font-medium text-[#f8f7f4]">
              {t('fleetSpeed')}
            </span>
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

        <label className="flex items-center gap-3 min-h-11 cursor-pointer">
          <input
            type="checkbox"
            checked={nightTruceEnabled}
            onChange={(e) => setNightTruceEnabled(e.target.checked)}
            className="w-5 h-5 accent-[#d9b664]"
          />
          <span className="text-sm sm:text-base font-medium text-[#f8f7f4] inline-flex items-center gap-2">
            <Shield className="w-4 h-4 text-sky-300" />
            {t('nightTruce')}
          </span>
        </label>

        {savedBanner && (
          <div className="p-3 rounded-xl border border-emerald-400/50 bg-emerald-950/50 text-emerald-100 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{t('saveSuccess')}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="alabaster-btn px-6 py-3 rounded-xl font-bold text-base inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-5 h-5" />
            <span>{saving ? tCommon('saving') : tCommon('save')}</span>
          </button>
        </div>
      </section>
    </form>
  );
}
