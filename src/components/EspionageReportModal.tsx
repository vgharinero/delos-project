'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Building2,
  Check,
  Copy,
  Eye,
  EyeOff,
  FlaskConical,
  Shield,
  ShieldAlert,
  Swords,
} from 'lucide-react';
import { Badge, Button, Modal, ResourceIcon, Surface } from '@/components/ds';
import type { EspionageReportView } from './military-types';

function renderCountChips(
  counts: Record<string, number | undefined> | undefined,
  labelFn: (id: string) => string,
  emptyLabel: string,
  prefixLevel = false
) {
  const entries = Object.entries(counts ?? {}).filter(([, qty]) => (qty ?? 0) > 0);
  if (entries.length === 0) {
    return (
      <p className="text-[11px] text-[var(--ds-ink-subtle)]">{emptyLabel}</p>
    );
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {entries.map(([id, qty]) => (
        <span
          key={id}
          className="ds-num inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-[11px] text-[var(--ds-ink-muted)]"
        >
          <span>{labelFn(id)}</span>
          <span className="font-semibold text-[var(--ds-ink)]">
            {prefixLevel
              ? `Lv. ${Math.round(qty ?? 0)}`
              : `${Math.round(qty ?? 0).toLocaleString()}×`}
          </span>
        </span>
      ))}
    </div>
  );
}

