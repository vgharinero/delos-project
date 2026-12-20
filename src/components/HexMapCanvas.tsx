'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GodType, PoiType, RealmType } from '@/db/schema';
import { REALMS } from '@/lib/game/constants';
import {
  axialToOffset,
  generateRealmGrid,
  hexDistance,
  hexKey,
  MAP_COLS,
  MAP_ROWS,
  type HexTile,
  type TerrainType,
} from '@/lib/game/map-generator';
import type {
  MapExpeditionView,
  MapIslandView,
  MapTerritoryView,
  OracleMovementView,
  WorldTitanView,
} from './military-types';

export type MapPolisItem = {
  id: string;
  name: string;
  isCapital: boolean;
  era?: number;
  q: number;
  r: number;
  userId: string;
  username: string;
  ownerUsername?: string;
  god: GodType;
  isOwn: boolean;
  newbieProtected?: boolean;
};

export type OracleOverlayData = {
  q: number;
  r: number;
  range: number;
  movements: OracleMovementView[];
};

export type MapPoiItem = {
  id: string;
  q: number;
  r: number;
  type: PoiType;
  nameKey: string;
  tier: number;
  power: number;
  rewardWood: number;
  rewardStone: number;
  rewardGrain: number;
  rewardGold: number;
  rewardAmbrosia: number;
  respawnsAt?: string | null;
};

export type MapLayerFilters = {
  islands: boolean;
  pois: boolean;
  polises: boolean;
  territories: boolean;
  expeditions: boolean;
};

type HexMapCanvasProps = {
  seed: string;
  realm: RealmType;
  polises?: MapPolisItem[];
  pois?: MapPoiItem[];
  territories?: MapTerritoryView[];
  titan?: WorldTitanView | null;
  islands?: MapIslandView[];
  expeditions?: MapExpeditionView[];
  oracleOverlay?: OracleOverlayData | null;
  filters?: MapLayerFilters;
  selectedCoord?: { q: number; r: number } | null;
  focusCoord?: { q: number; r: number } | null;
  zoom?: number;
  onZoomChange?: (zoom: number) => void;
  onSelectTile?: (tile: HexTile) => void;
  onHoverTile?: (tile: HexTile | null) => void;
  previewOnly?: boolean;
  className?: string;
};

const BASE_HEX_RADIUS = 30;
const SQRT3 = Math.sqrt(3);

// Restrained Classical Mineral Palette (Zero Neon)
const MINERAL_COLORS = {
  gold: '#C6A156',
  goldBright: '#E3C888',
  alabaster: '#E6DFCE',
  ochre: '#C28E48',
  terracotta: '#B55358',
  lapis: '#5E8EB0',
  lapisSoft: '#8FB8D4',
  pewter: '#9AA5B6',
  obsidian: '#111620',
};

const DEFAULT_FILTERS: MapLayerFilters = {
  islands: true,
  pois: true,
  polises: true,
  territories: true,
  expeditions: true,
};

function getTerrainColor(terrain: TerrainType, realm: RealmType): string {
  const p = REALMS[realm].palette;
  switch (terrain) {
    case 'DEEP_SEA':
      return p.deepSea;
    case 'COASTAL_SEA':
      return p.coastalSea;
    case 'BEACH':
      return p.beach;
    case 'PLAINS':
      return p.plains;
    case 'FOREST':
      return p.forest;
    case 'MOUNTAIN':
      return p.mountain;
    case 'SACRED_GROVE':
      return p.sacredGrove;
  }
}

function tileCenter(col: number, row: number, radius: number) {
  const w = SQRT3 * radius;
  const x = col * w + (row & 1 ? w / 2 : 0) + w * 0.75;
  const y = row * (radius * 1.5) + radius * 1.1;
  return { x, y };
}

function drawHexPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const px = cx + r * Math.cos(angle);
    const py = cy + r * Math.sin(angle);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function interpolateExpeditionPoint(
  exp: MapExpeditionView,
  nowMs: number,
  radius: number
): { x: number; y: number; pathPts: Array<{ x: number; y: number }> } | null {
  if (!exp.path || exp.path.length === 0) return null;

  const pathPts = exp.path.map((pt) => {
    const { col, row } = axialToOffset(pt.q, pt.r);
    return tileCenter(col, row, radius);
  });

  if (pathPts.length === 1) {
    return { x: pathPts[0].x, y: pathPts[0].y, pathPts };
  }

  const startMs = new Date(exp.departedAt).getTime();
  const endMs =
    exp.status === 'OUTBOUND'
      ? new Date(exp.arrivesAt).getTime()
      : new Date(exp.returnAt ?? exp.arrivesAt).getTime();

  const spanMs = Math.max(1000, endMs - startMs);
  const progress = Math.min(1, Math.max(0, (nowMs - startMs) / spanMs));

  const scaled = progress * (pathPts.length - 1);
  const idx = Math.min(pathPts.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const a = pathPts[idx];
  const b = pathPts[idx + 1];

  return {
    x: a.x + (b.x - a.x) * frac,
    y: a.y + (b.y - a.y) * frac,
    pathPts,
  };
}

export function HexMapCanvas({
  seed,
  realm,
  polises = [],
  pois = [],
  territories = [],
  titan = null,
  islands = [],
  expeditions = [],
  oracleOverlay = null,
  filters = DEFAULT_FILTERS,
  selectedCoord = null,
  focusCoord = null,
  zoom = 1,
  onZoomChange,
  onSelectTile,
  onHoverTile,
  previewOnly = false,
  className = '',
}: HexMapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [size, setSize] = useState({ width: 800, height: 520 });
  const [animNowMs, setAnimNowMs] = useState<number>(() => Date.now());
  const [panOverride, setPanOverride] = useState<{
    key: string;
    x: number;
    y: number;
  } | null>(null);

  const focusKey = `${realm}:${focusCoord?.q ?? 'center'}:${focusCoord?.r ?? 'center'}:${zoom}`;
  const defaultPan = useMemo(() => {
    const radius = BASE_HEX_RADIUS * zoom;
    const target = focusCoord
      ? axialToOffset(focusCoord.q, focusCoord.r)
      : { col: Math.floor(MAP_COLS / 2), row: Math.floor(MAP_ROWS / 2) };
    const { x, y } = tileCenter(target.col, target.row, radius);
    return {
      x: size.width / 2 - x,
      y: size.height / 2 - y,
    };
  }, [focusCoord, size.width, size.height, zoom]);

  const pan = useMemo(
    () =>
      panOverride && panOverride.key === focusKey
        ? { x: panOverride.x, y: panOverride.y }
        : defaultPan,
    [defaultPan, focusKey, panOverride]
  );

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    originPanX: number;
    originPanY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    originPanX: 0,
    originPanY: 0,
  });

  const grid = useMemo(() => generateRealmGrid(seed, realm), [seed, realm]);

  const hasActiveExpeditions =
    !previewOnly &&
    ((filters.expeditions && expeditions.length > 0) ||
      Boolean(oracleOverlay && oracleOverlay.movements.length > 0));

  // Smooth animation loop only when live expeditions are visible
  useEffect(() => {
    if (!hasActiveExpeditions) return;
    let mounted = true;
    let lastTick = 0;

    const tick = (ts: number) => {
      if (!mounted) return;
      if (ts - lastTick >= 80) {
        lastTick = ts;
        setAnimNowMs(Date.now());
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      mounted = false;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [hasActiveExpeditions]);

  // Measure container cleanly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Render Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(size.width * dpr);
    canvas.height = Math.floor(size.height * dpr);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const palette = REALMS[realm].palette;
    ctx.fillStyle = palette.deepSea;
    ctx.fillRect(0, 0, size.width, size.height);

    const effectiveZoom = previewOnly
      ? Math.min(
          size.width / (MAP_COLS * SQRT3 * BASE_HEX_RADIUS * 1.06),
          size.height / (MAP_ROWS * BASE_HEX_RADIUS * 1.56)
        )
      : zoom;
    const radius = BASE_HEX_RADIUS * effectiveZoom;

    const worldWidth = MAP_COLS * SQRT3 * radius;
    const worldHeight = MAP_ROWS * radius * 1.5;
    const offsetX = previewOnly ? (size.width - worldWidth) / 2 : pan.x;
    const offsetY = previewOnly ? (size.height - worldHeight) / 2 : pan.y;

    ctx.translate(offsetX, offsetY);

    for (const tile of grid) {
      const { x, y } = tileCenter(tile.col, tile.row, radius);
      drawHexPath(ctx, x, y, radius - 0.6);
      ctx.fillStyle = getTerrainColor(tile.terrain, realm);
      ctx.fill();
      ctx.lineWidth = Math.max(0.8, effectiveZoom);
      ctx.strokeStyle = palette.gridStroke;
      ctx.stroke();

      // Subtle terrain landmarks
      if (tile.terrain === 'MOUNTAIN' && radius > 14) {
        ctx.fillStyle = 'rgba(230, 223, 206, 0.22)';
        ctx.beginPath();
        ctx.moveTo(x, y - radius * 0.42);
        ctx.lineTo(x + radius * 0.34, y + radius * 0.25);
        ctx.lineTo(x - radius * 0.34, y + radius * 0.25);
        ctx.closePath();
        ctx.fill();
      } else if (tile.terrain === 'FOREST' && radius > 14) {
        ctx.fillStyle = 'rgba(13, 35, 18, 0.35)';
        ctx.beginPath();
        ctx.arc(x - radius * 0.16, y - radius * 0.08, radius * 0.16, 0, Math.PI * 2);
        ctx.arc(x + radius * 0.16, y + radius * 0.1, radius * 0.14, 0, Math.PI * 2);
        ctx.fill();
      } else if (tile.terrain === 'SACRED_GROVE' && radius > 14) {
        ctx.strokeStyle = 'rgba(227, 200, 136, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.28, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (!previewOnly) {
      // Restrained Oracle Watchtower Radar Range Overlay (Lapis / Antique Gold — Zero Neon)
      if (oracleOverlay && oracleOverlay.range > 0) {
        const origin = { q: oracleOverlay.q, r: oracleOverlay.r };
        ctx.save();
        for (const tile of grid) {
          const d = hexDistance(origin, { q: tile.q, r: tile.r });
          if (d <= oracleOverlay.range) {
            const { x, y } = tileCenter(tile.col, tile.row, radius);
            drawHexPath(ctx, x, y, radius - 0.8);
            ctx.fillStyle =
              d === oracleOverlay.range
                ? 'rgba(198, 161, 86, 0.14)'
                : 'rgba(94, 142, 176, 0.13)';
            ctx.fill();
            if (d === oracleOverlay.range) {
              ctx.lineWidth = 1.6;
              ctx.setLineDash([4, 3]);
              ctx.strokeStyle = 'rgba(227, 200, 136, 0.52)';
              ctx.stroke();
              ctx.setLineDash([]);
            }
          }
        }
        // Subtle lapis ring around scanner polis
        const originOff = axialToOffset(origin.q, origin.r);
        const oPt = tileCenter(originOff.col, originOff.row, radius);
        drawHexPath(ctx, oPt.x, oPt.y, radius - 1.2);
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = MINERAL_COLORS.lapisSoft;
        ctx.stroke();
        ctx.restore();
      }

      // Subtle classical Island Name + ID Labels
      if (filters.islands && islands.length > 0 && radius >= 18) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const island of islands) {
          const { col, row } = axialToOffset(island.centroid.q, island.centroid.r);
          const { x, y } = tileCenter(col, row, radius);
          const label = `${island.name}`;
          const sub = `#${island.id}`;
          const fontSize = Math.max(11, Math.min(15, Math.round(radius * 0.44)));

          ctx.font = `600 ${fontSize}px "Cormorant Garamond", Georgia, serif`;
          ctx.fillStyle = 'rgba(17, 22, 32, 0.78)';
          ctx.fillText(label, x + 1, y + 1);
          ctx.fillStyle = 'rgba(230, 223, 206, 0.78)';
          ctx.fillText(label, x, y);

          if (radius >= 24) {
            ctx.font = `600 9px "Manrope", sans-serif`;
            ctx.fillStyle = 'rgba(17, 22, 32, 0.78)';
            ctx.fillText(sub, x + 1, y + fontSize * 0.85 + 1);
            ctx.fillStyle = 'rgba(227, 200, 136, 0.72)';
            ctx.fillText(sub, x, y + fontSize * 0.85);
          }
        }
        ctx.restore();
      }

      // Draw PvE POIs (classic restrained mineral markers)
      const territoryCoordKeys = new Set(
        territories.map((t) => hexKey(t.q, t.r))
      );
      if (filters.pois) {
        for (const poi of pois) {
          if (territoryCoordKeys.has(hexKey(poi.q, poi.r))) continue;
          const { col, row } = axialToOffset(poi.q, poi.r);
          const { x, y } = tileCenter(col, row, radius);
          const isRespawning = Boolean(
            poi.respawnsAt && new Date(poi.respawnsAt).getTime() > animNowMs
          );

          ctx.save();
          ctx.globalAlpha = isRespawning ? 0.38 : 1;
          if (poi.type === 'MONSTER_LAIR') {
            // Terracotta triangle
            ctx.fillStyle = MINERAL_COLORS.terracotta;
            ctx.strokeStyle = MINERAL_COLORS.obsidian;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x, y - radius * 0.4);
            ctx.lineTo(x + radius * 0.36, y + radius * 0.3);
            ctx.lineTo(x - radius * 0.36, y + radius * 0.3);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (poi.type === 'BARBARIAN_CAMP') {
            // Ochre square shield
            const s = radius * 0.52;
            ctx.fillStyle = MINERAL_COLORS.ochre;
            ctx.strokeStyle = MINERAL_COLORS.obsidian;
            ctx.lineWidth = 2;
            ctx.fillRect(x - s / 2, y - s / 2, s, s);
            ctx.strokeRect(x - s / 2, y - s / 2, s, s);
          } else if (poi.type === 'SACRED_SHRINE') {
            // Lapis diamond
            ctx.fillStyle = MINERAL_COLORS.lapis;
            ctx.strokeStyle = MINERAL_COLORS.obsidian;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x, y - radius * 0.4);
            ctx.lineTo(x + radius * 0.34, y);
            ctx.lineTo(x, y + radius * 0.4);
            ctx.lineTo(x - radius * 0.34, y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (poi.type === 'REALM_BASTION') {
            // Antique gold bastion hex
            drawHexPath(ctx, x, y, radius * 0.42);
            ctx.fillStyle = MINERAL_COLORS.gold;
            ctx.strokeStyle = MINERAL_COLORS.obsidian;
            ctx.lineWidth = 2;
            ctx.fill();
            ctx.stroke();
          } else {
            // Ancient Ruins warm alabaster-gold disc
            ctx.fillStyle = MINERAL_COLORS.goldBright;
            ctx.strokeStyle = MINERAL_COLORS.obsidian;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(x, y, radius * 0.31, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Draw Contestable Territories: SACRED_SHRINE & REALM_BASTION (Antique Gold / Restrained Mineral)
      if (filters.territories && territories.length > 0) {
        for (const terr of territories) {
          const { col, row } = axialToOffset(terr.q, terr.r);
          const { x, y } = tileCenter(col, row, radius);
          const isBastion = terr.type === 'REALM_BASTION';
          const isOwned = Boolean(terr.ownerAllianceId || terr.ownerUserId);

          ctx.save();
          // Subtle hex border framing the strategic sanctuary/bastion
          drawHexPath(ctx, x, y, radius - 1.6);
          ctx.lineWidth = isBastion ? 2.6 : 1.9;
          ctx.strokeStyle = isBastion
            ? MINERAL_COLORS.goldBright
            : isOwned
            ? MINERAL_COLORS.gold
            : MINERAL_COLORS.lapisSoft;
          ctx.stroke();

          if (isBastion) {
            // Double-framed antique gold citadel hex
            drawHexPath(ctx, x, y, radius * 0.46);
            ctx.fillStyle = isOwned ? MINERAL_COLORS.gold : '#6C5936';
            ctx.strokeStyle = MINERAL_COLORS.obsidian;
            ctx.lineWidth = 2;
            ctx.fill();
            ctx.stroke();

            // Inner alabaster-gold diamond emblem (crown/fortress core)
            ctx.fillStyle = MINERAL_COLORS.alabaster;
            ctx.beginPath();
            ctx.moveTo(x, y - radius * 0.22);
            ctx.lineTo(x + radius * 0.18, y);
            ctx.lineTo(x, y + radius * 0.22);
            ctx.lineTo(x - radius * 0.18, y);
            ctx.closePath();
            ctx.fill();
          } else {
            // Sacred Shrine: restrained lapis diamond framed in antique gold
            ctx.fillStyle = isOwned ? MINERAL_COLORS.lapis : '#426179';
            ctx.strokeStyle = MINERAL_COLORS.goldBright;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(x, y - radius * 0.4);
            ctx.lineTo(x + radius * 0.34, y);
            ctx.lineTo(x, y + radius * 0.4);
            ctx.lineTo(x - radius * 0.34, y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = MINERAL_COLORS.goldBright;
            ctx.beginPath();
            ctx.arc(x, y, Math.max(2.2, radius * 0.1), 0, Math.PI * 2);
            ctx.fill();
          }

          // Alliance TAG pill under owned territory
          if (radius >= 20 && terr.ownerAllianceTag) {
            const tagLabel = `[${terr.ownerAllianceTag}]`;
            ctx.font = '700 9px "Manrope", sans-serif';
            const textW = ctx.measureText(tagLabel).width;
            const pillW = textW + 8;
            const pillH = 13;
            const pillY = y + radius * 0.42;
            ctx.fillStyle = 'rgba(17, 22, 32, 0.88)';
            ctx.strokeStyle = isBastion
              ? MINERAL_COLORS.goldBright
              : MINERAL_COLORS.gold;
            ctx.lineWidth = 1;
            ctx.fillRect(x - pillW / 2, pillY, pillW, pillH);
            ctx.strokeRect(x - pillW / 2, pillY, pillW, pillH);
            ctx.fillStyle = MINERAL_COLORS.goldBright;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(tagLabel, x, pillY + pillH / 2 + 0.5);
          }

          ctx.restore();
        }
      }

      // Draw Polises
      if (filters.polises) {
        for (const polis of polises) {
          const { col, row } = axialToOffset(polis.q, polis.r);
          const { x, y } = tileCenter(col, row, radius);

          ctx.save();
          drawHexPath(ctx, x, y, radius - 1.8);
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = polis.isOwn
            ? MINERAL_COLORS.goldBright
            : MINERAL_COLORS.terracotta;
          ctx.stroke();

          // City emblem
          ctx.fillStyle = polis.isOwn
            ? MINERAL_COLORS.gold
            : MINERAL_COLORS.terracotta;
          ctx.strokeStyle = MINERAL_COLORS.obsidian;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, radius * 0.34, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          if (radius >= 20) {
            ctx.font = '600 11px "Manrope", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillStyle = MINERAL_COLORS.obsidian;
            ctx.fillText(polis.name, x + 1, y + radius * 0.45 + 1);
            ctx.fillStyle = polis.isOwn
              ? MINERAL_COLORS.alabaster
              : '#D9868B';
            ctx.fillText(polis.name, x, y + radius * 0.45);
          }
          ctx.restore();
        }
      }

      // Draw World Titan Monumental Sigil (Antique Bronze & Terracotta — Zero Neon)
      if (titan && titan.realm === realm && (titan.status === 'ACTIVE' || titan.status === 'ANNOUNCED')) {
        const { col, row } = axialToOffset(titan.q, titan.r);
        const { x, y } = tileCenter(col, row, radius);

        ctx.save();
        // Outer monumental bronze halo hex
        drawHexPath(ctx, x, y, radius - 0.8);
        ctx.lineWidth = 3;
        ctx.strokeStyle = titan.status === 'ACTIVE' ? MINERAL_COLORS.terracotta : MINERAL_COLORS.ochre;
        ctx.stroke();

        // Subtle recessed dark wash behind sigil
        drawHexPath(ctx, x, y, radius * 0.78);
        ctx.fillStyle = 'rgba(17, 22, 32, 0.55)';
        ctx.fill();

        // Inner bronze 8-point colossus star
        const outerR = radius * 0.56;
        const innerR = radius * 0.28;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 === 0 ? outerR : innerR;
          const angle = (Math.PI / 4) * i - Math.PI / 2;
          const px = x + r * Math.cos(angle);
          const py = y + r * Math.sin(angle);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = titan.status === 'ACTIVE' ? '#8E3E39' : '#8C6834';
        ctx.strokeStyle = MINERAL_COLORS.goldBright;
        ctx.lineWidth = 1.8;
        ctx.fill();
        ctx.stroke();

        // Central antique-gold core
        ctx.beginPath();
        ctx.arc(x, y, Math.max(3, radius * 0.14), 0, Math.PI * 2);
        ctx.fillStyle = MINERAL_COLORS.goldBright;
        ctx.strokeStyle = MINERAL_COLORS.obsidian;
        ctx.lineWidth = 1.4;
        ctx.fill();
        ctx.stroke();

        // Minimal HP bar beneath marker
        if (radius >= 18) {
          const barW = Math.max(24, radius * 1.1);
          const barH = 4;
          const hpPct = Math.max(0, Math.min(1, titan.currentHp / Math.max(1, titan.maxHp)));
          const barY = y + radius * 0.58;
          ctx.fillStyle = 'rgba(17, 22, 32, 0.92)';
          ctx.fillRect(x - barW / 2 - 1, barY - 1, barW + 2, barH + 2);
          ctx.fillStyle = '#3C2224';
          ctx.fillRect(x - barW / 2, barY, barW, barH);
          ctx.fillStyle = titan.status === 'ACTIVE' ? MINERAL_COLORS.terracotta : MINERAL_COLORS.ochre;
          ctx.fillRect(x - barW / 2, barY, barW * hpPct, barH);
        }
        ctx.restore();
      }

      // Draw Live Interpolated Expeditions (land march vs naval voyage)
      if (filters.expeditions && expeditions.length > 0) {
        for (const exp of expeditions) {
          const pos = interpolateExpeditionPoint(exp, animNowMs, radius);
          if (!pos) continue;

          ctx.save();
          // Subtle dashed route line
          if (pos.pathPts.length >= 2) {
            ctx.beginPath();
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = exp.isNaval
              ? 'rgba(143, 184, 212, 0.7)'
              : 'rgba(227, 200, 136, 0.75)';
            ctx.moveTo(pos.pathPts[0].x, pos.pathPts[0].y);
            for (let i = 1; i < pos.pathPts.length; i++) {
              ctx.lineTo(pos.pathPts[i].x, pos.pathPts[i].y);
            }
            ctx.stroke();
            ctx.setLineDash([]);
          }

          const { x, y } = pos;
          if (exp.isNaval) {
            // Naval ship sail & hull silhouette (alabaster / lapis)
            const s = Math.max(6, radius * 0.28);
            ctx.fillStyle = MINERAL_COLORS.alabaster;
            ctx.strokeStyle = MINERAL_COLORS.obsidian;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(x, y - s * 1.15);
            ctx.lineTo(x + s * 0.9, y + s * 0.2);
            ctx.lineTo(x - s * 0.15, y + s * 0.2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = MINERAL_COLORS.lapisSoft;
            ctx.beginPath();
            ctx.moveTo(x - s, y + s * 0.3);
            ctx.lineTo(x + s, y + s * 0.3);
            ctx.lineTo(x + s * 0.65, y + s * 0.85);
            ctx.lineTo(x - s * 0.65, y + s * 0.85);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else {
            // Land march diamond shield (antique gold)
            const s = Math.max(6, radius * 0.27);
            ctx.fillStyle = MINERAL_COLORS.goldBright;
            ctx.strokeStyle = MINERAL_COLORS.obsidian;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(x, y - s);
            ctx.lineTo(x + s * 0.85, y);
            ctx.lineTo(x, y + s);
            ctx.lineTo(x - s * 0.85, y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Draw Oracle-Detected Enemy Movements (Antique Gold / Terracotta beacon)
      if (oracleOverlay && oracleOverlay.movements.length > 0) {
        for (const mov of oracleOverlay.movements) {
          const curOff = axialToOffset(mov.currentHex.q, mov.currentHex.r);
          const curPt = tileCenter(curOff.col, curOff.row, radius);
          const tgtOff = axialToOffset(mov.targetHex.q, mov.targetHex.r);
          const tgtPt = tileCenter(tgtOff.col, tgtOff.row, radius);

          ctx.save();
          // Restrained dashed bearing line
          ctx.beginPath();
          ctx.setLineDash([3, 3]);
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = 'rgba(181, 83, 88, 0.68)';
          ctx.moveTo(curPt.x, curPt.y);
          ctx.lineTo(tgtPt.x, tgtPt.y);
          ctx.stroke();
          ctx.setLineDash([]);

          // Concentric mineral reticle ring (no neon glow)
          ctx.beginPath();
          ctx.arc(curPt.x, curPt.y, Math.max(10, radius * 0.44), 0, Math.PI * 2);
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = MINERAL_COLORS.goldBright;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(curPt.x, curPt.y, Math.max(5, radius * 0.2), 0, Math.PI * 2);
          ctx.fillStyle = MINERAL_COLORS.terracotta;
          ctx.strokeStyle = MINERAL_COLORS.obsidian;
          ctx.lineWidth = 1.5;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Selected Hex Highlight (warm alabaster ring)
      if (selectedCoord) {
        const { col, row } = axialToOffset(selectedCoord.q, selectedCoord.r);
        const { x, y } = tileCenter(col, row, radius);
        drawHexPath(ctx, x, y, radius - 1);
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = MINERAL_COLORS.alabaster;
        ctx.stroke();
      }
    }

    ctx.restore();
  }, [
    animNowMs,
    expeditions,
    filters.expeditions,
    filters.islands,
    filters.pois,
    filters.polises,
    filters.territories,
    grid,
    islands,
    oracleOverlay,
    pan,
    pois,
    polises,
    previewOnly,
    realm,
    selectedCoord,
    size.height,
    size.width,
    territories,
    titan,
    zoom,
  ]);

  const findTileAtClientPos = useCallback(
    (clientX: number, clientY: number): HexTile | null => {
      if (previewOnly || !canvasRef.current) return null;
      const rect = canvasRef.current.getBoundingClientRect();
      const px = clientX - rect.left - pan.x;
      const py = clientY - rect.top - pan.y;
      const radius = BASE_HEX_RADIUS * zoom;

      let closest: HexTile | null = null;
      let minDist = Infinity;

      for (const tile of grid) {
        const { x, y } = tileCenter(tile.col, tile.row, radius);
        const d = Math.hypot(px - x, py - y);
        if (d < radius * 0.96 && d < minDist) {
          minDist = d;
          closest = tile;
        }
      }

      return closest;
    },
    [grid, pan.x, pan.y, previewOnly, zoom]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (previewOnly) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      originPanX: pan.x,
      originPanY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (previewOnly) return;
    if (!dragRef.current.active) {
      if (onHoverTile) {
        onHoverTile(findTileAtClientPos(e.clientX, e.clientY));
      }
      return;
    }
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 5) {
      dragRef.current.moved = true;
    }
    setPanOverride({
      key: focusKey,
      x: dragRef.current.originPanX + dx,
      y: dragRef.current.originPanY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || previewOnly) return;
    const wasTap = !dragRef.current.moved;
    dragRef.current.active = false;
    if (wasTap && onSelectTile) {
      const tile = findTileAtClientPos(e.clientX, e.clientY);
      if (tile) onSelectTile(tile);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (previewOnly || !onZoomChange) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    const next = Math.min(2.2, Math.max(0.6, Number((zoom + delta).toFixed(2))));
    onZoomChange(next);
  };

  // Prevent unused import lint warnings when hexKey is used in future lookups
  void hexKey;

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden select-none touch-none ${className}`}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => onHoverTile?.(null)}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        onWheel={handleWheel}
        className={`block w-full h-full ${previewOnly ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
      />
    </div>
  );
}
