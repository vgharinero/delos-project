'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUp,
  Hammer,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { getBuildingArtPath, getGodPortraitPath, getPlayerAvatarPath } from '@/lib/game/art';
import { ALL_GODS } from '@/lib/game/constants';
import {
  Badge,
  Button,
  DelosSigil,
  GameSwitch,
  Gauge,
  IconButton,
  Modal,
  PlayerIdentityBadge,
  PolisCrestButton,
  RadialPolisMenu,
  ResourceIcon,
  Surface,
  Tabs,
  TextInput,
  TopEconomyBar,
  type DsResourceKey,
  type GameResourceIconKind,
  type PolisNodeData,
} from '@/components/ds';

const SECTIONS = [
  { id: '01', label: 'Paleta y Superficies' },
  { id: '02', label: 'Tipografía' },
  { id: '03', label: 'Bordes, Arte y Dioses' },
  { id: '04', label: 'Controles' },
  { id: '05', label: 'Piezas Estrella' },
];

const GOD_META: Record<string, { name: string; realm: string; bonus: string }> = {
  ZEUS: { name: 'Zeus', realm: 'Monte Olimpo', bonus: '+15% Dracmas · +15% Devoción · −10% Obra' },
  POSEIDON: { name: 'Poseidón', realm: 'Atlántida', bonus: '+30% Velocidad Naval · +15% Madera' },
  HADES: { name: 'Hades', realm: 'Tártaro', bonus: '+25% Dracmas · +15% Mármol · +6 Trab.' },
  HERA: { name: 'Hera', realm: 'Cielo Celestial', bonus: '+6 Júbilo · +6 Trab. · +15% Grano' },
  DEMETER: { name: 'Deméter', realm: 'Campos Elíseos', bonus: '+30% Grano · +15% Madera · +8 Trab.' },
  HESTIA: { name: 'Hestia', realm: 'Hespérides', bonus: '+8 Júbilo · +20% Mármol · −15% Obra' },
};

const SAMPLE_POLISES: PolisNodeData[] = [
  { id: 'atenas', name: 'Atenas', realm: 'Olimpo', coords: '(0, 0)', godName: 'Zeus', capital: true, status: 'stable', artSrc: getBuildingArtPath('AGORA') },
  { id: 'corinto', name: 'Corinto', realm: 'Atlántida', coords: '(4, -2)', godName: 'Poseidón', status: 'idle', artSrc: getBuildingArtPath('SHIPYARD') },
  { id: 'esparta', name: 'Esparta', realm: 'Tártaro', coords: '(-3, 5)', godName: 'Hades', status: 'attack', artSrc: getBuildingArtPath('BARRACKS') },
  { id: 'delfos', name: 'Delfos', realm: 'Hespérides', coords: '(2, 6)', godName: 'Hestia', status: 'full', artSrc: getBuildingArtPath('TEMPLE') },
  { id: 'tebas', name: 'Tebas', realm: 'Campos Elíseos', coords: '(-5, -1)', godName: 'Deméter', status: 'stable', artSrc: getBuildingArtPath('GRAIN_FARM') },
  { id: 'rodas', name: 'Rodas', realm: 'Cielo Celestial', coords: '(6, 3)', godName: 'Hera', status: 'idle', artSrc: getBuildingArtPath('AMPHITHEATER') },
];

const SAMPLE_AMOUNTS: Record<DsResourceKey, number> = {
  wood: 3420,
  stone: 2680,
  grain: 4120,
  gold: 1840,
};

const SAMPLE_CAPACITIES: Record<DsResourceKey, number> = {
  wood: 5600,
  stone: 5600,
  grain: 5600,
  gold: 5600,
};

const SAMPLE_RATES: Record<DsResourceKey, number> = {
  wood: 246,
  stone: 184,
  grain: 312,
  gold: 96,
};

