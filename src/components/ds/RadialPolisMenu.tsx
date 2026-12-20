'use client';

import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Badge, DOT_COLOR } from './Badge';
import {
  STATUS_LABEL,
  STATUS_TONE,
  type PolisNodeData,
} from './PolisCrestButton';

type RadialPolisMenuProps = {
  open: boolean;
  polises: PolisNodeData[];
  activeId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
};

export function RadialPolisMenu({
  open,
  polises,
  activeId,
  onSelect,
  onClose,
}: RadialPolisMenuProps) {
  const [hoveredId, setHoveredId] = useState<string>(activeId);
  const needleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const count = Math.max(1, polises.length);
  const size = 476;
  const cx = size / 2;
  const cy = size / 2;
  const hubSize = 152;
  const nodeSize = count > 6 ? 68 : 78;

  const positioned = polises.map((polis, i) => {
    let radius: number;
    let angleDeg: number;

    if (count === 1) {
      radius = 154;
      angleDeg = -90;
    } else if (count <= 6) {
      radius = 172;
      angleDeg = -90 + (360 / count) * i;
    } else if (i < 4) {
      radius = 128;
      angleDeg = -45 + 90 * i;
    } else {
      radius = 194;
      angleDeg = -90 + 60 * (i - 4);
    }

    const rad = (angleDeg * Math.PI) / 180;
    return {
      polis,
      x: cx + Math.cos(rad) * radius,
      y: cy + Math.sin(rad) * radius,
      radius,
      angleDeg,
    };
  });

  const resolvedPreviewId = polises.some((p) => p.id === hoveredId)
    ? hoveredId
    : activeId;
  const previewNode =
    positioned.find((p) => p.polis.id === resolvedPreviewId) ?? positioned[0];
  const outerRingR = count > 6 ? 194 : 172;
  const innerRingR = 128;

  useEffect(() => {
    if (!needleRef.current || !previewNode) return;
    const len = Math.max(24, previewNode.radius - nodeSize / 2);
    needleRef.current.style.width = `${len}px`;
    needleRef.current.style.transform = `translateY(-50%) rotate(${previewNode.angleDeg}deg)`;
  }, [nodeSize, previewNode]);

  return (
    <div
      className={`ds-astrolabe-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[var(--ds-canvas)]/82 backdrop-blur-md ${open ? 'is-open' : ''}`.trim()}
      aria-hidden={!open}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Astrolabio de Polis"
        className="ds-astrolabe-wheel relative flex flex-col items-center gap-4 max-w-full"
      >
        {/* Top editorial header */}
        <div className="flex items-center gap-4">
          <div className="text-center">
            <div className="ds-eyebrow text-[var(--ds-gold)]">
              Astrolabio del Imperio
            </div>
            <div className="ds-caption">
              Selecciona una polis o pulsa Esc para cerrar
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar astrolabio"
            className="ds-btn ds-btn-ghost w-8 h-8 p-0 rounded-full border border-[var(--ds-border-frame)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Wheel Canvas */}
        <div className="overflow-x-auto max-w-full flex justify-center">
          <div
            className="relative shrink-0"
            style={{ width: `${size}px`, height: `${size}px` }}
          >
            {/* Engraved bronze concentric circles */}
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              className="absolute inset-0 pointer-events-none"
              aria-hidden="true"
            >
              <circle
                cx={cx}
                cy={cy}
                r={outerRingR + 28}
                fill="none"
                stroke="rgba(198,161,86,0.14)"
                strokeWidth="1"
              />
              <circle
                cx={cx}
                cy={cy}
                r={outerRingR}
                fill="none"
                stroke="rgba(198,161,86,0.28)"
                strokeWidth="1"
                strokeDasharray="3 5"
              />
              {count > 6 && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={innerRingR}
                  fill="none"
                  stroke="rgba(226,214,189,0.14)"
                  strokeWidth="1"
                  strokeDasharray="2 6"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={hubSize / 2 + 12}
                fill="none"
                stroke="rgba(198,161,86,0.34)"
                strokeWidth="1"
              />
              <line
                x1={cx}
                y1={cy - outerRingR - 26}
                x2={cx}
                y2={cy - hubSize / 2 - 12}
                stroke="rgba(226,214,189,0.10)"
                strokeWidth="1"
              />
              <line
                x1={cx}
                y1={cy + hubSize / 2 + 12}
                x2={cx}
                y2={cy + outerRingR + 26}
                stroke="rgba(226,214,189,0.10)"
                strokeWidth="1"
              />
              <line
                x1={cx - outerRingR - 26}
                y1={cy}
                x2={cx - hubSize / 2 - 12}
                y2={cy}
                stroke="rgba(226,214,189,0.10)"
                strokeWidth="1"
              />
              <line
                x1={cx + hubSize / 2 + 12}
                y1={cy}
                x2={cx + outerRingR + 26}
                y2={cy}
                stroke="rgba(226,214,189,0.10)"
                strokeWidth="1"
              />
            </svg>

            {/* Smoothly rotating bronze needle */}
            <div
              ref={needleRef}
              aria-hidden="true"
              className="ds-astrolabe-needle absolute pointer-events-none"
              style={{
                left: `${cx}px`,
                top: `${cy}px`,
                height: '2px',
                transformOrigin: '0 50%',
                background:
                  'linear-gradient(90deg, transparent 32%, rgba(227,200,136,0.92) 100%)',
              }}
            />

            {/* Center hub preview */}
            {previewNode && (
              <div
                className="absolute rounded-full flex flex-col items-center justify-center text-center p-4 ds-surface-elevated ds-tier-gilded select-none"
                style={{
                  width: `${hubSize}px`,
                  height: `${hubSize}px`,
                  left: `${cx - hubSize / 2}px`,
                  top: `${cy - hubSize / 2}px`,
                }}
              >
                <span className="ds-eyebrow text-[var(--ds-ink-subtle)]">
                  {previewNode.polis.coords}
                </span>
                <span className="ds-title text-[22px] text-[var(--ds-gold-bright)] mt-0.5 leading-tight truncate max-w-full">
                  {previewNode.polis.name}
                </span>
                <span className="text-xs text-[var(--ds-ink-muted)] truncate max-w-full mt-0.5">
                  {previewNode.polis.realm} · {previewNode.polis.godName}
                </span>
                <Badge
                  tone={STATUS_TONE[previewNode.polis.status]}
                  dot
                  pulse={previewNode.polis.status === 'attack'}
                  className="mt-2"
                >
                  {STATUS_LABEL[previewNode.polis.status]}
                </Badge>
              </div>
            )}

            {/* Orbiting Polis Medallions */}
            {positioned.map(({ polis, x, y }) => {
              const isActive = polis.id === activeId;
              const isHovered = polis.id === resolvedPreviewId;
              return (
                <button
                  key={polis.id}
                  type="button"
                  onMouseEnter={() => setHoveredId(polis.id)}
                  onFocus={() => setHoveredId(polis.id)}
                  onClick={() => {
                    onSelect(polis.id);
                    onClose();
                  }}
                  className="group absolute rounded-full cursor-pointer transition-transform duration-200 hover:scale-105 focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)] focus-visible:outline-offset-2"
                  style={{
                    width: `${nodeSize}px`,
                    height: `${nodeSize}px`,
                    left: `${x - nodeSize / 2}px`,
                    top: `${y - nodeSize / 2}px`,
                    border: isActive
                      ? '2px solid var(--ds-gold-bright)'
                      : isHovered
                      ? '1.5px solid var(--ds-gold)'
                      : '1px solid var(--ds-border-frame)',
                    boxShadow: isActive
                      ? '0 0 22px rgba(198,161,86,0.28)'
                      : '0 8px 20px rgba(0,0,0,0.45)',
                    backgroundColor: 'var(--ds-surface)',
                  }}
                >
                  <div className="w-full h-full rounded-full overflow-hidden relative">
                    <img
                      src={polis.artSrc}
                      alt={polis.name}
                      className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(8,10,15,0.12) 0%, rgba(8,10,15,0.82) 100%)',
                      }}
                    />
                    <span className="absolute inset-x-1 bottom-2 text-[11px] font-semibold text-[var(--ds-ink)] truncate leading-none">
                      {polis.name}
                    </span>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--ds-canvas)] ${polis.status === 'attack' ? 'ds-calm-pulse' : ''}`}
                    style={{ backgroundColor: DOT_COLOR[STATUS_TONE[polis.status]] }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Restrained mineral legend */}
        <div className="flex flex-wrap justify-center gap-3 px-4 py-2 rounded-[3px] ds-surface-base ds-tier-hairline">
          <Badge tone="olive" dot>Estable</Badge>
          <Badge tone="lapis" dot>Cola libre</Badge>
          <Badge tone="ochre" dot>Almacén lleno</Badge>
          <Badge tone="terracotta" dot>Alerta naval</Badge>
        </div>
      </div>
    </div>
  );
}
