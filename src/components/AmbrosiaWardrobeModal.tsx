'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  CheckCircle2,
  Lock,
  Save,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  Badge,
  Button,
  Modal,
  ResourceIcon,
  Surface,
  Tabs,
  TextInput,
  type TabItem,
} from '@/components/ds';
import {
  COSMETIC_CATEGORIES,
  type CosmeticCategory,
} from '@/lib/game/registries/cosmetics';
import { usePolis } from './PolisProvider';

type CosmeticCatalogItem = {
  id: string;
  category: CosmeticCategory;
  nameKey: string;
  descriptionKey: string;
  ambrosiaPrice: number;
  earnableOnly: boolean;
  unlockSource: 'default' | 'shop' | 'titan' | 'poi';
  visualToken: string;
  accentHex?: string;
  owned: boolean;
  equipped: boolean;
};

type CosmeticsCatalogResponse = {
  ambrosia: number;
  equipped: {
    portrait_frame: string | null;
    title: string | null;
    ui_theme: string | null;
  };
  polises: Array<{ id: string; name: string; skinId: string | null; notes: string }>;
  items: CosmeticCatalogItem[];
};

type ModalTab = 'wardrobe' | 'qol';

export function AmbrosiaWardrobeModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const t = useTranslations('cosmetics');
  const tCommon = useTranslations('common');
  const { snapshot, refreshSnapshot, pushToast } = usePolis();

  const [activeTab, setActiveTab] = useState<ModalTab>('wardrobe');
  const [categoryFilter, setCategoryFilter] =
    useState<CosmeticCategory>('polis_skin');
  const [catalog, setCatalog] = useState<CosmeticsCatalogResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Polis QoL form state
  const [targetPolisId, setTargetPolisId] = useState<string>(snapshot.id);
  const [renameValue, setRenameValue] = useState<string>(snapshot.name);
  const [notesValue, setNotesValue] = useState<string>('');
  const [savingRename, setSavingRename] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/cosmetics', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(
          data.code && t.has(`errors.${data.code}`)
            ? t(`errors.${data.code}`)
            : t('errors.GENERIC')
        );
        return;
      }
      setCatalog(data as CosmeticsCatalogResponse);
    } catch {
      setErrorMsg(t('errors.GENERIC'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  const [openKey, setOpenKey] = useState(`${open}:${snapshot.id}`);
  const nextOpenKey = `${open}:${snapshot.id}`;
  if (openKey !== nextOpenKey) {
    setOpenKey(nextOpenKey);
    if (open) {
      setErrorMsg(null);
      setSuccessMsg(null);
      setTargetPolisId(snapshot.id);
      setRenameValue(snapshot.name);
    }
  }

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch('/api/cosmetics', { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setErrorMsg(
            data.code && t.has(`errors.${data.code}`)
              ? t(`errors.${data.code}`)
              : t('errors.GENERIC')
          );
          return;
        }
        const parsed = data as CosmeticsCatalogResponse;
        setCatalog(parsed);
        const currentPolis =
          parsed.polises.find((p) => p.id === snapshot.id) ?? parsed.polises[0];
        if (currentPolis) {
          setNotesValue(currentPolis.notes ?? '');
        }
      })
      .catch(() => {
        if (active) setErrorMsg(t('errors.GENERIC'));
      });
    return () => {
      active = false;
    };
  }, [open, snapshot.id, t]);

  const selectedPolis = useMemo(() => {
    return (
      catalog?.polises.find((p) => p.id === targetPolisId) ??
      catalog?.polises[0] ??
      null
    );
  }, [catalog?.polises, targetPolisId]);

  const filteredItems = useMemo(() => {
    return (catalog?.items ?? []).filter(
      (item) => item.category === categoryFilter
    );
  }, [catalog?.items, categoryFilter]);

  const resolveError = (payload: { code?: string; error?: string } | null) => {
    if (payload?.code && t.has(`errors.${payload.code}`)) {
      return t(`errors.${payload.code}`);
    }
    return payload?.error || t('errors.GENERIC');
  };

  const handlePurchase = async (item: CosmeticCatalogItem) => {
    if (busyId) return;
    setBusyId(item.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/cosmetics/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cosmeticId: item.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      const name = t.has(`${item.id}.name`) ? t(`${item.id}.name`) : item.id;
      pushToast(t('toasts.purchased', { name }), 'success');
      setSuccessMsg(t('toasts.purchased', { name }));
      await Promise.all([loadCatalog(), refreshSnapshot()]);
    } catch {
      setErrorMsg(t('errors.GENERIC'));
    } finally {
      setBusyId(null);
    }
  };

  const handleEquip = async (item: CosmeticCatalogItem, unequip = false) => {
    if (busyId) return;
    setBusyId(item.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const body: {
        cosmeticId: string | null;
        category: CosmeticCategory;
        polisId?: string;
      } = {
        cosmeticId: unequip ? null : item.id,
        category: item.category,
      };
      if (item.category === 'polis_skin' && selectedPolis) {
        body.polisId = selectedPolis.id;
      }
      const res = await fetch('/api/cosmetics/equip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      const name = t.has(`${item.id}.name`) ? t(`${item.id}.name`) : item.id;
      const msg = unequip
        ? t('toasts.unequipped')
        : t('toasts.equipped', { name });
      pushToast(msg, 'success');
      setSuccessMsg(msg);
      await loadCatalog();
      router.refresh();
    } catch {
      setErrorMsg(t('errors.GENERIC'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolis || savingRename) return;
    setSavingRename(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `/api/polis/${encodeURIComponent(selectedPolis.id)}/rename`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: renameValue }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      const msg = t('qol.renameSuccess', { name: data.name });
      pushToast(msg, 'success');
      setSuccessMsg(msg);
      await Promise.all([loadCatalog(), refreshSnapshot(selectedPolis.id)]);
      router.refresh();
    } catch {
      setErrorMsg(t('errors.GENERIC'));
    } finally {
      setSavingRename(false);
    }
  };

  const handleNotesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolis || savingNotes) return;
    setSavingNotes(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `/api/polis/${encodeURIComponent(selectedPolis.id)}/notes`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes: notesValue }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      const msg = t('qol.notesSuccess');
      pushToast(msg, 'success');
      setSuccessMsg(msg);
    } catch {
      setErrorMsg(t('errors.GENERIC'));
    } finally {
      setSavingNotes(false);
    }
  };

  const topTabs: TabItem<ModalTab>[] = [
    { id: 'wardrobe', label: t('tabs.wardrobe') },
    { id: 'qol', label: t('tabs.qol') },
  ];

  const categoryTabs: TabItem<CosmeticCategory>[] = COSMETIC_CATEGORIES.map(
    (cat) => ({
      id: cat,
      label: t(`categories.${cat}`),
    })
  );

  const ambrosiaBalance = catalog?.ambrosia ?? snapshot.ambrosia;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      eyebrow={t('eyebrow')}
      title={t('title')}
      closeLabel={tCommon('close')}
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs">
            <ResourceIcon kind="ambrosia" size={16} />
            <span className="text-[var(--ds-ink-subtle)]">
              {t('balanceLabel')}:
            </span>
            <span className="ds-num font-bold text-[var(--ds-tyrian-soft)]">
              {ambrosiaBalance.toLocaleString()}
            </span>
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={onClose}
            className="min-h-[44px]"
          >
            {tCommon('close')}
          </Button>
        </div>
      }
    >
      {/* Zero Pay-to-Win Guarantee Banner */}
      <Surface
        tier="gilded"
        elevation="surface"
        className="p-3.5 flex items-start gap-3"
      >
        <ShieldCheck className="w-5 h-5 text-[var(--ds-olive-soft)] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <div className="ds-eyebrow text-[var(--ds-olive-soft)]">
            {t('pledgeTitle')}
          </div>
          <p className="text-xs text-[var(--ds-ink-muted)] leading-snug">
            {t('pledgeBody')}
          </p>
        </div>
      </Surface>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)]"
        >
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-[2px] border border-[var(--ds-olive)]/55 bg-[var(--ds-olive)]/12 text-xs text-[var(--ds-olive-soft)] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <Tabs
        items={topTabs}
        activeId={activeTab}
        onChange={setActiveTab}
        ariaLabel={t('tabsAria')}
      />

      {activeTab === 'wardrobe' && (
        <div className="space-y-4">
          <Tabs
            items={categoryTabs}
            activeId={categoryFilter}
            onChange={setCategoryFilter}
            variant="filter"
            ariaLabel={t('categoriesAria')}
          />

          {categoryFilter === 'polis_skin' && catalog && catalog.polises.length > 0 && (
            <label className="block max-w-xs space-y-1">
              <span className="ds-eyebrow text-[var(--ds-ink-subtle)] block">
                {t('actions.selectPolisLabel')}
              </span>
              <select
                value={selectedPolis?.id ?? ''}
                onChange={(e) => {
                  const id = e.target.value;
                  setTargetPolisId(id);
                  const found = catalog.polises.find((p) => p.id === id);
                  if (found) setRenameValue(found.name);
                }}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-xs text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
              >
                {catalog.polises.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {categoryFilter === 'alliance_banner' && (
            <p className="text-[11px] text-[var(--ds-ink-subtle)]">
              {t('bannerNote')}
            </p>
          )}

          {loading && !catalog ? (
            <Surface
              tier="hairline"
              elevation="recessed"
              className="p-8 text-center text-sm text-[var(--ds-ink-muted)]"
            >
              {t('loading')}
            </Surface>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredItems.map((item) => {
                const name = t.has(`${item.id}.name`) ? t(`${item.id}.name`) : item.id;
                const desc = t.has(`${item.id}.desc`) ? t(`${item.id}.desc`) : '';
                const isSkinEquippedHere =
                  item.category === 'polis_skin' &&
                  Boolean(selectedPolis && selectedPolis.skinId === item.id);
                const isEquipped =
                  item.category === 'polis_skin'
                    ? isSkinEquippedHere
                    : item.equipped;
                const isBusy = busyId === item.id;
                const canAfford = ambrosiaBalance >= item.ambrosiaPrice;

                return (
                  <Surface
                    key={item.id}
                    tier={isEquipped ? 'gilded' : 'frame'}
                    elevation="surface"
                    className="p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            aria-hidden="true"
                            className="w-7 h-7 rounded-[2px] border border-[var(--ds-border-frame)] shrink-0"
                            style={{
                              backgroundColor: item.accentHex ?? '#2b3240',
                            }}
                          />
                          <h3 className="ds-title text-lg text-[var(--ds-ink)] truncate leading-tight">
                            {name}
                          </h3>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                          {isEquipped && (
                            <Badge tone="gold" dot>
                              {t('badges.equipped')}
                            </Badge>
                          )}
                          {item.owned && !isEquipped && (
                            <Badge tone="olive">{t('badges.owned')}</Badge>
                          )}
                          {!item.owned && item.earnableOnly && (
                            <Badge tone="ochre">
                              <Lock className="w-3 h-3" />
                              <span>{t('badges.earnableOnly')}</span>
                            </Badge>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-[var(--ds-ink-muted)] leading-snug">
                        {desc}
                      </p>

                      <div className="text-[11px] text-[var(--ds-ink-subtle)] flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3 text-[var(--ds-tyrian-soft)] shrink-0" />
                        <span>{t(`unlockSources.${item.unlockSource}`)}</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[var(--ds-border-hairline)] flex items-center justify-between gap-2">
                      {item.owned ? (
                        <Button
                          variant={isEquipped ? 'secondary' : 'primary'}
                          size="sm"
                          disabled={isBusy}
                          loading={isBusy}
                          onClick={() => void handleEquip(item, isEquipped)}
                          className="w-full min-h-[44px] sm:min-h-[36px]"
                        >
                          {isBusy
                            ? t('actions.applying')
                            : isEquipped
                            ? t('actions.unequip')
                            : t('actions.equip')}
                        </Button>
                      ) : item.earnableOnly ? (
                        <Button
                          variant="locked"
                          size="sm"
                          disabled
                          className="w-full min-h-[44px] sm:min-h-[36px]"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>{t('badges.earnableOnly')}</span>
                        </Button>
                      ) : (
                        <Button
                          variant={canAfford ? 'primary' : 'locked'}
                          size="sm"
                          disabled={isBusy || !canAfford}
                          loading={isBusy}
                          onClick={() => void handlePurchase(item)}
                          className="w-full min-h-[44px] sm:min-h-[36px]"
                        >
                          <ResourceIcon kind="ambrosia" size={14} />
                          <span className="ds-num">
                            {isBusy
                              ? t('actions.purchasing')
                              : t('actions.purchase', {
                                  price: item.ambrosiaPrice.toLocaleString(),
                                })}
                          </span>
                        </Button>
                      )}
                    </div>
                  </Surface>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'qol' && (
        <div className="space-y-4">
          {catalog && catalog.polises.length > 0 && (
            <label className="block max-w-sm space-y-1">
              <span className="ds-eyebrow text-[var(--ds-ink-subtle)] block">
                {t('qol.polisSelectLabel')}
              </span>
              <select
                value={selectedPolis?.id ?? ''}
                onChange={(e) => {
                  const id = e.target.value;
                  setTargetPolisId(id);
                  const found = catalog.polises.find((p) => p.id === id);
                  if (found) {
                    setRenameValue(found.name);
                    setNotesValue(found.notes ?? '');
                  } else {
                    setNotesValue('');
                  }
                }}
                className="w-full min-h-[44px] px-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-xs text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
              >
                {catalog.polises.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Rename Polis */}
          <Surface tier="frame" elevation="surface" className="p-4 space-y-3">
            <div className="space-y-0.5">
              <h3 className="ds-title text-lg text-[var(--ds-ink)]">
                {t('qol.renameTitle')}
              </h3>
              <p className="text-xs text-[var(--ds-ink-subtle)]">
                {t('qol.renameHint')}
              </p>
            </div>
            <form onSubmit={handleRenameSubmit} className="space-y-3">
              <TextInput
                label={t('qol.renameLabel')}
                type="text"
                required
                minLength={2}
                maxLength={32}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
              />
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={savingRename}
                disabled={savingRename || !selectedPolis}
                className="min-h-[44px]"
              >
                <Save className="w-4 h-4" />
                <span>{savingRename ? t('qol.saving') : t('qol.renameCta')}</span>
              </Button>
            </form>
          </Surface>

          {/* Tactical Notes */}
          <Surface tier="frame" elevation="surface" className="p-4 space-y-3">
            <div className="space-y-0.5">
              <h3 className="ds-title text-lg text-[var(--ds-ink)]">
                {t('qol.notesTitle')}
              </h3>
              <p className="text-xs text-[var(--ds-ink-subtle)]">
                {t('qol.notesHint')}
              </p>
            </div>
            <form onSubmit={handleNotesSubmit} className="space-y-3">
              <label className="block space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="ds-eyebrow text-[var(--ds-ink-muted)]">
                    {t('qol.notesLabel')}
                  </span>
                  <span className="ds-num text-[11px] text-[var(--ds-ink-subtle)]">
                    {t('qol.charCount', { count: notesValue.length })}
                  </span>
                </div>
                <textarea
                  rows={5}
                  maxLength={2000}
                  value={notesValue}
                  onChange={(e) => setNotesValue(e.target.value)}
                  placeholder={t('qol.notesPlaceholder')}
                  className="w-full px-3.5 py-2.5 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-subtle)] outline-none focus:border-[var(--ds-border-gilded)] resize-y"
                />
              </label>
              <Button
                type="submit"
                variant="secondary"
                size="md"
                loading={savingNotes}
                disabled={savingNotes || !selectedPolis}
                className="min-h-[44px]"
              >
                <Save className="w-4 h-4" />
                <span>{savingNotes ? t('qol.saving') : t('qol.notesCta')}</span>
              </Button>
            </form>
          </Surface>
        </div>
      )}
    </Modal>
  );
}
