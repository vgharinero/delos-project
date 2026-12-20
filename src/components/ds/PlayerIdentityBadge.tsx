'use client';

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Award, LogOut, Settings } from 'lucide-react';
import { RESOURCE_ART } from '@/lib/game/art';
import { ResourceIcon } from './GameIcons';
import { Surface } from './Surface';

const emptySubscribe = () => () => {};

export type PlayerPointsBreakdown = {
  buildings: number;
  research: number;
  army: number;
  fleet: number;
  defense: number;
};

export type PlayerIdentityLabels = {
  buildings: string;
  research: string;
  army: string;
  fleet: string;
  defense: string;
  leader: string;
  leaderOf: (count: number) => string;
  tiedWith: (rank: number) => string;
  gapToNext: (points: string, rank: number) => string;
  patronDeity: string;
  pointsBreakdown: string;
  total: string;
  pts: string;
  ambrosia: string;
  stored: string;
  capacity: string;
  unlimited: string;
  source: string;
  sourceValue: string;
  openRankingAria: string;
  openWardrobeAria: string;
  openWardrobeHint?: string;
  openRankingHint?: string;
};

type PlayerIdentityBadgeProps = {
  username: string;
  allianceTag?: string;
  godName?: string;
  godBonus?: string;
  rank: number;
  totalPlayers?: number;
  points: number;
  pointsToNextRank?: number | null;
  ambrosia: number;
  avatarSrc?: string;
  breakdown: PlayerPointsBreakdown;
  layout?: 'header' | 'sidebar';
  onOpenProfile?: () => void;
  onOpenWardrobe?: () => void;
  labels?: PlayerIdentityLabels;
};

