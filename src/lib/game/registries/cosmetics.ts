import { z } from 'zod';

export const COSMETIC_CATEGORIES = [
  'polis_skin',
  'portrait_frame',
  'title',
  'alliance_banner',
  'ui_theme',
] as const;

export const CosmeticCategorySchema = z.enum(COSMETIC_CATEGORIES);
export type CosmeticCategory = z.infer<typeof CosmeticCategorySchema>;

export const COSMETIC_UNLOCK_SOURCES = ['default', 'shop', 'titan', 'poi'] as const;
export const CosmeticUnlockSourceSchema = z.enum(COSMETIC_UNLOCK_SOURCES);
export type CosmeticUnlockSource = z.infer<typeof CosmeticUnlockSourceSchema>;

/**
 * STRICT ZERO PAY-TO-WIN INVARIANT (Iron Law #3):
 * CosmeticDefinitionSchema uses z.strictObject so NO gameplay, economy,
 * speed, queue, faith, relics, cargo, or combat fields can ever exist here.
 */
export const CosmeticDefinitionSchema = z.strictObject({
  id: z.string().min(1).max(64),
  category: CosmeticCategorySchema,
  nameKey: z.string().min(1),
  descriptionKey: z.string().min(1),
  ambrosiaPrice: z.number().int().nonnegative(),
  earnableOnly: z.boolean(),
  unlockSource: CosmeticUnlockSourceSchema,
  visualToken: z.string().min(1),
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export type CosmeticDefinition = z.infer<typeof CosmeticDefinitionSchema>;

const RAW_COSMETICS: CosmeticDefinition[] = [
  // Polis map skins
  {
    id: 'skin_marble_acropolis',
    category: 'polis_skin',
    nameKey: 'cosmetics.skin_marble_acropolis.name',
    descriptionKey: 'cosmetics.skin_marble_acropolis.desc',
    ambrosiaPrice: 120,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'polis-skin-marble-acropolis',
    accentHex: '#d8d2c5',
  },
  {
    id: 'skin_gilded_citadel',
    category: 'polis_skin',
    nameKey: 'cosmetics.skin_gilded_citadel.name',
    descriptionKey: 'cosmetics.skin_gilded_citadel.desc',
    ambrosiaPrice: 200,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'polis-skin-gilded-citadel',
    accentHex: '#c9a25e',
  },
  {
    id: 'skin_obsidian_sanctum',
    category: 'polis_skin',
    nameKey: 'cosmetics.skin_obsidian_sanctum.name',
    descriptionKey: 'cosmetics.skin_obsidian_sanctum.desc',
    ambrosiaPrice: 180,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'polis-skin-obsidian-sanctum',
    accentHex: '#4b5563',
  },
  {
    id: 'skin_aegean_harbor',
    category: 'polis_skin',
    nameKey: 'cosmetics.skin_aegean_harbor.name',
    descriptionKey: 'cosmetics.skin_aegean_harbor.desc',
    ambrosiaPrice: 150,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'polis-skin-aegean-harbor',
    accentHex: '#5b8291',
  },

  // Portrait frames
  {
    id: 'frame_bronze_laurel',
    category: 'portrait_frame',
    nameKey: 'cosmetics.frame_bronze_laurel.name',
    descriptionKey: 'cosmetics.frame_bronze_laurel.desc',
    ambrosiaPrice: 60,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'frame-bronze-laurel',
    accentHex: '#a47e53',
  },
  {
    id: 'frame_olympian_gold',
    category: 'portrait_frame',
    nameKey: 'cosmetics.frame_olympian_gold.name',
    descriptionKey: 'cosmetics.frame_olympian_gold.desc',
    ambrosiaPrice: 140,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'frame-olympian-gold',
    accentHex: '#d4af63',
  },
  {
    id: 'frame_oracle_ivory',
    category: 'portrait_frame',
    nameKey: 'cosmetics.frame_oracle_ivory.name',
    descriptionKey: 'cosmetics.frame_oracle_ivory.desc',
    ambrosiaPrice: 100,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'frame-oracle-ivory',
    accentHex: '#e2dcd0',
  },
  {
    id: 'frame_titan_ember',
    category: 'portrait_frame',
    nameKey: 'cosmetics.frame_titan_ember.name',
    descriptionKey: 'cosmetics.frame_titan_ember.desc',
    ambrosiaPrice: 0,
    earnableOnly: true,
    unlockSource: 'titan',
    visualToken: 'frame-titan-ember',
    accentHex: '#9c5a44',
  },

  // Honorific titles
  {
    id: 'title_patron_of_delos',
    category: 'title',
    nameKey: 'cosmetics.title_patron_of_delos.name',
    descriptionKey: 'cosmetics.title_patron_of_delos.desc',
    ambrosiaPrice: 90,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'title-patron-of-delos',
  },
  {
    id: 'title_archon_of_marble',
    category: 'title',
    nameKey: 'cosmetics.title_archon_of_marble.name',
    descriptionKey: 'cosmetics.title_archon_of_marble.desc',
    ambrosiaPrice: 110,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'title-archon-of-marble',
  },
  {
    id: 'title_relic_chronicler',
    category: 'title',
    nameKey: 'cosmetics.title_relic_chronicler.name',
    descriptionKey: 'cosmetics.title_relic_chronicler.desc',
    ambrosiaPrice: 0,
    earnableOnly: true,
    unlockSource: 'poi',
    visualToken: 'title-relic-chronicler',
  },
  {
    id: 'title_slayer_of_kronos',
    category: 'title',
    nameKey: 'cosmetics.title_slayer_of_kronos.name',
    descriptionKey: 'cosmetics.title_slayer_of_kronos.desc',
    ambrosiaPrice: 0,
    earnableOnly: true,
    unlockSource: 'titan',
    visualToken: 'title-slayer-of-kronos',
    accentHex: '#c9a25e',
  },
  {
    id: 'title_slayer_of_typhon',
    category: 'title',
    nameKey: 'cosmetics.title_slayer_of_typhon.name',
    descriptionKey: 'cosmetics.title_slayer_of_typhon.desc',
    ambrosiaPrice: 0,
    earnableOnly: true,
    unlockSource: 'titan',
    visualToken: 'title-slayer-of-typhon',
    accentHex: '#8e4a3b',
  },
  {
    id: 'title_slayer_of_atlas',
    category: 'title',
    nameKey: 'cosmetics.title_slayer_of_atlas.name',
    descriptionKey: 'cosmetics.title_slayer_of_atlas.desc',
    ambrosiaPrice: 0,
    earnableOnly: true,
    unlockSource: 'titan',
    visualToken: 'title-slayer-of-atlas',
    accentHex: '#6c7a89',
  },

  // Alliance banners
  {
    id: 'banner_olive_crest',
    category: 'alliance_banner',
    nameKey: 'cosmetics.banner_olive_crest.name',
    descriptionKey: 'cosmetics.banner_olive_crest.desc',
    ambrosiaPrice: 80,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'banner-olive-crest',
    accentHex: '#6d7f63',
  },
  {
    id: 'banner_crimson_hoplite',
    category: 'alliance_banner',
    nameKey: 'cosmetics.banner_crimson_hoplite.name',
    descriptionKey: 'cosmetics.banner_crimson_hoplite.desc',
    ambrosiaPrice: 120,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'banner-crimson-hoplite',
    accentHex: '#8b4646',
  },
  {
    id: 'banner_star_of_delos',
    category: 'alliance_banner',
    nameKey: 'cosmetics.banner_star_of_delos.name',
    descriptionKey: 'cosmetics.banner_star_of_delos.desc',
    ambrosiaPrice: 160,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'banner-star-of-delos',
    accentHex: '#c9a25e',
  },

  // UI Themes (compatible with --ds-* tokens)
  {
    id: 'theme_aegean_obsidian',
    category: 'ui_theme',
    nameKey: 'cosmetics.theme_aegean_obsidian.name',
    descriptionKey: 'cosmetics.theme_aegean_obsidian.desc',
    ambrosiaPrice: 0,
    earnableOnly: false,
    unlockSource: 'default',
    visualToken: 'ds-theme-aegean-obsidian',
    accentHex: '#181c22',
  },
  {
    id: 'theme_delphic_alabaster',
    category: 'ui_theme',
    nameKey: 'cosmetics.theme_delphic_alabaster.name',
    descriptionKey: 'cosmetics.theme_delphic_alabaster.desc',
    ambrosiaPrice: 150,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'ds-theme-delphic-alabaster',
    accentHex: '#d5cbb8',
  },
  {
    id: 'theme_tartarus_slate',
    category: 'ui_theme',
    nameKey: 'cosmetics.theme_tartarus_slate.name',
    descriptionKey: 'cosmetics.theme_tartarus_slate.desc',
    ambrosiaPrice: 150,
    earnableOnly: false,
    unlockSource: 'shop',
    visualToken: 'ds-theme-tartarus-slate',
    accentHex: '#2f2930',
  },
];

export const ALL_COSMETICS: CosmeticDefinition[] = z
  .array(CosmeticDefinitionSchema)
  .parse(RAW_COSMETICS);

export const COSMETIC_REGISTRY: Record<string, CosmeticDefinition> = Object.fromEntries(
  ALL_COSMETICS.map((item) => [item.id, item])
);

export const COSMETIC_IDS = ALL_COSMETICS.map((item) => item.id);

export const CosmeticIdSchema = z
  .string()
  .min(1)
  .refine((id) => id in COSMETIC_REGISTRY, {
    message: 'Unknown cosmetic id',
  });

export function getCosmeticById(id: string): CosmeticDefinition | null {
  return COSMETIC_REGISTRY[id] ?? null;
}

export function getCosmeticsByCategory(
  category: CosmeticCategory
): CosmeticDefinition[] {
  return ALL_COSMETICS.filter((item) => item.category === category);
}
