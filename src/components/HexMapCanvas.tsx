'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GodType, PoiType, RealmType } from '@/db/schema';
import { REALMS } from '@/lib/game/constants';
import {
  axialToOffset,
  generateRealmGrid,
  hexKey,
  MAP_COLS,
  MAP_ROWS,
  type HexTile,
  type TerrainType,
} from '@/lib/game/map-generator';

export type MapPolisItem = {
  id: string;
  name: string;
  isCapital: boolean;
  q: number;
  r: number;
  userId: string;
  username: string;
  god: GodType;
  isOwn: boolean;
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
};

type HexMapCanvasProps = {
  seed: string;
  realm: RealmType;
  polises?: MapPolisItem[];
  pois?: MapPoiItem[];
  selectedCoord?: { q: number; r: number } | null;
  focusCoord?: { q: number; r: number } | null;
  zoom?: number;
  onZoomChange?: (zoom: number) => void;
  onSelectTile?: (tile: HexTile) => void;
  previewOnly?: boolean;
  className?: string;
};

const BASE_HEX_RADIUS = 30;
const SQRT3 = Math.sqrt(3);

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

export function HexMapCanvas({
  seed,
  realm,
  polises = [],
  pois = [],
  selectedCoord = null,
  focusCoord = null,
  zoom = 1,
  onZoomChange,
  onSelectTile,
  previewOnly = false,
  className = '',
}: HexMapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [size, setSize] = useState({ width: 800, height: 520 });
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

  const polisByKey = useMemo(() => {
    const map = new Map<string, MapPolisItem>();
    for (const p of polises) map.set(hexKey(p.q, p.r), p);
    return map;
  }, [polises]);

  const poiByKey = useMemo(() => {
    const map = new Map<string, MapPoiItem>();
    for (const p of pois) map.set(hexKey(p.q, p.r), p);
    return map;
  }, [pois]);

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
      ? Math.min(size.width / (MAP_COLS * SQRT3 * BASE_HEX_RADIUS * 1.06), size.height / (MAP_ROWS * BASE_HEX_RADIUS * 1.56))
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
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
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
        ctx.strokeStyle = 'rgba(255, 250, 220, 0.6)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.28, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Draw PvE POIs
    if (!previewOnly) {
      for (const poi of pois) {
        const { col, row } = axialToOffset(poi.q, poi.r);
        const { x, y } = tileCenter(col, row, radius);

        ctx.save();
        if (poi.type === 'MONSTER_LAIR') {
          // Red/orange danger triangle
          ctx.fillStyle = '#ef4444';
          ctx.strokeStyle = '#0d1117';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, y - radius * 0.42);
          ctx.lineTo(x + radius * 0.38, y + radius * 0.32);
          ctx.lineTo(x - radius * 0.38, y + radius * 0.32);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (poi.type === 'BARBARIAN_CAMP') {
          // Amber square shield
          const s = radius * 0.56;
          ctx.fillStyle = '#f97316';
          ctx.strokeStyle = '#0d1117';
          ctx.lineWidth = 2;
          ctx.fillRect(x - s / 2, y - s / 2, s, s);
          ctx.strokeRect(x - s / 2, y - s / 2, s, s);
        } else if (poi.type === 'SACRED_SHRINE') {
          // Sky diamond
          ctx.fillStyle = '#38bdf8';
          ctx.strokeStyle = '#0d1117';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, y - radius * 0.42);
          ctx.lineTo(x + radius * 0.36, y);
          ctx.lineTo(x, y + radius * 0.42);
          ctx.lineTo(x - radius * 0.36, y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (poi.type === 'REALM_BASTION') {
          // Gilded bastion hexagon emblem
          drawHexPath(ctx, x, y, radius * 0.44);
          ctx.fillStyle = '#d4a843';
          ctx.strokeStyle = '#0d1117';
          ctx.lineWidth = 2;
          ctx.fill();
          ctx.stroke();
        } else {
          // Ancient Ruins gold circle
          ctx.fillStyle = '#eab308';
          ctx.strokeStyle = '#0d1117';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, radius * 0.34, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw Polises
      for (const polis of polises) {
        const { col, row } = axialToOffset(polis.q, polis.r);
        const { x, y } = tileCenter(col, row, radius);

        ctx.save();
        drawHexPath(ctx, x, y, radius - 1.8);
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = polis.isOwn ? '#facc15' : '#fb7185';
        ctx.stroke();

        // City emblem
        ctx.fillStyle = polis.isOwn ? '#facc15' : '#fb7185';
        ctx.strokeStyle = '#0d1117';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (radius >= 20) {
          ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillStyle = '#0d1117';
          ctx.fillText(polis.name, x + 1, y + radius * 0.45 + 1);
          ctx.fillStyle = polis.isOwn ? '#fef08a' : '#fecdd3';
          ctx.fillText(polis.name, x, y + radius * 0.45);
        }
        ctx.restore();
      }

      // Selected Hex Highlight
      if (selectedCoord) {
        const { col, row } = axialToOffset(selectedCoord.q, selectedCoord.r);
        const { x, y } = tileCenter(col, row, radius);
        drawHexPath(ctx, x, y, radius - 1);
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
    }

    ctx.restore();
  }, [
    grid,
    pan,
    pois,
    polises,
    previewOnly,
    realm,
    selectedCoord,
    size.height,
    size.width,
    zoom,
  ]);

  const pickTileAtClientPos = useCallback(
    (clientX: number, clientY: number) => {
      if (previewOnly || !onSelectTile || !canvasRef.current) return;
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

      if (closest) {
        onSelectTile(closest);
      }
    },
    [grid, onSelectTile, pan.x, pan.y, previewOnly, zoom]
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
    if (!dragRef.current.active || previewOnly) return;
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
    if (wasTap) {
      pickTileAtClientPos(e.clientX, e.clientY);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (previewOnly || !onZoomChange) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    const next = Math.min(2.2, Math.max(0.6, Number((zoom + delta).toFixed(2))));
    onZoomChange(next);
  };

  // Expose unused lookup helpers cleanly by attaching title tooltip data attributes if needed
  void polisByKey;
  void poiByKey;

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
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        onWheel={handleWheel}
        className={`block w-full h-full ${previewOnly ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
      />
    </div>
  );
}