export function EspionageReportModal({
  report,
  reportId,
  shareToken,
  open,
  onClose,
}: {
  report?: EspionageReportView | null;
  reportId?: string | null;
  shareToken?: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const tMil = useTranslations('military');
  const tBld = useTranslations('buildings');
  const tProg = useTranslations('progression');
  const tRealms = useTranslations('realms');
  const tCommon = useTranslations('common');

  const [fetchState, setFetchState] = useState<{
    key: string;
    report: EspionageReportView | null;
    error: string | null;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  const requestKey =
    open && !report && reportId ? `${reportId}:${shareToken ?? ''}` : null;
  const activeReport =
    report ??
    (fetchState && fetchState.key === requestKey ? fetchState.report : null);
  const error =
    fetchState && fetchState.key === requestKey ? fetchState.error : null;
  const loading = Boolean(requestKey && fetchState?.key !== requestKey);

  useEffect(() => {
    if (!requestKey || !reportId) return;
    let active = true;
    const url = shareToken
      ? `/api/espionage/${encodeURIComponent(reportId)}?token=${encodeURIComponent(shareToken)}`
      : `/api/espionage/${encodeURIComponent(reportId)}`;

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
                : tMil('espionageModal.notFound'),
          });
          return;
        }
        setFetchState({
          key: requestKey,
          report: data.report as EspionageReportView,
          error: null,
        });
      })
      .catch(() => {
        if (active) {
          setFetchState({
            key: requestKey,
            report: null,
            error: tMil('espionageModal.notFound'),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [requestKey, reportId, shareToken, tMil]);

  const handleCopyShareLink = async () => {
    if (!activeReport?.shareToken) return;
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    const link = `${origin}/game/military?tab=espionage&espionage=${encodeURIComponent(activeReport.id)}&token=${encodeURIComponent(activeReport.shareToken)}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleCopyEmbed = async () => {
    if (!activeReport?.embedTag) return;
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
  const buildingName = (id: string) =>
    tBld.has(`items.${id}.name`) ? tBld(`items.${id}.name`) : id;
  const techName = (id: string) =>
    tProg.has(`techs.${id}.name`) ? tProg(`techs.${id}.name`) : id;

  const isDefenderAlert = activeReport?.role === 'defender';
  const payload = activeReport?.payload ?? {};
  const revealedDoctrine =
    activeReport?.doctrineRevealed && payload.defensiveDoctrine
      ? payload.defensiveDoctrine
      : null;

  const targetCoordLabel = activeReport
    ? `${tRealms(activeReport.targetRealm)} (${activeReport.targetQ}, ${activeReport.targetR})`
    : tMil('espionageModal.title');

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      eyebrow={tMil('espionageModal.eyebrow')}
      title={activeReport ? targetCoordLabel : tMil('espionageModal.title')}
      subtitle={
        activeReport
          ? new Date(activeReport.createdAt).toLocaleString()
          : undefined
      }
      closeLabel={tCommon('close')}
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
          {activeReport?.shareToken && !isDefenderAlert ? (
            <div className="flex flex-wrap items-center gap-2">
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
              {activeReport.embedTag && (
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
              )}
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
        <Surface
          tier="hairline"
          elevation="recessed"
          className="p-8 text-center text-sm text-[var(--ds-ink-muted)]"
        >
          {tMil('espionageModal.loading')}
        </Surface>
      )}

      {!loading && error && (
        <div className="px-4 py-3 rounded-[3px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-sm text-[var(--ds-terracotta-soft)]">
          {error}
        </div>
      )}

      {!loading && activeReport && (
        <div className="space-y-4">
          {/* Status Banner */}
          <Surface
            tier={isDefenderAlert ? 'frame' : activeReport.success ? 'gilded' : 'frame'}
            elevation="surface"
            className="p-4 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {isDefenderAlert ? (
                  <Badge tone="ochre" dot>
                    <span className="inline-flex items-center gap-1">
                      <ShieldAlert className="w-3 h-3" />
                      {tMil('espionageModal.roleDefender')}
                    </span>
                  </Badge>
                ) : activeReport.role === 'shared' ? (
                  <Badge tone="lapis" dot>
                    {tMil('espionageModal.roleShared')}
                  </Badge>
                ) : (
                  <Badge tone="gold" dot>
                    {tMil('espionageModal.roleAttacker')}
                  </Badge>
                )}

                {!isDefenderAlert && (
                  <Badge tone={activeReport.success ? 'olive' : 'terracotta'}>
                    {activeReport.success
                      ? tMil('espionageModal.outcomeSuccess')
                      : tMil('espionageModal.outcomeFailed')}
                  </Badge>
                )}

                {!isDefenderAlert && (
                  <Badge tone="pewter">
                    {tMil('espionageModal.tierBadge', {
                      tier: activeReport.intelTier,
                    })}
                  </Badge>
                )}
              </div>

              <span className="ds-num text-xs text-[var(--ds-ink-subtle)]">
                {tMil('espionageModal.scoutsLost', {
                  count: activeReport.scoutsLost,
                })}
              </span>
            </div>

            {isDefenderAlert ? (
              <div className="p-3 rounded-[2px] border border-[var(--ds-ochre)]/50 bg-[var(--ds-ochre)]/10 text-xs text-[var(--ds-ochre-soft)] flex items-start gap-2.5">
                <EyeOff className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold">
                    {activeReport.success
                      ? tMil('espionageModal.defenderAlertTitle')
                      : tMil('espionageModal.defenderCaughtTitle')}
                  </div>
                  <p className="leading-snug opacity-90">
                    {tMil('espionageModal.defenderAlertBody')}
                  </p>
                </div>
              </div>
            ) : !activeReport.success ? (
              <div className="p-3 rounded-[2px] border border-[var(--ds-terracotta)]/55 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold">
                    {tMil('espionageModal.failedBannerTitle')}
                  </div>
                  <p className="leading-snug opacity-90">
                    {tMil('espionageModal.failedBannerBody', {
                      count: activeReport.scoutsLost,
                    })}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-[var(--ds-ink-muted)]">
                <Eye className="w-4 h-4 text-[var(--ds-gold)] shrink-0" />
                <span>
                  {tMil(`espionageModal.tierDescriptions.${activeReport.intelTier}`)}
                </span>
              </div>
            )}
          </Surface>

          {/* Non-redacted Intel Sections */}
          {!isDefenderAlert && activeReport.success && (
            <>
              {/* Revealed Defensive Doctrine */}
              <Surface
                tier={revealedDoctrine ? 'gilded' : 'hairline'}
                elevation={revealedDoctrine ? 'surface' : 'recessed'}
                className="p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-[var(--ds-gold)]" />
                    <span className="ds-eyebrow text-[var(--ds-gold)]">
                      {tMil('espionageModal.doctrineSection')}
                    </span>
                  </div>
                  {revealedDoctrine ? (
                    <Badge tone="gold">
                      {tMil(`doctrines.${revealedDoctrine}.short`)}
                    </Badge>
                  ) : (
                    <Badge tone="pewter">
                      {tMil('espionageModal.doctrineHidden')}
                    </Badge>
                  )}
                </div>
                {revealedDoctrine ? (
                  <p className="text-xs text-[var(--ds-ink-muted)] leading-snug">
                    <strong className="text-[var(--ds-ink)]">
                      {tMil(`doctrines.${revealedDoctrine}.name`)}
                    </strong>{' '}
                    — {tMil(`doctrines.${revealedDoctrine}.strongAgainst`)}
                  </p>
                ) : (
                  <p className="text-[11px] text-[var(--ds-ink-subtle)]">
                    {tMil('espionageModal.doctrineHiddenHint')}
                  </p>
                )}
              </Surface>

              {/* Tier 1: Resources */}
              {activeReport.intelTier >= 1 && payload.resources && (
                <Surface tier="frame" elevation="surface" className="p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="ds-eyebrow text-[var(--ds-gold)]">
                      {tMil('espionageModal.resourcesSection')}
                    </span>
                    <Badge tone="olive">
                      {tMil('espionageModal.tierBadge', { tier: 1 })}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 ds-num text-xs">
                    {(
                      ['wood', 'stone', 'grain', 'gold', 'faith'] as const
                    ).map((k) => (
                      <div
                        key={k}
                        className="px-2.5 py-2 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] flex items-center gap-1.5"
                      >
                        <ResourceIcon kind={k} size={14} />
                        <span className="font-semibold text-[var(--ds-ink)]">
                          {Math.floor(payload.resources?.[k] ?? 0).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </Surface>
              )}

              {/* Tier 2: Garrison Units & Fixed Defenses */}
              {activeReport.intelTier >= 2 && (
                <Surface tier="frame" elevation="surface" className="p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Swords className="w-4 h-4 text-[var(--ds-lapis-soft)]" />
                      <span className="ds-eyebrow text-[var(--ds-lapis-soft)]">
                        {tMil('espionageModal.militarySection')}
                      </span>
                    </div>
                    <Badge tone="lapis">
                      {tMil('espionageModal.tierBadge', { tier: 2 })}
                    </Badge>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                      {tMil('espionageModal.garrisonUnits')}
                    </div>
                    {renderCountChips(
                      payload.units as Record<string, number | undefined>,
                      unitName,
                      tMil('espionageModal.noneObserved')
                    )}
                  </div>

                  <div className="pt-2 border-t border-[var(--ds-border-hairline)] space-y-1.5">
                    <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                      {tMil('espionageModal.fixedDefenses')}
                    </div>
                    {renderCountChips(
                      payload.defenses as Record<string, number | undefined>,
                      defenseName,
                      tMil('espionageModal.noneObserved')
                    )}
                  </div>
                </Surface>
              )}

              {/* Tier 3: Buildings & Technologies */}
              {activeReport.intelTier >= 3 && (
                <Surface tier="frame" elevation="surface" className="p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-[var(--ds-gold-bright)]" />
                      <span className="ds-eyebrow text-[var(--ds-gold-bright)]">
                        {tMil('espionageModal.infrastructureSection')}
                      </span>
                    </div>
                    <Badge tone="gold">
                      {tMil('espionageModal.tierBadge', { tier: 3 })}
                    </Badge>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                      {tMil('espionageModal.buildingsLabel')}
                    </div>
                    {renderCountChips(
                      payload.buildings as Record<string, number | undefined>,
                      buildingName,
                      tMil('espionageModal.noneObserved'),
                      true
                    )}
                  </div>

                  <div className="pt-2 border-t border-[var(--ds-border-hairline)] space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                      <FlaskConical className="w-3 h-3" />
                      <span>{tMil('espionageModal.techsLabel')}</span>
                    </div>
                    {renderCountChips(
                      payload.techs,
                      techName,
                      tMil('espionageModal.noneObserved'),
                      true
                    )}
                  </div>
                </Surface>
              )}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
