'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Compass,
  FlaskConical,
  Hammer,
  LogOut,
  MessageSquare,
  ServerCog,
  Shield,
  Ship,
  Swords,
  X,
} from 'lucide-react';
import { getBuildingArtPath } from '@/lib/game/art';
import { type CoreResourceKey } from '@/lib/game/constants';
import { BrandCrest } from './BrandCrest';
import { LanguageToggle } from './LanguageToggle';
import { usePolis } from './PolisProvider';
import { ConstraintStrip } from './game/ConstraintStrip';
import { ResourcePlaque } from './game/ResourcePlaque';
import { ChamferFrame } from './ui/ChamferFrame';

const CORE_RESOURCE_KEYS: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];

export function GameShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const tNav = useTranslations('nav');
  const tRealms = useTranslations('realms');
  const tGods = useTranslations('gods');
  const tBld = useTranslations('buildings');
  const tCommon = useTranslations('common');
  const tCockpit = useTranslations('cockpit');

  const {
    snapshot,
    liveResources,
    resourcePopups,
    nowMs,
    userRole,
    username,
    busyAction,
    feedbackToast,
    cancelQueueItem,
  } = usePolis();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  const clockUtc = new Date(nowMs).toISOString().slice(11, 19);
  const secondaryQueue = snapshot.queue.slice(1);

  const upcomingPolisItems = [
    { key: 'research', label: tNav('research'), icon: FlaskConical },
    { key: 'barracks', label: tNav('barracks'), icon: Swords },
    { key: 'shipyard', label: tNav('shipyard'), icon: Ship },
  ];

  const upcomingEmpireItems = [
    { key: 'map', label: tNav('map'), icon: Compass },
    { key: 'alliance', label: tNav('alliance'), icon: Shield },
    { key: 'forum', label: tNav('forum'), icon: MessageSquare },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#090b0f] text-[#F8F7F4]">
      {/* ============================================================
          ZONE 1: STICKY DOCKED TOP CHROME
          Utility Bar + 4 Primary Resource Plaques + Slim Constraint Strip
          ============================================================ */}
      <header className="sticky top-0 z-40 border-b border-[#D9B664]/24 bg-[#090b0f]/95 backdrop-blur-xl">
        {/* Slim Utility Strip */}
        <div className="border-b border-white/8">
          <div className="max-w-[1600px] mx-auto px-3 sm:px-5 h-11 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Link href="/game/buildings" className="flex items-center gap-2 shrink-0">
                <BrandCrest className="w-7 h-7" />
                <span className="font-crest text-lg font-bold tracking-[0.14em] text-[#F3D98B] leading-none">
                  DELOS
                </span>
              </Link>
              <span className="hidden sm:inline-block h-4 w-px bg-white/12" aria-hidden="true" />
              <span className="hidden sm:inline font-mono text-xs text-[#D9B664] truncate">
                {snapshot.serverSpeed.universeName} · {snapshot.serverSpeed.resourceSpeed}x
              </span>
              <span className="hidden md:inline font-mono text-xs tabular-nums text-[#8B93A1]">
                {clockUtc} UTC
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden lg:inline font-sans text-xs text-[#9CA3AF] mr-1">
                {username}
              </span>
              {userRole === 'ADMIN' && (
                <Link
                  href="/admin"
                  className="laurel-badge min-h-8 px-2.5 rounded-[2px] font-sans text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-110 transition-all"
                >
                  <ServerCog className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{tNav('archon')}</span>
                </Link>
              )}
              <LanguageToggle compact />
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                aria-label={tCommon('logout')}
                className="min-h-8 min-w-8 px-2 inline-flex items-center justify-center rounded-[2px] border border-rose-400/25 bg-rose-950/25 hover:bg-rose-900/40 text-rose-200 cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* 4 Spacious Produced Resource Plaques + Slim Secondary Constraint Strip */}
        <div className="max-w-[1600px] mx-auto px-3 sm:px-5 py-2.5 space-y-2">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {CORE_RESOURCE_KEYS.map((key) => (
              <ResourcePlaque
                key={key}
                resourceKey={key}
                amount={liveResources[key]}
                capacity={snapshot.storageCapacity[key]}
                ratePerHour={snapshot.ratesPerHour[key]}
                popups={resourcePopups.filter((p) => p.key === key)}
              />
            ))}
          </div>
          <ConstraintStrip
            god={snapshot.god}
            ambrosia={snapshot.ambrosia}
            constraints={snapshot.constraints}
            faithLive={liveResources.faith}
          />
        </div>
      </header>

      {/* ============================================================
          MIDDLE 3-COLUMN DOCKED COCKPIT (Single Continuous Frame)
          Left Command Rail | Center Stage | Right Empire Rail
          ============================================================ */}
      <div className="max-w-[1600px] mx-auto w-full flex-1 grid grid-cols-1 lg:grid-cols-[196px_minmax(0,1fr)_248px] border-x border-white/8 bg-[#0b0d12]">
        {/* ZONE 2: Left Docked Command Rail */}
        <aside className="bg-[#0b0d12] border-b lg:border-b-0 lg:border-r border-white/10 py-3">
          <div className="px-4 pb-1.5 font-sans text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
            {tNav('polisSection')}
          </div>
          <nav aria-label={tNav('polisSection')}>
            <Link
              href="/game/buildings"
              className="flex items-center justify-between gap-2 min-h-10 px-4 font-sans text-sm font-semibold text-[#F3D98B] border-l-2 border-[#D9B664] bg-gradient-to-r from-[#D9B664]/16 to-transparent"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Hammer className="w-4 h-4 shrink-0" />
                <span className="truncate">{tNav('buildings')}</span>
              </span>
              {snapshot.queue.length > 0 && (
                <span className="font-mono text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-[2px] bg-[#D9B664]/20 border border-[#D9B664]/45 text-[#F3D98B]">
                  {snapshot.queue.length}
                </span>
              )}
            </Link>

            {upcomingPolisItems.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.key}
                  aria-disabled="true"
                  className="flex items-center justify-between gap-2 min-h-9 px-4 font-sans text-sm text-[#5B6370] border-l-2 border-transparent select-none"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0 opacity-50" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#4B5563]">
                    {tNav('soon')}
                  </span>
                </div>
              );
            })}
          </nav>

          <div className="my-3 border-t border-white/8" />

          <div className="px-4 pb-1.5 font-sans text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
            {tNav('empireSection')}
          </div>
          <nav aria-label={tNav('empireSection')}>
            {upcomingEmpireItems.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.key}
                  aria-disabled="true"
                  className="flex items-center justify-between gap-2 min-h-9 px-4 font-sans text-sm text-[#5B6370] border-l-2 border-transparent select-none"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0 opacity-50" />
                    <span className="truncate">{item.label}</span>
                  </span>
                </div>
              );
            })}
          </nav>
        </aside>

        {/* ZONE 3: Center Main Stage */}
        <main className="bg-[#0e1117] min-w-0 flex flex-col">{children}</main>

        {/* ZONE 4: Right Docked Empire Rail */}
        <aside className="bg-[#0b0d12] border-t lg:border-t-0 lg:border-l border-white/10 flex flex-col divide-y divide-white/10">
          {/* Active Polis Row */}
          <section>
            <div className="px-3.5 py-2 border-b border-white/6 flex items-center justify-between">
              <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.14em] text-[#D9B664]">
                {tCockpit('activePolis')}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[#8B93A1]">
                ({snapshot.q}, {snapshot.r})
              </span>
            </div>
            <div className="px-3.5 py-3 flex items-center gap-3 bg-gradient-to-r from-[#D9B664]/10 to-transparent border-l-2 border-[#D9B664]">
              <img
                src={getBuildingArtPath('AGORA')}
                alt={snapshot.name}
                className="w-12 h-9 rounded-[2px] object-cover border border-[#D9B664]/45 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="font-crest text-base font-bold text-[#F3D98B] truncate leading-tight">
                  {snapshot.name}
                </div>
                <div className="font-sans text-xs text-[#9CA3AF] truncate">
                  {tRealms(snapshot.realm)}
                </div>
              </div>
            </div>
            <div className="px-3.5 py-2 border-t border-white/6 flex items-center justify-between text-xs">
              <span className="font-sans text-[#8B93A1]">
                {tCockpit('buildingsCount')}
              </span>
              <span className="font-mono tabular-nums font-semibold text-[#E5E7EB]">
                {snapshot.buildings.reduce((sum, b) => sum + b.level, 0)}
              </span>
            </div>
          </section>

          {/* Queued Secondary Orders */}
          <section className="px-3.5 py-3 space-y-2">
            <div className="font-sans text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8B93A1]">
              {tCockpit('queuedOrders')}
            </div>
            {secondaryQueue.length === 0 ? (
              <p className="font-sans text-xs text-[#5B6370]">
                {tCockpit('noSecondaryOrders')}
              </p>
            ) : (
              secondaryQueue.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 py-1 border-b border-white/6 last:border-b-0"
                >
                  <span className="font-sans text-xs text-[#E5E7EB] truncate">
                    <span className="font-mono text-[#6B7280] mr-1">
                      #{idx + 2}
                    </span>
                    {tBld(`items.${item.buildingType}.name`)}{' '}
                    <span className="font-mono text-[#D9B664]">
                      {tBld('lvlShort')}
                      {item.targetLevel}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={busyAction}
                    aria-label={tBld('cancelShort')}
                    onClick={() => cancelQueueItem(item.id)}
                    className="text-rose-300/85 hover:text-rose-200 cursor-pointer disabled:opacity-40"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </section>

          {/* Patron God Blessing */}
          <section className="px-3.5 py-3 space-y-1">
            <div className="font-sans text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7DD3FC]">
              {tCockpit('patronTitle')}
            </div>
            <div className="font-crest text-lg font-bold text-[#F8F7F4] leading-tight">
              {tGods(`${snapshot.god}.name`)}
            </div>
            <div className="font-sans text-xs text-[#9CA3AF] leading-snug">
              {tGods(`${snapshot.god}.bonus`)}
            </div>
          </section>
        </aside>
      </div>

      {/* ZONE 5: Slim Grounded Footer */}
      <footer className="border-t border-white/10 bg-[#080a0e]">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-5 h-10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B7280]">
          <div className="font-sans flex items-center gap-2">
            <span className="text-[#D9B664] font-semibold">Delos Project</span>
            <span aria-hidden="true">·</span>
            <span>{tCockpit('footerTag')}</span>
          </div>
          <div className="hidden md:flex items-center gap-3 font-mono text-[11px] text-[#8B93A1]">
            <span>
              <kbd className="px-1 py-0.5 bg-white/8 border border-white/12 rounded-[2px] text-[10px]">
                1–4
              </kbd>{' '}
              {tCockpit('keyFilter')}
            </span>
            <span>
              <kbd className="px-1 py-0.5 bg-white/8 border border-white/12 rounded-[2px] text-[10px]">
                ←/→
              </kbd>{' '}
              {tCockpit('keySelect')}
            </span>
          </div>
        </div>
      </footer>

      {/* Chamfered Feedback Toast */}
      {feedbackToast && (
        <div
          key={feedbackToast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-14 left-1/2 -translate-x-1/2 z-50 toast-pop max-w-[92vw]"
        >
          <ChamferFrame
            tone={
              feedbackToast.tone === 'success'
                ? 'emerald'
                : feedbackToast.tone === 'warning'
                ? 'rose'
                : 'gold'
            }
            coreClassName="bg-[#0d1016] px-4 py-2.5 flex items-center gap-2.5 shadow-2xl"
          >
            <span className="font-sans text-xs sm:text-sm font-semibold text-[#F8F7F4] whitespace-nowrap">
              {feedbackToast.text}
            </span>
          </ChamferFrame>
        </div>
      )}
    </div>
  );
}
