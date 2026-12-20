'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Clock, MapPin, ShieldAlert, Sparkles } from 'lucide-react';
import type { ProgressionStateSnapshot } from '@/lib/game/progression-actions';
import { Badge, Button, Modal, ResourceIcon, Surface } from '@/components/ds';
import { usePolis } from './PolisProvider';

export type DivinePowerViewItem = ProgressionStateSnapshot['divinePowers'][number];

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s <= 0) return '0s';
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

export function DivinePowerModal({
  power,
  open,
  onClose,
}: {
  power: DivinePowerViewItem | null;
  open: boolean;
  onClose: () => void;
}) {
  const tProg = useTranslations('progression');
  const tRealms = useTranslations('realms');
  const tCommon = useTranslations('common');

  const { snapshot, liveResources, busyAction, errorMsg, castPower } = usePolis();

  if (!power) return null;

  const isPolisBuff = power.effectMode === 'polis_buff';
  const affordable = liveResources.faith >= power.faithCost;
  const canInvoke = Boolean(power.canCast && affordable && isPolisBuff && !busyAction);

  const handleInvoke = async () => {
    if (!canInvoke) return;
    const ok = await castPower(power.id);
    if (ok) {
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      eyebrow={tProg('divinePowerModal.eyebrow')}
      title={tProg(`divinePowers.${power.id}.name`)}
      subtitle={tProg(`divinePowers.${power.id}.desc`)}
      closeLabel={tCommon('close')}
      footer={
        <>
          <Button
            variant="ghost"
            size="md"
            onClick={onClose}
            className="min-h-[44px]"
          >
            {tProg('divinePowerModal.closeCta')}
          </Button>
          {isPolisBuff && (
            <Button
              variant={canInvoke ? 'primary' : 'locked'}
              size="md"
              disabled={!canInvoke}
              loading={busyAction}
              onClick={() => void handleInvoke()}
              className="min-h-[44px]"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {busyAction
                  ? tProg('divinePowerModal.invoking')
                  : tProg('divinePowerModal.confirmCta', {
                      name: tProg(`divinePowers.${power.id}.name`),
                    })}
              </span>
            </Button>
          )}
        </>
      }
    >
      {errorMsg && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-[3px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)]"
        >
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="gold">{tProg(`minorGods.${power.minorGodId}.name`)}</Badge>
        <Badge tone="lapis">{tProg(`powerScopes.${power.scope}`)}</Badge>
        <Badge tone="pewter">{tProg(`powerCategories.${power.category}`)}</Badge>
      </div>

      {/* Effect Card */}
      <Surface tier="gilded" elevation="surface" className="p-4 space-y-1.5">
        <div className="ds-eyebrow text-[var(--ds-gold)]">
          {tProg('divinePowerModal.effectLabel')}
        </div>
        <p className="ds-title text-xl text-[var(--ds-ink)]">
          {tProg(`divinePowers.${power.id}.effect`)}
        </p>
      </Surface>

      {/* Target Polis or Phase 2 notice */}
      {isPolisBuff ? (
        <Surface tier="hairline" elevation="recessed" className="p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <MapPin className="w-4 h-4 text-[var(--ds-gold-bright)] shrink-0" />
            <div className="min-w-0">
              <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">
                {tProg('divinePowerModal.targetPolis')}
              </div>
              <div className="text-sm font-semibold text-[var(--ds-ink)] truncate">
                {snapshot.name} · {tRealms(snapshot.realm)} ({snapshot.q}, {snapshot.r})
              </div>
            </div>
          </div>
        </Surface>
      ) : (
        <div className="px-3.5 py-3 rounded-[3px] border border-[var(--ds-ochre)]/50 bg-[var(--ds-ochre)]/10 text-xs text-[var(--ds-ochre-soft)] flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{tProg('divinePowerModal.contractNotice')}</span>
        </div>
      )}

      {/* Cost / Duration / Cooldown Metrics */}
      <div className="grid grid-cols-3 gap-2.5 text-xs">
        <Surface tier="hairline" elevation="recessed" className="p-3 space-y-1">
          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
            {tProg('divinePowerModal.costLabel')}
          </div>
          <div
            className={`ds-num text-sm font-bold inline-flex items-center gap-1 ${
              affordable
                ? 'text-[var(--ds-lapis-soft)]'
                : 'text-[var(--ds-terracotta-soft)]'
            }`}
          >
            <ResourceIcon kind="faith" size={14} />
            <span>{power.faithCost}</span>
          </div>
          <div className="text-[10px] text-[var(--ds-ink-subtle)] ds-num">
            {tProg('divinePowerModal.faithAvailable', {
              current: Math.round(liveResources.faith),
            })}
          </div>
        </Surface>

        <Surface tier="hairline" elevation="recessed" className="p-3 space-y-1">
          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
            {tProg('divinePowerModal.durationLabel')}
          </div>
          <div className="ds-num text-sm font-bold text-[var(--ds-ink)] inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-[var(--ds-gold-bright)]" />
            <span>
              {power.durationSeconds > 0
                ? fmtDuration(power.durationSeconds)
                : tProg('researchPage.instantLabel')}
            </span>
          </div>
        </Surface>

        <Surface tier="hairline" elevation="recessed" className="p-3 space-y-1">
          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
            {tProg('divinePowerModal.cooldownLabel')}
          </div>
          <div className="ds-num text-sm font-bold text-[var(--ds-ink)]">
            {fmtDuration(power.cooldownSeconds)}
          </div>
        </Surface>
      </div>
    </Modal>
  );
}