export function DesignSystemClient() {
  const [tabsDemo, setTabsDemo] = useState<'edificios' | 'investigacion' | 'produccion'>('edificios');
  const [segDemo, setSegDemo] = useState<'all' | 'resource' | 'civic'>('all');
  const [switchTruce, setSwitchTruce] = useState(true);
  const [switchSound, setSwitchSound] = useState(false);
  const [gaugeSpendPct, setGaugeSpendPct] = useState(28);
  const [sampleInput, setSampleInput] = useState('Atenas');

  const [activePolisId, setActivePolisId] = useState('atenas');
  const [radialOpen, setRadialOpen] = useState(false);
  const [modalDemoOpen, setModalDemoOpen] = useState(false);
  const [sandboxHoverSpend, setSandboxHoverSpend] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const activePolis = useMemo(
    () => SAMPLE_POLISES.find((p) => p.id === activePolisId) ?? SAMPLE_POLISES[0],
    [activePolisId]
  );

  const flashToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  const surfaceSteps = [
    { name: 'Canvas', hex: '#080a0f', role: 'Fondo abisal del juego' },
    { name: 'Recessed', hex: '#07090d', role: 'Campos hundidos y pistas de barras' },
    { name: 'Rail', hex: '#0c0f16', role: 'Navegación lateral, barra superior y cola' },
    { name: 'Surface', hex: '#111620', role: 'Tarjetas, placas y módulos' },
    { name: 'Elevated', hex: '#171d2a', role: 'Inspectores, popovers y astrolabio' },
  ];

  const mineralAccents = [
    { name: 'Oro Laurel', hex: '#c6a156', bright: '#e3c888', role: 'Acción principal, foco activo y prestigio' },
    { name: 'Oliva', hex: '#68997a', bright: '#9ac4a8', role: 'Positivo, júbilo próspero y tasas' },
    { name: 'Lapislázuli', hex: '#5e8eb0', bright: '#8fb8d4', role: 'Devoción, favor divino y cola libre' },
    { name: 'Púrpura Tiro', hex: '#9474ab', bright: '#bca1d1', role: 'Ambrosía (recurso de cuenta)' },
    { name: 'Ocre', hex: '#c28e48', bright: '#deb477', role: 'Aviso, almacén casi lleno y gasto previsto' },
    { name: 'Terracota', hex: '#b55358', bright: '#d9868b', role: 'Peligro, déficit, ataque o almacén lleno' },
    { name: 'Peltre', hex: '#8792a3', bright: '#b2bccb', role: 'Trabajadores y estados neutros' },
  ];

  return (
    <div
      className="min-h-screen text-[var(--ds-ink)]"
      style={{ backgroundColor: 'var(--ds-canvas)' }}
    >
      {/* Sticky Minimal Top Navigation */}
      <header className="sticky top-0 z-50 backdrop-blur-md border-b border-[var(--ds-border-hairline)] bg-[var(--ds-rail)]/92">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <DelosSigil className="w-8 h-8 shrink-0" />
            <div className="leading-tight min-w-0">
              <div className="ds-title text-lg text-[var(--ds-gold-bright)] truncate">
                Delos · Sistema de Diseño
              </div>
              <div className="text-[11px] text-[var(--ds-ink-subtle)] truncate hidden sm:block">
                Fuente única de verdad · Sin monospace · Paleta mineral sobria
              </div>
            </div>
          </div>

          <nav
            aria-label="Secciones del sistema de diseño"
            className="hidden xl:flex items-center gap-1"
          >
            {SECTIONS.map((s) => (
              <a
                key={s.id}
                href={`#sec-${s.id}`}
                className="px-2.5 py-1.5 rounded-[2px] text-xs font-medium text-[var(--ds-ink-muted)] hover:text-[var(--ds-gold-bright)] hover:bg-white/[0.03] transition-colors whitespace-nowrap"
              >
                <span className="ds-num text-[var(--ds-ink-subtle)] mr-1">{s.id}</span>
                {s.label}
              </a>
            ))}
          </nav>

          <Link
            href="/game/buildings"
            className="ds-btn ds-btn-primary h-8 px-3 text-xs shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Ir al juego</span>
          </Link>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8 space-y-14">
        {/* Hero Header */}
        <section className="pb-8 border-b border-[var(--ds-border-hairline)] flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="ds-eyebrow text-[var(--ds-gold)]">
              Contrato visual activo · Arquitectura C+
            </div>
            <h1 className="ds-display text-4xl sm:text-5xl text-[var(--ds-ink)]">
              Sobrio como piedra tallada. Vivo como un videojuego.
            </h1>
            <p className="ds-body text-[var(--ds-ink-muted)]">
              Esta guía documenta el lenguaje visual único que alimenta todo Delos: portada, acceso,
              instalación, consola del Arconte y el juego real en <code>/game/buildings</code>.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="gold" dot>Cormorant + Manrope</Badge>
            <Badge tone="olive" dot>Tabular Lining Nums</Badge>
            <Badge tone="lapis" dot>3 Velocidades Motion</Badge>
          </div>
        </section>

        {/* 01 · PALETA */}
        <section id="sec-01" className="scroll-mt-20 space-y-6">
          <div className="space-y-1">
            <div className="ds-eyebrow text-[var(--ds-gold)]">01 · Color y Materialidad</div>
            <h2 className="ds-title text-2xl sm:text-3xl text-[var(--ds-ink)]">
              Superficies y acentos minerales
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {surfaceSteps.map((s) => (
              <div
                key={s.name}
                className="rounded-[3px] border border-[var(--ds-border-frame)] overflow-hidden"
              >
                <div className="h-20 p-3 flex items-end justify-between" style={{ backgroundColor: s.hex }}>
                  <span className="ds-num text-xs font-semibold text-[var(--ds-ink)]">
                    {s.hex}
                  </span>
                </div>
                <div className="p-3 bg-[var(--ds-surface)] border-t border-[var(--ds-border-hairline)] space-y-0.5">
                  <div className="text-sm font-semibold text-[var(--ds-ink)]">{s.name}</div>
                  <div className="text-xs text-[var(--ds-ink-subtle)]">{s.role}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {mineralAccents.map((a) => (
              <Surface key={a.name} tier="hairline" elevation="surface" className="p-3 flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-[2px] shrink-0 border border-white/10"
                  style={{
                    background: `linear-gradient(135deg, ${a.bright} 0%, ${a.hex} 100%)`,
                  }}
                />
                <div className="min-w-0 leading-tight">
                  <div className="text-sm font-semibold text-[var(--ds-ink)] truncate">{a.name}</div>
                  <div className="ds-num text-[11px] text-[var(--ds-ink-subtle)]">{a.hex}</div>
                  <div className="text-xs text-[var(--ds-ink-muted)] mt-0.5 leading-snug">{a.role}</div>
                </div>
              </Surface>
            ))}
          </div>
        </section>

        {/* 02 · TIPOGRAFÍA */}
        <section id="sec-02" className="scroll-mt-20 space-y-6">
          <div className="space-y-1">
            <div className="ds-eyebrow text-[var(--ds-gold)]">02 · Tipografía</div>
            <h2 className="ds-title text-2xl sm:text-3xl text-[var(--ds-ink)]">
              Dos fuentes editoriales, cero monospace
            </h2>
          </div>

          <Surface tier="frame" elevation="surface" className="divide-y divide-[var(--ds-border-hairline)]">
            {[
              { role: 'Display', spec: 'Cormorant Garamond · 700 · 40px', sample: 'Domina el Egeo', cls: 'ds-display text-3xl sm:text-4xl text-[var(--ds-ink)]' },
              { role: 'Title', spec: 'Cormorant Garamond · 600 · 24px', sample: 'Cantera de Mármol', cls: 'ds-title text-2xl text-[var(--ds-gold-bright)]' },
              { role: 'Eyebrow', spec: 'Manrope · 600 · 11px · Uppercase', sample: 'Polis Activa · Monte Olimpo', cls: 'ds-eyebrow text-[var(--ds-gold)]' },
              { role: 'Body', spec: 'Manrope · 400 · 14px · 1.55', sample: 'Equilibra Trabajadores, Júbilo y Devoción en archipiélagos hexagonales procedurales.', cls: 'ds-body text-[var(--ds-ink-muted)]' },
              { role: 'Caption', spec: 'Manrope · 400 · 12px', sample: 'Amortización estimada calculada con tu bonificación patronal actual.', cls: 'ds-caption' },
              { role: 'Numeral', spec: 'Manrope · tabular-nums lining-nums', sample: '12.480 pts  ·  +1.240/h  ·  08:42', cls: 'ds-num text-xl font-semibold text-[var(--ds-ink)]' },
            ].map((row) => (
              <div key={row.role} className="p-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <div className="sm:w-52 shrink-0">
                  <div className="text-xs font-semibold text-[var(--ds-ink)]">{row.role}</div>
                  <div className="text-[11px] text-[var(--ds-ink-subtle)]">{row.spec}</div>
                </div>
                <div className={`flex-1 min-w-0 ${row.cls}`}>{row.sample}</div>
              </div>
            ))}
          </Surface>
        </section>

        {/* 03 · BORDES, ARTE Y RETRATOS DE DIOSES */}
        <section id="sec-03" className="scroll-mt-20 space-y-6">
          <div className="space-y-1">
            <div className="ds-eyebrow text-[var(--ds-gold)]">03 · Gramática de Bordes y Arte</div>
            <h2 className="ds-title text-2xl sm:text-3xl text-[var(--ds-ink)]">
              3 niveles de borde y retratos olímpicos
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <Surface tier="hairline" elevation="surface" className="p-4 space-y-1.5">
              <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">Nivel 1 · Hairline</div>
              <div className="text-sm font-semibold text-[var(--ds-ink)]">Divisores e interior</div>
              <p className="ds-caption">Separa datos y filas sin añadir ruido visual ni peso.</p>
            </Surface>
            <Surface tier="frame" elevation="surface" className="p-4 space-y-1.5">
              <div className="ds-eyebrow text-[var(--ds-ink-muted)]">Nivel 2 · Frame</div>
              <div className="text-sm font-semibold text-[var(--ds-ink)]">Tarjetas y paneles</div>
              <p className="ds-caption">Luz superior sutil y sombra ambiental suave para despegar del canvas.</p>
            </Surface>
            <Surface tier="gilded" elevation="elevated" className="p-4 space-y-1.5">
              <div className="ds-eyebrow text-[var(--ds-gold)]">Nivel 3 · Gilded</div>
              <div className="text-sm font-semibold text-[var(--ds-gold-bright)]">Foco, activo y modal</div>
              <p className="ds-caption">El oro aparece solo donde hay jerarquía, selección o acción clave.</p>
            </Surface>
            <Surface tier="gilded" elevation="elevated" ornate className="p-4 space-y-1.5">
              <div className="ds-eyebrow text-[var(--ds-gold)]">Nivel 3 · Ornate</div>
              <div className="text-sm font-semibold text-[var(--ds-gold-bright)]">Remates de esquina</div>
              <p className="ds-caption">Filigrana estática mínima para cabeceras, inspectores y piezas ceremoniales.</p>
            </Surface>
          </div>

          {/* 6 God Portraits Gallery */}
          <div className="space-y-2.5">
            <div className="ds-eyebrow text-[var(--ds-gold)]">Retratos Patronos (1 por Dios · Base escalable a 5–6)</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {ALL_GODS.map((god) => {
                const meta = GOD_META[god.id];
                return (
                  <Surface
                    key={god.id}
                    tier="frame"
                    elevation="surface"
                    className="group overflow-hidden flex flex-col"
                  >
                    <div className="ds-art-fade-bottom h-36 w-full shrink-0">
                      <img
                        src={getGodPortraitPath(god.id)}
                        alt={meta.name}
                        className="ds-art-zoom absolute inset-0 w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="px-3 pt-1 pb-3 bg-[var(--ds-surface)] space-y-0.5 flex-1">
                      <div className="ds-title text-lg text-[var(--ds-ink)] leading-none group-hover:text-[var(--ds-gold-bright)] transition-colors">
                        {meta.name}
                      </div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ds-gold)]/85">
                        {meta.realm}
                      </div>
                      <div className="text-[11px] text-[var(--ds-ink-subtle)] leading-snug pt-0.5">
                        {meta.bonus}
                      </div>
                    </div>
                  </Surface>
                );
              })}
            </div>
          </div>

          <Surface tier="hairline" elevation="surface" className="p-4 flex flex-wrap items-center gap-5">
            <span className="ds-eyebrow text-[var(--ds-ink-subtle)]">Iconografía propia</span>
            {(
              [
                ['wood', 'Madera'],
                ['stone', 'Mármol'],
                ['grain', 'Grano'],
                ['gold', 'Dracmas'],
                ['workers', 'Trabajadores'],
                ['joy', 'Júbilo'],
                ['faith', 'Devoción'],
                ['ambrosia', 'Ambrosía'],
                ['relics', 'Reliquias'],
              ] as [GameResourceIconKind, string][]
            ).map(([kind, label]) => (
              <span key={kind} className="inline-flex items-center gap-1.5 text-xs text-[var(--ds-ink-muted)]">
                <ResourceIcon kind={kind} size={18} />
                <span>{label}</span>
              </span>
            ))}
          </Surface>
        </section>

        {/* 04 · CONTROLES */}
        <section id="sec-04" className="scroll-mt-20 space-y-6">
          <div className="space-y-1">
            <div className="ds-eyebrow text-[var(--ds-gold)]">04 · Controles</div>
            <h2 className="ds-title text-2xl sm:text-3xl text-[var(--ds-ink)]">
              Un único lenguaje táctil para toda la aplicación
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Surface tier="frame" elevation="surface" className="p-5 space-y-5">
              <div className="space-y-2.5">
                <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">Botones forjados</div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button variant="primary">
                    <Hammer className="w-3.5 h-3.5" />
                    <span>Mejorar Niv. 6</span>
                  </Button>
                  <Button variant="secondary">Inspeccionar</Button>
                  <Button variant="ghost">Cancelar</Button>
                  <Button variant="danger">
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Demoler</span>
                  </Button>
                  <Button variant="locked">Bloqueado</Button>
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-[var(--ds-border-hairline)]">
                <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">Tamaños y botones de icono</div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button size="sm" variant="primary">Pequeño</Button>
                  <Button size="md" variant="primary">Medio</Button>
                  <Button size="lg" variant="primary">Grande</Button>
                  <IconButton label="Subir nivel" variant="primary" size="sm">
                    <ArrowUp className="w-4 h-4" />
                  </IconButton>
                  <IconButton label="Añadir" variant="secondary" size="sm">
                    <Plus className="w-4 h-4" />
                  </IconButton>
                  <IconButton label="Reiniciar" variant="ghost" size="sm">
                    <RotateCcw className="w-4 h-4" />
                  </IconButton>
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-[var(--ds-border-hairline)]">
                <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">Insignias minerales</div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="gold" dot>Olimpo</Badge>
                  <Badge tone="olive" dot>Próspera</Badge>
                  <Badge tone="lapis" dot>Devoción</Badge>
                  <Badge tone="tyrian" dot>Ambrosía</Badge>
                  <Badge tone="ochre" dot>Casi lleno</Badge>
                  <Badge tone="terracotta" dot pulse>Alerta naval</Badge>
                  <Badge tone="pewter" dot>Trabajadores</Badge>
                </div>
              </div>
            </Surface>

            <Surface tier="frame" elevation="surface" className="p-5 space-y-5">
              <div className="space-y-3">
                <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">Pestañas y filtros (indicador deslizante unificado)</div>
                <Tabs
                  ariaLabel="Ejemplo principal"
                  variant="primary"
                  activeId={tabsDemo}
                  onChange={setTabsDemo}
                  items={[
                    { id: 'edificios', label: 'Edificios', count: 10 },
                    { id: 'investigacion', label: 'Investigación' },
                    { id: 'produccion', label: 'Producción' },
                  ]}
                />
                <Tabs
                  ariaLabel="Ejemplo filtros"
                  variant="filter"
                  activeId={segDemo}
                  onChange={setSegDemo}
                  items={[
                    { id: 'all', label: 'Todos', count: 6 },
                    { id: 'resource', label: 'Extracción', count: 3 },
                    { id: 'civic', label: 'Cívico', count: 2 },
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--ds-border-hairline)]">
                <TextInput
                  label="Nombre de la polis"
                  value={sampleInput}
                  onChange={(e) => setSampleInput(e.target.value)}
                  placeholder="Ej. Atenas"
                  hint="Visible en el mapa y el astrolabio"
                />
                <div className="space-y-3 pt-1">
                  <GameSwitch
                    checked={switchTruce}
                    onChange={setSwitchTruce}
                    label="Tregua nocturna"
                    description="Protección de 00:00 a 07:00"
                  />
                  <GameSwitch
                    checked={switchSound}
                    onChange={setSwitchSound}
                    label="Alertas sonoras"
                    description="Aviso al finalizar colas"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-[var(--ds-border-hairline)]">
                <div className="flex items-center justify-between text-xs">
                  <span className="ds-eyebrow text-[var(--ds-ink-subtle)]">
                    Medidor con previsualización de gasto
                  </span>
                  <span className="ds-num text-[var(--ds-ochre-soft)] font-semibold">
                    −{gaugeSpendPct}% previsto
                  </span>
                </div>
                <Gauge
                  percent={74}
                  tone="gold"
                  size="md"
                  notches
                  previewSpendPercent={gaugeSpendPct}
                  ariaLabel="Demo de medidor de bóveda"
                />
                <input
                  type="range"
                  min={0}
                  max={74}
                  value={gaugeSpendPct}
                  onChange={(e) => setGaugeSpendPct(Number(e.target.value))}
                  aria-label="Porcentaje de gasto previsto"
                  className="w-full accent-[var(--ds-gold)]"
                />
              </div>
            </Surface>
          </div>
        </section>

        {/* 05 · PIEZAS ESTRELLA */}
        <section id="sec-05" className="scroll-mt-20 space-y-6">
          <div className="space-y-1">
            <div className="ds-eyebrow text-[var(--ds-gold)]">05 · Piezas Estrella</div>
            <h2 className="ds-title text-2xl sm:text-3xl text-[var(--ds-ink)]">
              Astrolabio de Polis, Identidad del Estratega y Economía Dual
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Surface tier="frame" elevation="surface" className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="ds-eyebrow text-[var(--ds-gold)]">Astrolabio de Polis</div>
                <div className="ds-caption mt-0.5">
                  Pulsa el emblema para abrir el selector circular.
                </div>
              </div>
              <div className="ds-surface-recessed border border-[var(--ds-border-hairline)] rounded-[3px] p-3 flex items-center justify-between gap-4">
                <PolisCrestButton
                  activePolis={activePolis}
                  allPolises={SAMPLE_POLISES}
                  onClick={() => setRadialOpen(true)}
                />
                <Button variant="secondary" size="sm" onClick={() => setRadialOpen(true)}>
                  Abrir Astrolabio
                </Button>
              </div>
            </Surface>

            <Surface tier="frame" elevation="surface" className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="ds-eyebrow text-[var(--ds-gold)]">Identidad del Estratega</div>
                <div className="ds-caption mt-0.5">
                  Retrato del Dios patrón, ranking real, desglose Obras / Ejército / Flota / Defensa y Ambrosía.
                </div>
              </div>
              <div className="flex justify-center">
                <div className="w-[228px] rounded-[3px] overflow-hidden border border-[var(--ds-border-gilded)]">
                  <PlayerIdentityBadge
                    layout="sidebar"
                    username="Agamenón"
                    godName="Zeus"
                    godBonus={GOD_META.ZEUS.bonus}
                    rank={1}
                    totalPlayers={12}
                    points={12480}
                    ambrosia={120}
                    avatarSrc={getPlayerAvatarPath('ZEUS')}
                    breakdown={{
                      buildings: 7840,
                      research: 2160,
                      army: 1020,
                      fleet: 820,
                      defense: 640,
                    }}
                  />
                </div>
              </div>
            </Surface>
          </div>

          <Surface tier="frame" elevation="surface" className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="ds-eyebrow text-[var(--ds-gold)]">Barra Económica en 2 Familias</div>
                <div className="ds-caption">
                  4 recursos de producción (oro) separados por un filete y rombo de las 3 constraints (peltre, oliva, lapislázuli).
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setModalDemoOpen(true)}
              >
                Abrir Modal Clásico
              </Button>
              <Button
                variant={sandboxHoverSpend ? 'primary' : 'secondary'}
                size="sm"
                onMouseEnter={() => setSandboxHoverSpend(true)}
                onMouseLeave={() => setSandboxHoverSpend(false)}
                onClick={() => setSandboxHoverSpend((v) => !v)}
              >
                Simular gasto grande
              </Button>
            </div>
            <div className="ds-surface-recessed border border-[var(--ds-border-hairline)] rounded-[3px] p-2.5">
              <TopEconomyBar
                amounts={SAMPLE_AMOUNTS}
                capacities={SAMPLE_CAPACITIES}
                ratesPerHour={SAMPLE_RATES}
                constraints={{
                  workersUsed: 58,
                  workersMax: 120,
                  joyBonusPct: 12,
                  faithCurrent: 84,
                  faithMax: 200,
                }}
                telemetryMeta={{
                  godName: 'Zeus',
                  godBonuses: { gold: 15 },
                  baseRates: { wood: 220, stone: 164, grain: 279, gold: 75 },
                  faithRatePerHour: 8,
                  joySummary: 'Anfiteatro activo',
                }}
                preview={
                  sandboxHoverSpend
                    ? {
                        costs: { wood: 1380, stone: 1240, grain: 820, gold: 1450 },
                        deltaWorkers: 6,
                        deltaJoy: -1,
                      }
                    : null
                }
              />
            </div>
          </Surface>
        </section>
      </main>

      <RadialPolisMenu
        open={radialOpen}
        polises={SAMPLE_POLISES}
        activeId={activePolis.id}
        onSelect={(id) => {
          setActivePolisId(id);
          const found = SAMPLE_POLISES.find((p) => p.id === id);
          if (found) flashToast(`Polis activa: ${found.name}`);
        }}
        onClose={() => setRadialOpen(false)}
      />

      <Modal
        open={modalDemoOpen}
        onClose={() => setModalDemoOpen(false)}
        eyebrow="Primitivo reutilizable"
        title="Modal Clásico"
        subtitle="Portal accesible con cierre por Escape, clic exterior y superficies doradas del Design System."
        footer={
          <Button
            variant="primary"
            size="sm"
            onClick={() => setModalDemoOpen(false)}
          >
            Entendido
          </Button>
        }
      >
        <p className="ds-body text-sm text-[var(--ds-ink-muted)]">
          Usado por el Ascenso de Era, invocación de Poderes Divinos y futuros overlays canónicos.
        </p>
      </Modal>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[110] ds-reveal-up"
        >
          <Surface tier="gilded" elevation="elevated" className="px-4 py-2 text-xs font-semibold text-[var(--ds-ink)]">
            {toast}
          </Surface>
        </div>
      )}
    </div>
  );
}
