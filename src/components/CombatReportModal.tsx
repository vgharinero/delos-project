'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Anchor,
  Check,
  Copy,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { Badge, Button, Modal, ResourceIcon, Surface } from '@/components/ds';
import type { CombatReportView } from './military-types';

function renderUnitCountList(
  counts: Record<string, number | undefined> | undefined,
  labelFn: (id: string) => string
) {
  const entries = Object.entries(counts ?? {}).filter(([, qty]) => (qty ?? 0) > 0);
  if (entries.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {entries.map(([id, qty]) => (
        <span
          key={id}
          className="ds-num inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-[11px] text-[var(--ds-ink-muted)]"
        >
          <span className="font-semibold text-[var(--ds-ink)]">
            {Math.round(qty ?? 0).toLocaleString()}×
          </span>
          <span>{labelFn(id)}</span>
        </span>
      ))}
    </div>
  );
}

export function CombatReportModal({
  report,
  reportId,
  shareToken,
  open,
  onClose,
}: {
  report?: CombatReportView | null;
  reportId?: string | null;
  shareToken?: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const tMil = useTranslations('military');
  const tMap = useTranslations('map');
  const tRealms = useTranslations('realms');
  const tCommon = useTranslations('common');

  const [fetchState, setFetchState] = useState<{
    key: string;
    report: CombatReportView | null;
    error: string | null;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  const requestKey =
    open && !report && reportId ? `${reportId}:${shareToken ?? ''}` : null;
  const activeReport =
    report ?? (fetchState && fetchState.key === requestKey ? fetchState.report : null);
  const error =
    fetchState && fetchState.key === requestKey ? fetchState.error : null;
  const loading = Boolean(requestKey && fetchState?.key !== requestKey);

  useEffect(() => {
    if (!requestKey || !reportId) return;
    let active = true;
    const url = shareToken
      ? `/api/reports/${encodeURIComponent(reportId)}?token=${encodeURIComponent(shareToken)}`
      : `/api/reports/${encodeURIComponent(reportId)}`;

    fetch(url, { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setFetchState({
            key: requestKey,
            report: null,
            error:
              data.code && tMil.has(`errors.${data.code}`)
                ? tMil(`errors.${data.code}`)
                : tMil('reportModal.notFound'),
          });
          return;
        }
        setFetchState({
          key: requestKey,
          report: data.report as CombatReportView,
          error: null,
        });
      })
      .catch(() => {
        if (active) {
          setFetchState({
            key: requestKey,
            report: null,
            error: tMil('reportModal.notFound'),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [requestKey, reportId, shareToken, tMil]);

  const handleCopyShareLink = async () => {
    if (!activeReport) return;
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    const link = `${origin}/game/military?report=${encodeURIComponent(activeReport.id)}&token=${encodeURIComponent(activeReport.shareToken)}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleCopyEmbed = async () => {
    if (!activeReport) return;
    try {
      await navigator.clipboard.writeText(activeReport.embedTag);
      setCopiedEmbed(true);
      window.setTimeout(() => setCopiedEmbed(false), 2200);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const unitName = (id: string) =>
    tMil.has(`units.${id}.name`) ? tMil(`units.${id}.name`) : id;
  const defenseName = (id: string) =>
    tMil.has(`defenses.${id}.name`) ? tMil(`defenses.${id}.name`) : id;

  const summary = activeReport?.summary;
  const navalPhase = summary?.navalPhase;
  const landPhase = summary?.landPhase;
  const loot = summary?.loot;
  const rebuiltDefenses = summary?.rebuiltDefenses ?? landPhase?.rebuiltDefenses;
  const transportsSunk = Boolean(
    summary?.transportsSunk ?? navalPhase?.transportsSunk
  );
  const ruinsOutcome = summary?.ruinsOutcome;

  const winnerTone =
    activeReport?.winner === 'attacker'
      ? 'olive'
      : activeReport?.winner === 'defender'
      ? 'terracotta'
      : 'ochre';

  const winnerTitle =
    activeReport?.winner === 'attacker'
      ? tMil('reportModal.victory')
      : activeReport?.winner === 'defender'
      ? tMil('reportModal.defeat')
      : tMil('reportModal.draw');

  const targetDisplay = activeReport?.targetNameKey &&
    tMap.has(`poiNames.${activeReport.targetNameKey}`)
    ? tMap(`poiNames.${activeReport.targetNameKey}`)
    : activeReport
    ? `${tRealms(activeReport.targetRealm)} (${activeReport.targetQ}, ${activeReport.targetR})`
    : tMil('reportModal.title');

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      eyebrow={tMil('reportModal.eyebrow')}
      title={activeReport ? targetDisplay : tMil('reportModal.title')}
      subtitle={
        activeReport
          ? `${tRealms(activeReport.targetRealm)} · (${activeReport.targetQ}, ${activeReport.targetR}) · ${new Date(activeReport.createdAt).toLocaleString()}`
          : undefined
      }
      closeLabel={tCommon('close')}
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
          {activeReport ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  const id = activeReport.id;
                  onClose();
                  router.push(
                    `/game/forum?category=HALL_OF_BATTLES&embed=${encodeURIComponent(`report:${id}`)}`
                  );
                }}
                className="min-h-[44px]"
              >
                <ScrollText className="w-4 h-4" />
                <span>{tMil('actions.publishToForum')}</span>
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => void handleCopyShareLink()}
                className="min-h-[44px]"
              >
                {copiedLink ? (
                  <Check className="w-4 h-4 text-[var(--ds-olive-soft)]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>
                  {copiedLink
                    ? tMil('actions.copiedShareLink')
                    : tMil('actions.copyShareLink')}
                </span>
              </Button>
              <Button
                variant="ghost"
                size="md"
                onClick={() => void handleCopyEmbed()}
                className="min-h-[44px]"
              >
                {copiedEmbed ? (
                  <Check className="w-4 h-4 text-[var(--ds-olive-soft)]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>
                  {copiedEmbed
                    ? tMil('actions.copiedEmbed')
                    : `${tMil('actions.copyEmbed')} (${activeReport.embedTag})`}
                </span>
              </Button>
            </div>
          ) : (
            <div />
          )}

          <Button
            variant="primary"
            size="md"
            onClick={onClose}
            className="min-h-[44px]"
          >
            {tMil('actions.close')}
          </Button>
        </div>
      }
    >
      {loading && (
        <Surface tier="hairline" elevation="recessed" className="p-8 text-center text-sm text-[var(--ds-ink-muted)]">
          {tMil('reportModal.loading')}
        </Surface>
      )}

      {!loading && error && (
        <div className="px-4 py-3 rounded-[3px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-sm text-[var(--ds-terracotta-soft)]">
          {error}
        </div>
      )}

      {!loading && activeReport && (
        <div className="space-y-4">
          {/* Outcome Header Banner */}
          <Surface
            tier="gilded"
            elevation="surface"
            className="p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[2px] border border-[var(--ds-border-gilded)] bg-[var(--ds-recessed)] flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5 text-[var(--ds-gold-bright)]" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={winnerTone} dot>
                    {winnerTitle}
                  </Badge>
                  <Badge tone={activeReport.isNaval ? 'lapis' : 'ochre'}>
                    {activeReport.isNaval
                      ? tMil('movements.navalTag')
                      : tMil('movements.landTag')}
                  </Badge>
                </div>
                <div className="text-xs text-[var(--ds-ink-muted)] mt-1">
                  {tMil('reportModal.terrainLabel')}:{' '}
                  <span className="font-semibold text-[var(--ds-ink)]">
                    {tMap(`terrains.${activeReport.terrain}`)}
                  </span>
                  {' · '}
                  {tMap(`combatModifiers.${activeReport.terrain}`)}
                </div>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">
                {tMil('reportModal.gloryLabel')}
              </div>
              <div className="ds-num text-xl font-bold text-[var(--ds-gold-bright)]">
                +{Math.round(summary?.glory ?? 0).toLocaleString()}
              </div>
            </div>
          </Surface>

          {/* Ruins Outcome (if applicable) */}
          {ruinsOutcome?.outcome && (
            <Surface
              tier="frame"
              elevation="recessed"
              className="p-3.5 flex flex-wrap items-center gap-3"
            >
              <Sparkles className="w-4 h-4 text-[var(--ds-gold-bright)] shrink-0" />
              <div className="min-w-0">
                <div className="ds-eyebrow text-[var(--ds-gold)]">
                  {tMil('reportModal.ruinsTitle')}
                </div>
                <div className="text-sm font-semibold text-[var(--ds-ink)]">
                  {tMil(`reportModal.ruinsOutcomes.${ruinsOutcome.outcome}`)}
                </div>
              </div>
            </Surface>
          )}

          {/* Revealed Doctrines */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Surface tier="hairline" elevation="recessed" className="p-3.5 space-y-1">
              <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">
                {tMil('reportModal.attackerDoctrine')}
              </div>
              <div className="ds-title text-lg text-[var(--ds-gold-bright)]">
                {tMil(`doctrines.${activeReport.attackerDoctrine}.name`)}
              </div>
              <p className="text-[11px] text-[var(--ds-ink-muted)] leading-snug">
                {tMil(`doctrines.${activeReport.attackerDoctrine}.desc`)}
              </p>
            </Surface>

            <Surface tier="hairline" elevation="recessed" className="p-3.5 space-y-1">
              <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">
                {tMil('reportModal.defenderDoctrine')}
              </div>
              <div className="ds-title text-lg text-[var(--ds-lapis-soft)]">
                {tMil(`doctrines.${activeReport.defenderDoctrine}.name`)}
              </div>
              <p className="text-[11px] text-[var(--ds-ink-muted)] leading-snug">
                {tMil(`doctrines.${activeReport.defenderDoctrine}.desc`)}
              </p>
            </Surface>
          </div>

          {/* PHASE 1: Naval Clash */}
          <Surface tier="frame" elevation="surface" className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Anchor className="w-4 h-4 text-[var(--ds-lapis-soft)]" />
                <h3 className="ds-title text-lg text-[var(--ds-ink)]">
                  {tMil('reportModal.phaseNaval')}
                </h3>
              </div>
              <Badge tone={navalPhase?.executed ? 'lapis' : 'neutral'}>
                {navalPhase?.executed
                  ? `${navalPhase.rounds.length} ${tMil('reportModal.roundHeader')}`
                  : tMil('reportModal.phaseSkipped')}
              </Badge>
            </div>

            {transportsSunk && (
              <div className="p-3 rounded-[3px] border border-[var(--ds-terracotta)]/70 bg-[var(--ds-terracotta)]/14 flex items-start gap-2.5 text-xs text-[var(--ds-terracotta-soft)]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">
                    {tMil('reportModal.sunkenTransportsTitle')}
                  </div>
                  <p className="mt-0.5 leading-snug opacity-90">
                    {tMil('reportModal.sunkenTransportsBody')}
                  </p>
                </div>
              </div>
            )}

            {navalPhase?.executed ? (
              <div className="space-y-3">
                {navalPhase.rounds.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs ds-num border-collapse">
                      <thead>
                        <tr className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)] border-b border-[var(--ds-border-hairline)]">
                          <th className="py-1.5 pr-3 text-left">{tMil('reportModal.roundHeader')}</th>
                          <th className="py-1.5 px-2 text-right">{tMil('reportModal.atkPower')}</th>
                          <th className="py-1.5 px-2 text-right">{tMil('reportModal.defPower')}</th>
                          <th className="py-1.5 px-2 text-right">{tMil('reportModal.atkLoss')}</th>
                          <th className="py-1.5 px-2 text-right">{tMil('reportModal.defLoss')}</th>
                          <th className="py-1.5 pl-2 text-right">{tMil('reportModal.remaining')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--ds-border-hairline)]">
                        {navalPhase.rounds.map((r) => (
                          <tr key={r.round} className="text-[var(--ds-ink-muted)]">
                            <td className="py-1.5 pr-3 font-semibold text-[var(--ds-ink)]">#{r.round}</td>
                            <td className="py-1.5 px-2 text-right text-[var(--ds-gold-bright)]">{Math.round(r.attackerAttack).toLocaleString()}</td>
                            <td className="py-1.5 px-2 text-right text-[var(--ds-lapis-soft)]">{Math.round(r.defenderAttack).toLocaleString()}</td>
                            <td className="py-1.5 px-2 text-right text-[var(--ds-terracotta-soft)]">−{r.attackerLosses}</td>
                            <td className="py-1.5 px-2 text-right text-[var(--ds-olive-soft)]">−{r.defenderLosses}</td>
                            <td className="py-1.5 pl-2 text-right">{r.attackerUnitsRemaining} / {r.defenderUnitsRemaining}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-terracotta-soft)]">
                      {tMil('reportModal.lossesLabel')} (Atk)
                    </div>
                    {renderUnitCountList(navalPhase.attackerLosses, unitName) ?? (
                      <span className="text-[var(--ds-ink-subtle)]">—</span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-olive-soft)]">
                      {tMil('reportModal.lossesLabel')} (Def)
                    </div>
                    {renderUnitCountList(navalPhase.defenderLosses, unitName) ?? (
                      <span className="text-[var(--ds-ink-subtle)]">—</span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--ds-ink-subtle)]">
                {tMil('reportModal.noNavalCombat')}
              </p>
            )}
          </Surface>

          {/* PHASE 2: Land Battle */}
          <Surface tier="frame" elevation="surface" className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Swords className="w-4 h-4 text-[var(--ds-gold-bright)]" />
                <h3 className="ds-title text-lg text-[var(--ds-ink)]">
                  {tMil('reportModal.phaseLand')}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {landPhase?.finalWallBonus ? (
                  <Badge tone="pewter">
                    {tMil('reportModal.wallBonus', {
                      pct: Math.round(landPhase.finalWallBonus * 100),
                    })}
                  </Badge>
                ) : null}
                <Badge tone={landPhase?.executed ? 'gold' : 'neutral'}>
                  {landPhase?.executed
                    ? `${landPhase.rounds.length} ${tMil('reportModal.roundHeader')}`
                    : tMil('reportModal.phaseSkipped')}
                </Badge>
              </div>
            </div>

            {landPhase?.executed && landPhase.rounds.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs ds-num border-collapse">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)] border-b border-[var(--ds-border-hairline)]">
                      <th className="py-1.5 pr-3 text-left">{tMil('reportModal.roundHeader')}</th>
                      <th className="py-1.5 px-2 text-right">{tMil('reportModal.atkPower')}</th>
                      <th className="py-1.5 px-2 text-right">{tMil('reportModal.defPower')}</th>
                      <th className="py-1.5 px-2 text-right">{tMil('reportModal.atkLoss')}</th>
                      <th className="py-1.5 px-2 text-right">{tMil('reportModal.defLoss')}</th>
                      <th className="py-1.5 pl-2 text-right">{tMil('reportModal.remaining')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ds-border-hairline)]">
                    {landPhase.rounds.map((r) => (
                      <tr key={r.round} className="text-[var(--ds-ink-muted)]">
                        <td className="py-1.5 pr-3 font-semibold text-[var(--ds-ink)]">#{r.round}</td>
                        <td className="py-1.5 px-2 text-right text-[var(--ds-gold-bright)]">{Math.round(r.attackerAttack).toLocaleString()}</td>
                        <td className="py-1.5 px-2 text-right text-[var(--ds-lapis-soft)]">{Math.round(r.defenderAttack).toLocaleString()}</td>
                        <td className="py-1.5 px-2 text-right text-[var(--ds-terracotta-soft)]">−{r.attackerLosses}</td>
                        <td className="py-1.5 px-2 text-right text-[var(--ds-olive-soft)]">−{r.defenderLosses}</td>
                        <td className="py-1.5 pl-2 text-right">{r.attackerUnitsRemaining} / {r.defenderUnitsRemaining}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-terracotta-soft)]">
                  {tMil('reportModal.lossesLabel')} (Atk)
                </div>
                {renderUnitCountList(summary?.attackerLosses, unitName) ?? (
                  <span className="text-[var(--ds-ink-subtle)]">—</span>
                )}
              </div>
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-olive-soft)]">
                  {tMil('reportModal.lossesLabel')} (Def)
                </div>
                {renderUnitCountList(summary?.defenderLosses, unitName) ?? (
                  <span className="text-[var(--ds-ink-subtle)]">—</span>
                )}
              </div>
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-gold-bright)]">
                  {tMil('reportModal.survivorsLabel')} (Atk)
                </div>
                {renderUnitCountList(summary?.attackerSurvivors, unitName) ?? (
                  <span className="text-[var(--ds-ink-subtle)]">—</span>
                )}
              </div>
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-lapis-soft)]">
                  {tMil('reportModal.survivorsLabel')} (Def)
                </div>
                {renderUnitCountList(summary?.defenderSurvivors, unitName) ?? (
                  <span className="text-[var(--ds-ink-subtle)]">—</span>
                )}
              </div>
            </div>

            {/* Rebuilt Fixed Defenses */}
            <div className="pt-2.5 border-t border-[var(--ds-border-hairline)] space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ds-ink-muted)]">
                <Shield className="w-3.5 h-3.5 text-[var(--ds-pewter-soft)]" />
                <span>{tMil('reportModal.rebuiltTitle')}</span>
              </div>
              {renderUnitCountList(rebuiltDefenses, defenseName) ?? (
                <p className="text-[11px] text-[var(--ds-ink-subtle)]">
                  {tMil('reportModal.rebuiltEmpty')}
                </p>
              )}
            </div>
          </Surface>

          {/* PHASE 3: Loot */}
          <Surface tier="frame" elevation="surface" className="p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="ds-title text-lg text-[var(--ds-ink)]">
                {tMil('reportModal.phaseLoot')}
              </h3>
              {loot && typeof loot.cargoCapacity === 'number' && (
                <span className="ds-num text-xs text-[var(--ds-ink-subtle)]">
                  {tMil('reportModal.cargoUsed', {
                    used: Math.round(loot.totalLooted ?? 0).toLocaleString(),
                    cap: Math.round(loot.cargoCapacity).toLocaleString(),
                  })}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 ds-num text-xs">
              {(
                [
                  ['wood', loot?.wood ?? 0],
                  ['stone', loot?.stone ?? 0],
                  ['grain', loot?.grain ?? 0],
                  ['gold', loot?.gold ?? 0],
                  ['relics', loot?.relics ?? 0],
                  ['ambrosia', loot?.ambrosia ?? 0],
                ] as const
              ).map(([kind, amt]) => (
                <div
                  key={kind}
                  className="p-2.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] flex items-center gap-2"
                >
                  <ResourceIcon kind={kind} size={15} />
                  <span
                    className={`font-semibold ${
                      amt > 0
                        ? kind === 'relics'
                          ? 'text-[var(--ds-ochre-soft)]'
                          : kind === 'ambrosia'
                          ? 'text-[var(--ds-tyrian-soft)]'
                          : 'text-[var(--ds-ink)]'
                        : 'text-[var(--ds-ink-subtle)]'
                    }`}
                  >
                    {Math.round(amt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </Surface>
        </div>
      )}
    </Modal>
  );
}