export function PlayerIdentityBadge({
  username,
  allianceTag,
  godName,
  godBonus,
  rank,
  totalPlayers,
  points,
  pointsToNextRank = null,
  ambrosia,
  avatarSrc = '/art/gods/zeus.jpg',
  breakdown,
  layout = 'header',
  onOpenProfile,
  onOpenWardrobe,
  labels,
}: PlayerIdentityBadgeProps) {
  const [open, setOpen] = useState(false);
  const [ambrosiaHovered, setAmbrosiaHovered] = useState(false);
  const [ambrosiaTipCoords, setAmbrosiaTipCoords] = useState<{ left: number; top: number } | null>(null);
  const [pointsHovered, setPointsHovered] = useState(false);
  const [pointsTipCoords, setPointsTipCoords] = useState<{ left: number; top: number } | null>(null);
  const [godHovered, setGodHovered] = useState(false);
  const [godTipCoords, setGodTipCoords] = useState<{ left: number; top: number } | null>(null);
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const isSidebar = layout === 'sidebar';

  const calcSideTip = (el: HTMLElement, width = 248, estHeight = 148) => {
    const rect = el.getBoundingClientRect();
    const pad = 12;
    const left =
      rect.right + 12 + width > window.innerWidth - pad
        ? Math.max(pad, rect.left)
        : rect.right + 12;
    const top = Math.max(pad, Math.min(window.innerHeight - estHeight - pad, rect.top));
    return { left, top };
  };

  const openAmbrosiaTip = (el: HTMLElement) => {
    setAmbrosiaTipCoords(calcSideTip(el, 248, 152));
  };

  useEffect(() => {
    if (isSidebar || !open) return;
    const onClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onClickOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [isSidebar, open]);

  const lbl = labels ?? {
    buildings: 'Obras',
    research: 'Saber',
    army: 'Ejército',
    fleet: 'Flota',
    defense: 'Defensa',
    leader: 'Líder del universo',
    leaderOf: (count: number) => `Líder · ${count}`,
    tiedWith: (r: number) => `Empatado con #${r}`,
    gapToNext: (pts: string, r: number) => `−${pts} a #${r}`,
    patronDeity: 'Deidad patrona',
    pointsBreakdown: 'Desglose de puntos',
    total: 'Total',
    pts: 'pts',
    ambrosia: 'Ambrosía',
    stored: 'Almacenado',
    capacity: 'Capacidad',
    unlimited: 'Sin límite',
    source: 'Origen',
    sourceValue: 'Misiones y expediciones',
    openRankingAria: `Perfil de ${username}`,
    openWardrobeAria: 'Ambrosía',
  };

  const rows = [
    { label: lbl.buildings, value: breakdown.buildings },
    { label: lbl.army, value: breakdown.army },
    { label: lbl.fleet, value: breakdown.fleet },
    { label: lbl.defense, value: breakdown.defense },
  ];

  const fullBreakdownRows = [
    { label: lbl.buildings, value: breakdown.buildings },
    { label: lbl.research, value: breakdown.research },
    { label: lbl.army, value: breakdown.army },
    { label: lbl.fleet, value: breakdown.fleet },
    { label: lbl.defense, value: breakdown.defense },
  ];

  const rankGapText =
    rank <= 1
      ? totalPlayers && totalPlayers > 1
        ? lbl.leaderOf(totalPlayers)
        : lbl.leader
      : pointsToNextRank !== null && pointsToNextRank > 0
      ? lbl.gapToNext(pointsToNextRank.toLocaleString(), rank - 1)
      : lbl.tiedWith(rank - 1);

  /* Always-Expanded Full-Bleed Strategist Profile Card for Sidebar */
  if (isSidebar) {
    return (
      <div className="w-full overflow-hidden bg-[var(--ds-surface)]">
        {/* Prominent Full-Bleed Portrait Header */}
        <button
          type="button"
          onClick={onOpenProfile}
          aria-label={lbl.openRankingAria}
          onMouseEnter={(e) => {
            if (!godName) return;
            setGodHovered(true);
            setGodTipCoords(calcSideTip(e.currentTarget, 248, 128));
          }}
          onMouseLeave={() => {
            setGodHovered(false);
            setGodTipCoords(null);
          }}
          onFocus={(e) => {
            if (!godName) return;
            setGodHovered(true);
            setGodTipCoords(calcSideTip(e.currentTarget, 248, 128));
          }}
          onBlur={() => {
            setGodHovered(false);
            setGodTipCoords(null);
          }}
          className={`ds-art-vignette relative h-[132px] w-full text-left block ${
            onOpenProfile
              ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)]'
              : godName
              ? 'cursor-help focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)]'
              : ''
          }`}
        >
          <img
            src={avatarSrc}
            alt={godName ? `${username} — ${godName}` : username}
            className="absolute inset-0 w-full h-full object-cover object-top"
          />
          <div className="relative z-10 h-full px-3 pb-2.5 flex items-end justify-between gap-2">
            <div className="min-w-0 leading-tight">
              {(allianceTag || godName) && (
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ds-gold-bright)]/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] truncate">
                  {allianceTag && <span>[{allianceTag}]</span>}
                  {allianceTag && godName && <span aria-hidden="true" className="opacity-60">·</span>}
                  {godName && <span className="truncate">{godName}</span>}
                </div>
              )}
              <div className="ds-title text-[22px] text-[var(--ds-ink)] truncate leading-none mt-0.5 drop-shadow-[0_2px_5px_rgba(0,0,0,0.95)]">
                {username}
              </div>
            </div>

            <span
              className="ds-num shrink-0 px-1.5 py-0.5 rounded-[2px] text-[11px] font-bold leading-tight border"
              style={{
                backgroundColor: 'rgba(17, 22, 32, 0.88)',
                borderColor: 'var(--ds-border-gilded)',
                color: 'var(--ds-gold-bright)',
                boxShadow: '0 2px 8px rgba(0,0,0,0.6)',
              }}
            >
              #{rank}
            </span>
          </div>
        </button>

        {/* Prominent Points Readout + Always-Visible 2x2 Breakdown */}
        <div className="px-3 py-2.5 space-y-2.5 border-t border-[var(--ds-border-hairline)]">
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label={lbl.openRankingAria}
            onMouseEnter={(e) => {
              setPointsHovered(true);
              setPointsTipCoords(calcSideTip(e.currentTarget, 232, 204));
            }}
            onMouseLeave={() => {
              setPointsHovered(false);
              setPointsTipCoords(null);
            }}
            onFocus={(e) => {
              setPointsHovered(true);
              setPointsTipCoords(calcSideTip(e.currentTarget, 232, 204));
            }}
            onBlur={() => {
              setPointsHovered(false);
              setPointsTipCoords(null);
            }}
            className={`w-full flex items-baseline justify-between gap-2 rounded-[2px] text-left focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)] ${
              onOpenProfile ? 'cursor-pointer' : 'cursor-help'
            }`}
          >
            <div className="flex items-baseline gap-1 min-w-0">
              <span
                className={`ds-num text-[22px] font-bold leading-none tracking-[-0.01em] transition-colors ${
                  pointsHovered ? 'text-[var(--ds-ink)]' : 'text-[var(--ds-gold-bright)]'
                }`}
              >
                {points.toLocaleString()}
              </span>
              <span className="text-[11px] font-medium text-[var(--ds-ink-subtle)]">
                {lbl.pts}
              </span>
            </div>
            <span className="ds-num text-[10px] text-[var(--ds-ink-subtle)] whitespace-nowrap">
              {rankGapText}
            </span>
          </button>

          <div className="ds-surface-recessed border border-[var(--ds-border-hairline)] rounded-[2px] grid grid-cols-2 divide-x divide-y divide-[var(--ds-border-hairline)]">
            {rows.map((r) => (
              <div
                key={r.label}
                className="px-2 py-1.5 flex flex-col leading-tight min-w-0"
              >
                <span className="text-[10px] text-[var(--ds-ink-subtle)] truncate">
                  {r.label}
                </span>
                <span className="ds-num text-[12px] font-semibold text-[var(--ds-ink)] mt-0.5 truncate">
                  {r.value.toLocaleString('es-ES')}
                </span>
              </div>
            ))}
          </div>

          {/* Full-Width Illustrated Ambrosía Plaque (exact geometry match to TopEconomyBar) */}
          <div className="pt-0.5">
            <button
              type="button"
              onClick={onOpenWardrobe}
              aria-label={lbl.openWardrobeAria}
              onMouseEnter={(e) => {
                setAmbrosiaHovered(true);
                openAmbrosiaTip(e.currentTarget);
              }}
              onMouseLeave={() => {
                setAmbrosiaHovered(false);
                setAmbrosiaTipCoords(null);
              }}
              onFocus={(e) => {
                setAmbrosiaHovered(true);
                openAmbrosiaTip(e.currentTarget);
              }}
              onBlur={() => {
                setAmbrosiaHovered(false);
                setAmbrosiaTipCoords(null);
              }}
              className={`group relative w-full rounded-[3px] border transition-colors text-left focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)] focus-visible:outline-offset-1 ${
                onOpenWardrobe ? 'cursor-pointer' : 'cursor-help'
              }`}
              style={{
                borderColor: ambrosiaHovered
                  ? 'rgba(188, 161, 209, 0.68)'
                  : 'rgba(148, 116, 171, 0.48)',
                boxShadow:
                  'inset 0 1px 0 rgba(188, 161, 209, 0.24), 0 4px 12px rgba(0, 0, 0, 0.24)',
                backgroundColor: 'var(--ds-surface)',
              }}
            >
              <div className="ds-art-plaque relative h-[54px] w-full rounded-[2px] flex flex-col justify-between">
                <img
                  src={RESOURCE_ART.ambrosia.src}
                  alt={lbl.ambrosia}
                  className="ds-art-zoom absolute inset-0 w-full h-full object-cover object-center"
                />
                <div className="relative z-10 flex-1 pl-2 pr-2.5 pt-1.5 pb-1 flex flex-col justify-center items-end text-right leading-tight min-w-0">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ds-ink-muted)] truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                    {lbl.ambrosia}
                  </span>
                  <span className="ds-num text-[15px] font-bold tracking-[0.01em] text-[var(--ds-tyrian-soft)] mt-0.5 whitespace-nowrap drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                    {ambrosia.toLocaleString()}
                  </span>
                </div>
                <div className="relative z-10 px-1.5 pb-1">
                  <div
                    aria-hidden="true"
                    className="relative w-full overflow-hidden rounded-[1px] ds-surface-recessed border border-[var(--ds-border-hairline)] h-[3px]"
                  >
                    <div
                      className="h-full w-full"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(83,62,99,0.75) 0%, rgba(148,116,171,0.9) 48%, rgba(227,200,136,0.92) 78%, rgba(148,116,171,0.75) 100%)',
                      }}
                    />
                  </div>
                </div>
              </div>
            </button>
          </div>

          {isClient &&
            godHovered &&
            godName &&
            godTipCoords &&
            createPortal(
              <div
                role="tooltip"
                className="fixed z-[999] pointer-events-none w-[248px] ds-reveal-up"
                style={{ left: godTipCoords.left, top: godTipCoords.top }}
              >
                <Surface tier="gilded" elevation="elevated" className="overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="h-[2px] w-full"
                    style={{ backgroundColor: 'var(--ds-gold)' }}
                  />
                  <div className="p-3 space-y-1.5">
                    <div className="ds-eyebrow text-[var(--ds-gold)]">
                      {lbl.patronDeity}
                    </div>
                    <div className="ds-title text-[20px] text-[var(--ds-ink)] leading-none">
                      {godName}
                    </div>
                    {godBonus && (
                      <p className="text-[11px] text-[var(--ds-ink-muted)] pt-1 leading-snug">
                        {godBonus}
                      </p>
                    )}
                    {lbl.openRankingHint && (
                      <p className="text-[10px] text-[var(--ds-gold-bright)]/80 pt-1">
                        {lbl.openRankingHint}
                      </p>
                    )}
                  </div>
                </Surface>
              </div>,
              document.body
            )}

          {isClient &&
            pointsHovered &&
            pointsTipCoords &&
            createPortal(
              <div
                role="tooltip"
                className="fixed z-[999] pointer-events-none w-[232px] ds-reveal-up"
                style={{ left: pointsTipCoords.left, top: pointsTipCoords.top }}
              >
                <Surface tier="gilded" elevation="elevated" className="overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="h-[2px] w-full"
                    style={{ backgroundColor: 'var(--ds-gold)' }}
                  />
                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between pb-1.5 border-b border-[var(--ds-border-hairline)]">
                      <span className="ds-eyebrow text-[var(--ds-gold-bright)]">
                        {lbl.pointsBreakdown}
                      </span>
                      <span className="ds-num text-[11px] font-semibold text-[var(--ds-ink-subtle)]">
                        #{rank}{totalPlayers ? ` / ${totalPlayers}` : ''}
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {fullBreakdownRows.map((r) => (
                        <div
                          key={r.label}
                          className="flex items-center justify-between gap-2 text-[var(--ds-ink-muted)]"
                        >
                          <span>{r.label}</span>
                          <span className="ds-num font-semibold text-[var(--ds-ink)]">
                            {r.value.toLocaleString()}
                          </span>
                        </div>
                      ))}
                      <div className="flex items-center justify-between pt-1.5 border-t border-[var(--ds-border-hairline)] font-semibold">
                        <span className="text-[var(--ds-gold-bright)]">{lbl.total}</span>
                        <span className="ds-num text-[var(--ds-gold-bright)]">
                          {points.toLocaleString()} {lbl.pts}
                        </span>
                      </div>
                    </div>
                  </div>
                </Surface>
              </div>,
              document.body
            )}

          {isClient &&
            ambrosiaTipCoords &&
            createPortal(
              <div
                role="tooltip"
                className="fixed z-[999] pointer-events-none w-[248px] ds-reveal-up"
                style={{ left: ambrosiaTipCoords.left, top: ambrosiaTipCoords.top }}
              >
                <Surface tier="gilded" elevation="elevated" className="overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="h-[2px] w-full"
                    style={{ backgroundColor: 'var(--ds-tyrian)' }}
                  />
                  <div className="p-3 space-y-2.5">
                    <div className="flex items-start gap-2.5 pb-2 border-b border-[var(--ds-border-hairline)]">
                      <div
                        className="w-7 h-7 rounded-[2px] flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: 'var(--ds-recessed)',
                          borderColor: 'rgba(148, 116, 171, 0.46)',
                        }}
                      >
                        <ResourceIcon kind="ambrosia" size={16} />
                      </div>
                      <div className="min-w-0 leading-tight">
                        <div
                          className="ds-title text-[17px] leading-none"
                          style={{ color: 'var(--ds-tyrian-soft)' }}
                        >
                          {lbl.ambrosia}
                        </div>
                        <p className="text-[11px] text-[var(--ds-ink-subtle)] mt-1 leading-snug">
                          {lbl.openWardrobeHint ?? lbl.openWardrobeAria}
                        </p>
                      </div>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[var(--ds-ink-muted)]">{lbl.stored}</span>
                        <span className="ds-num font-semibold text-[var(--ds-tyrian-soft)]">
                          {ambrosia.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[var(--ds-ink-muted)]">{lbl.capacity}</span>
                        <span className="ds-num font-semibold text-[var(--ds-ink)]">
                          {lbl.unlimited}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[var(--ds-ink-muted)]">{lbl.source}</span>
                        <span className="font-semibold text-[var(--ds-ink)]">
                          {lbl.sourceValue}
                        </span>
                      </div>
                    </div>
                  </div>
                </Surface>
              </div>,
              document.body
            )}
        </div>
      </div>
    );
  }

  /* Compact Header Fallback Variant */
  return (
    <div ref={rootRef} className="relative flex items-center shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Perfil de ${username}, puesto ${rank}, ${points} puntos`}
        className="group flex items-center gap-2.5 pl-3 pr-1.5 py-1 rounded-[3px] border border-transparent hover:border-[var(--ds-border-hairline)] hover:bg-white/[0.025] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)]"
      >
        <div className="text-right leading-tight min-w-0">
          <div className="flex items-center justify-end gap-1.5">
            {allianceTag && (
              <span className="text-[11px] font-semibold tracking-[0.05em] text-[var(--ds-gold)]">
                [{allianceTag}]
              </span>
            )}
            <span className="ds-title text-[17px] text-[var(--ds-ink)] group-hover:text-[var(--ds-gold-bright)] transition-colors truncate leading-none">
              {username}
            </span>
          </div>

          <div className="ds-num flex items-center justify-end gap-1.5 mt-1 text-[11px] leading-none">
            <span className="font-semibold text-[var(--ds-ink-muted)] whitespace-nowrap">
              {points.toLocaleString('es-ES')} pts
            </span>
            <span aria-hidden="true" className="w-px h-2.5 bg-[var(--ds-border-frame)]" />
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--ds-tyrian-soft)] whitespace-nowrap">
              <ResourceIcon kind="ambrosia" size={13} />
              <span>{ambrosia.toLocaleString('es-ES')}</span>
            </span>
          </div>
        </div>

        <div className="relative w-[44px] h-[44px] shrink-0 flex items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border border-[rgba(198,161,86,0.28)] transition-colors group-hover:border-[rgba(227,200,136,0.55)]"
          />
          <div className="w-[38px] h-[38px] rounded-full overflow-hidden border border-[var(--ds-border-gilded)] bg-[var(--ds-surface)] shadow-[0_3px_12px_rgba(0,0,0,0.45)]">
            <img
              src={avatarSrc}
              alt={username}
              className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
            />
          </div>
          <span
            className="ds-num absolute -bottom-0.5 -right-0.5 px-1.5 py-[1px] rounded-[2px] text-[10px] font-bold leading-tight border"
            style={{
              backgroundColor: 'var(--ds-elevated)',
              borderColor: 'var(--ds-border-gilded)',
              color: 'var(--ds-gold-bright)',
              boxShadow: '0 2px 6px rgba(0,0,0,0.6)',
            }}
          >
            #{rank}
          </span>
        </div>
      </button>

      {open && (
        <Surface
          tier="gilded"
          elevation="elevated"
          ornate
          className="ds-reveal-up absolute right-0 top-full mt-2 z-[60] w-[268px] p-4 space-y-3"
        >
          <div className="flex items-center gap-3 pb-2.5 border-b border-[var(--ds-border-hairline)]">
            <div className="w-11 h-11 rounded-full overflow-hidden border border-[var(--ds-border-gilded)] shrink-0">
              <img
                src={avatarSrc}
                alt={username}
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="min-w-0">
              <div className="ds-title text-lg text-[var(--ds-gold-bright)] truncate leading-tight">
                {username}
              </div>
              <div className="ds-caption ds-num flex items-center gap-1.5 mt-0.5">
                <Award className="w-3.5 h-3.5 text-[var(--ds-gold)]" />
                <span>Puesto #{rank} del Universo</span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            {fullBreakdownRows.map((r) => (
              <div
                key={r.label}
                className="flex items-center justify-between text-[var(--ds-ink-muted)]"
              >
                <span>{r.label}</span>
                <span className="ds-num font-semibold text-[var(--ds-ink)]">
                  {r.value.toLocaleString('es-ES')}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between pt-2 mt-1.5 border-t border-[var(--ds-border-hairline)] font-semibold">
              <span className="text-[var(--ds-gold-bright)]">Total</span>
              <span className="ds-num text-[var(--ds-gold-bright)]">
                {points.toLocaleString('es-ES')} pts
              </span>
            </div>
            <div className="text-[11px] text-[var(--ds-ink-subtle)] ds-num">
              {rankGapText}
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--ds-border-hairline)] flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-[var(--ds-ink-muted)]">
              <Settings className="w-3.5 h-3.5" />
              <span>Ajustes</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--ds-terracotta-soft)]">
              <LogOut className="w-3.5 h-3.5" />
              <span>Salir</span>
            </span>
          </div>
        </Surface>
      )}
    </div>
  );
}
