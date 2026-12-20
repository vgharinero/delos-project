'use client';

import React, { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Crown,
  Lock,
  Sparkles,
  Swords,
} from 'lucide-react';
import type { EraNumber, MinorGodId } from '@/db/schema';
import type { CoreResourceKey } from '@/lib/game/constants';
import { Badge, Button, Modal, ResourceIcon, Surface } from '@/components/ds';
import { usePolis } from './PolisProvider';

const ERA_ID_BY_NUM: Record<EraNumber, 'ARCHAIC' | 'CLASSICAL' | 'HEROIC' | 'MYTHIC'> = {
  1: 'ARCHAIC',
  2: 'CLASSICAL',
  3: 'HEROIC',
  4: 'MYTHIC',
};

const COST_KEYS: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

export function EraAscensionModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const tProg = useTranslations('progression');
  const tBld = useTranslations('buildings');
  const tGods = useTranslations('gods');
  const tCommon = useTranslations('common');
  const tRes = useTranslations('resources');

  const {
    snapshot,
    progression,
    liveResources,
    busyAction,
    errorMsg,
    ascendEra,
  } = usePolis();

  const [selectedMinorGod, setSelectedMinorGod] = useState<MinorGodId | null>(
    null
  );

  const eraEval = progression?.eraAscension;
  const currentEraId = ERA_ID_BY_NUM[snapshot.era];
  const nextEraNum = eraEval?.nextEra ?? snapshot.nextEra;
  const nextEraId = nextEraNum ? ERA_ID_BY_NUM[nextEraNum] : null;
  const nextRoman = nextEraId ? tProg(`eras.${nextEraId}.roman`) : '';

  const needsChoice = Boolean(eraEval?.needsMinorGodChoice);
  const allowedMinorGods = useMemo(
    () => eraEval?.allowedMinorGods ?? null,
    [eraEval?.allowedMinorGods]
  );

  const activeChoice = useMemo<MinorGodId | null>(() => {
    if (!needsChoice || !allowedMinorGods) return null;
    if (selectedMinorGod && allowedMinorGods.includes(selectedMinorGod)) {
      return selectedMinorGod;
    }
    return null;
  }, [allowedMinorGods, needsChoice, selectedMinorGod]);

  const unlocks: string[] = nextEraId
    ? (tProg.raw(`eras.${nextEraId}.unlocks`) as string[])
    : [];

  const buildingChecks = useMemo(() => {
    if (!eraEval?.requirements) return [];
    const reqs = eraEval.requirements;
    const findLvl = (id: 'AGORA' | 'ACADEMY' | 'TEMPLE') =>
      snapshot.buildings.find((b) => b.type === id)?.level ?? 0;

    return [
      { id: 'AGORA' as const, required: reqs.agoraLevel, current: findLvl('AGORA') },
      { id: 'ACADEMY' as const, required: reqs.academyLevel, current: findLvl('ACADEMY') },
      { id: 'TEMPLE' as const, required: reqs.templeLevel, current: findLvl('TEMPLE') },
    ].filter((row) => row.required > 0);
  }, [eraEval?.requirements, snapshot.buildings]);

  const canConfirm = Boolean(
    eraEval?.canAscend && (!needsChoice || activeChoice !== null) && !busyAction
  );

  const handleConfirm = async () => {
    if (!canConfirm) return;
    const ok = await ascendEra(needsChoice ? activeChoice : null);
    if (ok) {
      setSelectedMinorGod(null);
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      eyebrow={tProg('eraModal.eyebrow')}
      title={tProg('eraModal.title')}
      subtitle={tProg('eraModal.subtitle')}
      closeLabel={tCommon('close')}
      footer={
        nextEraId ? (
          <>
            <Button
              variant="ghost"
              size="md"
              onClick={onClose}
              className="min-h-[44px]"
            >
              {tCommon('cancel')}
            </Button>
            <Button
              variant={canConfirm ? 'primary' : 'locked'}
              size="md"
              disabled={!canConfirm}
              loading={busyAction}
              onClick={() => void handleConfirm()}
              className="min-h-[44px]"
            >
              <Crown className="w-4 h-4" />
              <span>
                {busyAction
                  ? tProg('eraModal.ascending')
                  : tProg('eraModal.confirmCta', { roman: nextRoman })}
              </span>
            </Button>
          </>
        ) : (
          <Button
            variant="secondary"
            size="md"
            onClick={onClose}
            className="min-h-[44px]"
          >
            {tCommon('close')}
          </Button>
        )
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

      {!nextEraId ? (
        <Surface tier="frame" elevation="surface" className="p-6 text-center space-y-2">
          <Crown className="w-8 h-8 text-[var(--ds-gold-bright)] mx-auto" />
          <p className="ds-title text-2xl text-[var(--ds-gold-bright)]">
            {tProg(`eras.${currentEraId}.name`)}
          </p>
          <p className="text-sm text-[var(--ds-ink-muted)]">
            {tProg('eraModal.maxEraNotice')}
          </p>
        </Surface>
      ) : (
        <div className="space-y-4">
          {/* Era Transition Header */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-3">
            <Surface tier="hairline" elevation="recessed" className="p-3.5 space-y-1">
              <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">
                {tProg('eraModal.currentEra')}
              </div>
              <div className="ds-title text-xl text-[var(--ds-ink)]">
                {tProg(`eras.${currentEraId}.roman`)} · {tProg(`eras.${currentEraId}.name`)}
              </div>
              <div className="text-xs text-[var(--ds-ink-muted)]">
                {tProg(`eras.${currentEraId}.tagline`)}
              </div>
            </Surface>

            <div className="hidden sm:flex items-center justify-center text-[var(--ds-gold-bright)]">
              <ArrowRight className="w-5 h-5" />
            </div>

            <Surface tier="gilded" elevation="surface" className="p-3.5 space-y-1">
              <div className="ds-eyebrow text-[var(--ds-gold)]">
                {tProg('eraModal.targetEra')}
              </div>
              <div className="ds-title text-xl text-[var(--ds-gold-bright)]">
                {nextRoman} · {tProg(`eras.${nextEraId}.name`)}
              </div>
              <div className="text-xs text-[var(--ds-ink-muted)]">
                {tProg(`eras.${nextEraId}.tagline`)}
              </div>
            </Surface>
          </div>

          {/* Unlocks + Requirements */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <Surface tier="frame" elevation="surface" className="p-4 space-y-2.5">
              <div className="ds-eyebrow text-[var(--ds-gold)]">
                {tProg('eraModal.unlocksTitle')}
              </div>
              <ul className="space-y-2">
                {unlocks.map((line) => (
                  <li
                    key={line}
                    className="flex items-start gap-2 text-xs sm:text-[13px] text-[var(--ds-ink)]"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--ds-gold-bright)] mt-0.5 shrink-0" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </Surface>

            <Surface tier="frame" elevation="surface" className="p-4 space-y-3">
              <div className="ds-eyebrow text-[var(--ds-gold)]">
                {tProg('eraModal.requirementsTitle')}
              </div>

              <div className="space-y-1.5">
                {buildingChecks.map((req) => {
                  const met = req.current >= req.required;
                  return (
                    <div
                      key={req.id}
                      className={`flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-[2px] border ${
                        met
                          ? 'border-[var(--ds-olive)]/45 bg-[var(--ds-olive)]/10 text-[var(--ds-olive-soft)]'
                          : 'border-[var(--ds-terracotta)]/45 bg-[var(--ds-terracotta)]/10 text-[var(--ds-terracotta-soft)]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 font-medium">
                        {met ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {tProg('eraModal.buildingReq', {
                          building: tBld(`items.${req.id}.name`),
                          required: req.required,
                          current: req.current,
                        })}
                      </span>
                    </div>
                  );
                })}
              </div>

              {eraEval?.requirements && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {COST_KEYS.map((key) => {
                    const cost = eraEval.requirements!.cost[key];
                    const have = liveResources[key];
                    const affordable = have >= cost;
                    return (
                      <div
                        key={key}
                        className="ds-surface-recessed border border-[var(--ds-border-hairline)] rounded-[2px] px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="inline-flex items-center gap-1.5 text-[var(--ds-ink-muted)] truncate">
                          <ResourceIcon kind={key} size={14} />
                          <span>{tRes(key)}</span>
                        </span>
                        <span
                          className={`ds-num font-semibold ${
                            affordable
                              ? 'text-[var(--ds-ink)]'
                              : 'text-[var(--ds-terracotta-soft)]'
                          }`}
                        >
                          {cost.toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Surface>
          </div>

          {/* Minor God Selection (1st account ascent to Era II / III / IV) */}
          {needsChoice && allowedMinorGods && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="ds-title text-xl text-[var(--ds-gold-bright)]">
                    {tProg('eraModal.minorGodTitle')}
                  </h3>
                  <p className="text-xs text-[var(--ds-ink-muted)] mt-0.5">
                    {tProg('eraModal.minorGodSubtitle', {
                      majorGod: tGods(`${snapshot.god}.name`),
                      roman: nextRoman,
                    })}
                  </p>
                </div>
              </div>

              <div className="px-3.5 py-2.5 rounded-[2px] border border-[var(--ds-ochre)]/55 bg-[var(--ds-ochre)]/12 text-xs text-[var(--ds-ochre-soft)] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{tProg('eraModal.permanentWarning')}</span>
              </div>

              <div
                role="radiogroup"
                aria-label={tProg('eraModal.minorGodTitle')}
                className="grid grid-cols-1 md:grid-cols-2 gap-3"
              >
                {allowedMinorGods.map((godId) => {
                  const selected = activeChoice === godId;
                  const powerDef = progression?.divinePowers.find(
                    (p) => p.minorGodId === godId
                  );
                  return (
                    <button
                      key={godId}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setSelectedMinorGod(godId)}
                      className={`text-left rounded-[3px] p-4 transition-colors cursor-pointer min-h-[44px] focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)] ${
                        selected
                          ? 'bg-[var(--ds-elevated)] border-2 border-[var(--ds-gold-bright)] shadow-[0_0_24px_rgba(198,161,86,0.16)]'
                          : 'bg-[var(--ds-surface)] border border-[var(--ds-border-frame)] hover:border-[var(--ds-border-gilded)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[var(--ds-border-hairline)]">
                        <div>
                          <div className="ds-title text-2xl text-[var(--ds-gold-bright)] leading-none">
                            {tProg(`minorGods.${godId}.name`)}
                          </div>
                          <div className="text-xs text-[var(--ds-ink-subtle)] mt-1">
                            {tProg(`minorGods.${godId}.title`)}
                          </div>
                        </div>
                        {selected && <Badge tone="gold" dot>{tCommon('saved')}</Badge>}
                      </div>

                      <div className="pt-3 space-y-2.5 text-xs">
                        <div>
                          <div className="ds-eyebrow text-[var(--ds-olive-soft)]">
                            {tProg('eraModal.passiveLabel')}
                          </div>
                          <p className="text-[var(--ds-ink)] mt-0.5">
                            {tProg(`minorGods.${godId}.passive`)}
                          </p>
                        </div>

                        {powerDef && (
                          <div>
                            <div className="ds-eyebrow text-[var(--ds-lapis-soft)] flex items-center justify-between gap-2">
                              <span>{tProg('eraModal.powerLabel')}</span>
                              <span className="ds-num text-[var(--ds-ink-muted)] font-semibold normal-case tracking-normal">
                                {tProg('eraModal.faithCost', {
                                  amount: powerDef.faithCost,
                                })}{' '}
                                ·{' '}
                                {tProg('eraModal.cooldownLabel', {
                                  duration: fmtDuration(powerDef.cooldownSeconds),
                                })}
                              </span>
                            </div>
                            <p className="text-[var(--ds-ink)] font-semibold mt-0.5">
                              {tProg(`divinePowers.${powerDef.id}.name`)}
                            </p>
                            <p className="text-[var(--ds-ink-muted)] mt-0.5">
                              {tProg(`divinePowers.${powerDef.id}.effect`)}
                            </p>
                          </div>
                        )}

                        <div>
                          <div className="ds-eyebrow text-[var(--ds-ochre-soft)] flex items-center gap-1.5">
                            <Swords className="w-3 h-3" />
                            <span>{tProg('eraModal.mythicLabel')}</span>
                          </div>
                          <p className="text-[var(--ds-ink)] mt-0.5">
                            <span className="font-semibold">
                              {tProg(`minorGods.${godId}.mythicUnit`)}
                            </span>{' '}
                            <span className="text-[var(--ds-ink-muted)]">
                              — {tProg(`minorGods.${godId}.mythicRole`)}
                            </span>
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Account pact already chosen (2nd+ polis) */}
          {!needsChoice && eraEval?.chosenMinorGodId && (
            <Surface tier="hairline" elevation="recessed" className="p-3.5 flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--ds-ink-muted)]">
                {tProg('eraModal.alreadyChosenNote', {
                  roman: nextRoman,
                  minorGod: tProg(`minorGods.${eraEval.chosenMinorGodId}.name`),
                })}
              </span>
              <Badge tone="gold">
                {tProg(`minorGods.${eraEval.chosenMinorGodId}.name`)}
              </Badge>
            </Surface>
          )}
        </div>
      )}
    </Modal>
  );
}
