import { describe, expect, it } from 'vitest';
import enMessages from '../../../../messages/en.json';
import esMessages from '../../../../messages/es.json';
import {
  ALL_DEVOTIONS,
  ALL_DIVINE_POWERS,
  ALL_ERAS,
  ALL_MINOR_GODS,
  ALL_TECHS,
} from '../registries';

function collectKeyPaths(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeyPaths(v as Record<string, unknown>, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

describe('EN/ES i18n parity for progression UI', () => {
  it('keeps identical nested key structures in messages/en.json and messages/es.json', () => {
    const enKeys = collectKeyPaths(enMessages as unknown as Record<string, unknown>);
    const esKeys = collectKeyPaths(esMessages as unknown as Record<string, unknown>);
    expect(esKeys).toEqual(enKeys);
  });

  it('provides non-empty localized labels for all Eras, Minor Gods, Techs, Devotions, and Divine Powers', () => {
    for (const [localeName, messages] of [
      ['en', enMessages],
      ['es', esMessages],
    ] as const) {
      for (const era of ALL_ERAS) {
        const entry = messages.progression.eras[era.id];
        expect(entry?.name, `${localeName}.progression.eras.${era.id}.name`).toBeTruthy();
        expect(entry?.roman, `${localeName}.progression.eras.${era.id}.roman`).toBeTruthy();
        expect(entry?.unlocks.length, `${localeName}.progression.eras.${era.id}.unlocks`).toBeGreaterThan(0);
      }

      for (const minor of ALL_MINOR_GODS) {
        const entry = messages.progression.minorGods[minor.id];
        expect(entry?.name, `${localeName}.minorGods.${minor.id}.name`).toBeTruthy();
        expect(entry?.passive, `${localeName}.minorGods.${minor.id}.passive`).toBeTruthy();
        expect(entry?.mythicUnit, `${localeName}.minorGods.${minor.id}.mythicUnit`).toBeTruthy();
      }

      for (const tech of ALL_TECHS) {
        const entry = messages.progression.techs[tech.id];
        expect(entry?.name, `${localeName}.techs.${tech.id}.name`).toBeTruthy();
        expect(entry?.desc, `${localeName}.techs.${tech.id}.desc`).toBeTruthy();
        expect(entry?.effect, `${localeName}.techs.${tech.id}.effect`).toBeTruthy();
      }

      for (const dev of ALL_DEVOTIONS) {
        const entry = messages.progression.devotions[dev.id];
        expect(entry?.name, `${localeName}.devotions.${dev.id}.name`).toBeTruthy();
        expect(entry?.desc, `${localeName}.devotions.${dev.id}.desc`).toBeTruthy();
        expect(entry?.effect, `${localeName}.devotions.${dev.id}.effect`).toBeTruthy();
      }

      for (const power of ALL_DIVINE_POWERS) {
        const entry = messages.progression.divinePowers[power.id];
        expect(entry?.name, `${localeName}.divinePowers.${power.id}.name`).toBeTruthy();
        expect(entry?.desc, `${localeName}.divinePowers.${power.id}.desc`).toBeTruthy();
        expect(entry?.effect, `${localeName}.divinePowers.${power.id}.effect`).toBeTruthy();
      }
    }
  });
});
