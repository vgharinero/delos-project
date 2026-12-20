'use client';

import React, { useState } from 'react';
import {
  ChevronDown,
  FlaskConical,
  Hammer,
  Ship,
  Swords,
  X,
} from 'lucide-react';
import { Gauge } from './Gauge';
import { Surface } from './Surface';
import type { MineralTone } from './Badge';

export type QueueChannelKind = 'build' | 'research' | 'troops' | 'fleets';

export type QueueEntry = {
  id: string;
  label: string;
  meta: string;
  badge?: string;
  totalSec: number;
  remainingSec: number;
  artSrc?: string;
  cancelable?: boolean;
};

export type QueueChannel = {
  kind: QueueChannelKind;
  title: string;
  tone: MineralTone;
  items: QueueEntry[];
};

const CHANNEL_ICON: Record<QueueChannelKind, React.ComponentType<{ className?: string }>> = {
  build: Hammer,
  research: FlaskConical,
  troops: Swords,
  fleets: Ship,
};

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, '0')}m`;
}

export type QueueDockLabels = {
  close?: string;
  cancelRefund?: string;
  idleSuffix?: string;
  progressAriaPrefix?: string;
};

type QueueDockProps = {
  channels: QueueChannel[];
  onCancel?: (kind: QueueChannelKind, entryId: string) => void;
  onJumpIdle?: (kind: QueueChannelKind) => void;
  labels?: QueueDockLabels;
};

export function QueueDock({
  channels,
  onCancel,
  onJumpIdle,
  labels,
}: QueueDockProps) {
  const closeText = labels?.close ?? 'Cerrar';
  const cancelText = labels?.cancelRefund ?? 'Cancelar (80%)';
  const idleSuffix = labels?.idleSuffix ?? 'Libre';
  const progressPrefix = labels?.progressAriaPrefix ?? 'Progreso de';
  const [openKind, setOpenKind] = useState<QueueChannelKind | null>(null);
  const openChannel = channels.find((c) => c.kind === openKind);

  return (
    <div className="relative ds-surface-rail border-t border-[var(--ds-border-hairline)]">
      {/* Upward-expanding Queue Detail Drawer */}
      {openChannel && openChannel.items.length > 0 && (
        <Surface
          tier="gilded"
          elevation="elevated"
          className="ds-reveal-up absolute bottom-full left-2 right-2 sm:left-3 sm:right-3 mb-1.5 z-40 p-3 space-y-2"
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-[var(--ds-border-hairline)]">
            <span className="ds-eyebrow text-[var(--ds-gold-bright)]">
              {openChannel.title} ({openChannel.items.length})
            </span>
            <button
              type="button"
              onClick={() => setOpenKind(null)}
              className="ds-btn ds-btn-ghost min-h-[36px] sm:min-h-[28px] px-2.5 text-xs"
            >
              <span>{closeText}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-1.5">
            {openChannel.items.map((item, idx) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-[2px] ds-surface-base border border-[var(--ds-border-hairline)] text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="ds-num text-[var(--ds-ink-subtle)] w-5 shrink-0">
                    #{idx + 1}
                  </span>
                  {item.artSrc && (
                    <img
                      src={item.artSrc}
                      alt=""
                      className="w-7 h-7 rounded-[2px] object-cover border border-[var(--ds-border-frame)] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[var(--ds-ink)] truncate">
                        {item.label}
                      </span>
                      {item.badge && (
                        <span className="text-[10px] uppercase tracking-[0.08em] font-semibold px-1.5 py-0.5 rounded-[2px] border border-[var(--ds-border-frame)] text-[var(--ds-lapis-soft)] bg-white/[0.03] shrink-0">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--ds-ink-subtle)] truncate">
                      {item.meta}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="ds-num font-semibold text-[var(--ds-gold-bright)]">
                    {fmtTime(item.remainingSec)}
                  </span>
                  {item.cancelable && onCancel && (
                    <button
                      type="button"
                      onClick={() => onCancel(openChannel.kind, item.id)}
                      className="ds-btn ds-btn-danger min-h-[36px] sm:min-h-[28px] px-2.5 text-[11px]"
                    >
                      <X className="w-3 h-3" />
                      <span>{cancelText}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Surface>
      )}

      {/* 4 Living Capsules */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 p-2">
        {channels.map((ch) => {
          const Icon = CHANNEL_ICON[ch.kind];
          const active = ch.items[0];
          const pct = active
            ? Math.min(
                100,
                Math.max(
                  4,
                  ((active.totalSec - active.remainingSec) /
                    Math.max(1, active.totalSec)) *
                    100
                )
              )
            : 0;
          const isOpen = openKind === ch.kind && Boolean(active);

          return (
            <button
              key={ch.kind}
              type="button"
              onClick={() => {
                if (active) {
                  setOpenKind((prev) => (prev === ch.kind ? null : ch.kind));
                } else {
                  onJumpIdle?.(ch.kind);
                }
              }}
              className="group text-left px-2.5 py-2 rounded-[2px] flex flex-col gap-1.5 min-w-0 cursor-pointer transition-colors"
              style={{
                backgroundColor: isOpen
                  ? 'var(--ds-elevated)'
                  : active
                  ? 'var(--ds-surface)'
                  : 'transparent',
                border: isOpen
                  ? '1px solid var(--ds-border-gilded)'
                  : active
                  ? '1px solid var(--ds-border-frame)'
                  : '1px dashed var(--ds-border-frame)',
              }}
            >
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  {active?.artSrc ? (
                    <img
                      src={active.artSrc}
                      alt=""
                      className="w-6 h-6 rounded-[2px] object-cover border border-[var(--ds-border-frame)] shrink-0"
                    />
                  ) : (
                    <span
                      className="w-6 h-6 rounded-[2px] flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: active
                          ? 'rgba(226,214,189,0.06)'
                          : 'rgba(226,214,189,0.03)',
                        color: active
                          ? 'var(--ds-gold-bright)'
                          : 'var(--ds-ink-subtle)',
                      }}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                  )}
                  <div className="min-w-0 leading-tight">
                    <div
                      className={`text-xs truncate ${
                        active
                          ? 'font-semibold text-[var(--ds-ink)]'
                          : 'font-medium text-[var(--ds-ink-subtle)] group-hover:text-[var(--ds-ink-muted)]'
                      }`}
                    >
                      {active ? active.label : `${ch.title} · ${idleSuffix}`}
                    </div>
                  </div>
                </div>

                {active && (
                  <span className="ds-num text-xs font-semibold text-[var(--ds-gold-bright)] shrink-0">
                    {fmtTime(active.remainingSec)}
                  </span>
                )}
              </div>

              <Gauge
                percent={active ? pct : 0}
                tone={ch.tone}
                size="xs"
                ariaLabel={`${progressPrefix} ${ch.title}`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
